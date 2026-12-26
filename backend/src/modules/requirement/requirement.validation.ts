import { z } from "zod";

const employmentTypeEnum = z.enum([
  "PERMANENT", "CONTRACT", "FREELANCE", "PROJECT_BASED", "PART_TIME",
  "FULL_TIME", "TEMPORARY", "ON_CALL", "INTERNSHIP",
]);

const businessModelEnum = z.enum([
  "REGULAR_EMPLOYMENT", "GIG_WORK", "BULK_MANPOWER", "LIVE_IN_24_HOURS",
]);

const workModeEnum = z.enum(["ON_SITE", "REMOTE", "HYBRID"]);
const workGeographyEnum = z.enum(["DOMESTIC", "INTERNATIONAL", "BOTH"]);
const assignmentModeEnum = z.enum(["PREFERRED_SINGLE", "SINGLE_WITH_BACKUP", "BULK_WORKFORCE"]);
const shiftTimingEnum = z.enum(["DAY", "NIGHT", "LIVE_IN_24_HOURS"]);
const genderEnum = z.enum(["MALE", "FEMALE", "OTHER"]);
const phoneSchema = z.string().trim().regex(/^(?:[6-9]\d{9}|\+?[1-9]\d{9,14})$/, "Enter a valid phone number");
const textList = z.array(z.string().trim().min(1).max(100)).max(50);
const isCalendarDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);
  return date.toISOString().slice(0, 10) === value;
};

const requirementDetailsSchema = z.object({
  jobRole: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().min(10).max(3000).optional(),
  specialInstructions: z.string().trim().max(2000).optional(),

  // Regular employment
  dutyType: z.enum(["FULL_TIME", "PART_TIME", "DAY", "NIGHT", "ROTATIONAL"]).optional(),
  workingHours: z.enum(["3_4", "4_6", "8_10", "10_12"]).optional(),
  shiftPreferences: z.array(z.enum(["DAY", "NIGHT", "ROTATIONAL", "FLEXIBLE"])).max(4).optional(),
  requiredSkills: textList.optional(),
  qualification: z.string().trim().max(200).optional(),
  foodProvided: z.boolean().optional(),
  accommodationProvided: z.boolean().optional(),
  transportProvided: z.boolean().optional(),
  joiningPreference: z.enum(["IMMEDIATE", "SCHEDULED"]).optional(),
  interviewInstructions: z.string().trim().max(1000).optional(),

  // Gig work
  serviceType: z.enum(["ONE_TIME", "HOURLY", "SESSION", "HALF_DAY", "FULL_DAY", "DAILY", "MULTIPLE_VISITS", "WEEKLY", "MONTHLY_PACKAGE"]).optional(),
  scheduleEndDate: z.string().refine(isCalendarDate, "Enter a valid schedule end date").optional(),
  preferredTimeSlot: z.string().trim().max(100).optional(),
  requiredUnits: z.number().int().min(1).max(10000).optional(),
  paymentBasis: z.enum(["PER_VISIT", "SESSION", "HOUR", "DAY", "WEEK", "MONTH", "PACKAGE"]).optional(),
  equipmentRequirements: z.string().trim().max(1000).optional(),
  materialsRequirements: z.string().trim().max(1000).optional(),
  workerPreference: z.string().trim().max(1000).optional(),

  // Live-in care and home support
  dutyCategory: z.enum(["PATIENT_CARE", "GDA", "NURSE", "ELDER_CARE", "BABY_CARE", "JAPA_MAID", "COOK", "DOMESTIC_HELPER", "CARETAKER", "COUPLE_CARETAKER"]).optional(),
  patientAge: z.number().int().min(0).max(120).optional(),
  patientGender: genderEnum.optional(),
  healthRequirements: z.string().trim().max(2000).optional(),
  careResponsibilities: z.array(z.enum(["PERSONAL_CARE", "FEEDING", "BATHING", "MOBILITY_ASSISTANCE", "MONITORING", "BABY_CARE", "COOKING", "CLEANING"])).max(8).optional(),
  separateRoom: z.boolean().optional(),
  sleepingArrangements: z.string().trim().max(500).optional(),
  foodFacility: z.boolean().optional(),
  bathroomFacility: z.boolean().optional(),
  restPreference: z.string().trim().max(500).optional(),
  weeklyOffPreference: z.string().trim().max(100).optional(),
  reliefArrangements: z.string().trim().max(1000).optional(),
  nightAssistance: z.boolean().optional(),
}).strict();

