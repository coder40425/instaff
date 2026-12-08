import { Prisma } from "@prisma/client";

type WorkerLocationValue = {
  city: string | null;
  state: string | null;
  isPrimary?: boolean;
};

type WorkerWithLocations = WorkerLocationValue & {
  locations?: WorkerLocationValue[];
};

const normalized = (value: string | null | undefined) =>
  value?.trim().toLowerCase() ?? "";

const locationMatches = (
  location: WorkerLocationValue,
  city: string,
  state?: string | null
) =>
  normalized(location.city) === normalized(city) &&
  (!normalized(state) || normalized(location.state) === normalized(state));

export type WorkerLocationMatchType = "PRIMARY" | "SECONDARY" | "LEGACY" | "NONE";

export const workerLocationMatchType = (
  worker: WorkerWithLocations,
  requirement: { city: string; state?: string | null },
): WorkerLocationMatchType => {
  const savedLocations = worker.locations ?? [];
  if (savedLocations.length === 0) {
    return locationMatches(worker, requirement.city, requirement.state)
      ? "LEGACY"
      : "NONE";
  }

  const matchingLocations = savedLocations.filter((location) =>
    locationMatches(location, requirement.city, requirement.state)
  );
  if (matchingLocations.some((location) => location.isPrimary)) return "PRIMARY";
  return matchingLocations.length > 0 ? "SECONDARY" : "NONE";
};

/** Primary location matches sort ahead of every secondary or legacy match. */
export const compareWorkerLocationPriority = (
  a: WorkerLocationMatchType,
  b: WorkerLocationMatchType,
) => Number(b === "PRIMARY") - Number(a === "PRIMARY");

/**
 * Saved locations are authoritative when present. Legacy profile fields are
 * retained as a fallback for profiles that predate WorkerLocation rows.
 */
export const workerMatchesRequirementLocation = (
  worker: WorkerWithLocations,
  requirement: { city: string; state?: string | null }
) => workerLocationMatchType(worker, requirement) !== "NONE";

/** Build a Prisma filter with the same saved-location/legacy-fallback rule. */
export const workerLocationWhere = (
  city: string,
  state?: string | null
): Prisma.WorkerProfileWhereInput => {
  const locationWhere: Prisma.WorkerLocationWhereInput = {
    city: { equals: city.trim(), mode: "insensitive" },
    ...(normalized(state)
      ? { state: { equals: state!.trim(), mode: "insensitive" as const } }
      : {}),
  };

  return {
    OR: [
      { locations: { some: locationWhere } },
      {
        AND: [
          { locations: { none: {} } },
          {
            city: { equals: city.trim(), mode: "insensitive" },
            ...(normalized(state)
              ? { state: { equals: state!.trim(), mode: "insensitive" as const } }
              : {}),
          },
        ],
      },
    ],
  };
};
