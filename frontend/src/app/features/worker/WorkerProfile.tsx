import { useEffect, useMemo, useRef, useState } from "react";
import { useForm, Controller } from "react-hook-form";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import WorkerLayout from "../../layouts/WorkerLayout";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../../components/ui/card";

import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";

import { Badge } from "../../components/ui/badge";
import { Checkbox } from "../../components/ui/checkbox";

import { useAuth } from "../../hooks/useAuth";

import {
  profileService,
  categoryService,
  workerService,
  type UpdateWorkerProfilePayload,
  type WorkerEmploymentPreferencePayload,
  type WorkerEmploymentPreferenceType,
  type WorkerDocumentType,
} from "../../services/api";

import type {
  EducationLevel,
  MaritalStatus,
  Category,
} from "../../types";

import {
  ChevronDown,
  MapPin,
  Navigation,
  Plus,
  Trash2,
  Download,
  Upload,
  ExternalLink,
} from "lucide-react";

/* -------------------------------------------------------------------------- */
/* Constants                                                                  */
/* -------------------------------------------------------------------------- */

const LANGUAGE_OPTIONS = [
  "Hindi",
  "English",
  "Bengali",
  "Telugu",
  "Marathi",
  "Tamil",
  "Gujarati",
  "Kannada",
  "Malayalam",
  "Punjabi",
  "Odia",
  "Urdu",
  "Assamese",
].sort((a, b) => a.localeCompare(b));

const EMPLOYMENT_TYPES = [
  { value: "PERMANENT", label: "Permanent" },
  { value: "CONTRACT", label: "Contract" },
  { value: "FREELANCE", label: "Freelance" },
  { value: "PROJECT_BASED", label: "Project Based" },
  { value: "PART_TIME", label: "Part-Time" },
  { value: "FULL_TIME", label: "Full-Time" },
  { value: "TEMPORARY", label: "Temporary" },
  { value: "ON_CALL", label: "On-Call" },
  { value: "INTERNSHIP", label: "Internship" },
];

const EMPLOYMENT_PREFERENCE_CARDS: Array<{
  type: WorkerEmploymentPreferenceType;
  title: string;
  description: string;
}> = [
  {
    type: "REGULAR_EMPLOYMENT",
    title: "Regular Employment",
    description: "Ongoing full-time, part-time, or contract roles.",
  },
  {
    type: "GIG_WORK",
    title: "Gig Work",
    description: "One-time, visit, session, and duration-based services.",
  },
  {
    type: "LIVE_IN",
    title: "Live-in",
    description: "Dedicated 24-hour live-in work arrangements.",
  },
];

const GIG_WORK_OPTIONS = [
  { value: "ONE_TIME", label: "One-Time", defaultUnit: "PER_JOB" },
  { value: "HOURLY", label: "Hourly", defaultUnit: "PER_HOUR" },
  { value: "SESSION", label: "Session", defaultUnit: "PER_SESSION" },
  { value: "HALF_DAY", label: "Half-Day", defaultUnit: "PER_DAY" },
  { value: "FULL_DAY", label: "Full-Day", defaultUnit: "PER_DAY" },
  { value: "DAILY", label: "Daily", defaultUnit: "PER_DAY" },
  { value: "MULTIPLE_VISITS", label: "Multiple Visits", defaultUnit: "PER_VISIT" },
  { value: "WEEKLY", label: "Weekly", defaultUnit: "PER_WEEK" },
  { value: "MONTHLY", label: "Monthly", defaultUnit: "PER_MONTH" },
  // Legacy service types remain selectable for profiles already using them.
  { value: "ONE_TIME_WORK", label: "One-Time Work", defaultUnit: "PER_JOB" },
  { value: "VISIT_HOME_VISIT", label: "Visit / Home Visit", defaultUnit: "PER_VISIT" },
  { value: "SESSION_WORK", label: "Session Work", defaultUnit: "PER_SESSION" },
  { value: "HOURLY_WORK", label: "Hourly Work", defaultUnit: "PER_HOUR" },
  { value: "DAILY_DUTY", label: "Daily Duty", defaultUnit: "PER_DAY" },
  { value: "WEEKLY_MONTHLY_PACKAGE", label: "Weekly / Monthly Package", defaultUnit: "PER_WEEK" },
];

const GIG_RATE_UNITS = [
  { value: "PER_JOB", label: "Per job" },
  { value: "PER_VISIT", label: "Per visit" },
  { value: "PER_SESSION", label: "Per session" },
  { value: "PER_HOUR", label: "Per hour" },
  { value: "PER_DAY", label: "Per day" },
  { value: "PER_WEEK", label: "Per week" },
  { value: "PER_MONTH", label: "Per month" },
];

const SHIFT_PREFERENCES = [
  { value: "DAY", label: "Day" },
  { value: "NIGHT", label: "Night" },
  { value: "ROTATIONAL", label: "Rotational" },
  { value: "FLEXIBLE", label: "Flexible" },
  { value: "EVENING", label: "Evening" },
];

const REGULAR_DUTY_HOUR_OPTIONS = [
  { value: "PART_TIME_3_4", label: "Part-time · 3–4 hours" },
  { value: "PART_TIME_4_6", label: "Part-time · 4–6 hours" },
  { value: "FULL_TIME_8_10", label: "Full-time · 8–10 hours" },
  { value: "FULL_TIME_10_12", label: "Full-time · 10–12 hours" },
];

const GIG_AVAILABILITY_OPTIONS = ["MORNING", "NOON", "EVENING", "LATE_EVENING", "FLEXIBLE"];

const createEmploymentPreferenceDraft = (
  type: WorkerEmploymentPreferenceType,
  priority: number,
): EmploymentPreferenceDraft => ({
  type,
  priority,
  employmentTypes: [],
  selectedOptions: [],
  dutyHourOptions: [],
  shiftPreferences: [],
  availabilityOptions: [],
  regularRates: [],
  gigRates: [],
  liveInDutyConfirmed: false,
  expectedMonthlySalary: "",
  joiningDate: "",
  previousSalary: "",
  minimumExpectedSalary: "",
  expectedSalary: "",
  geography: "DOMESTIC",
  workMode: "ON_SITE",
  durationUnit: "HOURS",
  workFromHome: false,
  monthlyOffDays: 2,
});

const COUNTRY_OPTIONS = [
  "Australia",
  "Canada",
  "Germany",
  "Japan",
  "Singapore",
  "United Arab Emirates",
  "United Kingdom",
  "United States",
  "Other",
];

const DOCUMENT_TYPE_OPTIONS: Array<{
  value: WorkerDocumentType;
  label: string;
}> = [
  { value: "AADHAAR", label: "Aadhaar Card" },
  { value: "PAN", label: "PAN Card" },
  { value: "IDENTITY_DOCUMENT", label: "Other Identity Document" },
  {
    value: "POLICE_VERIFICATION_CERTIFICATE",
    label: "Police Verification Certificate",
  },
  {
    value: "QUALIFICATION_CERTIFICATE",
    label: "Qualification Certificate",
  },
  { value: "RESUME", label: "CV / Resume" },
  { value: "PASSPORT_PHOTO", label: "Passport-size Photograph" },
  { value: "FULL_PHOTO", label: "Full Photograph" },
  { value: "WORK_PHOTO", label: "Work Photograph" },
  { value: "WORK_VIDEO", label: "Work Video" },
  { value: "OTHER", label: "Other" },
];

const NATIVE_SELECT_CLASS =
  "flex h-10 w-full rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900 focus:outline-none focus:ring-2 focus:ring-neutral-400 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:focus:ring-neutral-600";

/* -------------------------------------------------------------------------- */
/* Types                                                                      */
/* -------------------------------------------------------------------------- */

interface WorkerProfileForm {
  profilePhotoUrl?: string;
  heightFeet?: number;
  heightInches?: number;

  age?: number;
  alternateContactNumber1?: string;
  alternateContactNumber2?: string;
  gender?: string;
  height?: number;
  weight?: number;

  languagesKnown?: string[];

  education?: EducationLevel;
  maritalStatus?: MaritalStatus;

  skillIds?: string[];

  experience?: number;
  experienceMonthsPart?: number;
  expectedSalary?: number;

  employmentTypes?: string[];

  workMode?: "ON_SITE" | "REMOTE" | "HYBRID";
  workGeography?: "DOMESTIC" | "INTERNATIONAL" | "BOTH";
  preferredCountries?: string[];

  aboutYourself?: string;
  previousCompanies?: string;
  certifications?: string;
  availableTimings?: string;

  preferredWorkingRadius?: number;
  canRelocate?: boolean;

  fatherName?: string;
  motherName?: string;
  emergencyContact?: string;
  emergencyContactNumber?: string;
}

interface WorkerUploadQueueItem {
  id: string;
  file: File;
  documentType: WorkerDocumentType;
  replaceDocumentId?: string;
  progress: number;
  status: "QUEUED" | "UPLOADING" | "FAILED";
  error?: string;
}

interface RegularRateDraft {
  id?: string;
  dutyHours: string;
  monthlySalary: string;
  rateType: "FIXED" | "NEGOTIABLE";
}

interface GigRateDraft {
  id?: string;
  serviceType: string;
  rate: string;
  rateUnit: string;
  durationNote: string;
}

interface EmploymentPreferenceDraft {
  type: WorkerEmploymentPreferenceType;
  priority: number;
  employmentTypes: string[];
  selectedOptions: string[];
  dutyHourOptions: string[];
  shiftPreferences: string[];
  availabilityOptions: string[];
  regularRates: RegularRateDraft[];
  gigRates: GigRateDraft[];
  liveInDutyConfirmed: boolean;
  foodPreference?: "VEG" | "NON_VEG" | "BOTH";
  accommodationProvided?: boolean;
  weeklyOff?: string;
  nightResponsibility?: boolean;
  outstationWilling?: boolean;
  expectedMonthlySalary: string;
  joiningDate: string;
  previousSalary: string;
  minimumExpectedSalary: string;
  expectedSalary: string;
  geography?: "LOCAL" | "DOMESTIC" | "INTERNATIONAL" | "BOTH";
  workMode?: "ON_SITE" | "REMOTE" | "HYBRID";
  experienceLevel?: "FRESHER" | "EXPERIENCED";
  durationUnit?: "HOURS" | "VISITS" | "SESSIONS" | "DAYS";
  flexibleArrangements?: boolean;
  workFromHome?: boolean;
  monthlyOffDays?: number;
}

interface WorkerLocation {
  id: string;
  city: string;
  state: string | null;
  area?: string | null;
  latitude: number | null;
  longitude: number | null;
  isPrimary?: boolean;
  isLegacy?: boolean;
  isDraft?: boolean;
}

interface LocationForm {
  city: string;
  state: string;
  area: string;
  latitude?: number;
  longitude?: number;
}

interface WorkerLocationDraft {
  city: string;
  state?: string;
  area?: string;
  latitude?: number;
  longitude?: number;
  isPrimary: boolean;
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function getApiErrorMessage(
  error: any,
  fallback: string
): string {
  const rawMessage =
    error?.response?.data?.message ??
    error?.message;

  if (!rawMessage) {
    return fallback;
  }

  if (typeof rawMessage !== "string") {
    return fallback;
  }

  try {
    const parsed = JSON.parse(rawMessage);

    if (Array.isArray(parsed)) {
      const messages = parsed
        .map((item: any) => item?.message)
        .filter(Boolean);

      if (messages.length > 0) {
        return messages.join(", ");
      }
    }
  } catch {
    // Normal string message. Nothing to parse.
  }

  return rawMessage;
}

/* -------------------------------------------------------------------------- */
/* Section                                                                    */
/* -------------------------------------------------------------------------- */

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="pb-4">
        <CardTitle className="text-lg">
          {title}
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-5">
        {children}
      </CardContent>
    </Card>
  );
}

/* -------------------------------------------------------------------------- */
/* Component                                                                  */
/* -------------------------------------------------------------------------- */