const requirementFieldsSchema = z.object({
  businessModel: businessModelEnum.default("REGULAR_EMPLOYMENT"),
  categoryId: z.string().trim().min(1, "Category is required"),
  subCategoryId: z.string().trim().min(1, "Work type is required"),
  city: z.string().trim().min(2, "City is required").max(100),
  state: z.string().trim().max(100).optional(),
  area: z.string().trim().max(120).optional(),
  address: z.string().trim().max(500).optional(),
  pinCode: z.string().trim().regex(/^\d{6}$/, "PIN code must have 6 digits").optional(),
  customerWhatsAppNumber: phoneSchema.optional(),
  customerType: z.enum(["INDIVIDUAL", "BUSINESS"]).optional(),
  shiftTiming: shiftTimingEnum.optional(),
  salaryBudget: z.number().min(0).finite().optional(),
  minBudget: z.number().min(0).finite().optional(),
  maxBudget: z.number().min(0).finite().optional(),
  minExperience: z.number().min(0).max(80).finite().default(0),
  preferredWorkerGender: genderEnum.optional(),
  minWorkerAge: z.number().int().min(18).max(100).optional(),
  maxWorkerAge: z.number().int().min(18).max(100).optional(),
  joiningDate: z.string().refine(isCalendarDate, "Enter a valid joining date"),
  requiredWorkerCount: z.number().int().min(1).max(10000).default(1),
  employmentTypes: z.array(employmentTypeEnum).max(9).default([]),
  workMode: workModeEnum.optional(),
  workGeography: workGeographyEnum.optional(),
  preferredCountries: z.array(z.string().trim().min(2).max(100)).max(50).default([]),
  assignmentMode: assignmentModeEnum.default("SINGLE_WITH_BACKUP"),
  backupPoolSize: z.number().int().min(0).max(1000).optional(),
  preferredWorkerProfileId: z.string().trim().min(1).optional(),
  details: requirementDetailsSchema.optional(),
});

const BULK_EMPLOYMENT_TYPES = new Set(["PERMANENT", "CONTRACT", "TEMPORARY"]);

