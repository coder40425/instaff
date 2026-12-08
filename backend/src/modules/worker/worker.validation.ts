import { z } from "zod";

// ── Shared enums ──────────────────────────────────────────────────────────────

const genderEnum = z.enum(["MALE", "FEMALE", "OTHER"]);

const maritalStatusEnum = z.enum([
  "SINGLE",
  "MARRIED",
  "DIVORCED",
  "WIDOWED",
]);

const educationLevelEnum = z.enum([
  "NO_FORMAL_EDUCATION",
  "PRIMARY",
  "SECONDARY",
  "HIGHER_SECONDARY",
  "DIPLOMA",
  "GRADUATE",
  "POST_GRADUATE",
]);

const employmentTypeEnum = z.enum([
  "PERMANENT",
  "CONTRACT",
  "FREELANCE",
  "PROJECT_BASED",
  "PART_TIME",
  "FULL_TIME",
  "TEMPORARY",
  "ON_CALL",
  "INTERNSHIP",
]);

export const workerEmploymentPreferenceTypeSchema = z.enum([
  "REGULAR_EMPLOYMENT",
  "GIG_WORK",
  "LIVE_IN",
]);

const rateNegotiabilityEnum = z.enum(["FIXED", "NEGOTIABLE"]);
const gigServiceTypeEnum = z.enum([
  "ONE_TIME_WORK",
  "VISIT_HOME_VISIT",
  "SESSION_WORK",
  "HOURLY_WORK",
  "HALF_DAY",
  "FULL_DAY",
  "DAILY_DUTY",
  "WEEKLY_MONTHLY_PACKAGE",
]);
const gigRateUnitEnum = z.enum([
  "PER_JOB",
  "PER_VISIT",
  "PER_SESSION",
  "PER_HOUR",
  "PER_DAY",
  "PER_WEEK",
  "PER_MONTH",
]);
const shiftPreferenceEnum = z.enum(["DAY", "EVENING", "NIGHT", "FLEXIBLE"]);
const foodPreferenceEnum = z.enum(["VEG", "NON_VEG", "BOTH"]);
const weeklyOffEnum = z.enum([
  "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY", "FLEXIBLE",
]);

const regularEmploymentRateSchema = z.object({
  id: z.string().optional(),
  dutyHours: z.number().min(1).max(24),
  monthlySalary: z.number().positive().refine(Number.isFinite, "Monthly salary must be a finite amount"),
  rateType: rateNegotiabilityEnum,
});

const gigWorkRateSchema = z.object({
  id: z.string().optional(),
  serviceType: gigServiceTypeEnum,
  rate: z.number().positive().refine(Number.isFinite, "Rate must be a finite amount"),
  rateUnit: gigRateUnitEnum,
  durationNote: z.string().trim().max(200).optional(),
});

