
import { createHash, randomBytes } from "crypto";
import bcrypt from "bcrypt";
import { Prisma } from "@prisma/client";
import prisma from "../../config/prisma";
import { MiniAdminError, sendMiniAdminInvitation } from "../mini-admin/mini-admin.service";
import {
  createTerritorySchema,
  createMiniAdminSchema,
  updateMiniAdminTerritoriesSchema,
  updateTerritoryStatusSchema,
} from "../mini-admin/mini-admin.validation";

const adminMiniAdminSelect = {
  id: true,
  name: true,
  phone: true,
  email: true,
  isActive: true,
  createdAt: true,
  miniAdminProfile: {
    select: {
      invitationAcceptedAt: true,
      invitationTokenHash: true,
      territories: {
        orderBy: { territory: { name: "asc" } },
        select: {
          territory: {
            select: {
              id: true,
              name: true,
              city: true,
              state: true,
              isActive: true,
            },
          },
        },
      },
    },
  },
} as const;

const isUniqueConstraintError = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === "P2002";

type LocationRow = {
  city: string | null;
  state: string | null;
};

const normalizeLocation = (value: string) =>
  value.trim().replace(/\s+/g, " ");

const locationKey = (city: string, state: string) =>
  `${city.toLowerCase()}|${state.toLowerCase()}`;

const presentMiniAdmin = (
  user: Prisma.UserGetPayload<{ select: typeof adminMiniAdminSelect }>
) => ({
  id: user.id,
  name: user.name,
  phone: user.phone,
  email: user.email,
  isActive: user.isActive,
  status: user.isActive
    ? "ACTIVE"
    : user.miniAdminProfile?.invitationAcceptedAt ||
        !user.miniAdminProfile?.invitationTokenHash
      ? "DEACTIVATED"
      : "INVITATION_PENDING",
  createdAt: user.createdAt,
  territories: (user.miniAdminProfile?.territories ?? []).map(
    ({ territory }) => territory
  ),
});

/**
 * Collect city/state combinations from existing application records.
 * No new location model or manually entered city list is required.
 */
const discoverLocations = async (): Promise<LocationRow[]> => {
  const [
    workerLocations,
    workerProfiles,
    customerProfiles,
    employerProfiles,
    partnerProfiles,
    requirements,
  ] = await Promise.all([
    prisma.workerLocation.findMany({
      where: { state: { not: null } },
      select: { city: true, state: true },
    }),
    prisma.workerProfile.findMany({
      where: { city: { not: null }, state: { not: null } },
      select: { city: true, state: true },
    }),
    prisma.customerProfile.findMany({
      where: { city: { not: null }, state: { not: null } },
      select: { city: true, state: true },
    }),
    prisma.employerProfile.findMany({
      where: { city: { not: null }, state: { not: null } },
      select: { city: true, state: true },
    }),
    prisma.partnerProfile.findMany({
      where: { city: { not: null }, state: { not: null } },
      select: { city: true, state: true },
    }),
    prisma.requirement.findMany({
      where: { state: { not: null } },
      select: { city: true, state: true },
    }),
  ]);

  return [
    ...workerLocations,
    ...workerProfiles,
    ...customerProfiles,
    ...employerProfiles,
    ...partnerProfiles,
    ...requirements,
  ];
};

/**
 * Sync discovered places into the existing Territory table.
 * Existing territory IDs and MiniAdminTerritory assignments are preserved.
 */
