import { z } from "zod";

const territoryIds = z.array(z.string().min(1)).min(1, "Assign at least one territory")
  .max(100).refine((ids) => new Set(ids).size === ids.length, "Territories must be unique");

export const createMiniAdminSchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(10).max(20),
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  territoryIds,
});

export const updateMiniAdminTerritoriesSchema = z.object({ territoryIds });

export const createTerritorySchema = z.object({
  name: z.string().trim().min(1, "Territory name is required.").max(120),
  city: z.string().trim().min(1, "City is required.").max(120),
  state: z.string().trim().min(1, "State is required.").max(120),
});

export const updateTerritoryStatusSchema = z.object({
  isActive: z.boolean(),
});

export const validateMiniAdminInvitationSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/, "Invalid or expired invitation"),
});

export const acceptMiniAdminInvitationSchema = validateMiniAdminInvitationSchema.extend({
  password: z.string().min(8).max(72),
});

export const miniAdminWorkerRejectionSchema = z.object({
  reason: z.string().trim().min(1, "A rejection reason is required.").max(1000),
});

export const miniAdminWorkerSuspensionSchema = z.object({
  reason: z.string().trim().min(1, "A suspension reason is required.").max(1000),
});

export const miniAdminPartnerStatusSchema = z.object({
  action: z.enum(["approve", "reject", "suspend", "reactivate"]),
});

export const miniAdminComplaintNotesSchema = z.object({
  adminNotes: z.string().trim().max(2000).optional(),
});

export const miniAdminBookingReassignmentSchema = z.object({
  newWorkerId: z.string().trim().min(1),
});

export const miniAdminRequirementAssignmentSchema = z.object({
  workerProfileId: z.string().trim().min(1),
  replacementRequestId: z.string().trim().min(1).optional(),
});

export const miniAdminReplacementRequestSchema = z.object({
  reason: z.string().trim().min(3, "A replacement reason is required.").max(1000),
});