export const workerEmploymentPreferenceSchema = z.object({
  type: workerEmploymentPreferenceTypeSchema,
  priority: z.number().int().min(1).max(3),
  employmentTypes: z.array(employmentTypeEnum).default([]),
  selectedOptions: z.array(gigServiceTypeEnum).default([]),
  dutyHourOptions: z.array(z.string()).default([]),
  shiftPreferences: z.array(shiftPreferenceEnum).default([]),
  regularRates: z.array(regularEmploymentRateSchema).default([]),
  gigRates: z.array(gigWorkRateSchema).default([]),
  foodPreference: foodPreferenceEnum.optional(),
  accommodationProvided: z.boolean().optional(),
  weeklyOff: weeklyOffEnum.optional(),
  nightResponsibility: z.boolean().optional(),
  outstationWilling: z.boolean().optional(),
  expectedMonthlySalary: z.number().positive().refine(Number.isFinite, "Expected monthly salary must be a finite amount").optional(),
  joiningDate: z.string().refine((value) => !Number.isNaN(Date.parse(value))).optional(),
}).superRefine((preference, ctx) => {
  if (preference.type === "REGULAR_EMPLOYMENT") {
    if (preference.employmentTypes.length === 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["employmentTypes"], message: "Select at least one regular employment arrangement" });
    }
    if (preference.regularRates.length === 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["regularRates"], message: "Add at least one monthly rate" });
    }
    const hours = preference.regularRates.map((rate) => rate.dutyHours);
    if (new Set(hours).size !== hours.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["regularRates"], message: "Duty hours must be unique" });
    }
    if (preference.gigRates.length > 0 || preference.selectedOptions.length > 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["type"], message: "Gig options belong to the Gig Work preference" });
    }
  }

  if (preference.type === "GIG_WORK") {
    if (preference.selectedOptions.length === 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["selectedOptions"], message: "Select at least one Gig Work option" });
    }
    const services = preference.gigRates.map((rate) => rate.serviceType);
    if (services.length !== preference.selectedOptions.length ||
      new Set(services).size !== services.length ||
      preference.selectedOptions.some((service) => !services.includes(service))) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["gigRates"], message: "Add exactly one valid rate for each selected Gig Work option" });
    }
    if (preference.regularRates.length > 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["type"], message: "Regular rates belong to the Regular Employment preference" });
    }
  }

  if (preference.type === "LIVE_IN") {
    if (!preference.dutyHourOptions.includes("24_HOURS")) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["dutyHourOptions"], message: "Confirm the dedicated 24-hour Live-in duty" });
    }
    if (!preference.foodPreference) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["foodPreference"], message: "Choose a food preference" });
    }
    if (preference.accommodationProvided === undefined) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["accommodationProvided"], message: "Specify whether accommodation is provided" });
    }
    if (!preference.weeklyOff) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["weeklyOff"], message: "Choose a weekly off preference" });
    }
    if (preference.nightResponsibility === undefined) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["nightResponsibility"], message: "Specify night responsibility" });
    }
    if (preference.outstationWilling === undefined) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["outstationWilling"], message: "Specify outstation duty willingness" });
    }
    if (preference.expectedMonthlySalary === undefined) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["expectedMonthlySalary"], message: "Enter expected monthly Live-in salary" });
    }
    if (preference.regularRates.length > 0 || preference.gigRates.length > 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["type"], message: "Rate rows belong to Regular Employment or Gig Work" });
    }
  }
});

export type WorkerEmploymentPreferenceInput = z.infer<typeof workerEmploymentPreferenceSchema>;

const withValidEmploymentPreferences = <T extends {
  employmentPreferences?: WorkerEmploymentPreferenceInput[];
  removedEmploymentPreferenceTypes?: Array<z.infer<typeof workerEmploymentPreferenceTypeSchema>>;
}>(schema: z.ZodType<T>, requireConsecutivePriorities = true) => schema.superRefine((data, ctx) => {
  const preferences = data.employmentPreferences ?? [];
  const types = preferences.map((preference) => preference.type);
  const priorities = preferences.map((preference) => preference.priority);
  if (new Set(types).size !== types.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["employmentPreferences"], message: "Each employment preference can only be selected once" });
  }
  if (new Set(priorities).size !== priorities.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["employmentPreferences"], message: "Preference priorities must be unique" });
  }
  const sortedPriorities = [...priorities].sort((a, b) => a - b);
  if (requireConsecutivePriorities && sortedPriorities.some((priority, index) => priority !== index + 1)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["employmentPreferences"], message: "Preference priorities must be consecutive starting from 1" });
  }

  const removedTypes = data.removedEmploymentPreferenceTypes ?? [];
  if (new Set(removedTypes).size !== removedTypes.length || removedTypes.some((type) => types.includes(type))) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["removedEmploymentPreferenceTypes"], message: "Removed preferences must be unique and not selected" });
  }
});

const workModeEnum = z.enum([
  "ON_SITE",
  "REMOTE",
]);

const workGeographyEnum = z.enum([
  "DOMESTIC",
  "INTERNATIONAL",
]);

const normalizeLocationPart = (value: string | null | undefined) =>
  value?.trim().toLowerCase() ?? "";

const workerLocationInputSchema = z.object({
  city: z.string().trim().min(2, "City is required"),
  state: z.string().trim().optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  isPrimary: z.boolean().optional(),
});

const withUniqueWorkerLocations = <T extends { locations?: Array<{ city: string; state?: string; isPrimary?: boolean }> }>(
  schema: z.ZodType<T>
) => schema.superRefine((data, ctx) => {
  const locations = data.locations ?? [];
  const seen = new Set<string>();

  locations.forEach((location, index) => {
    const key = `${normalizeLocationPart(location.city)}\u0000${normalizeLocationPart(location.state)}`;
    if (seen.has(key)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["locations", index, "city"],
        message: "This worker location already exists",
      });
    }
    seen.add(key);
  });
});

