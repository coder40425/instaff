import { createHash, randomBytes } from "crypto";
import { Prisma } from "@prisma/client";
import bcrypt from "bcrypt";
import prisma from "../../config/prisma";
import { buildInvitationUrl, sendInvitationEmail } from "../../utils/invitationEmail";
import { effectivePartnerWorkerLimit, PartnerType } from "./partner.constants";
import { generateToken } from "../../utils/generateToken";

const sha256 = (token: string) => createHash("sha256").update(token).digest("hex");
const INVITATION_LIFETIME_MS = 24 * 60 * 60 * 1000;

const normalizePhone = (phone: string) => phone.trim().replace(/[ () .-]/g, "");
const phoneDigits = (phone: string) => phone.replace(/\D/g, "");
const samePhoneNumber = (left: string, right: string) => {
  const leftDigits = phoneDigits(left);
  const rightDigits = phoneDigits(right);
  return leftDigits === rightDigits ||
    (leftDigits.length === 10 && rightDigits.endsWith(leftDigits)) ||
    (rightDigits.length === 10 && leftDigits.endsWith(rightDigits));
};

const findExistingUserForInvite = async (tx: Prisma.TransactionClient, phone: string, email: string) => {
  const suffix = phoneDigits(phone).slice(-4);
  const users = await tx.user.findMany({
    where: { OR: [{ email }, { phone: { contains: suffix } }] },
    select: { id: true, phone: true, email: true },
  });
  return users.find((user) =>
    user.email?.trim().toLowerCase() === email || samePhoneNumber(user.phone, phone)
  ) ?? null;
};

