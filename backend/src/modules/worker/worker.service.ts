import prisma from "../../config/prisma";
import { Prisma } from "@prisma/client";
import { releaseWorkerAvailabilityIfIdle } from "../matching/assignment.service";
import { workerMatchesRequirementLocation } from "../../utils/workerLocation";
import { updateWorkerRequirementProgress } from "../requirement/lifecycle.service";

// ── Helper: build Prisma-safe update data ─────────────────────────────────────

function mapProfileData(data: any, includeLegacyLocation = true) {
  return {
    ...(data.profilePhotoUrl        !== undefined && { profilePhotoUrl:        data.profilePhotoUrl }),
    ...(data.gender                 !== undefined && { gender:                 data.gender }),
    ...(data.age                    !== undefined && { age:                    data.age }),
    ...(data.professionalRole       !== undefined && { professionalRole:       data.professionalRole }),
    ...(data.experienceMonths       !== undefined && { experienceMonths:       data.experienceMonths }),
    ...(data.alternateContactNumbers !== undefined && { alternateContactNumbers: data.alternateContactNumbers }),
    ...(data.dateOfBirth            !== undefined && { dateOfBirth:            data.dateOfBirth ? new Date(data.dateOfBirth) : null }),
    ...(data.height                 !== undefined && { height:                 data.height }),
    ...(data.weight                 !== undefined && { weight:                 data.weight }),
    ...(data.languagesKnown         !== undefined && { languagesKnown:         data.languagesKnown }),
    ...(data.education              !== undefined && { education:              data.education }),
    ...(data.maritalStatus          !== undefined && { maritalStatus:          data.maritalStatus }),
    ...(data.experience             !== undefined && { experience:             data.experience }),
    ...(data.expectedSalary         !== undefined && { expectedSalary:         data.expectedSalary }),
    ...(data.aboutYourself          !== undefined && { aboutYourself:          data.aboutYourself }),
    ...(data.previousCompanies      !== undefined && { previousCompanies:      data.previousCompanies }),
    ...(data.certifications         !== undefined && { certifications:         data.certifications }),
    ...(data.availableTimings       !== undefined && { availableTimings:       data.availableTimings }),
    ...(data.preferredWorkingRadius !== undefined && { preferredWorkingRadius: data.preferredWorkingRadius }),
    ...(data.canRelocate            !== undefined && { canRelocate:            data.canRelocate }),
    ...(data.fatherName             !== undefined && { fatherName:             data.fatherName }),
    ...(data.motherName             !== undefined && { motherName:             data.motherName }),
    ...(data.emergencyContact       !== undefined && { emergencyContact:       data.emergencyContact }),
    ...(data.emergencyContactNumber !== undefined && { emergencyContactNumber: data.emergencyContactNumber }),
    ...(includeLegacyLocation && data.city !== undefined && { city: data.city.trim() }),
    ...(includeLegacyLocation && data.state !== undefined && { state: data.state?.trim() || null }),
    ...(includeLegacyLocation && data.latitude !== undefined && { latitude: data.latitude }),
    ...(includeLegacyLocation && data.longitude !== undefined && { longitude: data.longitude }),
    ...(data.aadhaarNumber          !== undefined && { aadhaarNumber:          data.aadhaarNumber }),
        ...(data.employmentTypes        !== undefined && { employmentTypes:        data.employmentTypes }),
    ...(data.workMode               !== undefined && { workMode:               data.workMode }),
    ...(data.workGeography          !== undefined && { workGeography:          data.workGeography }),
    ...(data.preferredCountries     !== undefined && { preferredCountries:     data.preferredCountries }),
  };
}

const normalizeLocationPart = (value: string | null | undefined) =>
  value?.trim().toLowerCase() ?? "";

type WorkerLocationInput = {
  city: string;
  state?: string;
  area?: string;
  latitude?: number;
  longitude?: number;
  isPrimary?: boolean;
};

const normalizeWorkerLocationInputs = (
  locations: WorkerLocationInput[],
  makeFirstPrimaryWhenMissing = true,
) => {
  const seen = new Set<string>();
  const hasExplicitClassification = locations.some(
    (location) => location.isPrimary !== undefined,
  );

  const normalizedLocations = locations.map((location) => {
    const city = location.city.trim();
    const state = location.state?.trim() || null;
    if (!city) throw new Error("City is required");

    const key = `${normalizeLocationPart(city)}\u0000${normalizeLocationPart(state)}\u0000${normalizeLocationPart(location.area)}`;
    if (seen.has(key)) throw new Error("This worker location already exists");
    seen.add(key);

    return {
      city,
      state,
      area: location.area?.trim() || null,
      latitude: location.latitude ?? null,
      longitude: location.longitude ?? null,
      isPrimary: location.isPrimary === true,
    };
  });

  if (
    makeFirstPrimaryWhenMissing &&
    !hasExplicitClassification &&
    normalizedLocations.length > 0
  ) {
    normalizedLocations[0].isPrimary = true;
  }

  return normalizedLocations;
};