// ── Base worker profile fields ───────────────────────────────────────────────

const workerProfileFields = {
  // Documents
  aadhaarNumber: z.string().length(12, "Aadhaar must be exactly 12 digits"),
  profilePhotoUrl: z.string().url().optional(),

  // Personal
  gender: genderEnum.optional(),
  dateOfBirth: z.string().optional(),
  height: z.number().positive().optional(),
  weight: z.number().positive().optional(),
  languagesKnown: z.array(z.string()).optional(),
  education: educationLevelEnum.optional(),
  maritalStatus: maritalStatusEnum.optional(),

  // Professional
  skillIds: z
    .array(z.string())
    .min(1, "At least one skill is required"),

  experience: z.number().min(0),

  expectedSalary: z.number().positive(),

  employmentTypes: z.array(employmentTypeEnum).optional(),

  employmentPreferences: z.array(workerEmploymentPreferenceSchema).optional(),

  removedEmploymentPreferenceTypes: z.array(workerEmploymentPreferenceTypeSchema).optional(),

  workMode: workModeEnum.optional(),

  workGeography: workGeographyEnum.optional(),

  preferredCountries: z
    .array(z.string().min(2))
    .optional(),

  aboutYourself: z.string().max(1000).optional(),

  previousCompanies: z.string().optional(),

  certifications: z.string().optional(),

  availableTimings: z.string().optional(),

  preferredWorkingRadius: z
    .number()
    .int()
    .positive()
    .optional(),

  canRelocate: z.boolean().optional(),

  // Family & Emergency
  fatherName: z.string().optional(),

  motherName: z.string().optional(),

  emergencyContact: z.string().optional(),

  emergencyContactNumber: z.string().optional(),

  // Location
  city: z.string().trim().min(2).optional(),

  state: z.string().trim().min(2).optional(),

  locations: z.array(workerLocationInputSchema).optional(),

  latitude: z.number().optional(),

  longitude: z.number().optional(),
};

// ── Full create schema ───────────────────────────────────────────────────────

export const workerProfileSchema = withValidEmploymentPreferences(
  withUniqueWorkerLocations(
    z.object(workerProfileFields),
  ),
)
  .superRefine((data, ctx) => {
    if (!data.employmentPreferences?.length && !data.employmentTypes?.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["employmentPreferences"],
        message: "Select at least one employment preference",
      });
    }

    if (
      data.workGeography === "INTERNATIONAL" &&
      (!data.preferredCountries ||
        data.preferredCountries.length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["preferredCountries"],
        message:
          "Select at least one country for international work",
      });
    }

    if (
      data.workGeography === "DOMESTIC" &&
      data.preferredCountries &&
      data.preferredCountries.length > 0
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["preferredCountries"],
        message:
          "Countries should only be selected for international work",
      });
    }
  });

// ── Partial update schema ────────────────────────────────────────────────────
// IMPORTANT:
// Do NOT call .partial() on workerProfileSchema because it contains
// .superRefine(). Build the partial object from the original fields instead.

export const updateWorkerProfileSchema = withValidEmploymentPreferences(
  withUniqueWorkerLocations(
    z
      .object(workerProfileFields)
      .partial()
      .extend({
        skillIds: z
          .array(z.string())
          .min(1)
          .optional(),
      }),
  ),
  false,
)
  .superRefine((data, ctx) => {
    if (
      data.workGeography === "INTERNATIONAL" &&
      (!data.preferredCountries ||
        data.preferredCountries.length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["preferredCountries"],
        message:
          "Select at least one country for international work",
      });
    }

    if (
      data.workGeography === "DOMESTIC" &&
      data.preferredCountries &&
      data.preferredCountries.length > 0
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["preferredCountries"],
        message:
          "Countries should only be selected for international work",
      });
    }
  });

// ── Availability ──────────────────────────────────────────────────────────────

export const availabilitySchema = z.object({
  isAvailable: z.boolean(),
});

// ── Location ──────────────────────────────────────────────────────────────────

export const locationSchema = workerLocationInputSchema.omit({ isPrimary: true });

export const workerLocationsSchema = withUniqueWorkerLocations(
  z.object({
    locations: z.array(workerLocationInputSchema).min(1, "At least one location is required"),
  }),
);

export const workerLocationIdSchema = z.string().trim().min(1).max(64);

export const workerLocationClassificationSchema = z.object({
  isPrimary: z.boolean().optional(),
});