export default function WorkerProfile() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [loading, setLoading] = useState(false);
  const [registrationStep, setRegistrationStep] = useState(0);
  const registrationSteps = [
    "Personal & skills",
    "Work preferences",
    "Contacts & locations",
    "Documents",
  ];

  /* ----------------------------- Skill picker ---------------------------- */

  const [openCategoryId, setOpenCategoryId] = useState<string | null>(null);

  /* ----------------------------- Locations ------------------------------- */

  const [showAddLocation, setShowAddLocation] = useState(false);
  const [locationLoading, setLocationLoading] = useState(false);
  const [gettingLocation, setGettingLocation] = useState(false);

  const [locationForm, setLocationForm] = useState<LocationForm>({
    city: "",
    state: "",
    area: "",
    latitude: undefined,
    longitude: undefined,
  });

  const [newProfileLocations, setNewProfileLocations] = useState<WorkerLocationDraft[]>([]);

  const [employmentPreferences, setEmploymentPreferences] = useState<EmploymentPreferenceDraft[]>([]);
  const [activeEmploymentPreference, setActiveEmploymentPreference] =
    useState<WorkerEmploymentPreferenceType>("REGULAR_EMPLOYMENT");
  const documentInputRef = useRef<HTMLInputElement>(null);
  const [documentType, setDocumentType] = useState<WorkerDocumentType>("AADHAAR");
  const [replacementDocumentId, setReplacementDocumentId] = useState<string | undefined>();
  const [uploadQueue, setUploadQueue] = useState<WorkerUploadQueueItem[]>([]);
  const [documentActionId, setDocumentActionId] = useState<string | null>(null);
  const [documentLinkDraft, setDocumentLinkDraft] = useState({
    documentType: "RESUME" as WorkerDocumentType,
    fileName: "",
    url: "",
    replaceDocumentId: undefined as string | undefined,
  });

  /* ------------------------------------------------------------------------ */
  /* Profile form                                                             */
  /* ------------------------------------------------------------------------ */

  const {
    register,
    handleSubmit,
    control,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<WorkerProfileForm>({
    defaultValues: {
      languagesKnown: [],
      skillIds: [],
      employmentTypes: [],
      preferredCountries: [],
      canRelocate: false,
    },
  });

  /* ------------------------------------------------------------------------ */
  /* Profile query                                                            */
  /* ------------------------------------------------------------------------ */

  const {
    data: existingProfile,
    isLoading: profileLoading,
    isError: profileError,
  } = useQuery({
    queryKey: ["worker-profile"],
    queryFn: profileService.getWorkerProfile,
    retry: false,
  });

  /* ------------------------------------------------------------------------ */
  /* Categories                                                               */
  /* ------------------------------------------------------------------------ */

  const { data: categoriesData } = useQuery<Category[]>({
    queryKey: ["categories", "all", "name"],
    queryFn: () => categoryService.getAll("name"),
  });

  const categories = useMemo(() => {
    return [...(categoriesData ?? [])]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((category) => ({
        ...category,
        subCategories: [...(category.subCategories ?? [])].sort((a, b) =>
          a.name.localeCompare(b.name)
        ),
      }));
  }, [categoriesData]);

  /* ------------------------------------------------------------------------ */
  /* Locations query                                                          */
  /* ------------------------------------------------------------------------ */

  const {
    data: locationsData,
    isLoading: locationsLoading,
  } = useQuery<WorkerLocation[]>({
    queryKey: ["worker-locations"],
    queryFn: workerService.getLocations,
    retry: false,
  });

  const locations = locationsData ?? [];
  const displayedLocations: WorkerLocation[] = existingProfile
    ? locations.length > 0
      ? locations
      : existingProfile.city
        ? [{
            id: "legacy-profile-location",
            city: existingProfile.city,
            state: existingProfile.state ?? null,
            area: null,
            latitude: existingProfile.latitude ?? null,
            longitude: existingProfile.longitude ?? null,
            isPrimary: true,
            isLegacy: true,
          }]
        : []
    : newProfileLocations.map((location, index) => ({
        id: `new-profile-location-${index}`,
        city: location.city,
        state: location.state ?? null,
        latitude: location.latitude ?? null,
        longitude: location.longitude ?? null,
        isPrimary: location.isPrimary,
        isDraft: true,
      }));

  /* ------------------------------------------------------------------------ */
  /* Populate profile                                                         */
  /* ------------------------------------------------------------------------ */

  useEffect(() => {
    if (!existingProfile) {
      return;
    }

    const existingSkillIds =
      existingProfile.skills?.map((skill: any) => skill.subCategoryId) ?? [];

    const preferenceDrafts: EmploymentPreferenceDraft[] = (
      existingProfile.employmentPreferences ?? []
    ).map((preference: any, index: number) => ({
      ...createEmploymentPreferenceDraft(preference.type, preference.priority ?? index + 1),
      employmentTypes: preference.employmentTypes ?? [],
      selectedOptions: preference.selectedOptions ?? [],
      dutyHourOptions: preference.dutyHourOptions ?? [],
      shiftPreferences: preference.shiftPreferences ?? [],
      availabilityOptions: preference.availabilityOptions ?? [],
      regularRates: (preference.regularRates ?? []).map((rate: any) => ({
        id: rate.id,
        dutyHours: String(rate.dutyHours),
        monthlySalary: String(rate.monthlySalary),
        rateType: rate.rateType,
      })),
      gigRates: (preference.gigRates ?? []).map((rate: any) => ({
        id: rate.id,
        serviceType: rate.serviceType,
        rate: String(rate.rate),
        rateUnit: rate.rateUnit,
        durationNote: rate.durationNote ?? "",
      })),
      liveInDutyConfirmed: (preference.dutyHourOptions ?? []).includes("24_HOURS"),
      foodPreference: preference.foodPreference ?? undefined,
      accommodationProvided: preference.accommodationProvided ?? undefined,
      weeklyOff: preference.weeklyOff ?? undefined,
      nightResponsibility: preference.nightResponsibility ?? undefined,
      outstationWilling: preference.outstationWilling ?? undefined,
      expectedMonthlySalary:
        preference.expectedMonthlySalary == null
          ? ""
          : String(preference.expectedMonthlySalary),
      joiningDate: preference.joiningDate
        ? new Date(preference.joiningDate).toISOString().slice(0, 10)
        : "",
      previousSalary:
        preference.details?.previousSalary == null
          ? ""
          : String(preference.details.previousSalary),
      minimumExpectedSalary:
        preference.details?.minimumExpectedSalary == null
          ? ""
          : String(preference.details.minimumExpectedSalary),
      expectedSalary:
        preference.details?.expectedSalary == null
          ? preference.expectedMonthlySalary == null
            ? ""
            : String(preference.expectedMonthlySalary)
          : String(preference.details.expectedSalary),
      geography:
        preference.details?.geography ?? existingProfile.workGeography ?? "DOMESTIC",
      workMode:
        preference.details?.workMode ?? existingProfile.workMode ?? "ON_SITE",
      experienceLevel: preference.details?.experienceLevel,
      durationUnit: preference.details?.durationUnit ?? "HOURS",
      flexibleArrangements: preference.details?.flexibleArrangements,
      workFromHome: preference.details?.workFromHome ?? false,
    }));

    setEmploymentPreferences(preferenceDrafts);
    setActiveEmploymentPreference(preferenceDrafts[0]?.type ?? "REGULAR_EMPLOYMENT");

    reset({
      profilePhotoUrl: existingProfile.profilePhotoUrl ?? "",
      age: existingProfile.age ?? undefined,
      alternateContactNumber1: existingProfile.alternateContactNumbers?.[0] ?? "",
      alternateContactNumber2: existingProfile.alternateContactNumbers?.[1] ?? "",
      gender: existingProfile.gender ?? undefined,
      heightFeet:
        existingProfile.height != null
          ? Math.floor(existingProfile.height / 2.54 / 12)
          : undefined,
      heightInches:
        existingProfile.height != null
          ? Math.round((existingProfile.height / 2.54) % 12)
          : undefined,
      weight: existingProfile.weight ?? undefined,
      languagesKnown: existingProfile.languagesKnown ?? [],
      education: existingProfile.education ?? undefined,
      maritalStatus: existingProfile.maritalStatus ?? undefined,
      skillIds: existingSkillIds,
      experience: existingProfile.experience ?? undefined,
      experienceMonthsPart:
        existingProfile.experienceMonths == null
          ? undefined
          : existingProfile.experienceMonths % 12,
      expectedSalary: existingProfile.expectedSalary ?? undefined,
      employmentTypes: existingProfile.employmentTypes ?? [],
      workMode: existingProfile.workMode ?? undefined,
      workGeography: existingProfile.workGeography ?? undefined,
      preferredCountries: existingProfile.preferredCountries ?? [],
      aboutYourself: existingProfile.aboutYourself ?? "",
      previousCompanies: existingProfile.previousCompanies ?? "",
      certifications: existingProfile.certifications ?? "",
      availableTimings: existingProfile.availableTimings ?? "",
      preferredWorkingRadius: existingProfile.preferredWorkingRadius ?? undefined,
      canRelocate: existingProfile.canRelocate ?? false,
      fatherName: existingProfile.fatherName ?? "",
      motherName: existingProfile.motherName ?? "",
      emergencyContact: existingProfile.emergencyContact ?? "",
      emergencyContactNumber: existingProfile.emergencyContactNumber ?? "",
    });
  }, [existingProfile, reset]);

  /* ------------------------------------------------------------------------ */
  /* Watched values                                                           */
  /* ------------------------------------------------------------------------ */

  const selectedLanguages = watch("languagesKnown") ?? [];
  const selectedSkillIds = watch("skillIds") ?? [];
  const selectedCountries = watch("preferredCountries") ?? [];
  const selectedWorkGeography = watch("workGeography");

  /* ------------------------------------------------------------------------ */
  /* Toggle helpers                                                           */
  /* ------------------------------------------------------------------------ */

  const toggleLanguage = (language: string) => {
    const updated = selectedLanguages.includes(language)
      ? selectedLanguages.filter((item) => item !== language)
      : [...selectedLanguages, language];

    setValue("languagesKnown", updated, {
      shouldDirty: true,
      shouldTouch: true,
      shouldValidate: true,
    });
  };

  const toggleSkill = (skillId: string) => {
    const updated = selectedSkillIds.includes(skillId)
      ? selectedSkillIds.filter((id) => id !== skillId)
      : [...selectedSkillIds, skillId];

    setValue("skillIds", updated, {
      shouldDirty: true,
      shouldTouch: true,
      shouldValidate: true,
    });
  };

  const selectedEmploymentPreferenceTypes = employmentPreferences.map(
    (preference) => preference.type
  );
  const activePreference = employmentPreferences.find(
    (preference) => preference.type === activeEmploymentPreference
  );

  const updateEmploymentPreference = (
    type: WorkerEmploymentPreferenceType,
    update: (preference: EmploymentPreferenceDraft) => EmploymentPreferenceDraft
  ) =>
    setEmploymentPreferences((current) =>
      current.map((preference) =>
        preference.type === type ? update(preference) : preference
      )
    );

  const toggleEmploymentPreference = (type: WorkerEmploymentPreferenceType) => {
    if (employmentPreferences.some((preference) => preference.type === type)) {
      const remaining = employmentPreferences
        .filter((preference) => preference.type !== type)
        .map((preference, index) => ({ ...preference, priority: index + 1 }));
      setEmploymentPreferences(remaining);
      if (activeEmploymentPreference === type) {
        setActiveEmploymentPreference(remaining[0]?.type ?? "REGULAR_EMPLOYMENT");
      }
      return;
    }

    setActiveEmploymentPreference(type);
    setEmploymentPreferences([
      ...employmentPreferences,
      createEmploymentPreferenceDraft(type, employmentPreferences.length + 1),
    ]);
  };

  const moveEmploymentPreference = (
    type: WorkerEmploymentPreferenceType,
    offset: -1 | 1
  ) => {
    setEmploymentPreferences((current) => {
      const from = current.findIndex((preference) => preference.type === type);
      const to = from + offset;
      if (from < 0 || to < 0 || to >= current.length) return current;
      const reordered = [...current];
      const [preference] = reordered.splice(from, 1);
      reordered.splice(to, 0, preference);
      return reordered.map((item, index) => ({ ...item, priority: index + 1 }));
    });
  };

  const toggleCountry = (country: string) => {
    const updated = selectedCountries.includes(country)
      ? selectedCountries.filter((item) => item !== country)
      : [...selectedCountries, country];

    setValue("preferredCountries", updated, {
      shouldDirty: true,
      shouldTouch: true,
      shouldValidate: true,
    });
  };

  const togglePreferenceValue = (
    type: WorkerEmploymentPreferenceType,
    field: "employmentTypes" | "selectedOptions" | "shiftPreferences",
    value: string
  ) =>
    updateEmploymentPreference(type, (preference) => ({
      ...preference,
      [field]: preference[field].includes(value)
        ? preference[field].filter((item) => item !== value)
        : [...preference[field], value],
    }));

  const toggleGigWorkOption = (serviceType: string) =>
    updateEmploymentPreference("GIG_WORK", (preference) => {
      const selected = preference.selectedOptions.includes(serviceType);
      const option = GIG_WORK_OPTIONS.find((item) => item.value === serviceType);
      return {
        ...preference,
        selectedOptions: selected
          ? preference.selectedOptions.filter((item) => item !== serviceType)
          : [...preference.selectedOptions, serviceType],
        gigRates: selected
          ? preference.gigRates.filter((rate) => rate.serviceType !== serviceType)
          : [
              ...preference.gigRates,
              {
                serviceType,
                rate: "",
                rateUnit: option?.defaultUnit ?? "PER_JOB",
                durationNote: "",
              },
            ],
      };
    });

  const addRegularRate = () =>
    updateEmploymentPreference("REGULAR_EMPLOYMENT", (preference) => ({
      ...preference,
      regularRates: [
        ...preference.regularRates,
        { dutyHours: "", monthlySalary: "", rateType: "FIXED" },
      ],
    }));

  const updateRegularRate = (index: number, data: Partial<RegularRateDraft>) =>
    updateEmploymentPreference("REGULAR_EMPLOYMENT", (preference) => ({
      ...preference,
      regularRates: preference.regularRates.map((rate, currentIndex) =>
        currentIndex === index ? { ...rate, ...data } : rate
      ),
    }));

  const removeRegularRate = (index: number) =>
    updateEmploymentPreference("REGULAR_EMPLOYMENT", (preference) => ({
      ...preference,
      regularRates: preference.regularRates.filter(
        (_, currentIndex) => currentIndex !== index
      ),
    }));

  const updateGigRate = (serviceType: string, data: Partial<GigRateDraft>) =>
    updateEmploymentPreference("GIG_WORK", (preference) => ({
      ...preference,
      gigRates: preference.gigRates.map((rate) =>
        rate.serviceType === serviceType ? { ...rate, ...data } : rate
      ),
    }));

  const uploadQueuedDocument = async (item: WorkerUploadQueueItem) => {
    setUploadQueue((current) =>
      current.map((queued) =>
        queued.id === item.id
          ? { ...queued, status: "UPLOADING", progress: 0, error: undefined }
          : queued
      )
    );
    try {
      await workerService.uploadDocument(
        item.file,
        item.documentType,
        item.replaceDocumentId,
        (progress) =>
          setUploadQueue((current) =>
            current.map((queued) =>
              queued.id === item.id ? { ...queued, progress } : queued
            )
          )
      );
      setUploadQueue((current) => current.filter((queued) => queued.id !== item.id));
      await queryClient.invalidateQueries({ queryKey: ["worker-profile"] });
      toast.success(`${item.file.name} uploaded securely.`);
      return true;
    } catch (error: any) {
      const message = getApiErrorMessage(
        error,
        "Upload failed. Retry the file when you are ready."
      );
      setUploadQueue((current) =>
        current.map((queued) =>
          queued.id === item.id
            ? { ...queued, status: "FAILED", error: message }
            : queued
        )
      );
      toast.error(message);
      return false;
    }
  };

  const queueDocumentUpload = (
    file: File,
    type: WorkerDocumentType,
    replaceId?: string
  ) => {
    const item: WorkerUploadQueueItem = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      file,
      documentType: type,
      replaceDocumentId: replaceId,
      progress: 0,
      status: "QUEUED",
    };
    setUploadQueue((current) => [...current, item]);
    setReplacementDocumentId(undefined);
    if (existingProfile) void uploadQueuedDocument(item);
  };

  const deleteProfileDocument = async (documentId: string) => {
    setDocumentActionId(documentId);
    try {
      await workerService.deleteDocument(documentId);
      await queryClient.invalidateQueries({ queryKey: ["worker-profile"] });
      toast.success("Document removed.");
    } catch (error: any) {
      toast.error(getApiErrorMessage(error, "Could not remove this document."));
    } finally {
      setDocumentActionId(null);
    }
  };

  const downloadProfileDocument = async (document: {
    id: string;
    fileName: string;
  }) => {
    setDocumentActionId(document.id);
    try {
      const blob = await workerService.downloadDocument(document.id);
      const href = URL.createObjectURL(blob);
      const link = window.document.createElement("a");
      link.href = href;
      link.download = document.fileName;
      link.click();
      URL.revokeObjectURL(href);
    } catch (error: any) {
      toast.error(getApiErrorMessage(error, "Could not download this document."));
    } finally {
      setDocumentActionId(null);
    }
  };

  const saveExternalDocumentLink = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    if (!existingProfile) {
      toast.error("Save your worker profile before adding an external link.");
      return;
    }
    setDocumentActionId("external-link");
    try {
      await workerService.saveDocumentLink(documentLinkDraft);
      setDocumentLinkDraft({
        documentType: "RESUME",
        fileName: "",
        url: "",
        replaceDocumentId: undefined,
      });
      await queryClient.invalidateQueries({ queryKey: ["worker-profile"] });
      toast.success("External link saved. It is shown as unverified.");
    } catch (error: any) {
      toast.error(getApiErrorMessage(error, "Could not save this link."));
    } finally {
      setDocumentActionId(null);
    }
  };

  /* ------------------------------------------------------------------------ */
  /* Profile submit                                                           */
  /* ------------------------------------------------------------------------ */

  const onSubmit = async (data: WorkerProfileForm) => {
    if (!data.skillIds || data.skillIds.length === 0) {
      toast.error("Please select at least one skill.");
      return;
    }

    if (!existingProfile) {
      const age = Number(data.age);
      const contacts = [
        data.alternateContactNumber1?.trim(),
        data.alternateContactNumber2?.trim(),
      ];
      const validContact = (value?: string) =>
        !!value &&
        /^(?:[6-9]\d{9}|\+?[1-9]\d{9,14})$/.test(value.replace(/[\s()-]/g, ""));
      if (!Number.isInteger(age) || age < 18 || age > 70) {
        toast.error("Enter an age from 18 to 70.");
        return;
      }
      if (
        !data.education &&
        employmentPreferences.some((preference) => preference.type !== "GIG_WORK")
      ) {
        toast.error("Choose a qualification for Regular Employment or Live-in work.");
        return;
      }
      if (
        !data.workMode ||
        (employmentPreferences.some((preference) => preference.type !== "GIG_WORK") &&
          !data.workGeography)
      ) {
        toast.error("Choose the required work mode and geography for your selected model.");
        return;
      }
      if (
        !Number.isInteger(data.experienceMonthsPart ?? 0) ||
        (data.experienceMonthsPart ?? 0) < 0 ||
        (data.experienceMonthsPart ?? 0) > 11
      ) {
        toast.error("Additional experience months must be between 0 and 11.");
        return;
      }
      const suppliedContacts = contacts.filter(Boolean);
      if (
        suppliedContacts.some((number) => !validContact(number)) ||
        new Set(suppliedContacts).size !== suppliedContacts.length
      ) {
        toast.error("Enter valid, different alternate contact numbers.");
        return;
      }
    }

    const hadSavedPreferences = Boolean(
      existingProfile?.employmentPreferences?.length
    );
    if (
      employmentPreferences.length === 0 &&
      (!existingProfile || hadSavedPreferences)
    ) {
      toast.error("Select at least one employment preference.");
      return;
    }

    const totalExperienceMonths =
      (Number.isFinite(data.experience) ? Number(data.experience) : 0) * 12 +
      (Number.isFinite(data.experienceMonthsPart)
        ? Number(data.experienceMonthsPart)
        : 0);
    if (
      employmentPreferences.some(
        (preference) => preference.experienceLevel === "EXPERIENCED"
      ) &&
      totalExperienceMonths === 0
    ) {
      toast.error(
        "Add your years and months of experience, or choose Fresher for that model."
      );
      return;
    }

    for (const preference of employmentPreferences) {
      if (preference.type === "REGULAR_EMPLOYMENT") {
        const rates = preference.regularRates.map((rate) => ({
          dutyHours: Number(rate.dutyHours),
          monthlySalary: Number(rate.monthlySalary),
        }));
        if (
          (preference.employmentTypes.length === 0 && !preference.workFromHome) ||
          rates.length === 0 ||
          rates.some(
            (rate) =>
              !Number.isFinite(rate.dutyHours) ||
              rate.dutyHours < 1 ||
              rate.dutyHours > 24 ||
              !Number.isFinite(rate.monthlySalary) ||
              rate.monthlySalary < 0
          ) ||
          (!existingProfile &&
            (!preference.experienceLevel ||
              ![
                preference.previousSalary,
                preference.minimumExpectedSalary,
                preference.expectedSalary,
              ].every(
                (value) =>
                  value.trim() !== "" &&
                  Number.isFinite(Number(value)) &&
                  Number(value) >= 0
              ))) ||
          new Set(rates.map((rate) => rate.dutyHours)).size !== rates.length
        ) {
          toast.error(
            "Complete Regular Employment arrangements and unique, valid duty-hour rates."
          );
          return;
        }
      }
      if (preference.type === "GIG_WORK") {
        if (
          preference.selectedOptions.length === 0 ||
          preference.gigRates.length !== preference.selectedOptions.length ||
          preference.gigRates.some(
            (rate) =>
              !Number.isFinite(Number(rate.rate)) ||
              Number(rate.rate) < 0 ||
              !rate.rateUnit
          ) ||
          (!existingProfile &&
            (preference.availabilityOptions.length === 0 ||
              !preference.experienceLevel)) ||
          !preference.durationUnit
        ) {
          toast.error(
            "Complete Gig Work service, availability, experience, location and rate details."
          );
          return;
        }
      }
      if (
        preference.type === "LIVE_IN" &&
        (!preference.liveInDutyConfirmed ||
          !preference.foodPreference ||
          preference.nightResponsibility === undefined ||
          preference.outstationWilling === undefined ||
          !Number.isInteger(preference.monthlyOffDays) ||
          preference.monthlyOffDays! < 1 ||
          preference.monthlyOffDays! > 4 ||
          (!existingProfile &&
            (!preference.experienceLevel ||
              ![
                preference.previousSalary,
                preference.minimumExpectedSalary,
                preference.expectedSalary,
              ].every(
                (value) =>
                  value.trim() !== "" &&
                  Number.isFinite(Number(value)) &&
                  Number(value) >= 0
              ))))
      ) {
        toast.error(
          "Complete the 24-hour Live-in experience, salary and monthly off details."
        );
        return;
      }
    }

    if (
      data.workGeography === "INTERNATIONAL" &&
      (!data.preferredCountries || data.preferredCountries.length === 0)
    ) {
      toast.error("Please select at least one preferred country.");
      return;
    }

    if (!existingProfile && newProfileLocations.length === 0) {
      toast.error("Add at least one work location before saving your profile.");
      return;
    }

    try {
      setLoading(true);

      const hasPreferenceUpdate =
        employmentPreferences.length > 0 || hadSavedPreferences;
      const regularPreference = employmentPreferences.find(
        (preference) => preference.type === "REGULAR_EMPLOYMENT"
      );
      const preferencePayload: WorkerEmploymentPreferencePayload[] =
        employmentPreferences.map((preference) => ({
          type: preference.type,
          priority: preference.priority,
          employmentTypes:
            preference.type === "REGULAR_EMPLOYMENT"
              ? preference.employmentTypes
              : [],
          selectedOptions:
            preference.type === "GIG_WORK" ? preference.selectedOptions : [],
          dutyHourOptions:
            preference.type === "LIVE_IN"
              ? preference.liveInDutyConfirmed
                ? ["24_HOURS"]
                : []
              : preference.type === "REGULAR_EMPLOYMENT"
                ? preference.dutyHourOptions
                : [],
          shiftPreferences:
            preference.type === "REGULAR_EMPLOYMENT"
              ? preference.shiftPreferences
              : [],
          availabilityOptions:
            preference.type === "GIG_WORK"
              ? preference.availabilityOptions
              : [],
          regularRates:
            preference.type === "REGULAR_EMPLOYMENT"
              ? preference.regularRates.map((rate) => ({
                  id: rate.id,
                  dutyHours: Number(rate.dutyHours),
                  monthlySalary: Number(rate.monthlySalary),
                  rateType: rate.rateType,
                }))
              : [],
          gigRates:
            preference.type === "GIG_WORK"
              ? preference.gigRates.map((rate) => ({
                  id: rate.id,
                  serviceType: rate.serviceType,
                  rate: Number(rate.rate),
                  rateUnit: rate.rateUnit,
                  durationNote: rate.durationNote || undefined,
                }))
              : [],
          ...(preference.type === "LIVE_IN" && {
            foodPreference: preference.foodPreference,
            nightResponsibility: preference.nightResponsibility,
            outstationWilling: preference.outstationWilling,
            expectedMonthlySalary: Number(preference.expectedSalary),
          }),
          details: {
            previousSalary:
              preference.previousSalary.trim() === ""
                ? undefined
                : Number(preference.previousSalary),
            minimumExpectedSalary:
              preference.minimumExpectedSalary.trim() === ""
                ? undefined
                : Number(preference.minimumExpectedSalary),
            expectedSalary:
              preference.expectedSalary.trim() === ""
                ? undefined
                : Number(preference.expectedSalary),
            geography:
              preference.type === "GIG_WORK"
                ? preference.geography
                : data.workGeography,
            workMode: data.workMode,
            experienceLevel: preference.experienceLevel,
            durationUnit:
              preference.type === "GIG_WORK"
                ? preference.durationUnit
                : undefined,
            monthlyOffDays:
              preference.type === "LIVE_IN"
                ? preference.monthlyOffDays ?? 2
                : undefined,
            workFromHome:
              preference.type === "REGULAR_EMPLOYMENT"
                ? preference.workFromHome
                : undefined,
          },
        }));

      const removedPreferenceTypes = (existingProfile?.employmentPreferences ?? [])
        .map((preference: any) => preference.type as WorkerEmploymentPreferenceType)
        .filter(
          (type: WorkerEmploymentPreferenceType) =>
            !selectedEmploymentPreferenceTypes.includes(type)
        );

      const payload: UpdateWorkerProfilePayload = {
        ...data,
        age:
          data.age === undefined || Number.isNaN(data.age)
            ? undefined
            : Number(data.age),
        alternateContactNumbers: [
          data.alternateContactNumber1,
          data.alternateContactNumber2,
        ]
          .map((number) => number?.replace(/[\s()-]/g, "").trim())
          .filter((number): number is string => Boolean(number)),
        experienceMonths:
          (Number.isFinite(data.experience) ? Number(data.experience) : 0) * 12 +
          (Number.isFinite(data.experienceMonthsPart)
            ? Number(data.experienceMonthsPart)
            : 0),
        experience: Number.isFinite(data.experience) ? Number(data.experience) : 0,
        expectedSalary: Number(
          employmentPreferences.find(
            (preference) => preference.type === "REGULAR_EMPLOYMENT"
          )?.expectedSalary ||
            employmentPreferences.find(
              (preference) => preference.type === "LIVE_IN"
            )?.expectedSalary ||
            (Number.isFinite(data.expectedSalary) ? data.expectedSalary : 0)
        ),
        ...(!existingProfile && { locations: newProfileLocations }),
        ...(hasPreferenceUpdate && {
          employmentPreferences: preferencePayload,
          removedEmploymentPreferenceTypes: removedPreferenceTypes,
        }),
        height:
          Number.isFinite(data.heightFeet) || Number.isFinite(data.heightInches)
            ? Math.round(
                ((Number.isFinite(data.heightFeet) ? data.heightFeet! : 0) * 12 +
                  (Number.isFinite(data.heightInches) ? data.heightInches! : 0)) *
                  2.54
              )
            : undefined,
        weight:
          data.weight !== undefined && !Number.isNaN(data.weight)
            ? Number(data.weight)
            : undefined,
        preferredWorkingRadius:
          data.preferredWorkingRadius !== undefined &&
          !Number.isNaN(data.preferredWorkingRadius)
            ? Number(data.preferredWorkingRadius)
            : undefined,
        profilePhotoUrl: data.profilePhotoUrl || undefined,
        aboutYourself: data.aboutYourself || undefined,
        previousCompanies: data.previousCompanies || undefined,
        certifications: data.certifications || undefined,
        availableTimings: data.availableTimings || undefined,
        fatherName: data.fatherName || undefined,
        motherName: data.motherName || undefined,
        emergencyContact: data.emergencyContact || undefined,
        emergencyContactNumber: data.emergencyContactNumber || undefined,
        employmentTypes:
          regularPreference?.employmentTypes ??
          (hasPreferenceUpdate ? [] : data.employmentTypes),
        workMode: data.workMode || undefined,
        workGeography: data.workGeography || undefined,
        preferredCountries:
          data.workGeography === "DOMESTIC"
            ? []
            : data.preferredCountries ?? [],
      };

      await profileService.updateWorker(payload);

      let failedUploads = false;
      for (const item of uploadQueue) {
        if (!(await uploadQueuedDocument(item))) failedUploads = true;
      }

      await queryClient.invalidateQueries({ queryKey: ["worker-profile"] });
      await queryClient.invalidateQueries({ queryKey: ["worker-locations"] });

      toast.success(
        failedUploads
          ? "Profile saved. One or more document uploads need a retry."
          : "Profile updated successfully!"
      );
    } catch (error: any) {
      console.error("Profile update error:", error);
      toast.error(getApiErrorMessage(error, "Failed to update profile."));
    } finally {
      setLoading(false);
    }
  };

  /* ------------------------------------------------------------------------ */
  /* Location helpers                                                         */
  /* ------------------------------------------------------------------------ */

  const getCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported by your browser.");
      return;
    }

    setGettingLocation(true);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocationForm((previous) => ({
          ...previous,
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        }));
        toast.success("Current coordinates retrieved.");
        setGettingLocation(false);
      },
      (error) => {
        console.error("Geolocation error:", error);
        toast.error(
          "Unable to get your current location. Please allow location access."
        );
        setGettingLocation(false);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      }
    );
  };

  const addLocation = async () => {
    if (locationForm.city.trim().length < 2) {
      toast.error("Enter a city name with at least 2 characters.");
      return;
    }

    if (
      (locationForm.latitude === undefined) !==
      (locationForm.longitude === undefined)
    ) {
      toast.error(
        "Please provide both latitude and longitude, or leave both blank."
      );
      return;
    }

    if (
      (locationForm.latitude !== undefined &&
        !Number.isFinite(locationForm.latitude)) ||
      (locationForm.longitude !== undefined &&
        !Number.isFinite(locationForm.longitude))
    ) {
      toast.error("Please provide valid latitude and longitude.");
      return;
    }

    const normalizedPart = (value?: string | null) =>
      value?.trim().toLowerCase() ?? "";
    const duplicate = displayedLocations.some(
      (location) =>
        normalizedPart(location.city) === normalizedPart(locationForm.city) &&
        normalizedPart(location.state) === normalizedPart(locationForm.state)
    );
    if (duplicate) {
      toast.error("This worker location already exists.");
      return;
    }

    if (!existingProfile) {
      setNewProfileLocations((current) => [
        ...current,
        {
          city: locationForm.city.trim(),
          state: locationForm.state.trim() || undefined,
          area: locationForm.area.trim() || undefined,
          latitude: locationForm.latitude,
          longitude: locationForm.longitude,
          isPrimary: current.length === 0,
        },
      ]);
      toast.success("Work location added to your profile.");
      setLocationForm({
        city: "",
        state: "",
        area: "",
        latitude: undefined,
        longitude: undefined,
      });
      setShowAddLocation(false);
      return;
    }

    try {
      setLocationLoading(true);
      await workerService.addLocation({
        city: locationForm.city.trim(),
        state: locationForm.state.trim() || undefined,
        area: locationForm.area.trim() || undefined,
        latitude: locationForm.latitude,
        longitude: locationForm.longitude,
      });

      toast.success("Location added successfully.");
      setLocationForm({
        city: "",
        state: "",
        area: "",
        latitude: undefined,
        longitude: undefined,
      });
      setShowAddLocation(false);

      await queryClient.invalidateQueries({ queryKey: ["worker-locations"] });
      await queryClient.invalidateQueries({ queryKey: ["worker-profile"] });
    } catch (error: any) {
      console.error("Add location error:", error);
      toast.error(getApiErrorMessage(error, "Failed to add location."));
    } finally {
      setLocationLoading(false);
    }
  };

  const deleteLocation = async (locationId: string) => {
    if (locationId.startsWith("new-profile-location-")) {
      const index = Number(locationId.replace("new-profile-location-", ""));
      if (newProfileLocations.length <= 1) {
        toast.error(
          "At least one work location is required to create your profile."
        );
        return;
      }
      setNewProfileLocations(
        newProfileLocations.filter((_, currentIndex) => currentIndex !== index)
      );
      return;
    }

    try {
      setLocationLoading(true);
      await workerService.deleteLocation(locationId);
      toast.success("Location removed successfully.");
      await queryClient.invalidateQueries({ queryKey: ["worker-locations"] });
      await queryClient.invalidateQueries({ queryKey: ["worker-profile"] });
    } catch (error: any) {
      console.error("Delete location error:", error);
      toast.error(getApiErrorMessage(error, "Failed to remove location."));
    } finally {
      setLocationLoading(false);
    }
  };

  const setLocationClassification = async (
    locationId: string,
    isPrimary: boolean
  ) => {
    if (locationId.startsWith("new-profile-location-")) {
      const selectedIndex = Number(
        locationId.replace("new-profile-location-", "")
      );
      setNewProfileLocations((current) =>
        current.map((location, index) =>
          index === selectedIndex ? { ...location, isPrimary } : location
        )
      );
      return;
    }

    try {
      setLocationLoading(true);
      await workerService.setPrimaryLocation(locationId, isPrimary);
      toast.success(
        `Location set as ${isPrimary ? "Primary" : "Secondary"}.`
      );
      await queryClient.invalidateQueries({ queryKey: ["worker-locations"] });
      await queryClient.invalidateQueries({ queryKey: ["worker-profile"] });
    } catch (error: any) {
      console.error("Set primary location error:", error);
      toast.error(
        getApiErrorMessage(error, "Failed to update location classification.")
      );
    } finally {
      setLocationLoading(false);
    }
  };

  /* ------------------------------------------------------------------------ */
  /* Render                                                                   */
  /* ------------------------------------------------------------------------ */

  return (
    <WorkerLayout>
      <div className="mx-auto max-w-3xl space-y-6 pb-12">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold tracking-tight">My Profile</h1>
          <p className="mt-1 text-neutral-600 dark:text-neutral-400">
            Manage your professional information
          </p>
        </div>

        {/* Account */}
        <Card>
          <CardHeader className="pb-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle>Account Information</CardTitle>
              <Badge
                variant="secondary"
                className="bg-orange-100 text-orange-700 dark:bg-orange-900/20 dark:text-orange-300"
              >
                {existingProfile?.isVerified
                  ? "Verified"
                  : "Verification Pending"}
              </Badge>
            </div>
          </CardHeader>

          <CardContent>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label>Name</Label>
                <Input value={user?.name ?? ""} disabled />
              </div>

              <div className="space-y-2">
                <Label>Phone</Label>
                <Input value={user?.phone ?? ""} disabled />
              </div>

              <div className="space-y-2">
                <Label>Role</Label>
                <Input value={user?.role ?? ""} disabled />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Profile missing */}
        {!existingProfile && !profileLoading && !profileError && (
          <Card className="border-orange-200 bg-orange-50 dark:border-orange-800 dark:bg-orange-950/20">
            <CardContent className="p-5">
              <p className="text-sm font-semibold text-orange-800 dark:text-orange-200">
                Complete your worker profile
              </p>
              <p className="mt-1 text-sm text-orange-700 dark:text-orange-300">
                Add your skills, professional information and at least one
                employment type.
              </p>
            </CardContent>
          </Card>
        )}

        {/* Loading */}
        {profileLoading ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-neutral-500">
              Loading profile…
            </CardContent>
          </Card>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            {/* Stepper */}
            <Card>
              <CardContent className="p-4 sm:p-5">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold">
                      {registrationSteps[registrationStep]}
                    </p>
                    <p className="text-xs text-neutral-500">
                      Step {registrationStep + 1} of {registrationSteps.length}
                    </p>
                  </div>
                  <span className="text-sm font-medium text-neutral-500">
                    {Math.round(
                      ((registrationStep + 1) / registrationSteps.length) * 100
                    )}
                    %
                  </span>
                </div>
                <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                  <div
                    className="h-full rounded-full bg-blue-500 transition-all"
                    style={{
                      width: `${((registrationStep + 1) / registrationSteps.length) * 100}%`,
                    }}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {registrationSteps.map((step, index) => (
                    <button
                      key={step}
                      type="button"
                      onClick={() => setRegistrationStep(index)}
                      aria-current={registrationStep === index ? "step" : undefined}
                      className={`rounded-md border px-2.5 py-2 text-left text-xs transition-colors sm:text-sm ${
                        registrationStep === index
                          ? "border-blue-500 bg-blue-500/10 font-semibold text-blue-600 dark:text-blue-400"
                          : "border-neutral-200 text-neutral-600 hover:border-neutral-400 dark:border-neutral-800 dark:text-neutral-400 dark:hover:border-neutral-600"
                      }`}
                    >
                      {index + 1}. {step}
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* ---------------------------------------------------------------- */}
            {/* Step 0: Skills & Personal Information                            */}
            {/* ---------------------------------------------------------------- */}

            {registrationStep === 0 && (
              <Section title="Skills">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm text-neutral-500 dark:text-neutral-400">
                      Select the categories and work types you offer.
                    </p>
                    <p className="mt-0.5 text-xs text-neutral-400">
                      Categories and work types are shown A–Z.
                    </p>
                  </div>

                  {selectedSkillIds.length > 0 && (
                    <Badge variant="secondary">
                      {selectedSkillIds.length} selected
                    </Badge>
                  )}
                </div>

                {categories.length === 0 ? (
                  <p className="text-sm text-neutral-400">Loading skills…</p>
                ) : (
                  <div className="max-h-[420px] divide-y divide-neutral-200 overflow-y-auto rounded-lg border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
                    {categories.map((category) => {
                      const isOpen = openCategoryId === category.id;
                      const selectedCount = category.subCategories.filter((sub) =>
                        selectedSkillIds.includes(sub.id)
                      ).length;

                      return (
                        <div key={category.id}>
                          <button
                            type="button"
                            onClick={() =>
                              setOpenCategoryId(isOpen ? null : category.id)
                            }
                            className="flex w-full items-center justify-between px-4 py-3 text-left transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-900"
                          >
                            <span className="flex items-center gap-2 font-medium">
                              <ChevronDown
                                className={`h-4 w-4 transition-transform ${
                                  isOpen ? "" : "-rotate-90"
                                }`}
                              />
                              {category.name}
                            </span>

                            {selectedCount > 0 && (
                              <Badge variant="secondary">{selectedCount}</Badge>
                            )}
                          </button>

                          {isOpen && (
                            <div className="flex flex-wrap gap-2 px-4 pb-4 pt-1">
                              {category.subCategories.map((subCategory) => {
                                const selected = selectedSkillIds.includes(
                                  subCategory.id
                                );

                                return (
                                  <button
                                    key={subCategory.id}
                                    type="button"
                                    onClick={() => toggleSkill(subCategory.id)}
                                    className={`rounded-full border px-3 py-1.5 text-sm transition-all ${
                                      selected
                                        ? "border-neutral-900 bg-neutral-900 font-semibold text-white dark:border-white dark:bg-white dark:text-black"
                                        : "border-neutral-300 bg-transparent text-neutral-600 hover:border-neutral-500 dark:border-neutral-700 dark:text-neutral-400 dark:hover:border-neutral-400 dark:hover:text-white"
                                    }`}
                                  >
                                    {selected && "✓ "}
                                    {subCategory.name}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {selectedSkillIds.length > 0 && (
                  <div className="pt-1">
                    <p className="mb-2 text-xs text-neutral-500">
                      Selected skills
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {categories
                        .flatMap((category) =>
                          category.subCategories.map((skill) => ({
                            ...skill,
                            categoryName: category.name,
                          }))
                        )
                        .filter((skill) => selectedSkillIds.includes(skill.id))
                        .sort((a, b) => a.name.localeCompare(b.name))
                        .map((skill) => (
                          <Badge
                            key={skill.id}
                            variant="secondary"
                            className="cursor-pointer"
                            onClick={() => toggleSkill(skill.id)}
                          >
                            {skill.categoryName} · {skill.name} ×
                          </Badge>
                        ))}
                    </div>
                  </div>
                )}
              </Section>
            )}

            {registrationStep === 0 && (
              <Section title="Personal Information">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="age">
                      Age <span className="text-xs text-neutral-500">(18–70)</span>
                    </Label>
                    <Input
                      id="age"
                      type="number"
                      min={18}
                      max={70}
                      step={1}
                      placeholder="Enter your age"
                      {...register("age", {
                        valueAsNumber: true,
                        min: { value: 18, message: "Age must be at least 18" },
                        max: { value: 70, message: "Age cannot be over 70" },
                        validate: (value) =>
                          Number.isInteger(value) || "Age must be a whole number",
                      })}
                    />
                    {errors.age && (
                      <p className="text-xs text-red-500">{errors.age.message}</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label>Gender</Label>
                    <Controller
                      name="gender"
                      control={control}
                      render={({ field }) => (
                        <Select
                          value={field.value ?? ""}
                          onValueChange={field.onChange}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select gender" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="MALE">Male</SelectItem>
                            <SelectItem value="FEMALE">Female</SelectItem>
                            <SelectItem value="OTHER">Other</SelectItem>
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>Height (ft / in)</Label>
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        type="number"
                        min={0}
                        max={8}
                        step={1}
                        placeholder="Feet"
                        aria-label="Height in feet"
                        {...register("heightFeet", { valueAsNumber: true })}
                      />
                      <Input
                        type="number"
                        min={0}
                        max={11}
                        step={1}
                        placeholder="Inches"
                        aria-label="Height in inches"
                        {...register("heightInches", { valueAsNumber: true })}
                      />
                    </div>
                    <p className="text-xs text-neutral-500">
                      Automatically saved in centimetres.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="weight">Weight (kg)</Label>
                    <Input
                      id="weight"
                      type="number"
                      placeholder="e.g. 65"
                      {...register("weight", { valueAsNumber: true })}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>Education</Label>
                    <Controller
                      name="education"
                      control={control}
                      render={({ field }) => (
                        <Select
                          value={field.value ?? ""}
                          onValueChange={field.onChange}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select education" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="NO_FORMAL_EDUCATION">
                              No Formal Education
                            </SelectItem>
                            <SelectItem value="PRIMARY">Primary</SelectItem>
                            <SelectItem value="SECONDARY">Secondary</SelectItem>
                            <SelectItem value="HIGHER_SECONDARY">
                              Higher Secondary
                            </SelectItem>
                            <SelectItem value="DIPLOMA">Diploma</SelectItem>
                            <SelectItem value="GRADUATE">Graduate</SelectItem>
                            <SelectItem value="POST_GRADUATE">
                              Post Graduate
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>Marital Status</Label>
                    <Controller
                      name="maritalStatus"
                      control={control}
                      render={({ field }) => (
                        <Select
                          value={field.value ?? ""}
                          onValueChange={field.onChange}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select status" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="SINGLE">Single</SelectItem>
                            <SelectItem value="MARRIED">Married</SelectItem>
                            <SelectItem value="DIVORCED">Divorced</SelectItem>
                            <SelectItem value="WIDOWED">Widowed</SelectItem>
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Languages Known</Label>
                  <div className="flex flex-wrap gap-2">
                    {LANGUAGE_OPTIONS.map((language) => {
                      const selected = selectedLanguages.includes(language);
                      return (
                        <button
                          key={language}
                          type="button"
                          onClick={() => toggleLanguage(language)}
                          className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${
                            selected
                              ? "border-neutral-900 bg-neutral-900 font-semibold text-white dark:border-white dark:bg-white dark:text-black"
                              : "border-neutral-300 text-neutral-600 hover:border-neutral-500 dark:border-neutral-700 dark:text-neutral-400 dark:hover:border-neutral-400"
                          }`}
                        >
                          {selected && "✓ "}
                          {language}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </Section>
            )}

            {/* ---------------------------------------------------------------- */}
            {/* Step 1: Professional Details & Employment Preferences            */}
            {/* ---------------------------------------------------------------- */}

            {registrationStep === 1 && (
              <Section title="Professional Details">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="experience">
                      Experience (years) <span className="text-red-500">*</span>
                    </Label>
                    <Input
                      id="experience"
                      type="number"
                      min="0"
                      {...register("experience", { valueAsNumber: true })}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="experienceMonthsPart">
                      Additional months (0–11)
                    </Label>
                    <Input
                      id="experienceMonthsPart"
                      type="number"
                      min={0}
                      max={11}
                      step={1}
                      {...register("experienceMonthsPart", {
                        valueAsNumber: true,
                      })}
                    />
                    <p className="text-xs text-neutral-500">
                      Freshers can leave both values at 0.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="expectedSalary">
                      General expected salary (₹/month, optional)
                    </Label>
                    <Input
                      id="expectedSalary"
                      type="number"
                      min="0"
                      {...register("expectedSalary", { valueAsNumber: true })}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>Work Mode</Label>
                    <Controller
                      name="workMode"
                      control={control}
                      render={({ field }) => (
                        <Select
                          value={field.value ?? ""}
                          onValueChange={field.onChange}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Not specified" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="ON_SITE">On-site</SelectItem>
                            <SelectItem value="REMOTE">Remote</SelectItem>
                            <SelectItem value="HYBRID">Hybrid</SelectItem>
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>Work Geography</Label>
                    <Controller
                      name="workGeography"
                      control={control}
                      render={({ field }) => (
                        <Select
                          value={field.value ?? ""}
                          onValueChange={(value) => {
                            field.onChange(value);
                            if (value === "DOMESTIC") {
                              setValue("preferredCountries", []);
                            }
                          }}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Not specified" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="DOMESTIC">Domestic</SelectItem>
                            <SelectItem value="INTERNATIONAL">
                              International
                            </SelectItem>
                            <SelectItem value="BOTH">
                              Domestic & international
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="availableTimings">Available Timings</Label>
                    <Input
                      id="availableTimings"
                      placeholder="e.g. 9am – 6pm, Mon–Sat"
                      {...register("availableTimings")}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="preferredWorkingRadius">
                      Working Radius (km)
                    </Label>
                    <Input
                      id="preferredWorkingRadius"
                      type="number"
                      min="0"
                      placeholder="e.g. 10"
                      {...register("preferredWorkingRadius", {
                        valueAsNumber: true,
                      })}
                    />
                  </div>

                  {selectedWorkGeography === "INTERNATIONAL" && (
                    <div className="space-y-2 sm:col-span-2">
                      <Label>Preferred International Countries</Label>
                      <div className="flex flex-wrap gap-2">
                        {COUNTRY_OPTIONS.map((country) => {
                          const selected = selectedCountries.includes(country);
                          return (
                            <button
                              key={country}
                              type="button"
                              onClick={() => toggleCountry(country)}
                              className={`rounded-full border px-3 py-1.5 text-sm ${
                                selected
                                  ? "border-neutral-900 bg-neutral-900 font-semibold text-white dark:border-white dark:bg-white dark:text-black"
                                  : "border-neutral-300 text-neutral-600 hover:border-neutral-500 dark:border-neutral-700 dark:text-neutral-400"
                              }`}
                            >
                              {selected && "✓ "}
                              {country}
                            </button>
                          );
                        })}
                      </div>
                      {selectedCountries.length === 0 && (
                        <p className="text-xs text-red-500">
                          Select at least one country.
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3 pt-1">
                  <Controller
                    name="canRelocate"
                    control={control}
                    render={({ field }) => (
                      <Checkbox
                        id="canRelocate"
                        checked={!!field.value}
                        onCheckedChange={field.onChange}
                      />
                    )}
                  />
                  <Label htmlFor="canRelocate" className="cursor-pointer">
                    I am willing to relocate
                  </Label>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="aboutYourself">About Yourself</Label>
                  <Textarea
                    id="aboutYourself"
                    rows={4}
                    placeholder="Describe your skills and work style…"
                    {...register("aboutYourself")}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="previousCompanies">
                    Previous Companies / Employers
                  </Label>
                  <Textarea
                    id="previousCompanies"
                    rows={3}
                    placeholder="List previous employers…"
                    {...register("previousCompanies")}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="certifications">Certifications</Label>
                  <Textarea
                    id="certifications"
                    rows={3}
                    placeholder="List certifications…"
                    {...register("certifications")}
                  />
                </div>
              </Section>
            )}

            {registrationStep === 1 && (
              <Section title="Employment Preferences">
                <div className="space-y-1">
                  <p className="text-sm text-neutral-500">
                    Select any one, two, or all three preferences. Priority 1 is
                    your highest preference.
                  </p>
                  <p className="text-xs text-neutral-500">
                    Your choices and priority help match you to suitable work.
                    Fields appear only for selected preferences.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  {EMPLOYMENT_PREFERENCE_CARDS.map((card) => {
                    const preference = employmentPreferences.find(
                      (item) => item.type === card.type
                    );
                    const selected = Boolean(preference);
                    return (
                      <Card
                        key={card.type}
                        className={
                          selected
                            ? "border-neutral-900 dark:border-white"
                            : "border-neutral-200 dark:border-neutral-800"
                        }
                      >
                        <CardContent className="flex h-full flex-col justify-between gap-3 p-4">
                          <button
                            type="button"
                            aria-pressed={selected}
                            onClick={() => toggleEmploymentPreference(card.type)}
                            className="w-full text-left"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="font-semibold">{card.title}</p>
                                <p className="mt-1 text-xs text-neutral-500">
                                  {card.description}
                                </p>
                              </div>
                              <Badge
                                variant={selected ? "default" : "outline"}
                                className="shrink-0"
                              >
                                {selected
                                  ? `Priority ${preference!.priority}`
                                  : "Off"}
                              </Badge>
                            </div>
                          </button>
                          {selected && (
                            <div className="flex flex-wrap items-center gap-1.5 border-t border-neutral-200 pt-3 dark:border-neutral-800">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  setActiveEmploymentPreference(card.type)
                                }
                              >
                                {activeEmploymentPreference === card.type
                                  ? "Editing"
                                  : "Configure"}
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                aria-label={`Raise ${card.title} priority`}
                                disabled={preference!.priority === 1}
                                onClick={() =>
                                  moveEmploymentPreference(card.type, -1)
                                }
                              >
                                ↑
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                aria-label={`Lower ${card.title} priority`}
                                disabled={
                                  preference!.priority ===
                                  employmentPreferences.length
                                }
                                onClick={() =>
                                  moveEmploymentPreference(card.type, 1)
                                }
                              >
                                ↓
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  toggleEmploymentPreference(card.type)
                                }
                              >
                                Remove
                              </Button>
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>

                {employmentPreferences.length === 0 && (
                  <p className="text-sm text-neutral-500">
                    No new preference is selected. Existing legacy profiles can
                    keep their current employment settings.
                  </p>
                )}

                {activePreference && (
                  <div className="space-y-5 rounded-lg border border-neutral-200 p-4 dark:border-neutral-800">
                    <div>
                      <h3 className="font-semibold">
                        {
                          EMPLOYMENT_PREFERENCE_CARDS.find(
                            (card) => card.type === activePreference.type
                          )?.title
                        }
                        {" · Priority "}
                        {activePreference.priority}
                      </h3>
                      <p className="mt-1 text-sm text-neutral-500">
                        Set this model’s experience and compensation
                        preferences. Your name and registered mobile stay linked
                        to your account.
                      </p>
                    </div>

                    <div className="space-y-4">
                      <div className="max-w-xs space-y-2">
                        <Label>Experience level</Label>
                        <select
                          className={NATIVE_SELECT_CLASS}
                          value={activePreference.experienceLevel ?? ""}
                          onChange={(event) => {
                            const value = (event.target.value ||
                              undefined) as EmploymentPreferenceDraft["experienceLevel"];
                            updateEmploymentPreference(
                              activePreference.type,
                              (preference) => ({
                                ...preference,
                                experienceLevel: value,
                              })
                            );
                            if (value === "FRESHER") {
                              setValue("experience", 0, { shouldDirty: true });
                              setValue("experienceMonthsPart", 0, {
                                shouldDirty: true,
                              });
                            }
                          }}
                        >
                          <option value="">Choose experience level</option>
                          <option value="FRESHER">Fresher</option>
                          <option value="EXPERIENCED">Experienced</option>
                        </select>
                      </div>

                      {activePreference.type !== "GIG_WORK" && (
                        <div className="space-y-2">
                          <Label>Salary history and expectation (₹/month)</Label>
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            {(
                              [
                                "previousSalary",
                                "minimumExpectedSalary",
                                "expectedSalary",
                              ] as const
                            ).map((field) => (
                              <div key={field} className="space-y-1.5">
                                <Label className="text-xs text-neutral-500">
                                  {field === "previousSalary"
                                    ? "Previous"
                                    : field === "minimumExpectedSalary"
                                      ? "Minimum expected"
                                      : "Expected"}
                                </Label>
                                <Input
                                  type="number"
                                  min={0}
                                  step="1"
                                  aria-label={`${field} monthly salary`}
                                  value={activePreference[field]}
                                  onChange={(event) =>
                                    updateEmploymentPreference(
                                      activePreference.type,
                                      (preference) => ({
                                        ...preference,
                                        [field]: event.target.value,
                                        ...(preference.type === "LIVE_IN" &&
                                          field === "expectedSalary" && {
                                            expectedMonthlySalary:
                                              event.target.value,
                                          }),
                                      })
                                    )
                                  }
                                />
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {activePreference.type === "REGULAR_EMPLOYMENT" && (
                      <>
                        <div className="space-y-2">
                          <Label>Employment arrangements</Label>
                          <div className="flex flex-wrap gap-2">
                            {EMPLOYMENT_TYPES.map((type) => {
                              const selected =
                                activePreference.employmentTypes.includes(
                                  type.value
                                );
                              return (
                                <button
                                  key={type.value}
                                  type="button"
                                  aria-pressed={selected}
                                  onClick={() =>
                                    togglePreferenceValue(
                                      "REGULAR_EMPLOYMENT",
                                      "employmentTypes",
                                      type.value
                                    )
                                  }
                                  className={`rounded-full border px-3 py-1.5 text-sm ${
                                    selected
                                      ? "border-neutral-900 bg-neutral-900 font-semibold text-white dark:border-white dark:bg-white dark:text-black"
                                      : "border-neutral-300 text-neutral-600 dark:border-neutral-700 dark:text-neutral-400"
                                  }`}
                                >
                                  {type.label}
                                </button>
                              );
                            })}
                            <button
                              type="button"
                              aria-pressed={activePreference.workFromHome}
                              onClick={() =>
                                updateEmploymentPreference(
                                  "REGULAR_EMPLOYMENT",
                                  (preference) => ({
                                    ...preference,
                                    workFromHome: !preference.workFromHome,
                                  })
                                )
                              }
                              className={`rounded-full border px-3 py-1.5 text-sm ${
                                activePreference.workFromHome
                                  ? "border-neutral-900 bg-neutral-900 font-semibold text-white dark:border-white dark:bg-white dark:text-black"
                                  : "border-neutral-300 text-neutral-600 dark:border-neutral-700 dark:text-neutral-400"
                              }`}
                            >
                              Work from home
                            </button>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <Label>Working hours</Label>
                          <div className="flex flex-wrap gap-2">
                            {REGULAR_DUTY_HOUR_OPTIONS.map((option) => {
                              const selected =
                                activePreference.dutyHourOptions.includes(
                                  option.value
                                );
                              return (
                                <button
                                  key={option.value}
                                  type="button"
                                  aria-pressed={selected}
                                  onClick={() =>
                                    updateEmploymentPreference(
                                      "REGULAR_EMPLOYMENT",
                                      (preference) => ({
                                        ...preference,
                                        dutyHourOptions: selected
                                          ? preference.dutyHourOptions.filter(
                                              (value) => value !== option.value
                                            )
                                          : [
                                              ...preference.dutyHourOptions,
                                              option.value,
                                            ],
                                      })
                                    )
                                  }
                                  className={`rounded-full border px-3 py-1.5 text-sm ${
                                    selected
                                      ? "border-neutral-900 bg-neutral-900 font-semibold text-white dark:border-white dark:bg-white dark:text-black"
                                      : "border-neutral-300 text-neutral-600 dark:border-neutral-700 dark:text-neutral-400"
                                  }`}
                                >
                                  {option.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="space-y-2">
                          <Label>Duty shifts</Label>
                          <div className="flex flex-wrap gap-2">
                            {SHIFT_PREFERENCES.map((shift) => {
                              const selected =
                                activePreference.shiftPreferences.includes(
                                  shift.value
                                );
                              return (
                                <button
                                  key={shift.value}
                                  type="button"
                                  aria-pressed={selected}
                                  onClick={() =>
                                    togglePreferenceValue(
                                      "REGULAR_EMPLOYMENT",
                                      "shiftPreferences",
                                      shift.value
                                    )
                                  }
                                  className={`rounded-full border px-3 py-1.5 text-sm ${
                                    selected
                                      ? "border-neutral-900 bg-neutral-900 font-semibold text-white dark:border-white dark:bg-white dark:text-black"
                                      : "border-neutral-300 text-neutral-600 dark:border-neutral-700 dark:text-neutral-400"
                                  }`}
                                >
                                  {shift.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <Label>Monthly rates</Label>
                              <p className="text-xs text-neutral-500">
                                Add one rate per duty duration. Duty hours must
                                be unique.
                              </p>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={addRegularRate}
                            >
                              Add rate
                            </Button>
                          </div>
                          {activePreference.regularRates.map((rate, index) => (
                            <div
                              key={rate.id ?? `regular-rate-${index}`}
                              className="grid grid-cols-1 items-end gap-3 rounded-md border border-neutral-200 p-3 dark:border-neutral-800 sm:grid-cols-[1fr_1fr_1fr_auto]"
                            >
                              <div className="space-y-1.5">
                                <Label>Duty hours</Label>
                                <Input
                                  type="number"
                                  min="1"
                                  max="24"
                                  step="0.5"
                                  value={rate.dutyHours}
                                  onChange={(event) =>
                                    updateRegularRate(index, {
                                      dutyHours: event.target.value,
                                    })
                                  }
                                />
                              </div>
                              <div className="space-y-1.5">
                                <Label>Monthly salary (₹)</Label>
                                <Input
                                  type="number"
                                  min="0"
                                  step="1"
                                  value={rate.monthlySalary}
                                  onChange={(event) =>
                                    updateRegularRate(index, {
                                      monthlySalary: event.target.value,
                                    })
                                  }
                                />
                              </div>
                              <div className="space-y-1.5">
                                <Label>Rate type</Label>
                                <select
                                  className={NATIVE_SELECT_CLASS}
                                  value={rate.rateType}
                                  onChange={(event) =>
                                    updateRegularRate(index, {
                                      rateType: event.target.value as
                                        | "FIXED"
                                        | "NEGOTIABLE",
                                    })
                                  }
                                >
                                  <option value="FIXED">Fixed</option>
                                  <option value="NEGOTIABLE">Negotiable</option>
                                </select>
                              </div>
                              <Button
                                type="button"
                                variant="ghost"
                                className="text-red-500"
                                onClick={() => removeRegularRate(index)}
                              >
                                Remove
                              </Button>
                            </div>
                          ))}
                        </div>
                      </>
                    )}

                    {activePreference.type === "GIG_WORK" && (
                      <>
                        <div className="space-y-2">
                          <Label>Gig Work options</Label>
                          <div className="flex flex-wrap gap-2">
                            {GIG_WORK_OPTIONS.map((option) => {
                              const selected =
                                activePreference.selectedOptions.includes(
                                  option.value
                                );
                              return (
                                <button
                                  key={option.value}
                                  type="button"
                                  aria-pressed={selected}
                                  onClick={() =>
                                    toggleGigWorkOption(option.value)
                                  }
                                  className={`rounded-full border px-3 py-1.5 text-sm ${
                                    selected
                                      ? "border-neutral-900 bg-neutral-900 font-semibold text-white dark:border-white dark:bg-white dark:text-black"
                                      : "border-neutral-300 text-neutral-600 dark:border-neutral-700 dark:text-neutral-400"
                                  }`}
                                >
                                  {option.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div className="space-y-2">
                            <Label>Service geography</Label>
                            <select
                              className={NATIVE_SELECT_CLASS}
                              value={activePreference.geography ?? "LOCAL"}
                              onChange={(event) =>
                                updateEmploymentPreference(
                                  "GIG_WORK",
                                  (preference) => ({
                                    ...preference,
                                    geography: event.target
                                      .value as EmploymentPreferenceDraft["geography"],
                                  })
                                )
                              }
                            >
                              <option value="LOCAL">Local</option>
                              <option value="DOMESTIC">Domestic</option>
                              <option value="INTERNATIONAL">
                                International
                              </option>
                            </select>
                          </div>

                          <div className="space-y-2">
                            <Label>Duration unit</Label>
                            <select
                              className={NATIVE_SELECT_CLASS}
                              value={activePreference.durationUnit ?? "HOURS"}
                              onChange={(event) =>
                                updateEmploymentPreference(
                                  "GIG_WORK",
                                  (preference) => ({
                                    ...preference,
                                    durationUnit: event.target
                                      .value as EmploymentPreferenceDraft["durationUnit"],
                                  })
                                )
                              }
                            >
                              <option value="HOURS">Hours</option>
                              <option value="VISITS">Visits</option>
                              <option value="SESSIONS">Sessions</option>
                              <option value="DAYS">Days</option>
                            </select>
                          </div>

                          <div className="space-y-2 sm:col-span-2">
                            <Label>Availability</Label>
                            <div className="flex flex-wrap gap-2">
                              {GIG_AVAILABILITY_OPTIONS.map((option) => {
                                const selected =
                                  activePreference.availabilityOptions.includes(
                                    option
                                  );
                                return (
                                  <button
                                    key={option}
                                    type="button"
                                    aria-pressed={selected}
                                    onClick={() =>
                                      updateEmploymentPreference(
                                        "GIG_WORK",
                                        (preference) => ({
                                          ...preference,
                                          availabilityOptions: selected
                                            ? preference.availabilityOptions.filter(
                                                (value) => value !== option
                                              )
                                            : [
                                                ...preference.availabilityOptions,
                                                option,
                                              ],
                                        })
                                      )
                                    }
                                    className={`rounded-full border px-3 py-1.5 text-xs ${
                                      selected
                                        ? "border-neutral-900 bg-neutral-900 font-semibold text-white dark:border-white dark:bg-white dark:text-black"
                                        : "border-neutral-300 text-neutral-600 dark:border-neutral-700 dark:text-neutral-400"
                                    }`}
                                  >
                                    {option.replace(/_/g, " ")}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        {activePreference.gigRates.map((rate) => (
                          <div
                            key={rate.id ?? rate.serviceType}
                            className="grid grid-cols-1 items-end gap-3 rounded-md border border-neutral-200 p-3 dark:border-neutral-800 sm:grid-cols-[1fr_1fr_1.2fr_auto]"
                          >
                            <div className="space-y-1.5">
                              <Label>
                                {GIG_WORK_OPTIONS.find(
                                  (option) => option.value === rate.serviceType
                                )?.label ?? rate.serviceType}
                              </Label>
                              <Input
                                type="number"
                                min="0"
                                step="0.01"
                                value={rate.rate}
                                placeholder="Rate amount"
                                onChange={(event) =>
                                  updateGigRate(rate.serviceType, {
                                    rate: event.target.value,
                                  })
                                }
                              />
                            </div>
                            <div className="space-y-1.5">
                              <Label>Rate unit</Label>
                              <select
                                className={NATIVE_SELECT_CLASS}
                                value={rate.rateUnit}
                                onChange={(event) =>
                                  updateGigRate(rate.serviceType, {
                                    rateUnit: event.target.value,
                                  })
                                }
                              >
                                {GIG_RATE_UNITS.map((unit) => (
                                  <option key={unit.value} value={unit.value}>
                                    {unit.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="space-y-1.5">
                              <Label>Duration / note (optional)</Label>
                              <Input
                                maxLength={200}
                                value={rate.durationNote}
                                onChange={(event) =>
                                  updateGigRate(rate.serviceType, {
                                    durationNote: event.target.value,
                                  })
                                }
                                placeholder="e.g. 3 hour visit"
                              />
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              className="text-red-500"
                              onClick={() =>
                                toggleGigWorkOption(rate.serviceType)
                              }
                            >
                              Remove
                            </Button>
                          </div>
                        ))}
                        {activePreference.selectedOptions.length === 0 && (
                          <p className="text-sm text-neutral-500">
                            Choose one or more Gig Work options to add rates.
                          </p>
                        )}
                      </>
                    )}

                    {activePreference.type === "LIVE_IN" && (
                      <>
                        <div className="flex items-center gap-3 rounded-md border border-neutral-200 p-3 dark:border-neutral-800">
                          <Checkbox
                            id="live-in-duty-confirmed"
                            checked={activePreference.liveInDutyConfirmed}
                            onCheckedChange={(checked) =>
                              updateEmploymentPreference(
                                "LIVE_IN",
                                (preference) => ({
                                  ...preference,
                                  liveInDutyConfirmed: Boolean(checked),
                                })
                              )
                            }
                          />
                          <Label
                            htmlFor="live-in-duty-confirmed"
                            className="cursor-pointer"
                          >
                            I confirm this is a dedicated 24-hour Live-in duty
                          </Label>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div className="space-y-2">
                            <Label>Food preference</Label>
                            <select
                              className={NATIVE_SELECT_CLASS}
                              value={activePreference.foodPreference ?? ""}
                              onChange={(event) =>
                                updateEmploymentPreference(
                                  "LIVE_IN",
                                  (preference) => ({
                                    ...preference,
                                    foodPreference: (event.target.value ||
                                      undefined) as EmploymentPreferenceDraft["foodPreference"],
                                  })
                                )
                              }
                            >
                              <option value="">Choose food preference</option>
                              <option value="VEG">Veg</option>
                              <option value="NON_VEG">Non-Veg</option>
                              <option value="BOTH">Both</option>
                            </select>
                          </div>

                          <div className="space-y-2">
                            <Label>Monthly Off Days</Label>
                            <Select
                              value={String(activePreference.monthlyOffDays ?? 2)}
                              onValueChange={(value) =>
                                updateEmploymentPreference(
                                  "LIVE_IN",
                                  (preference) => ({
                                    ...preference,
                                    monthlyOffDays: Number(value),
                                  })
                                )
                              }
                            >
                              <SelectTrigger>
                                <SelectValue placeholder="Select monthly off days" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="1">1 day per month</SelectItem>
                                <SelectItem value="2">2 days per month</SelectItem>
                                <SelectItem value="3">3 days per month</SelectItem>
                                <SelectItem value="4">4 days per month</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          {(
                            [
                              [
                                "nightResponsibility",
                                "Can handle night assistance?",
                              ],
                              [
                                "outstationWilling",
                                "Willing to work outstation?",
                              ],
                            ] as const
                          ).map(([field, label]) => (
                            <div key={field} className="space-y-2">
                              <Label>{label}</Label>
                              <div className="flex gap-2">
                                {[true, false].map((value) => (
                                  <Button
                                    key={String(value)}
                                    type="button"
                                    size="sm"
                                    variant={
                                      activePreference[field] === value
                                        ? "default"
                                        : "outline"
                                    }
                                    aria-pressed={
                                      activePreference[field] === value
                                    }
                                    onClick={() =>
                                      updateEmploymentPreference(
                                        "LIVE_IN",
                                        (preference) => ({
                                          ...preference,
                                          [field]: value,
                                        })
                                      )
                                    }
                                  >
                                    {value ? "Yes" : "No"}
                                  </Button>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </Section>
            )}

            {/* ---------------------------------------------------------------- */}
            {/* Step 2: Contacts & Locations                                     */}
            {/* ---------------------------------------------------------------- */}

            {registrationStep === 2 && (
              <Section title="Family & Alternate Contacts">
                <p className="text-sm text-neutral-500">
                  Add up to two alternate family contact numbers. These are
                  optional.
                </p>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="alternateContactNumber1">
                      Alternate contact 1
                    </Label>
                    <Input
                      id="alternateContactNumber1"
                      type="tel"
                      placeholder="10-digit mobile or international number"
                      {...register("alternateContactNumber1", {
                        validate: (value) =>
                          !value ||
                          /^(?:[6-9]\d{9}|\+?[1-9]\d{9,14})$/.test(
                            value.replace(/[\s()-]/g, "")
                          ) ||
                          "Enter a valid mobile number",
                      })}
                    />
                    {errors.alternateContactNumber1 && (
                      <p className="text-xs text-red-500">
                        {errors.alternateContactNumber1.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="alternateContactNumber2">
                      Alternate contact 2
                    </Label>
                    <Input
                      id="alternateContactNumber2"
                      type="tel"
                      placeholder="A different contact number"
                      {...register("alternateContactNumber2", {
                        validate: (value) =>
                          !value ||
                          /^(?:[6-9]\d{9}|\+?[1-9]\d{9,14})$/.test(
                            value.replace(/[\s()-]/g, "")
                          ) ||
                          "Enter a valid mobile number",
                      })}
                    />
                    {errors.alternateContactNumber2 && (
                      <p className="text-xs text-red-500">
                        {errors.alternateContactNumber2.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="fatherName">Father's Name</Label>
                    <Input id="fatherName" {...register("fatherName")} />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="motherName">Mother's Name</Label>
                    <Input id="motherName" {...register("motherName")} />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="emergencyContact">
                      Emergency Contact Name
                    </Label>
                    <Input
                      id="emergencyContact"
                      {...register("emergencyContact")}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="emergencyContactNumber">
                      Emergency Contact Number
                    </Label>
                    <Input
                      id="emergencyContactNumber"
                      maxLength={10}
                      {...register("emergencyContactNumber")}
                    />
                  </div>
                </div>
              </Section>
            )}

            {registrationStep === 2 && (
              <Section title="Work Locations">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-sm text-neutral-500 dark:text-neutral-400">
                      Add all city and state combinations where you are
                      available to work.
                    </p>
                    <p className="mt-1 text-xs text-neutral-400">
                      Primary locations rank ahead of secondary-only matches.
                      All matching primary locations have equal priority.
                    </p>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setShowAddLocation((value) => !value)}
                  >
                    <Plus className="mr-2 h-4 w-4" />
                    Add Location
                  </Button>
                </div>

                {locationsLoading ? (
                  <div className="py-6 text-center text-sm text-neutral-500">
                    Loading locations…
                  </div>
                ) : displayedLocations.length === 0 ? (
                  <div className="rounded-lg border border-dashed p-6 text-center">
                    <MapPin className="mx-auto mb-2 h-8 w-8 text-neutral-500" />
                    <p className="text-sm font-medium">
                      No work locations added
                    </p>
                    <p className="mt-1 text-xs text-neutral-500">
                      Add at least one location where you are available for
                      work.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {displayedLocations.map((location) => (
                      <div
                        key={location.id}
                        className="rounded-lg border border-neutral-200 p-4 dark:border-neutral-800"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div className="flex gap-3">
                            <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-neutral-500" />
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-semibold">{location.city}</p>
                                <Badge variant="secondary" className="text-xs">
                                  {location.isLegacy
                                    ? "Legacy location"
                                    : location.isPrimary
                                      ? "Primary"
                                      : "Secondary"}
                                </Badge>
                              </div>
                              {location.state && (
                                <p className="text-sm text-neutral-500">
                                  {location.state}
                                </p>
                              )}
                              {location.area && (
                                <p className="text-xs text-neutral-500">
                                  {location.area}
                                </p>
                              )}
                              {location.latitude != null &&
                                location.longitude != null && (
                                  <p className="mt-1 text-xs text-neutral-400">
                                    {location.latitude.toFixed(5)},{" "}
                                    {location.longitude.toFixed(5)}
                                  </p>
                                )}
                            </div>
                          </div>

                          {!location.isLegacy && (
                            <div className="flex items-center gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={locationLoading}
                                onClick={() =>
                                  setLocationClassification(
                                    location.id,
                                    !location.isPrimary
                                  )
                                }
                              >
                                Make{" "}
                                {location.isPrimary ? "Secondary" : "Primary"}
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                disabled={
                                  locationLoading ||
                                  displayedLocations.length <= 1
                                }
                                onClick={() => {
                                  const confirmed = window.confirm(
                                    `Delete ${location.city}${location.state ? `, ${location.state}` : ""} from your work locations? Its classification will be removed; other locations will keep theirs.`
                                  );
                                  if (confirmed) deleteLocation(location.id);
                                }}
                                className="text-red-500 hover:text-red-600"
                                aria-label={`Delete ${location.city} work location`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          )}
                        </div>
                        {!location.isLegacy && displayedLocations.length <= 1 && (
                          <p className="mt-2 text-right text-xs text-neutral-500">
                            Keep at least one work location on your profile.
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {showAddLocation && (
                  <div className="space-y-4 rounded-lg border bg-neutral-50 p-5 dark:border-neutral-800 dark:bg-neutral-900">
                    <div>
                      <h3 className="font-semibold">Add Work Location</h3>
                      <p className="mt-1 text-xs text-neutral-500">
                        Add a city and optional state. Coordinates are optional.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label>City</Label>
                        <Input
                          value={locationForm.city}
                          onChange={(event) =>
                            setLocationForm((previous) => ({
                              ...previous,
                              city: event.target.value,
                            }))
                          }
                          placeholder="e.g. Delhi"
                        />
                      </div>

                      <div className="space-y-2">
                        <Label>State (optional)</Label>
                        <Input
                          value={locationForm.state}
                          onChange={(event) =>
                            setLocationForm((previous) => ({
                              ...previous,
                              state: event.target.value,
                            }))
                          }
                          placeholder="e.g. Delhi"
                        />
                      </div>

                      <div className="space-y-2 sm:col-span-2">
                        <Label>Area (optional)</Label>
                        <Input
                          value={locationForm.area}
                          onChange={(event) =>
                            setLocationForm((previous) => ({
                              ...previous,
                              area: event.target.value,
                            }))
                          }
                          placeholder="e.g. Indiranagar"
                        />
                      </div>

                      <div className="space-y-2">
                        <Label>Latitude</Label>
                        <Input
                          type="number"
                          step="any"
                          value={locationForm.latitude ?? ""}
                          onChange={(event) =>
                            setLocationForm((previous) => ({
                              ...previous,
                              latitude:
                                event.target.value === ""
                                  ? undefined
                                  : Number(event.target.value),
                            }))
                          }
                          placeholder="e.g. 28.6139"
                        />
                      </div>

                      <div className="space-y-2">
                        <Label>Longitude</Label>
                        <Input
                          type="number"
                          step="any"
                          value={locationForm.longitude ?? ""}
                          onChange={(event) =>
                            setLocationForm((previous) => ({
                              ...previous,
                              longitude:
                                event.target.value === ""
                                  ? undefined
                                  : Number(event.target.value),
                            }))
                          }
                          placeholder="e.g. 77.2090"
                        />
                      </div>
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      className="w-full"
                      disabled={gettingLocation}
                      onClick={getCurrentLocation}
                    >
                      <Navigation className="mr-2 h-4 w-4" />
                      {gettingLocation
                        ? "Getting location…"
                        : "Use Current Location"}
                    </Button>

                    <div className="flex gap-2">
                      <Button
                        type="button"
                        className="flex-1"
                        disabled={locationLoading}
                        onClick={addLocation}
                      >
                        {locationLoading ? "Adding…" : "Add Location"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setShowAddLocation(false);
                          setLocationForm({
                            city: "",
                            state: "",
                            area: "",
                            latitude: undefined,
                            longitude: undefined,
                          });
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
              </Section>
            )}

            {/* ---------------------------------------------------------------- */}
            {/* Step 3: Identity & Documents                                     */}
            {/* ---------------------------------------------------------------- */}

            {registrationStep === 3 && (
              <Section title="Identity & Documents">
                <p className="text-sm text-neutral-500">
                  Upload your Aadhaar card manually along with your other
                  identity documents. Documents are submitted privately and
                  remain unverified until reviewed by the admin team.
                </p>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="profilePhotoUrl">
                      Existing profile photo URL
                    </Label>
                    <Input
                      id="profilePhotoUrl"
                      placeholder="https://…"
                      {...register("profilePhotoUrl")}
                    />
                  </div>
                </div>

                <div className="rounded-lg border border-dashed border-neutral-300 p-4 dark:border-neutral-700">
                  <p className="font-medium">Worker documents and media</p>
                  <p className="mt-1 text-sm text-neutral-500">
                    Private uploads are available only through your
                    authenticated account and the admin verification workflow.
                    Aadhaar and PAN cannot be added as external links.
                  </p>

                  {existingProfile?.documents?.length ? (
                    <ul className="mt-3 space-y-2">
                      {existingProfile.documents.map((document: any) => (
                        <li
                          key={document.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-neutral-200 px-3 py-2 text-sm dark:border-neutral-800"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">
                              {document.fileName}
                            </span>
                            <span className="text-xs text-neutral-500">
                              {String(document.documentType).replace(/_/g, " ")}
                              {document.fileSize
                                ? ` · ${(document.fileSize / 1024).toFixed(0)} KB`
                                : ""}
                              {document.source === "EXTERNAL_LINK"
                                ? " · External link · Unverified"
                                : " · Private upload · Unverified"}
                            </span>
                          </span>
                          <div className="flex items-center gap-1">
                            {document.source === "EXTERNAL_LINK" ? (
                              <a
                                className="rounded px-2 py-1 text-xs underline"
                                href={document.externalUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                Open link
                              </a>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                disabled={documentActionId === document.id}
                                onClick={() => downloadProfileDocument(document)}
                                aria-label={`Download ${document.fileName}`}
                              >
                                <Download className="mr-1 h-3.5 w-3.5" />{" "}
                                Download
                              </Button>
                            )}
                            {document.source === "EXTERNAL_LINK" && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  setDocumentLinkDraft({
                                    documentType: document.documentType,
                                    fileName: document.fileName,
                                    url: document.externalUrl ?? "",
                                    replaceDocumentId: document.id,
                                  })
                                }
                              >
                                Edit
                              </Button>
                            )}
                            {document.source === "PRIVATE_UPLOAD" && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setDocumentType(document.documentType);
                                  setReplacementDocumentId(document.id);
                                  documentInputRef.current?.click();
                                }}
                              >
                                Replace
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={documentActionId === document.id}
                              onClick={() => deleteProfileDocument(document.id)}
                              aria-label={`Remove ${document.fileName}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-sm text-neutral-500">
                      No documents have been uploaded.
                    </p>
                  )}

                  <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                    <div className="space-y-2">
                      <Label htmlFor="workerDocumentType">Upload type</Label>
                      <Select
                        value={documentType}
                        onValueChange={(value) =>
                          setDocumentType(value as WorkerDocumentType)
                        }
                      >
                        <SelectTrigger id="workerDocumentType">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {DOCUMENT_TYPE_OPTIONS.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <input
                      ref={documentInputRef}
                      className="hidden"
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.doc,.docx,.mp4,.webm,.mov"
                      onChange={(event) => {
                        const file = event.currentTarget.files?.[0];
                        event.currentTarget.value = "";
                        if (file)
                          queueDocumentUpload(
                            file,
                            documentType,
                            replacementDocumentId
                          );
                      }}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => documentInputRef.current?.click()}
                    >
                      <Upload className="mr-2 h-4 w-4" /> Choose file
                    </Button>
                  </div>
                  <p className="mt-2 text-xs text-neutral-500">
                    PDF, common image and document files up to 20 MB. Work
                    videos up to 100 MB. Uploads wait until your profile is
                    first saved.
                  </p>

                  {uploadQueue.length > 0 && (
                    <ul className="mt-3 space-y-2">
                      {uploadQueue.map((item) => (
                        <li
                          key={item.id}
                          className="rounded-md border border-neutral-200 px-3 py-2 text-sm dark:border-neutral-800"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="min-w-0 truncate">
                              {item.file.name} ·{" "}
                              {item.status === "UPLOADING"
                                ? `${item.progress}%`
                                : item.status === "FAILED"
                                  ? "Upload failed"
                                  : "Waiting for profile save"}
                            </span>
                            <div className="flex gap-1">
                              {item.status === "FAILED" && existingProfile && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => void uploadQueuedDocument(item)}
                                >
                                  Retry
                                </Button>
                              )}
                              {item.status !== "UPLOADING" && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() =>
                                    setUploadQueue((current) =>
                                      current.filter(
                                        (queued) => queued.id !== item.id
                                      )
                                    )
                                  }
                                >
                                  Remove
                                </Button>
                              )}
                            </div>
                          </div>
                          {item.status === "UPLOADING" && (
                            <div className="mt-2 h-1.5 overflow-hidden rounded bg-neutral-200 dark:bg-neutral-800">
                              <div
                                className="h-full bg-blue-500 transition-all"
                                style={{ width: `${item.progress}%` }}
                              />
                            </div>
                          )}
                          {item.error && (
                            <p className="mt-1 text-xs text-red-500">
                              {item.error}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}

                  <form
                    className="mt-5 space-y-3 border-t border-neutral-200 pt-4 dark:border-neutral-800"
                    onSubmit={saveExternalDocumentLink}
                  >
                    <p className="text-sm font-medium">
                      External document or media link
                    </p>
                    <p className="text-xs text-neutral-500">
                      HTTPS links are stored as unverified references.
                      NearPassway does not fetch these URLs.
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="externalDocumentType">Link type</Label>
                        <Select
                          value={documentLinkDraft.documentType}
                          onValueChange={(value) =>
                            setDocumentLinkDraft((draft) => ({
                              ...draft,
                              documentType: value as WorkerDocumentType,
                            }))
                          }
                        >
                          <SelectTrigger id="externalDocumentType">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {DOCUMENT_TYPE_OPTIONS.filter(
                              (option) =>
                                option.value !== "AADHAAR" &&
                                option.value !== "PAN"
                            ).map((option) => (
                              <SelectItem key={option.value} value={option.value}>
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="externalDocumentName">Link title</Label>
                        <Input
                          id="externalDocumentName"
                          required
                          minLength={2}
                          maxLength={160}
                          value={documentLinkDraft.fileName}
                          onChange={(event) =>
                            setDocumentLinkDraft((draft) => ({
                              ...draft,
                              fileName: event.target.value,
                            }))
                          }
                          placeholder="Portfolio or certificate name"
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="externalDocumentUrl">HTTPS URL</Label>
                      <Input
                        id="externalDocumentUrl"
                        type="url"
                        required
                        value={documentLinkDraft.url}
                        onChange={(event) =>
                          setDocumentLinkDraft((draft) => ({
                            ...draft,
                            url: event.target.value,
                          }))
                        }
                        placeholder="https://example.com/file"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="submit"
                        variant="outline"
                        disabled={documentActionId === "external-link"}
                      >
                        <ExternalLink className="mr-2 h-4 w-4" />
                        {documentLinkDraft.replaceDocumentId
                          ? "Update link"
                          : "Save link"}
                      </Button>
                      {documentLinkDraft.replaceDocumentId && (
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() =>
                            setDocumentLinkDraft({
                              documentType: "RESUME",
                              fileName: "",
                              url: "",
                              replaceDocumentId: undefined,
                            })
                          }
                        >
                          Cancel edit
                        </Button>
                      )}
                    </div>
                  </form>
                </div>
              </Section>
            )}

            {/* ---------------------------------------------------------------- */}
            {/* Navigation / Save                                                */}
            {/* ---------------------------------------------------------------- */}

            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
              <Button
                type="button"
                variant="outline"
                disabled={registrationStep === 0 || loading}
                onClick={() =>
                  setRegistrationStep((step) => Math.max(0, step - 1))
                }
              >
                Previous section
              </Button>
              {registrationStep < registrationSteps.length - 1 ? (
                <Button
                  type="button"
                  className="sm:ml-auto"
                  onClick={() => {
                    if (registrationStep === 0 && !selectedSkillIds.length) {
                      toast.error("Select at least one skill before continuing.");
                      return;
                    }
                    if (
                      registrationStep === 1 &&
                      !employmentPreferences.length &&
                      !existingProfile?.employmentPreferences?.length
                    ) {
                      toast.error(
                        "Choose at least one employment model before continuing."
                      );
                      return;
                    }
                    if (
                      registrationStep === 2 &&
                      !existingProfile &&
                      !newProfileLocations.length
                    ) {
                      toast.error(
                        "Add at least one work location before continuing."
                      );
                      return;
                    }
                    setRegistrationStep((step) =>
                      Math.min(registrationSteps.length - 1, step + 1)
                    );
                  }}
                >
                  Continue
                </Button>
              ) : (
                <Button
                  type="submit"
                  className="sm:ml-auto"
                  size="lg"
                  disabled={loading}
                >
                  {loading
                    ? "Saving profile…"
                    : existingProfile
                      ? "Save profile"
                      : "Create worker profile"}
                </Button>
              )}
            </div>
          </form>
        )}

        {/* Verification */}
        <Card className="border-blue-200 bg-blue-50 dark:border-blue-800 dark:bg-blue-950/20">
          <CardContent className="p-5">
            <h3 className="mb-1 font-semibold text-blue-900 dark:text-blue-100">
              Verification Status
            </h3>
            <p className="text-sm text-blue-700 dark:text-blue-300">
              {existingProfile?.isVerified
                ? "Your worker profile has been verified."
                : "Your profile will be reviewed by our admin team before you appear in customer worker searches."}
            </p>
          </CardContent>
        </Card>
      </div>
    </WorkerLayout>
  );
}