const addWorkerLocationsToProfile = async (
  tx: Prisma.TransactionClient,
  profile: {
    id: string;
    city: string | null;
    state: string | null;
    latitude: number | null;
    longitude: number | null;
  },
  inputs: WorkerLocationInput[],
) => {
  let existingLocations = await tx.workerLocation.findMany({
    where: { workerProfileId: profile.id },
  });

  if (existingLocations.length === 0 && profile.city?.trim()) {
    const legacyLocation = await tx.workerLocation.create({
      data: {
        workerProfileId: profile.id,
        city: profile.city.trim(),
        state: profile.state,
        latitude: profile.latitude,
        longitude: profile.longitude,
        isPrimary: true,
      },
    });
    existingLocations = [legacyLocation];
  }

  const requestedLocations = normalizeWorkerLocationInputs(
    inputs,
    existingLocations.length === 0,
  );

  for (const requested of requestedLocations) {
    const duplicate = existingLocations.some((location) =>
      normalizeLocationPart(location.city) === normalizeLocationPart(requested.city) &&
      normalizeLocationPart(location.state) === normalizeLocationPart(requested.state) &&
      normalizeLocationPart(location.area) === normalizeLocationPart(requested.area)
    );
    if (duplicate) throw new Error("This worker location already exists");
  }

  const hadExistingLocations = existingLocations.length > 0;

  let representativeLocation: {
    city: string;
    state: string | null;
    latitude: number | null;
    longitude: number | null;
  } | null = null;

  for (const location of requestedLocations) {
    const created = await tx.workerLocation.create({
      data: {
        ...location,
        workerProfileId: profile.id,
      },
    });
    if (location.isPrimary) representativeLocation = created;
    else if (!representativeLocation) representativeLocation = created;
  }

  if (representativeLocation && (!hadExistingLocations || requestedLocations.some((location) => location.isPrimary))) {
    await tx.workerProfile.update({
      where: { id: profile.id },
      data: {
        city: representativeLocation.city,
        state: representativeLocation.state,
        latitude: representativeLocation.latitude,
        longitude: representativeLocation.longitude,
      },
    });
  }
};

const syncLegacyLocationInput = async (
  tx: Prisma.TransactionClient,
  profile: {
    id: string;
    city: string | null;
    state: string | null;
    latitude: number | null;
    longitude: number | null;
  },
  data: {
    city?: string;
    state?: string;
    latitude?: number;
    longitude?: number;
  }
) => {
  if (data.city !== undefined && !data.city.trim()) {
    throw new Error("City is required");
  }
  const locationWasUpdated =
    data.city !== undefined ||
    data.state !== undefined ||
    data.latitude !== undefined ||
    data.longitude !== undefined;
  if (!locationWasUpdated) return;

  let locations = await tx.workerLocation.findMany({
    where: { workerProfileId: profile.id },
  });
  if (locations.length === 0 && profile.city?.trim()) {
    const legacyLocation = await tx.workerLocation.create({
      data: {
        workerProfileId: profile.id,
        city: profile.city.trim(),
        state: profile.state,
        latitude: profile.latitude,
        longitude: profile.longitude,
        isPrimary: true,
      },
    });
    locations = [legacyLocation];
  }
  const primary = locations.find((location) => location.isPrimary) ?? null;
  const city = data.city !== undefined
    ? data.city.trim()
    : primary?.city ?? profile.city ?? "";
  const state = data.state !== undefined
    ? data.state.trim() || null
    : primary?.state ?? profile.state;

  if (!city) {
    // Keep legacy coordinate-only updates working when no city is known.
    await tx.workerProfile.update({
      where: { id: profile.id },
      data: {
        ...(data.state !== undefined && { state }),
        ...(data.latitude !== undefined && { latitude: data.latitude }),
        ...(data.longitude !== undefined && { longitude: data.longitude }),
      },
    });
    return;
  }

  const matchingLocation = locations.find((location) =>
    normalizeLocationPart(location.city) === normalizeLocationPart(city) &&
    normalizeLocationPart(location.state) === normalizeLocationPart(state)
  );
  const sameAsLegacy =
    normalizeLocationPart(profile.city) === normalizeLocationPart(city) &&
    normalizeLocationPart(profile.state) === normalizeLocationPart(state);
  const locationData = {
    city,
    state,
    latitude: data.latitude !== undefined
      ? data.latitude
      : matchingLocation?.latitude ?? (sameAsLegacy ? profile.latitude : null),
    longitude: data.longitude !== undefined
      ? data.longitude
      : matchingLocation?.longitude ?? (sameAsLegacy ? profile.longitude : null),
  };

  const representativeLocation = matchingLocation
    ? await tx.workerLocation.update({
        where: { id: matchingLocation.id },
        data: locationData,
      })
    : await tx.workerLocation.create({
        data: {
          ...locationData,
          workerProfileId: profile.id,
          isPrimary: locations.length === 0,
        },
      });

  await tx.workerProfile.update({
    where: { id: profile.id },
    data: {
      city: representativeLocation.city,
      state: representativeLocation.state,
      latitude: representativeLocation.latitude,
      longitude: representativeLocation.longitude,
    },
  });
};

const employmentPreferenceInclude = {
  regularRates: { orderBy: { dutyHours: "asc" as const } },
  gigRates: { orderBy: { serviceType: "asc" as const } },
} as const;

const persistRegularEmploymentRates = async (
  tx: Prisma.TransactionClient,
  preferenceId: string,
  currentRates: Array<{ id: string }>,
  requestedRates: Array<{
    id?: string;
    dutyHours: number;
    monthlySalary: number;
    rateType: "FIXED" | "NEGOTIABLE";
  }>,
) => {
  const currentIds = new Set(currentRates.map((rate) => rate.id));
  const retainedIds: string[] = [];

  for (const rate of requestedRates) {
    const { id, ...data } = rate;
    if (id) {
      if (!currentIds.has(id)) throw new Error("Regular rate does not belong to this preference");
      await tx.regularEmploymentRate.update({ where: { id }, data });
      retainedIds.push(id);
    } else {
      const created = await tx.regularEmploymentRate.create({
        data: { ...data, preferenceId },
        select: { id: true },
      });
      retainedIds.push(created.id);
    }
  }

  await tx.regularEmploymentRate.deleteMany({
    where: { preferenceId, ...(retainedIds.length > 0 && { id: { notIn: retainedIds } }) },
  });
};