const syncDiscoveredTerritories = async () => {
  const discovered = await discoverLocations();

  const uniqueLocations = new Map<
    string,
    { city: string; state: string }
  >();

  for (const location of discovered) {
    if (!location.city?.trim() || !location.state?.trim()) continue;

    const city = normalizeLocation(location.city);
    const state = normalizeLocation(location.state);

    if (!city || !state) continue;

    uniqueLocations.set(locationKey(city, state), { city, state });
  }

  const existingTerritories = await prisma.territory.findMany({
    select: { id: true, city: true, state: true },
  });

  const existingByLocation = new Map(
    existingTerritories.map((territory) => [
      locationKey(territory.city, territory.state),
      territory,
    ])
  );

  for (const [key, location] of uniqueLocations) {
    const existing = existingByLocation.get(key);

    if (existing) {
      // Every discovered database location remains available for assignment.
      await prisma.territory.update({
        where: { id: existing.id },
        data: { isActive: true },
      });
      continue;
    }

    try {
      const created = await prisma.territory.create({
        data: {
          name: `${location.city}, ${location.state}`,
          city: location.city,
          state: location.state,
          isActive: true,
        },
        select: { id: true, city: true, state: true },
      });

      existingByLocation.set(key, created);
    } catch (error) {
      // Another request may have created the same city/state concurrently.
      if (!isUniqueConstraintError(error)) throw error;
    }
  }
};

const validateTerritories = async (
  tx: Prisma.TransactionClient,
  territoryIds: string[],
  profileId?: string
) => {
  const uniqueIds = [...new Set(territoryIds)];

  const found = await tx.territory.findMany({
    where: {
      id: { in: uniqueIds },
      OR: [
        { isActive: true },
        ...(profileId
          ? [{ miniAdmins: { some: { miniAdminProfileId: profileId } } }]
          : []),
      ],
    },
    select: { id: true },
  });

  if (found.length !== uniqueIds.length) {
    throw new MiniAdminError(
      "One or more selected territories are unavailable.",
      400
    );
  }
};

export const listMiniAdminTerritories = async () => {
  await syncDiscoveredTerritories();

  return prisma.territory.findMany({
    select: {
      id: true,
      name: true,
      city: true,
      state: true,
      isActive: true,
    },
    orderBy: [{ state: "asc" }, { city: "asc" }],
  });
};