const addModelIssues = (requirement: z.infer<typeof requirementFieldsSchema>, ctx: z.RefinementCtx) => {
  const details = requirement.details;
  if (requirement.minBudget !== undefined && requirement.maxBudget !== undefined && requirement.minBudget > requirement.maxBudget) {
    ctx.addIssue({ code: "custom", path: ["maxBudget"], message: "Maximum budget must be at least the minimum budget" });
  }
  if (requirement.minWorkerAge !== undefined && requirement.maxWorkerAge !== undefined && requirement.minWorkerAge > requirement.maxWorkerAge) {
    ctx.addIssue({ code: "custom", path: ["maxWorkerAge"], message: "Maximum age must be at least the minimum age" });
  }

  if (requirement.businessModel === "BULK_MANPOWER") {
    if (requirement.requiredWorkerCount <= 1) ctx.addIssue({ code: "custom", path: ["requiredWorkerCount"], message: "Bulk Manpower requires at least two workers" });
    if (requirement.assignmentMode !== "BULK_WORKFORCE") ctx.addIssue({ code: "custom", path: ["assignmentMode"], message: "Bulk Manpower must use the bulk workforce assignment pool" });
    if (requirement.employmentTypes.length !== 1 || !BULK_EMPLOYMENT_TYPES.has(requirement.employmentTypes[0])) ctx.addIssue({ code: "custom", path: ["employmentTypes"], message: "Choose one arrangement: Bulk Permanent, Bulk Contract, or Bulk Temporary" });
    if (!requirement.shiftTiming) ctx.addIssue({ code: "custom", path: ["shiftTiming"], message: "Choose the common shift for all workers" });
    if (requirement.preferredWorkerProfileId) ctx.addIssue({ code: "custom", path: ["preferredWorkerProfileId"], message: "Bulk Manpower uses the shared matching pool, not a preferred single worker" });
    return;
  }

  if (requirement.assignmentMode === "BULK_WORKFORCE") {
    ctx.addIssue({ code: "custom", path: ["assignmentMode"], message: "This requirement model cannot use bulk assignment" });
  }
  if (!details?.jobRole) ctx.addIssue({ code: "custom", path: ["details", "jobRole"], message: "Enter the job role" });
  if (!details?.description) ctx.addIssue({ code: "custom", path: ["details", "description"], message: "Describe the requirement" });
  if (requirement.businessModel === "REGULAR_EMPLOYMENT") {
    if (requirement.requiredWorkerCount !== 1) ctx.addIssue({ code: "custom", path: ["requiredWorkerCount"], message: "Regular Employment requirements request one worker" });
    if (requirement.employmentTypes.length === 0) ctx.addIssue({ code: "custom", path: ["employmentTypes"], message: "Select at least one employment type" });
    if (!details?.dutyType) ctx.addIssue({ code: "custom", path: ["details", "dutyType"], message: "Select a duty type" });
    if (!details?.workingHours) ctx.addIssue({ code: "custom", path: ["details", "workingHours"], message: "Select working hours" });
    if (!details?.shiftPreferences?.length) ctx.addIssue({ code: "custom", path: ["details", "shiftPreferences"], message: "Select at least one shift preference" });
  } else if (requirement.businessModel === "GIG_WORK") {
    if (requirement.requiredWorkerCount > 1 && requirement.assignmentMode === "PREFERRED_SINGLE") ctx.addIssue({ code: "custom", path: ["assignmentMode"], message: "Multi-provider gig requirements cannot select one preferred worker" });
    if (!details?.serviceType) ctx.addIssue({ code: "custom", path: ["details", "serviceType"], message: "Select a service type" });
    if (!details?.paymentBasis) ctx.addIssue({ code: "custom", path: ["details", "paymentBasis"], message: "Select a payment basis" });
    if (!details?.scheduleEndDate) ctx.addIssue({ code: "custom", path: ["details", "scheduleEndDate"], message: "Enter the schedule end date" });
    if (details?.scheduleEndDate && details.scheduleEndDate < requirement.joiningDate) ctx.addIssue({ code: "custom", path: ["details", "scheduleEndDate"], message: "Schedule end date must be on or after the start date" });
  } else if (requirement.businessModel === "LIVE_IN_24_HOURS") {
    if (requirement.requiredWorkerCount !== 1) ctx.addIssue({ code: "custom", path: ["requiredWorkerCount"], message: "Live-in 24 Hours requirements request one worker" });
    if (requirement.shiftTiming && requirement.shiftTiming !== "LIVE_IN_24_HOURS") ctx.addIssue({ code: "custom", path: ["shiftTiming"], message: "Live-in 24 Hours requirements must use the 24-hour shift" });
    if (!details?.dutyCategory) ctx.addIssue({ code: "custom", path: ["details", "dutyCategory"], message: "Select a Live-in duty category" });
    if (!details?.careResponsibilities?.length) ctx.addIssue({ code: "custom", path: ["details", "careResponsibilities"], message: "Select the required responsibilities" });
    if (details?.nightAssistance === undefined) ctx.addIssue({ code: "custom", path: ["details", "nightAssistance"], message: "Specify whether night assistance is needed" });
  }
};

export const createRequirementSchema = requirementFieldsSchema.superRefine((requirement, ctx) => {
  addModelIssues(requirement, ctx);
});

export const updateRequirementSchema = requirementFieldsSchema.partial();

export type CreateRequirementInput = z.infer<typeof createRequirementSchema>;
export type UpdateRequirementInput = z.infer<typeof updateRequirementSchema>;
export type RequirementDetailsInput = z.infer<typeof requirementDetailsSchema>;