const persistGigWorkRates = async (
  tx: Prisma.TransactionClient,
  preferenceId: string,
  currentRates: Array<{ id: string }>,
  requestedRates: Array<{
    id?: string;
    serviceType: string;
    rate: number;
    rateUnit: string;
    durationNote?: string;
  }>,
) => {
  const currentIds = new Set(currentRates.map((rate) => rate.id));
  const retainedIds: string[] = [];

  for (const rate of requestedRates) {
    const { id, ...data } = rate;
    if (id) {
      if (!currentIds.has(id)) throw new Error("Gig rate does not belong to this preference");
      await tx.gigWorkRate.update({ where: { id }, data });
      retainedIds.push(id);
    } else {
      const created = await tx.gigWorkRate.create({
        data: { ...data, preferenceId },
        select: { id: true },
      });
      retainedIds.push(created.id);
    }
  }

  await tx.gigWorkRate.deleteMany({
    where: { preferenceId, ...(retainedIds.length > 0 && { id: { notIn: retainedIds } }) },
  });
};

const preferencePersistenceData = (preference: any, priority: number) => ({
  priority,
  employmentTypes: preference.type === "REGULAR_EMPLOYMENT" ? preference.employmentTypes : [],
  selectedOptions: preference.type === "GIG_WORK" ? preference.selectedOptions : [],
  dutyHourOptions: preference.type === "LIVE_IN"
    ? ["24_HOURS"]
    : preference.type === "REGULAR_EMPLOYMENT"
      ? (preference.dutyHourOptions?.length
        ? preference.dutyHourOptions
        : preference.regularRates.map((rate: { dutyHours: number }) => String(rate.dutyHours)))
      : [],
  shiftPreferences: preference.type === "REGULAR_EMPLOYMENT" ? preference.shiftPreferences : [],
  availabilityOptions: preference.availabilityOptions ?? [],
  foodPreference: preference.type === "LIVE_IN" ? preference.foodPreference : null,
  accommodationProvided: preference.type === "LIVE_IN" ? preference.accommodationProvided : null,
  weeklyOff: preference.type === "LIVE_IN" ? preference.weeklyOff : null,
  nightResponsibility: preference.type === "LIVE_IN" ? preference.nightResponsibility : null,
  outstationWilling: preference.type === "LIVE_IN" ? preference.outstationWilling : null,
  expectedMonthlySalary: preference.type === "LIVE_IN" ? preference.expectedMonthlySalary : null,
  joiningDate: preference.type === "LIVE_IN" && preference.joiningDate
    ? new Date(preference.joiningDate)
    : null,
  ...(preference.details !== undefined && { details: preference.details }),
});

/** Upsert supplied preferences, explicitly remove deselected types, and keep all other rows. */
const persistWorkerEmploymentPreferences = async (
  tx: Prisma.TransactionClient,
  workerProfileId: string,
  requestedPreferences: any[] = [],
  removedTypes: string[] = [],
) => {
  const existingPreferences = await tx.workerEmploymentPreference.findMany({
    where: { workerProfileId },
    include: employmentPreferenceInclude,
  });
  const existingByType = new Map(existingPreferences.map((preference) => [preference.type, preference]));
  const requestedByType = new Map(requestedPreferences.map((preference) => [preference.type, preference]));

  for (const type of removedTypes) {
    const existing = existingByType.get(type as typeof existingPreferences[number]["type"]);
    if (existing) {
      await tx.workerEmploymentPreference.delete({ where: { id: existing.id } });
      existingByType.delete(type as typeof existingPreferences[number]["type"]);
    }
  }

  const mergedPreferences: Array<{
    existing: (typeof existingPreferences)[number] | null;
    requested: any;
    type: (typeof existingPreferences)[number]["type"];
    priority: number;
  }> = [...existingByType.values()].map((existing) => {
    const requested = requestedByType.get(existing.type);
    return {
      existing,
      requested,
      type: existing.type,
      priority: requested?.priority ?? existing.priority,
    };
  });
  for (const requested of requestedPreferences) {
    if (!existingByType.has(requested.type)) {
      mergedPreferences.push({ existing: null, requested, type: requested.type, priority: requested.priority });
    }
  }

  if (requestedPreferences.length === 0 && removedTypes.length > 0) {
    mergedPreferences
      .sort((a, b) => a.priority - b.priority)
      .forEach((preference, index) => { preference.priority = index + 1; });
  }

  const priorities = mergedPreferences.map((preference) => preference.priority);
  if (new Set(priorities).size !== priorities.length ||
    [...priorities].sort((a, b) => a - b).some((priority, index) => priority !== index + 1)) {
    throw new Error("Selected employment preference priorities must be unique and consecutive from 1");
  }

  if (existingByType.size > 0) {
    await tx.workerEmploymentPreference.updateMany({
      where: { workerProfileId },
      data: { priority: { increment: 100 } },
    });
  }

  for (const item of mergedPreferences) {
    const requested = item.requested;
    if (!requested) {
      await tx.workerEmploymentPreference.update({
        where: { id: item.existing!.id },
        data: { priority: item.priority },
      });
      continue;
    }

    const data = preferencePersistenceData(requested, item.priority);
    const saved = item.existing
      ? await tx.workerEmploymentPreference.update({ where: { id: item.existing.id }, data })
      : await tx.workerEmploymentPreference.create({ data: { workerProfileId, type: item.type, ...data } });

    const currentPreference = item.existing;
    if (requested.type === "REGULAR_EMPLOYMENT") {
      await persistRegularEmploymentRates(
        tx,
        saved.id,
        currentPreference?.regularRates ?? [],
        requested.regularRates ?? [],
      );
      if (currentPreference?.gigRates.length) {
        await tx.gigWorkRate.deleteMany({ where: { preferenceId: saved.id } });
      }
    } else if (requested.type === "GIG_WORK") {
      await persistGigWorkRates(
        tx,
        saved.id,
        currentPreference?.gigRates ?? [],
        requested.gigRates ?? [],
      );
      if (currentPreference?.regularRates.length) {
        await tx.regularEmploymentRate.deleteMany({ where: { preferenceId: saved.id } });
      }
    } else {
      if (currentPreference?.regularRates.length) {
        await tx.regularEmploymentRate.deleteMany({ where: { preferenceId: saved.id } });
      }
      if (currentPreference?.gigRates.length) {
        await tx.gigWorkRate.deleteMany({ where: { preferenceId: saved.id } });
      }
    }
  }
};