// Retained for compatibility with the existing API.
export const createTerritory = async (input: unknown) => {
  const data = createTerritorySchema.parse(input);

  try {
    return await prisma.territory.create({
      data,
      select: {
        id: true,
        name: true,
        city: true,
        state: true,
        isActive: true,
      },
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new MiniAdminError(
        "A territory already exists for this city and state.",
        409
      );
    }
    throw error;
  }
};

// Retained for compatibility with the existing API.
export const setTerritoryActive = async (
  territoryId: string,
  input: unknown
) => {
  const { isActive } = updateTerritoryStatusSchema.parse(input);

  if (!territoryId.trim()) {
    throw new MiniAdminError("Territory not found.", 404);
  }

  const updated = await prisma.territory.updateMany({
    where: { id: territoryId },
    data: { isActive },
  });

  if (updated.count !== 1) {
    throw new MiniAdminError("Territory not found.", 404);
  }

  return prisma.territory.findUniqueOrThrow({
    where: { id: territoryId },
    select: {
      id: true,
      name: true,
      city: true,
      state: true,
      isActive: true,
    },
  });
};

export const listMiniAdmins = async () => {
  const users = await prisma.user.findMany({
    where: { role: "MINI_ADMIN" },
    select: adminMiniAdminSelect,
    orderBy: { createdAt: "desc" },
  });

  return users.map(presentMiniAdmin);
};

export const createMiniAdmin = async (
  actorId: string,
  input: unknown
) => {
  const { name, phone, email, territoryIds } =
    createMiniAdminSchema.parse(input);

  const uniqueTerritoryIds = [...new Set(territoryIds)];

  const rawToken = randomBytes(32).toString("hex");
  const tokenHash = createHash("sha256").update(rawToken).digest("hex");
  const invitationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const initialPassword = await bcrypt.hash(
    randomBytes(32).toString("hex"),
    10
  );

  let user: Prisma.UserGetPayload<{
    select: typeof adminMiniAdminSelect;
  }>;

  try {
    user = await prisma.$transaction(async (tx) => {
      if (!actorId?.trim()) {
        throw new MiniAdminError(
          "A valid Main Admin account is required.",
          401
        );
      }

      const actor = await tx.user.findUnique({
        where: { id: actorId },
        select: { id: true, role: true },
      });

      if (!actor || actor.role !== "ADMIN") {
        throw new MiniAdminError(
          "A valid Main Admin account is required.",
          401
        );
      }

      const duplicate = await tx.user.findFirst({
        where: {
          OR: [
            { phone },
            { email: { equals: email, mode: "insensitive" } },
          ],
        },
        select: { id: true },
      });

      if (duplicate) {
        throw new MiniAdminError(
          "An account with this phone or email already exists.",
          409
        );
      }

      await validateTerritories(tx, uniqueTerritoryIds);

      return tx.user.create({
        data: {
          name,
          phone,
          email,
          password: initialPassword,
          role: "MINI_ADMIN",
          isActive: false,
          miniAdminProfile: {
            create: {
              createdById: actorId,
              invitationTokenHash: tokenHash,
              invitationExpiresAt,
              territories: {
                create: uniqueTerritoryIds.map((territoryId) => ({
                  territoryId,
                })),
              },
            },
          },
        },
        select: adminMiniAdminSelect,
      });
    });
  } catch (error) {
    if (error instanceof MiniAdminError) throw error;

    if (isUniqueConstraintError(error)) {
      throw new MiniAdminError(
        "An account with this phone or email already exists.",
        409
      );
    }

    throw error;
  }

  try {
    await sendMiniAdminInvitation(email, name, rawToken);
  } catch {
    try {
      await prisma.user.deleteMany({
        where: {
          id: user.id,
          role: "MINI_ADMIN",
          isActive: false,
        },
      });
    } catch {
      await prisma.miniAdminProfile.updateMany({
        where: { userId: user.id },
        data: {
          invitationTokenHash: null,
          invitationExpiresAt: null,
        },
      });
    }

    throw new MiniAdminError(
      "The invitation email could not be sent. No account was created; try again.",
      502
    );
  }

  return presentMiniAdmin(user);
};

export const updateMiniAdminTerritories = async (
  userId: string,
  input: unknown
) => {
  const { territoryIds } =
    updateMiniAdminTerritoriesSchema.parse(input);

  const uniqueTerritoryIds = [...new Set(territoryIds)];

  const updated = await prisma.$transaction(async (tx) => {
    const profile = await tx.miniAdminProfile.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (!profile) {
      throw new MiniAdminError("Mini Admin account not found.", 404);
    }

    await validateTerritories(
      tx,
      uniqueTerritoryIds,
      profile.id
    );

    await tx.miniAdminTerritory.deleteMany({
      where: { miniAdminProfileId: profile.id },
    });

    if (uniqueTerritoryIds.length) {
      await tx.miniAdminTerritory.createMany({
        data: uniqueTerritoryIds.map((territoryId) => ({
          miniAdminProfileId: profile.id,
          territoryId,
        })),
      });
    }

    return tx.user.findUnique({
      where: { id: userId },
      select: adminMiniAdminSelect,
    });
  });

  if (!updated) {
    throw new MiniAdminError("Mini Admin account not found.", 404);
  }

  return presentMiniAdmin(updated);
};

export const deactivateMiniAdmin = async (userId: string) => {
  await prisma.$transaction(async (tx) => {
    const profile = await tx.miniAdminProfile.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (!profile) {
      throw new MiniAdminError("Mini Admin account not found.", 404);
    }

    await tx.user.update({
      where: { id: userId },
      data: { isActive: false },
    });

    await tx.miniAdminProfile.update({
      where: { id: profile.id },
      data: {
        invitationTokenHash: null,
        invitationExpiresAt: null,
      },
    });
  });

  return { id: userId, isActive: false };
};
