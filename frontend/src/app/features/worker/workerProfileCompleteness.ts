
export interface WorkerProfileCompletenessSource {
  aadhaarNumber?: string | null;
  documents?: Array<{
    documentType?: string;
    source?: string;
  }> | null;
  skills?: unknown[] | null;
  experience?: number | null;
  expectedSalary?: number | null;
  employmentTypes?: unknown[] | null;
  employmentPreferences?: Array<{
    type?: string;
    regularRates?: unknown[] | null;
    gigRates?: unknown[] | null;
    expectedMonthlySalary?: number | null;
    details?: { expectedSalary?: number | null } | null;
  }> | null;
  workGeography?: string | null;
  preferredCountries?: string[] | null;
}

export const getMissingWorkerProfileFields = (
  profile?: WorkerProfileCompletenessSource | null
): string[] => {
  if (!profile) {
    return [
      "Aadhaar document",
      "at least one skill",
      "experience",
      "expected salary",
      "at least one employment preference",
    ];
  }

  const missing: string[] = [];

  const hasAadhaarNumber =
    /^\d{12}$/.test(profile.aadhaarNumber?.trim() ?? "");

  const hasAadhaarDocument =
    profile.documents?.some(
      (document) =>
        document.documentType === "AADHAAR" &&
        document.source === "PRIVATE_UPLOAD"
    ) ?? false;

  if (!hasAadhaarNumber && !hasAadhaarDocument) {
    missing.push("Aadhaar document");
  }

  if (!profile.skills?.length) {
    missing.push("at least one skill");
  }

  if (
    profile.experience == null ||
    !Number.isFinite(profile.experience)
  ) {
    missing.push("experience");
  }

  const preferences = profile.employmentPreferences ?? [];

  const hasModelSpecificCompensation = preferences.some(
    (preference) => {
      if (preference.type === "REGULAR_EMPLOYMENT") {
        return (
          !!preference.regularRates?.length &&
          (
            preference.details?.expectedSalary != null ||
            (
              profile.expectedSalary != null &&
              profile.expectedSalary >= 0
            )
          )
        );
      }

      if (preference.type === "GIG_WORK") {
        return !!preference.gigRates?.length;
      }

      if (preference.type === "LIVE_IN") {
        return (
          preference.expectedMonthlySalary != null ||
          preference.details?.expectedSalary != null
        );
      }

      return false;
    }
  );

  const hasLegacyCompensation =
    profile.expectedSalary != null &&
    Number.isFinite(profile.expectedSalary) &&
    profile.expectedSalary > 0;

  if (!hasModelSpecificCompensation && !hasLegacyCompensation) {
    missing.push("expected salary");
  }

  if (
    !profile.employmentTypes?.length &&
    !profile.employmentPreferences?.length
  ) {
    missing.push("at least one employment preference");
  }

  if (
    profile.workGeography === "INTERNATIONAL" &&
    !profile.preferredCountries?.length
  ) {
    missing.push(
      "at least one preferred country for international work"
    );
  }

  return missing;
};

export const isWorkerProfileComplete = (
  profile?: WorkerProfileCompletenessSource | null
) => getMissingWorkerProfileFields(profile).length === 0;