export const createPartnerWorkerInvitation = async (
  partnerProfileId: string,
  input: { phone: string; email: string },
) => {
  const phone = normalizePhone(input.phone);
  const email = input.email.trim().toLowerCase();
  const token = randomBytes(32).toString("hex");
  const tokenHash = sha256(token);
  const expiresAt = new Date(Date.now() + INVITATION_LIFETIME_MS);
  // Build the share link before persisting, so a missing frontend URL never
  // leaves an invitation that cannot be delivered or copied.
  const invitationUrl = buildInvitationUrl("/partner/worker-invitation", token);

  const invitation = await prisma.$transaction(async (tx) => {
    const partnerLock = await tx.partnerProfile.updateMany({
      where: { id: partnerProfileId, status: "APPROVED" },
      data: { updatedAt: new Date() },
    });
    if (partnerLock.count !== 1) throw new Error("Partner account is not approved");
    const partner = await tx.partnerProfile.findUnique({
      where: { id: partnerProfileId },
      select: {
        id: true,
        partnerType: true,
        workerLimit: true,
        user: { select: { name: true } },
      },
    });
    if (!partner) throw new Error("Partner profile not found");

    const existingUser = await findExistingUserForInvite(tx, phone, email);
    if (existingUser) throw new Error("A NearPassway account already uses this phone number or email");

    const possibleActiveInvitations = await tx.partnerWorkerInvitation.findMany({
      where: {
        OR: [{ invitedPhone: { contains: phoneDigits(phone).slice(-4) } }, { invitedEmail: email }],
        acceptedAt: null,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { id: true, partnerProfileId: true, invitedPhone: true, invitedEmail: true },
    });
    const activeInvitations = possibleActiveInvitations.filter((candidate) =>
      samePhoneNumber(candidate.invitedPhone, phone) || candidate.invitedEmail?.toLowerCase() === email
    );
    if (activeInvitations.some((candidate) => candidate.partnerProfileId !== partnerProfileId)) {
      throw new Error("An active Partner invitation already exists for this phone number");
    }
    if (activeInvitations.length > 0) {
      await tx.partnerWorkerInvitation.updateMany({
        where: { id: { in: activeInvitations.map(({ id }) => id) }, partnerProfileId },
        data: { revokedAt: new Date() },
      });
    }

    const [workerCount, invitationCount] = await Promise.all([
      tx.workerProfile.count({ where: { partnerId: partnerProfileId } }),
      tx.partnerWorkerInvitation.count({
        where: {
          partnerProfileId,
          acceptedAt: null,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
      }),
    ]);
    const limit = effectivePartnerWorkerLimit(partner.partnerType as PartnerType, partner.workerLimit);
    if (limit !== null && workerCount + invitationCount >= limit) {
      throw new Error(`Partner worker limit of ${limit} has been reached`);
    }

    return tx.partnerWorkerInvitation.create({
      data: {
        partnerProfileId,
        invitedPhone: phone,
        invitedEmail: email,
        tokenHash,
        expiresAt,
      },
      select: { id: true, expiresAt: true },
    });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

  let emailSent = false;
  let emailError: string | undefined;
  try {
    await sendInvitationEmail({
      to: email,
      name: "there",
      token,
      url: invitationUrl,
      subject: "You’re invited to join a NearPassway Partner workforce",
      senderDescription: "A NearPassway Partner invited you to create a Worker account and join their workforce.",
      actionLabel: "Register as a Worker",
      expiryDescription: "expires in 24 hours",
    });
    emailSent = true;
  } catch {
    // Keep the valid invitation alive. The Partner receives the share link and
    // can copy it even when Resend is unavailable or rejects the message.
    emailError = "Email delivery failed. Copy and share the invitation link directly.";
  }

  return {
    id: invitation.id,
    status: "PENDING" as const,
    invitationUrl,
    expiresAt: invitation.expiresAt,
    emailSent,
    ...(emailError ? { emailError } : {}),
  };
};

export const listPartnerWorkerInvitations = async (partnerProfileId: string) => {
  const now = new Date();
  const invitations = await prisma.partnerWorkerInvitation.findMany({
    where: { partnerProfileId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      invitedPhone: true,
      invitedEmail: true,
      expiresAt: true,
      acceptedAt: true,
      revokedAt: true,
      createdAt: true,
      acceptedWorkerProfile: { select: { user: { select: { name: true } } } },
    },
  });
  return invitations.map((invitation) => ({
    ...invitation,
    status: invitation.acceptedAt
      ? "ACCEPTED" as const
      : invitation.revokedAt
        ? "REVOKED" as const
        : invitation.expiresAt <= now
          ? "EXPIRED" as const
          : "PENDING" as const,
  }));
};

export const revokePartnerWorkerInvitation = async (partnerProfileId: string, invitationId: string) => {
  const revoked = await prisma.partnerWorkerInvitation.updateMany({
    where: {
      id: invitationId,
      partnerProfileId,
      acceptedAt: null,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    data: { revokedAt: new Date() },
  });
  if (revoked.count !== 1) throw new Error("Pending invitation not found");
  return { invitationId, status: "REVOKED" as const };
};

const getUsableInvitation = async (token: string) => {
  const invitation = await prisma.partnerWorkerInvitation.findUnique({
    where: { tokenHash: sha256(token) },
    select: {
      id: true,
      invitedPhone: true,
      invitedEmail: true,
      expiresAt: true,
      acceptedAt: true,
      revokedAt: true,
      partnerProfile: {
        select: { status: true, businessName: true, user: { select: { name: true } } },
      },
    },
  });
  if (
    !invitation || invitation.expiresAt <= new Date() || invitation.acceptedAt ||
    invitation.revokedAt || invitation.partnerProfile.status !== "APPROVED"
  ) throw new Error("This invitation is invalid, expired, or already used.");
  return invitation;
};

export const previewPartnerWorkerInvitation = async (token: string) => {
  const invitation = await getUsableInvitation(token);
  return {
    phone: invitation.invitedPhone,
    email: invitation.invitedEmail,
    partnerName: invitation.partnerProfile.businessName ?? invitation.partnerProfile.user.name,
  };
};

export const acceptPartnerWorkerInvitation = async (input: {
  token: string;
  name: string;
  password: string;
}) => {
  const tokenHash = sha256(input.token);
  const invitation = await getUsableInvitation(input.token);
  const hashedPassword = await bcrypt.hash(input.password, 10);
  const user = await prisma.$transaction(async (tx) => {
    const claim = await tx.partnerWorkerInvitation.updateMany({
      where: {
        id: invitation.id,
        tokenHash,
        acceptedAt: null,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        partnerProfile: { status: "APPROVED" },
      },
      data: { acceptedAt: new Date() },
    });
    if (claim.count !== 1) throw new Error("This invitation is invalid, expired, or already used.");

    const existingUser = invitation.invitedEmail
      ? await findExistingUserForInvite(tx, invitation.invitedPhone, invitation.invitedEmail)
      : (await tx.user.findMany({
          where: { phone: { contains: phoneDigits(invitation.invitedPhone).slice(-4) } },
          select: { id: true, phone: true, email: true },
        })).find((user) => samePhoneNumber(user.phone, invitation.invitedPhone)) ?? null;
    if (existingUser) throw new Error("A NearPassway account already uses this phone number or email");

    return tx.user.create({
      data: {
        name: input.name.trim(),
        phone: invitation.invitedPhone,
        email: invitation.invitedEmail,
        password: hashedPassword,
        role: "WORKER",
      },
    });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  const { password: _password, ...safeUser } = user;
  return { token: generateToken(user), user: safeUser };
};