const workerInclude = {
  user: {
    select: {
      id: true,
      name: true,
      phone: true,
      role: true,
    },
  },

  skills: {
    include: {
      subCategory: {
        include: {
          category: true,
        },
      },
    },
  },

  locations: {
    orderBy: {
      isPrimary: "desc" as const,
    },
  },

  employmentPreferences: {
    orderBy: { priority: "asc" as const },
    include: employmentPreferenceInclude,
  },
  documents: {
    orderBy: { createdAt: "desc" as const },
    select: {
      id: true,
      documentType: true,
      storageKey: true,
      fileName: true,
      mimeType: true,
      fileSize: true,
      createdAt: true,
    },
  },
} as const;

const workerProfileResponse = (profile: any) => {
  if (!profile) return profile;
  return {
    ...profile,
    documents: (profile.documents ?? []).map(({ storageKey, ...document }: any) => ({
      ...document,
      source: typeof storageKey === "string" && storageKey.startsWith("external:") ? "EXTERNAL_LINK" : "PRIVATE_UPLOAD",
      ...(typeof storageKey === "string" && storageKey.startsWith("external:")
        ? { externalUrl: storageKey.slice("external:".length) }
        : {}),
      verificationStatus: "UNVERIFIED",
    })),
  };
};

// ── Profile functions ─────────────────────────────────────────────────────────

export const createWorkerProfile = async (userId: string, data: any) => {
  const existingProfile = await prisma.workerProfile.findUnique({ where: { userId } });
  if (existingProfile) throw new Error("Worker profile already exists");
  if (data.city !== undefined && !data.city.trim()) throw new Error("City is required");
  if (!data.aadhaarNumber) throw new Error("Aadhaar number is required");
  if (!data.skillIds || data.skillIds.length === 0) throw new Error("At least one skill is required");

  const locations = normalizeWorkerLocationInputs(
    data.locations?.length
      ? data.locations
      : data.city?.trim()
        ? [{
            city: data.city,
            state: data.state,
            latitude: data.latitude,
            longitude: data.longitude,
            isPrimary: true,
          }]
        : [],
  );
  const representativeLocation = locations.find((location) => location.isPrimary) ?? locations[0];
  const regularPreference = data.employmentPreferences?.find(
    (preference: any) => preference.type === "REGULAR_EMPLOYMENT",
  );

  const profile = await prisma.$transaction(async (tx) => {
    const invitedUser = await tx.user.findUnique({
      where: { id: userId },
      select: { phone: true, email: true },
    });
    if (!invitedUser) throw new Error("Worker account not found");
    const acceptedInvitation = await tx.partnerWorkerInvitation.findFirst({
      where: {
        acceptedAt: { not: null },
        revokedAt: null,
        acceptedWorkerProfileId: null,
        OR: [
          { invitedPhone: invitedUser.phone },
          ...(invitedUser.email ? [{ invitedEmail: invitedUser.email }] : []),
        ],
        partnerProfile: { status: "APPROVED" },
      },
      select: { id: true, partnerProfileId: true },
      orderBy: { acceptedAt: "desc" },
    });

    const profile = await tx.workerProfile.create({
      data: {
        userId,
        ...(acceptedInvitation ? { partnerId: acceptedInvitation.partnerProfileId } : {}),
        aadhaarNumber: data.aadhaarNumber as string,
        experience: data.experience ?? 0,
        expectedSalary: data.expectedSalary ?? 0,
        employmentTypes: data.employmentTypes ?? regularPreference?.employmentTypes ?? [],
        ...mapProfileData(data),
        ...(representativeLocation && {
          city: representativeLocation.city,
          state: representativeLocation.state,
          latitude: representativeLocation.latitude,
          longitude: representativeLocation.longitude,
        }),
        ...(locations.length > 0 && {
          locations: { create: locations },
        }),
      },
    });

    if (acceptedInvitation) {
      const linkedInvitation = await tx.partnerWorkerInvitation.updateMany({
        where: {
          id: acceptedInvitation.id,
          acceptedWorkerProfileId: null,
          acceptedAt: { not: null },
          revokedAt: null,
        },
        data: { acceptedWorkerProfileId: profile.id },
      });
      if (linkedInvitation.count !== 1) throw new Error("Partner invitation was already linked to another worker profile");
    }

    await tx.workerSkill.createMany({
      data: (data.skillIds as string[]).map((subCategoryId: string) => ({
        workerProfileId: profile.id,
        subCategoryId,
      })),
      skipDuplicates: true,
    });

    if (data.employmentPreferences?.length) {
      await persistWorkerEmploymentPreferences(
        tx,
        profile.id,
        data.employmentPreferences,
      );
    }

    return tx.workerProfile.findUnique({ where: { id: profile.id }, include: workerInclude });
  });
  return workerProfileResponse(profile);
};

export const getWorkerProfile = async (userId: string) => {
  const profile = await prisma.workerProfile.findUnique({ where: { userId }, include: workerInclude });
  if (!profile) throw new Error("Worker profile not found");
  return workerProfileResponse(profile);
};

export const getWorkerLocations = async (
  userId: string
) => {
  const profile = await prisma.workerProfile.findUnique({
    where: {
      userId,
    },
    select: {
      id: true,
    },
  });

  if (!profile) {
    throw new Error("Worker profile not found");
  }

  return prisma.workerLocation.findMany({
    where: {
      workerProfileId: profile.id,
    },
    orderBy: [
      {
        isPrimary: "desc",
      },
      {
        city: "asc",
      },
    ],
  });
};

export const addWorkerLocation = async (
  userId: string,
  data: {
    city: string;
    state?: string;
    area?: string;
    latitude?: number;
    longitude?: number;
    isPrimary?: boolean;
  }
) => {
  const city = data.city.trim();
  const state = data.state?.trim() || null;
  const area = data.area?.trim() || null;
  if (!city) throw new Error("City is required");

  return prisma.$transaction(async (tx) => {
    const profile = await tx.workerProfile.findUnique({
      where: { userId },
      select: {
        id: true,
        city: true,
        state: true,
        latitude: true,
        longitude: true,
      },
    });
    if (!profile) throw new Error("Worker profile not found");

    let existingLocations = await tx.workerLocation.findMany({
      where: { workerProfileId: profile.id },
    });
    const matchesRequestedLocation = (location: { city: string; state: string | null; area?: string | null }) =>
      normalizeLocationPart(location.city) === normalizeLocationPart(city) &&
      normalizeLocationPart(location.state) === normalizeLocationPart(state) &&
      normalizeLocationPart(location.area) === normalizeLocationPart(area);
    const alreadyExists = existingLocations.some(matchesRequestedLocation) ||
      (existingLocations.length === 0 && profile.city !== null && matchesRequestedLocation({
        city: profile.city,
        state: profile.state,
          area: null,
      }));
    if (alreadyExists) throw new Error("This worker location already exists");

    if (existingLocations.length === 0 && profile.city?.trim()) {
      const legacyLocation = await tx.workerLocation.create({
        data: {
          workerProfileId: profile.id,
          city: profile.city.trim(),
          state: profile.state,
          latitude: profile.latitude,
          longitude: profile.longitude,
          isPrimary: true,
        },
      });
      existingLocations = [legacyLocation];
    }

    const hadExistingLocations = existingLocations.length > 0;
    const shouldBePrimary = data.isPrimary ?? !hadExistingLocations;

    const location = await tx.workerLocation.create({
      data: {
        workerProfileId: profile.id,
        city,
        state,
        area,
        latitude: data.latitude,
        longitude: data.longitude,
        isPrimary: shouldBePrimary,
      },
    });

    if (shouldBePrimary || !hadExistingLocations) {
      await tx.workerProfile.update({
        where: { id: profile.id },
        data: {
          city: location.city,
          state: location.state,
          latitude: location.latitude,
          longitude: location.longitude,
        },
      });
    }

    return location;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
};

export const deleteWorkerLocation = async (
  userId: string,
  locationId: string
) => prisma.$transaction(async (tx) => {
  const profile = await tx.workerProfile.findUnique({
    where: { userId },
    select: { id: true, city: true, state: true, latitude: true, longitude: true },
  });
  if (!profile) throw new Error("Worker profile not found");

  const location = await tx.workerLocation.findFirst({
    where: { id: locationId, workerProfileId: profile.id },
  });
  if (!location) throw new Error("Location not found");

  const locations = await tx.workerLocation.findMany({
    where: { workerProfileId: profile.id },
    orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
  });
  if (locations.length <= 1) {
    throw new Error("At least one work location must remain on your profile");
  }

  const wasLegacyRepresentative =
    normalizeLocationPart(profile.city) === normalizeLocationPart(location.city) &&
    normalizeLocationPart(profile.state) === normalizeLocationPart(location.state);
  const replacementRepresentative = locations.find(
    (candidate) => candidate.id !== locationId && candidate.isPrimary,
  ) ?? locations.find((candidate) => candidate.id !== locationId);

  const deleted = await tx.workerLocation.delete({ where: { id: locationId } });

  if (wasLegacyRepresentative && replacementRepresentative) {
    await tx.workerProfile.update({
      where: { id: profile.id },
      data: {
        city: replacementRepresentative.city,
        state: replacementRepresentative.state,
        latitude: replacementRepresentative.latitude,
        longitude: replacementRepresentative.longitude,
      },
    });
  }

  return deleted;
}, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

export const setPrimaryWorkerLocation = async (
  userId: string,
  locationId: string,
  isPrimary = true,
) => {
  return prisma.$transaction(async (tx) => {
    const profile = await tx.workerProfile.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (!profile) throw new Error("Worker profile not found");

    const location = await tx.workerLocation.findFirst({
      where: { id: locationId, workerProfileId: profile.id },
    });
    if (!location) throw new Error("Location not found");

    const updatedLocation = await tx.workerLocation.update({
      where: { id: locationId },
      data: { isPrimary },
    });
    if (isPrimary) {
      await tx.workerProfile.update({
        where: { id: profile.id },
        data: {
          city: updatedLocation.city,
          state: updatedLocation.state,
          latitude: updatedLocation.latitude,
          longitude: updatedLocation.longitude,
        },
      });
    }

    return updatedLocation;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
};

export const updateWorkerProfile = async (userId: string, data: any) => {
  const existing = await prisma.workerProfile.findUnique({ where: { userId } });
  if (!existing) return createWorkerProfile(userId, data);

  await prisma.$transaction(async (tx) => {
    const current = await tx.workerProfile.findUnique({
      where: { userId },
      select: { id: true, city: true, state: true, latitude: true, longitude: true },
    });
    if (!current) throw new Error("Worker profile not found");

    await tx.workerProfile.update({
      where: { userId },
      data: mapProfileData(data, false),
    });

    if (data.locations?.length) {
      await addWorkerLocationsToProfile(tx, current, data.locations);
    }
    await syncLegacyLocationInput(tx, current, data);

    if (data.employmentPreferences !== undefined || data.removedEmploymentPreferenceTypes?.length) {
      await persistWorkerEmploymentPreferences(
        tx,
        current.id,
        data.employmentPreferences ?? [],
        data.removedEmploymentPreferenceTypes ?? [],
      );

      const regularPreference = await tx.workerEmploymentPreference.findFirst({
        where: { workerProfileId: current.id, type: "REGULAR_EMPLOYMENT" },
        select: { employmentTypes: true },
      });
      if (regularPreference || data.removedEmploymentPreferenceTypes?.includes("REGULAR_EMPLOYMENT")) {
        await tx.workerProfile.update({
          where: { id: current.id },
          data: { employmentTypes: regularPreference?.employmentTypes ?? [] },
        });
      }
    }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

  if (data.skillIds && data.skillIds.length > 0) {
    await prisma.workerSkill.deleteMany({ where: { workerProfileId: existing.id } });
    await prisma.workerSkill.createMany({
      data: (data.skillIds as string[]).map((subCategoryId: string) => ({
        workerProfileId: existing.id,
        subCategoryId,
      })),
      skipDuplicates: true,
    });
  }

  return workerProfileResponse(await prisma.workerProfile.findUnique({ where: { userId }, include: workerInclude }));
};

export const updateAvailability = async (userId: string, isAvailable: boolean) => {
  const existing = await prisma.workerProfile.findUnique({ where: { userId } });
  if (!existing) throw new Error("Worker profile not found. Please complete your profile before updating availability.");

  return prisma.$transaction(async (tx) => {
    const locked = await tx.workerProfile.updateMany({
      where: { id: existing.id },
      data: { updatedAt: new Date() },
    });
    if (locked.count !== 1) throw new Error("Worker profile not found");

    if (isAvailable) {
      const [activeBooking, activeRequirementAssignment] = await Promise.all([
        tx.booking.findFirst({
          where: {
            workerId: userId,
            status: { in: ["ACCEPTED", "IN_PROGRESS"] },
          },
          select: { id: true },
        }),
        tx.requirementCandidate.findFirst({
          where: {
            workerProfileId: existing.id,
            status: { in: ["ASSIGNED", "JOINED", "ACTIVE_DUTY"] },
            replacementRequestsCurrent: { none: { status: "RESOLVED" } },
            requirement: { status: { in: ["OPEN", "MATCHING", "CUSTOMER_REVIEW", "FILLED", "IN_PROGRESS"] } },
          },
          select: { id: true },
        }),
      ]);
      if (activeBooking || activeRequirementAssignment) {
        throw new Error("Cannot mark available while an active assignment is in progress");
      }
    }

    return tx.workerProfile.update({
      where: { id: existing.id },
      data: { isAvailable },
    });
  });
};

export const updateLocation = async (userId: string, data: any) => {
  const existing = await prisma.workerProfile.findUnique({ where: { userId } });
  if (!existing) throw new Error("Worker profile not found. Please complete your profile before updating location.");
  return prisma.$transaction(async (tx) => {
    await syncLegacyLocationInput(tx, existing, data);
    return tx.workerProfile.findUnique({ where: { id: existing.id } });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
};

// ── Wallet function ───────────────────────────────────────────────────────────

export const getWorkerWallet = async (userId: string) => {
  const profile = await prisma.workerProfile.findUnique({ where: { userId } });
  if (!profile) throw new Error("Worker profile not found");

  // Return wallet with recent transactions; create empty wallet if none yet
  let wallet = await prisma.workerWallet.findUnique({
    where: { workerProfileId: profile.id },
    include: {
      transactions: { orderBy: { createdAt: "desc" }, take: 20 },
      settlements:  { orderBy: { createdAt: "desc" }, take: 10 },
    },
  });

  if (!wallet) {
    wallet = await prisma.workerWallet.create({
      data: { workerProfileId: profile.id },
      include: {
        transactions: { orderBy: { createdAt: "desc" }, take: 20 },
        settlements:  { orderBy: { createdAt: "desc" }, take: 10 },
      },
    });
  }

  return wallet;
};

// ── Legacy earnings (kept for backward compat) ────────────────────────────────

export const getWorkerEarnings = async (userId: string) => {
  const bookings = await prisma.booking.findMany({
    where: { workerId: userId, status: "COMPLETED" },
  });
  const totalEarnings = bookings.reduce((sum, b) => sum + Number(b.servicePrice || 0), 0);
  return { totalBookings: bookings.length, totalEarnings };
};

const requirementOfferSelect = {
  id: true,
  requirementId: true,
  status: true,
  matchScore: true,
  matchReason: true,
  offeredAt: true,
  notifiedAt: true,
  interestedAt: true,
  availabilityConfirmedAt: true,
  shortlistedAt: true,
  customerAcceptedAt: true,
  finalConfirmedAt: true,
  joinedAt: true,
  startedAt: true,
  completedAt: true,
  acceptedAt: true,
  assignedAt: true,
  rejectedAt: true,
  createdAt: true,
  replacementRequestsReplacement: {
    where: { status: "OFFERED" },
    select: {
      id: true,
      reason: true,
      currentAssignmentCandidate: {
        select: {
          workerProfile: {
            select: { user: { select: { name: true } } },
          },
        },
      },
    },
  },
  replacementRequestsCurrent: {
    where: { status: "RESOLVED" },
    select: { id: true },
  },
  requirement: {
    select: {
      id: true,
      businessModel: true,
      source: true,
      status: true,
      city: true,
      state: true,
      address: true,
      shiftTiming: true,
      salaryBudget: true,
      minExperience: true,
      joiningDate: true,
      requiredWorkerCount: true,
      employmentTypes: true,
      workMode: true,
      workGeography: true,
      category: {
        select: {
          id: true,
          name: true,
        },
      },
      subCategory: {
        select: {
          id: true,
          name: true,
        },
      },
      createdBy: {
        select: {
          partnerProfile: {
            select: {
              businessName: true,
              partnerType: true,
              status: true,
              user: {
                select: {
                  name: true,
                },
              },
            },
          },
          employerProfile: {
            select: { companyName: true },
          },
        },
      },
    },
  },
} as const;

export const getWorkerRequirementOffers = async (
  userId: string
) => {
  const profile = await prisma.workerProfile.findUnique({
    where: { userId },
    select: { id: true },
  });

  if (!profile) throw new Error("Worker profile not found");

  const candidates = await prisma.requirementCandidate.findMany({
    where: {
      workerProfileId: profile.id,
      status: {
        in: [
          "RECOMMENDED", "INTERESTED", "AVAILABILITY_CONFIRMED", "SHORTLISTED",
          "PRIMARY", "BACKUP", "CUSTOMER_ACCEPTED", "OFFERED", "FINAL_CONFIRMED",
          "ASSIGNED", "JOINED", "ACTIVE_DUTY", "COMPLETED", "REJECTED", "EXPIRED",
        ],
      },
    },
    select: requirementOfferSelect,
    orderBy: { updatedAt: "desc" },
  });

  return candidates.map(({
    requirement,
    replacementRequestsReplacement,
    replacementRequestsCurrent,
    ...candidate
  }) => {
    const { createdBy, ...safeRequirement } = requirement;
    const partner =
      requirement.source === "PARTNER_CLIENT"
        ? createdBy.partnerProfile
        : null;
    const companyName = partner
      ? partner.businessName ?? partner.user.name
      : createdBy.employerProfile?.companyName ?? null;

    return {
      ...candidate,
      companyName,
      isReplaced: replacementRequestsCurrent.length > 0,
      replacementRequest: replacementRequestsReplacement[0]
        ? {
            id: replacementRequestsReplacement[0].id,
            reason: replacementRequestsReplacement[0].reason,
            originalWorkerName:
              replacementRequestsReplacement[0].currentAssignmentCandidate.workerProfile.user.name,
          }
        : null,
      requirement: {
        ...safeRequirement,
        partner: partner
          ? {
              displayName: partner.businessName ?? partner.user.name,
              partnerType: partner.partnerType,
              status: partner.status,
            }
          : null,
      },
    };
  });
};

export const getWorkerPartnerAssociation = async (userId: string) => {
  const profile = await prisma.workerProfile.findUnique({
    where: { userId },
    select: {
      partner: {
        select: {
          createdAt: true,
          partnerType: true,
          status: true,
          user: {
            select: {
              name: true,
            },
          },
        },
      },
    },
  });

  if (!profile) throw new Error("Worker profile not found");
  if (!profile.partner) return null;

  return {
    displayName: profile.partner.user.name,
    partnerType: profile.partner.partnerType,
    status: profile.partner.status,
    registeredAt: profile.partner.createdAt,
  };
};

export const acceptWorkerRequirementOffer = async (
  userId: string,
  candidateId: string
) => {
  const profile = await prisma.workerProfile.findUnique({
    where: { userId },
    select: { id: true },
  });

  if (!profile) throw new Error("Worker profile not found");

  const offer = await prisma.requirementCandidate.findFirst({
    where: {
      id: candidateId,
      workerProfileId: profile.id,
      status: "OFFERED",
    },
    select: {
      id: true,
      requirementId: true,
    },
  });

  if (!offer) throw new Error("Requirement offer not found");

  return prisma.$transaction(async (tx) => {
    // Serialize all active assignment transitions for this requirement.
    const lockedRequirement = await tx.requirement.updateMany({
      where: {
        id: offer.requirementId,
        status: { in: ["OPEN", "MATCHING", "FILLED"] },
      },
      data: { updatedAt: new Date() },
    });
    if (lockedRequirement.count !== 1) {
      throw new Error("Requirement is no longer available for assignment");
    }

    const [worker, candidate, replacementRequest] = await Promise.all([
      tx.workerProfile.findUnique({
        where: { id: profile.id },
        include: {
          skills: true,
          locations: true,
        },
      }),
      tx.requirementCandidate.findFirst({
        where: {
          id: candidateId,
          requirementId: offer.requirementId,
          workerProfileId: profile.id,
          status: "OFFERED",
        },
        include: {
          requirement: true,
        },
      }),
      tx.replacementRequest.findFirst({
        where: {
          requirementId: offer.requirementId,
          replacementCandidateId: candidateId,
          status: "OFFERED",
          currentAssignmentCandidate: { status: "ASSIGNED" },
        },
        include: {
          currentAssignmentCandidate: {
            select: {
              id: true,
              workerProfile: { select: { userId: true } },
            },
          },
        },
      }),
    ]);

    if (!worker || !candidate) {
      throw new Error("Requirement offer is no longer available");
    }

    if (
      (!replacementRequest &&
        !["OPEN", "MATCHING"].includes(candidate.requirement.status)) ||
      (replacementRequest &&
        !["OPEN", "MATCHING", "CUSTOMER_REVIEW", "FILLED", "IN_PROGRESS"].includes(candidate.requirement.status))
    ) {
      throw new Error("Requirement offer is no longer available");
    }

    if (!worker.isVerified) throw new Error("Worker is not verified");
    if (worker.isSuspended) throw new Error("Worker is suspended");
    if (!worker.isAvailable) throw new Error("Worker is currently unavailable");

    if (worker.experience < candidate.requirement.minExperience) {
      throw new Error("Worker does not meet the experience requirement");
    }

    const hasRequiredSkill = worker.skills.some(
      (skill) => skill.subCategoryId === candidate.requirement.subCategoryId
    );
    if (!hasRequiredSkill) {
      throw new Error("Worker no longer offers this work type");
    }

    if (!workerMatchesRequirementLocation(worker, candidate.requirement)) {
      throw new Error("Worker no longer works in the required location");
    }

    const [activeBooking, activeRequirementAssignment] = await Promise.all([
      tx.booking.findFirst({
        where: {
          workerId: userId,
          status: { in: ["ACCEPTED", "IN_PROGRESS"] },
        },
        select: { id: true },
      }),
      tx.requirementCandidate.findFirst({
        where: {
          workerProfileId: worker.id,
          status: "ASSIGNED",
          requirementId: { not: candidate.requirementId },
          replacementRequestsCurrent: { none: { status: "RESOLVED" } },
          requirement: {
            status: { in: ["OPEN", "MATCHING", "FILLED"] },
          },
        },
        select: { id: true },
      }),
    ]);

    if (activeBooking || activeRequirementAssignment) {
      throw new Error("Worker already has an active assignment");
    }

    const activeAssignments = await tx.requirementCandidate.findMany({
      where: {
        requirementId: candidate.requirementId,
        status: "ASSIGNED",
        replacementRequestsCurrent: { none: { status: "RESOLVED" } },
      },
      select: { id: true },
    });
    const assignedCount = activeAssignments.filter(
      (assignment) =>
        !replacementRequest ||
        assignment.id !== replacementRequest.currentAssignmentCandidate.id
    ).length;
    if (assignedCount >= candidate.requirement.requiredWorkerCount) {
      throw new Error("Required worker count has already been filled");
    }

    const availabilityClaim = await tx.workerProfile.updateMany({
      where: {
        id: worker.id,
        isVerified: true,
        isSuspended: false,
        isAvailable: true,
      },
      data: { isAvailable: false },
    });

    if (availabilityClaim.count !== 1) {
      throw new Error("Worker is currently unavailable");
    }

    const now = new Date();
    const acceptedCandidate = await tx.requirementCandidate.updateMany({
      where: {
        id: candidate.id,
        workerProfileId: worker.id,
        status: "OFFERED",
      },
      data: {
        status: "ASSIGNED",
        acceptedAt: now,
        assignedAt: now,
      },
    });

    if (acceptedCandidate.count !== 1) {
      throw new Error("Requirement offer is no longer available");
    }

    if (replacementRequest) {
      const resolved = await tx.replacementRequest.updateMany({
        where: {
          id: replacementRequest.id,
          status: "OFFERED",
          replacementCandidateId: candidate.id,
        },
        data: { status: "RESOLVED" },
      });
      if (resolved.count !== 1) {
        throw new Error("Replacement request is no longer available");
      }
      await releaseWorkerAvailabilityIfIdle(
        tx,
        replacementRequest.currentAssignmentCandidate.workerProfile.userId
      );
    } else {
      const newStatus =
        assignedCount + 1 >= candidate.requirement.requiredWorkerCount
          ? "FILLED"
          : "MATCHING";

      await tx.requirement.update({
        where: { id: candidate.requirementId },
        // FILLED means every requested position has accepted, not that the
        // work itself has been completed.
        data: { status: newStatus },
      });

      if (newStatus === "FILLED") {
        await tx.requirementCandidate.updateMany({
          where: {
            requirementId: candidate.requirementId,
            status: "OFFERED",
            replacementRequestsReplacement: { none: { status: "OFFERED" } },
          },
          data: { status: "EXPIRED", expiredAt: now },
        });
      }
    }

    return tx.requirementCandidate.findUnique({
      where: { id: candidate.id },
      select: {
        id: true,
        requirementId: true,
        workerProfileId: true,
        status: true,
        offeredAt: true,
        acceptedAt: true,
        assignedAt: true,
        requirement: {
          select: {
            id: true,
            status: true,
          },
        },
      },
    });
  });
};

export const rejectWorkerRequirementOffer = async (
  userId: string,
  candidateId: string
) => {
  const currentCandidate = await prisma.requirementCandidate.findFirst({
    where: { id: candidateId, workerProfile: { userId } },
    select: { status: true },
  });
  if (currentCandidate && currentCandidate.status !== "OFFERED") {
    return updateWorkerRequirementProgress(userId, candidateId, "REJECTED");
  }
  const profile = await prisma.workerProfile.findUnique({
    where: { userId },
    select: { id: true },
  });

  if (!profile) throw new Error("Worker profile not found");

  return prisma.$transaction(async (tx) => {
    const candidate = await tx.requirementCandidate.findFirst({
      where: {
        id: candidateId,
        workerProfileId: profile.id,
        status: "OFFERED",
      },
      select: { id: true, requirementId: true },
    });
    if (!candidate) {
      throw new Error("Requirement offer not found or already processed");
    }

    const lockedRequirement = await tx.requirement.updateMany({
      where: {
        id: candidate.requirementId,
        status: { in: ["OPEN", "MATCHING", "FILLED"] },
      },
      data: { updatedAt: new Date() },
    });
    if (lockedRequirement.count !== 1) {
      throw new Error("Requirement offer is no longer available");
    }

    const replacementRequest = await tx.replacementRequest.findFirst({
      where: {
        requirementId: candidate.requirementId,
        replacementCandidateId: candidate.id,
        status: "OFFERED",
      },
      select: { id: true },
    });
    const requirement = await tx.requirement.findUnique({
      where: { id: candidate.requirementId },
      select: { status: true },
    });
    if (!requirement) throw new Error("Requirement not found");
    if (!replacementRequest && !["OPEN", "MATCHING"].includes(requirement.status)) {
      throw new Error("Requirement offer is no longer available");
    }

    const rejected = await tx.requirementCandidate.updateMany({
      where: { id: candidate.id, status: "OFFERED" },
      data: { status: "REJECTED", rejectedAt: new Date() },
    });
    if (rejected.count !== 1) {
      throw new Error("Requirement offer not found or already processed");
    }

    if (replacementRequest) {
      const reopened = await tx.replacementRequest.updateMany({
        where: {
          id: replacementRequest.id,
          status: "OFFERED",
          replacementCandidateId: candidate.id,
        },
        data: { status: "OPEN", replacementCandidateId: null },
      });
      if (reopened.count !== 1) {
        throw new Error("Replacement request is no longer available");
      }
    }

    return tx.requirementCandidate.findUnique({
      where: { id: candidate.id },
      select: {
        id: true,
        requirementId: true,
        status: true,
        rejectedAt: true,
      },
    });
  });
};
