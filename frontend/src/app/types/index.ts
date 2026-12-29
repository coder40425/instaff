export type Role = 'CUSTOMER' | 'WORKER' | 'ADMIN' | 'EMPLOYER' | 'PARTNER' | 'MINI_ADMIN';

export type BookingStatus =
  | 'PENDING'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'NO_SHOW';

export type BookingType = 'INSTANT' | 'SCHEDULED';

export type ServiceFormat =
  | 'ONE_TIME'
  | 'HOURLY'
  | 'SESSION'
  | 'DAILY'
  | 'MULTIPLE_VISITS'
  | 'WEEKLY'
  | 'MONTHLY';

export type BookingVisitStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';

export interface BookingVisit {
  id: string;
  bookingId: string;
  sequence: number;
  scheduledDate: string;
  durationMinutes: number;
  status: BookingVisitStatus;
  startedAt?: string | null;
  completedAt?: string | null;
  cancelledAt?: string | null;
  cancellationReason?: string | null;
}

export interface CreateBookingVisitInput {
  scheduledDate: string;
  durationMinutes: number;
}

export interface CreateBookingScheduleInput {
  startDate: string;
  visitTime: string;
  timeZone: string;
  durationMinutes: number;
  weekday?: number;
  dayOfMonth?: number;
  endDate?: string;
  occurrenceCount?: number;
}

export interface CreateBookingRequest {
  requestId?: string;
  workerId: string;
  bookingType: BookingType;
  subCategoryId: string;
  address: string;
  city: string;
  servicePrice: number;
  notes?: string;
  serviceFormat: ServiceFormat;
  scheduledDate?: string;
  durationMinutes?: number;
  visits?: CreateBookingVisitInput[];
  schedule?: CreateBookingScheduleInput;
}

export type PaymentStatus = 'PENDING' | 'PAID';

export type ComplaintStatus = 'OPEN' | 'RESOLVED' | 'REJECTED';

export type VerificationStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';

export type Gender = 'MALE' | 'FEMALE' | 'OTHER';

export type MaritalStatus = 'SINGLE' | 'MARRIED' | 'DIVORCED' | 'WIDOWED';

export type EducationLevel =
  | 'NO_FORMAL_EDUCATION'
  | 'PRIMARY'
  | 'SECONDARY'
  | 'HIGHER_SECONDARY'
  | 'DIPLOMA'
  | 'GRADUATE'
  | 'POST_GRADUATE';

  export type WorkerDirectorySort = "sequence" | "name";
  export type EmploymentType =
  | 'PERMANENT'
  | 'CONTRACT'
  | 'FREELANCE'
  | 'PROJECT_BASED'
  | 'PART_TIME'
  | 'FULL_TIME'
  | 'TEMPORARY'
  | 'ON_CALL'
  | 'INTERNSHIP';

export type BusinessModel =
  | 'REGULAR_EMPLOYMENT'
  | 'GIG_WORK'
  | 'BULK_MANPOWER'
  | 'LIVE_IN_24_HOURS';

export type WorkMode = 'ON_SITE' | 'REMOTE' | 'HYBRID';

export type WorkGeography = 'DOMESTIC' | 'INTERNATIONAL' | 'BOTH';

export type ShiftTiming = 'DAY' | 'NIGHT' | 'LIVE_IN_24_HOURS';

// ── Skill taxonomy types ──────────────────────────────────────────────────────

export interface SubCategory {
  id: string;
  name: string;
  slug: string;
  isVisible?: boolean;
  categoryId: string;
  category?: Category;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  sequence?: number;
  isVisible?: boolean;
  subCategories: SubCategory[];
}

export interface WorkerSkill {
  id: string;
  workerProfileId: string;
  subCategoryId: string;
  subCategory: SubCategory;
}

// ── Core entities ─────────────────────────────────────────────────────────────

export interface User {
  id: string;
  name: string;
  phone: string;
  role: Role;
  gender?: string;
  address?: string;
  city?: string;
  state?: string;
  latitude?: number;
  longitude?: number;
  createdAt: string;
  updatedAt: string;
}

export interface MiniAdminTerritory {
  id: string;
  name: string;
  city: string;
  state: string;
  isActive: boolean;
}

export interface MiniAdminPartnerSummary {
  id: string;
  partnerType: string;
  status: string;
  workerLimit: number;
  businessName: string | null;
  city: string;
  state: string;
  createdAt: string;
  user: { id: string; name: string; phone: string };
}

export interface MiniAdminAccount {
  id: string;
  name: string;
  phone: string;
  email: string;
  isActive: boolean;
  status: 'ACTIVE' | 'INVITATION_PENDING' | 'DEACTIVATED';
  createdAt: string;
  territories: MiniAdminTerritory[];
}

export interface MiniAdminDashboardData {
  user: {
    id: string;
    name: string;
    phone: string;
    email: string | null;
    role: 'MINI_ADMIN';
    isActive: boolean;
    accountStatus: 'ACTIVE' | 'INACTIVE';
    createdAt: string;
  };
  territories: MiniAdminTerritory[];
  stats: {
    totalWorkers: number;
    pendingWorkers: number;
    verifiedWorkers: number;
    rejectedWorkers: number;
    suspendedWorkers: number;
    totalBookings: number;
    totalRequirements: number;
  };
  recentActivity: Array<{
    id: string;
    type: 'WORKER' | 'BOOKING' | 'REQUIREMENT';
    description: string;
    createdAt: string;
  }>;
}

export interface MiniAdminWorker {
  id: string;
  userId: string;
  aadhaarLastFour: string;
  experience: number;
  expectedSalary: number;
  employmentTypes: string[];
  workMode: string | null;
  workGeography: string | null;
  preferredCountries: string[];
  isAvailable: boolean;
  city: string | null;
  state: string | null;
  createdAt: string;
  gender: string | null;
  isSuspended: boolean;
  isVerified: boolean;
  rejectionReason: string | null;
  rating: number;
  totalReviews: number;
  verifiedAt: string | null;
  aboutYourself: string | null;
  availableTimings: string | null;
  canRelocate: boolean;
  certifications: string | null;
  dateOfBirth: string | null;
  education: string | null;
  languagesKnown: string[];
  maritalStatus: string | null;
  profilePhotoUrl: string | null;
  user: { id: string; name: string; phone: string; email: string | null; isActive: boolean };
  locations: Array<{ id: string; city: string; state: string | null; isPrimary: boolean }>;
  skills: Array<{ id: string; subCategory: { id: string; name: string; category: { name: string } } }>;
}

export interface MiniAdminBooking {
  id: string;
  bookingType: BookingType;
  status: BookingStatus;
  city: string;
  scheduledDate: string;
  durationMinutes: number;
  createdAt: string;
  updatedAt: string;
  replacementRequested: boolean;
  replacementReason: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  cancelledBy: string | null;
  workerName: string;
  subCategory: { name: string; category: { name: string } };
}

export interface MiniAdminReplacementCandidate {
  id: string;
  userId: string;
  experience: number;
  rating: number;
  user: { id: string; name: string };
  skills: Array<{ id: string; subCategory: { name: string } }>;
  locations: Array<{ city: string; state: string | null; isPrimary: boolean }>;
}

export interface MiniAdminComplaint {
  id: string;
  bookingId: string;
  raisedByUserId: string;
  againstUserId: string;
  reason: string;
  description: string | null;
  status: string;
  adminNotes: string | null;
  createdAt: string;
  booking: { customerName: string; workerName: string; city: string; status: string };
}

export interface MiniAdminRequirement {
  id: string;
  businessModel: BusinessModel;
  city: string;
  state: string | null;
  joiningDate: string;
  requiredWorkerCount: number;
  status: string;
  source: string;
  createdAt: string;
  updatedAt: string;
  category: { name: string };
  subCategory: { name: string };
}

export interface MiniAdminRequirementDetail extends MiniAdminRequirement {
  assignmentMode: 'PREFERRED_SINGLE' | 'SINGLE_WITH_BACKUP' | 'BULK_WORKFORCE';
  backupPoolSize: number;
  activity?: RequirementActivity[];
  candidates: Array<{
    id: string;
    workerProfileId: string;
    status: RequirementCandidateStatus;
    matchScore: number | null;
    matchReason: string | null;
    rank: number | null;
    offeredAt: string | null;
    acceptedAt: string | null;
    assignedAt: string | null;
    availabilityConfirmedAt?: string | null;
    customerAcceptedAt?: string | null;
    finalConfirmedAt?: string | null;
    joinedAt?: string | null;
    startedAt?: string | null;
    completedAt?: string | null;
    workerProfile: {
      id: string;
      userId: string;
      isVerified: boolean;
      isSuspended: boolean;
      isAvailable: boolean;
      city: string | null;
      state: string | null;
      experience: number;
      profilePhotoUrl: string | null;
      user: { id: string; name: string };
      skills: Array<{ subCategory: { id: string; name: string } }>;
      locations: Array<{ city: string; state: string | null; isPrimary: boolean }>;
    };
    replacementRequestsCurrent: Array<{
      id: string;
      status: string;
      reason: string;
      createdAt: string;
      replacementCandidateId: string | null;
      replacementCandidate: { id: string; workerProfile: { user: { name: string } } } | null;
    }>;
  }>;
}

export interface MiniAdminAuditLog {
  id: string;
  actorId: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  entityName: string | null;
  reason: string | null;
  metadata: unknown;
  createdAt: string;
  actor: { id: string; name: string; phone: string };
}

export interface MiniAdminAuditResponse {
  items: MiniAdminAuditLog[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface WorkerLocation {
  id: string;
  workerProfileId: string;
  city: string;
  state: string;
  latitude: number;
  longitude: number;
  isPrimary: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateWorkerLocationPayload {
  city: string;
  state: string;
  latitude: number;
  longitude: number;
}

export interface WorkerProfile {
  id: string;
  userId: string;
  user?: Pick<User, 'id' | 'name' | 'phone' | 'role'>;

  // Skills (replaces single skillCategory)
  skills: WorkerSkill[];

  // Documents
  aadhaarNumber?: string | null;
  profilePhotoUrl?: string;
  age?: number;
  professionalRole?: string;
  experienceMonths?: number;
  alternateContactNumbers?: string[];
  documents?: WorkerDocument[];
  employmentPreferences?: WorkerEmploymentPreference[];

  // Personal
  gender?: Gender;
  dateOfBirth?: string;
  height?: number;
  weight?: number;
  languagesKnown?: string[];
  education?: EducationLevel;
  maritalStatus?: MaritalStatus;

  // Professional
  experience: number;
  expectedSalary: number;
  aboutYourself?: string;
  previousCompanies?: string;
  certifications?: string;
  availableTimings?: string;
  preferredWorkingRadius?: number;
  canRelocate?: boolean;
  employmentTypes: EmploymentType[];
workMode?: WorkMode;
workGeography?: WorkGeography;
preferredCountries?: string[];

  // Family & Emergency
  fatherName?: string;
  motherName?: string;
  emergencyContact?: string;
  emergencyContactNumber?: string;

  // Location
  city?: string;
  state?: string;
  latitude?: number;
  longitude?: number;

  // Platform
  isVerified: boolean;
  isAvailable: boolean;
  isSuspended: boolean;
  rating: number;
  totalReviews: number;
  suspensionReason?: string;
  rejectionReason?: string;
  verifiedAt?: string;
}

export interface WorkerDocument {
  id: string;
  documentType:
  | "AADHAAR"
  | "PAN"
  | "IDENTITY_DOCUMENT"
  | "POLICE_VERIFICATION_CERTIFICATE"
  | "QUALIFICATION_CERTIFICATE"
  | "RESUME"
  | "PASSPORT_PHOTO"
  | "FULL_PHOTO"
  | "WORK_PHOTO"
  | "WORK_VIDEO"
  | "OTHER";
  fileName: string;
  mimeType: string | null;
  fileSize: number | null;
  createdAt: string;
  source: 'PRIVATE_UPLOAD' | 'EXTERNAL_LINK';
  externalUrl?: string;
  verificationStatus: 'UNVERIFIED';
}

export interface WorkerEmploymentPreference {
  type: 'REGULAR_EMPLOYMENT' | 'GIG_WORK' | 'LIVE_IN';
  priority: number;
  employmentTypes: EmploymentType[];
  selectedOptions: string[];
  dutyHourOptions: string[];
  shiftPreferences: string[];
  availabilityOptions: string[];
  regularRates: Array<{ id: string; dutyHours: number; monthlySalary: number; rateType: 'FIXED' | 'NEGOTIABLE' }>;
  gigRates: Array<{ id: string; serviceType: string; rate: number; rateUnit: string; durationNote?: string | null }>;
  foodPreference?: string | null;
  accommodationProvided?: boolean | null;
  weeklyOff?: string | null;
  nightResponsibility?: boolean | null;
  outstationWilling?: boolean | null;
  expectedMonthlySalary?: number | null;
  joiningDate?: string | null;
  details?: Record<string, unknown> | null;
}

export interface PublicWorkerLocation {
  id: string;
  workerProfileId: string;
  city: string;
  state?: string | null;
  isPrimary: boolean;
}

export interface PublicWorkerSkill {
  id: string;
  workerProfileId: string;
  subCategoryId: string;

  subCategory: {
    id: string;
    name: string;
    slug: string;
    isVisible?: boolean;
    categoryId: string;
    category?: {
      id: string;
      name: string;
      slug: string;
      sequence?: number;
      isVisible?: boolean;
    };
  };
}

export interface PublicWorkerProfile {
  id: string;
  userId: string;

  user?: {
    id: string;
    name: string;
  };

  profilePhotoUrl?: string;

  // Professional / customer-visible
  gender?: Gender;
  languagesKnown?: string[];
  education?: EducationLevel;

  experience: number;
  aboutYourself?: string;
  previousCompanies?: string;
  certifications?: string;
  availableTimings?: string;
  preferredWorkingRadius?: number;
  canRelocate?: boolean;

  employmentTypes: EmploymentType[];
  workMode?: WorkMode;
  workGeography?: WorkGeography;
  preferredCountries?: string[];

  // Service area — NOT residential address
  city?: string;
  state?: string;

  // Availability / platform
  isVerified: boolean;
  isAvailable: boolean;
  rating: number;
  totalReviews: number;

  skills: PublicWorkerSkill[];
  locations?: PublicWorkerLocation[];
}

export type Worker = PublicWorkerProfile;

export interface Booking {
  id: string;
  customerId: string;
  workerId: string;
  bookingType: BookingType;
  serviceFormat?: ServiceFormat;
  subCategoryId: string;
  subCategory?: SubCategory;
  address: string;
  city: string;
  scheduledDate: string;
  durationMinutes: number;
  servicePrice: number | null;
  notes?: string;
  status: BookingStatus;
  businessModel: BusinessModel;
  paymentStatus: PaymentStatus;
  isPaidByCustomer?: boolean;
  visits?: BookingVisit[];
  cancelledAt?: string | null;
  cancellationReason?: string | null;
  cancelledBy?: Role | null;
  createdAt: string;
  updatedAt: string;
  customer?: User;
  worker?: WorkerProfile;
}

export interface Review {
  id: string;
  bookingId: string;
  customerId: string;
  workerId: string;
  rating: number;
  comment: string;
  createdAt: string;
  customer?: User;
  booking?: Booking;
}

export interface Complaint {
  id: string;
  bookingId: string;
  customerId: string;
  againstUserId: string;
  reason: string;
  description: string;
  status: ComplaintStatus;
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;
  booking?: Booking;
  customer?: User;
  againstUser?: User;
}

export interface AdminAnalytics {
  totalCustomers: number;
  totalWorkers: number;
  verifiedWorkers: number;
  totalBookings: number;
  completedBookings: number;
  totalRevenue: number;
}

export interface WorkerEarnings {
  totalBookings: number;
  totalEarnings: number;
}

export interface LoginRequest {
  phone: string;
  password: string;
}

export interface RegisterRequest {
  name: string;
  phone: string;
  password: string;
  role: 'CUSTOMER' | 'WORKER' | 'EMPLOYER' | 'PARTNER';
  partnerType?: import('./partner').PartnerType;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface WorkerDirectoryFilters {
  categoryId?: string;
  subCategoryId?: string;
  subCategoryIds?: string;
  search?: string;
  city?: string;
  isAvailable?: boolean;
  sort?: WorkerDirectorySort;
}

export type AssignmentMode =
  | 'PREFERRED_SINGLE'
  | 'SINGLE_WITH_BACKUP'
  | 'BULK_WORKFORCE';

export type RequirementStatus =
  | 'DRAFT'
  | 'OPEN'
  | 'MATCHING'
  | 'CUSTOMER_REVIEW'
  | 'FILLED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'EXPIRED';

export type RequirementSource =
  | 'NEARPASSWAY_CUSTOMER'
  | 'PARTNER_CLIENT'
  | 'MINI_ADMIN';

export type RequirementCandidateStatus =
  | 'RECOMMENDED'
  | 'INTERESTED'
  | 'AVAILABILITY_CONFIRMED'
  | 'SHORTLISTED'
  | 'PRIMARY'
  | 'BACKUP'
  | 'CUSTOMER_ACCEPTED'
  | 'OFFERED'
  | 'FINAL_CONFIRMED'
  | 'ASSIGNED'
  | 'JOINED'
  | 'ACTIVE_DUTY'
  | 'COMPLETED'
  | 'REJECTED'
  | 'EXPIRED';

export type ReplacementRequestStatus =
  | 'OPEN'
  | 'OFFERED'
  | 'RESOLVED'
  | 'CANCELLED';

export interface RequirementReplacementRequest {
  id: string;
  requirementId: string;
  currentAssignmentCandidateId: string;
  requestedById: string;
  reason: string;
  status: ReplacementRequestStatus;
  replacementCandidateId?: string | null;
  createdAt: string;
  updatedAt: string;
  requestedBy?: { id: string; name: string; role: string };
  currentAssignmentCandidate?: {
    id: string;
    workerProfile: { id: string; user: { name: string } };
  };
  replacementCandidate?: {
    id: string;
    status: RequirementCandidateStatus;
    workerProfile: { id: string; user: { name: string } };
  } | null;
}

export interface CreateRequirementPayload {
  businessModel: BusinessModel;
  categoryId: string;
  subCategoryId: string;
  city: string;
  state?: string;
  area?: string;
  address?: string;
  pinCode?: string;
  customerWhatsAppNumber?: string;
  customerType?: 'INDIVIDUAL' | 'BUSINESS';
  shiftTiming?: ShiftTiming;
  salaryBudget?: number;
  minBudget?: number;
  maxBudget?: number;
  minExperience?: number;
  preferredWorkerGender?: Gender;
  minWorkerAge?: number;
  maxWorkerAge?: number;
  joiningDate: string;
  requiredWorkerCount?: number;
  employmentTypes?: EmploymentType[];
  workMode?: WorkMode;
  workGeography?: WorkGeography;
  preferredCountries?: string[];
  assignmentMode?: AssignmentMode;
  backupPoolSize?: number;
  preferredWorkerProfileId?: string;
  details?: RequirementDetails;
}

export interface RequirementDetails {
  jobRole?: string;
  description?: string;
  specialInstructions?: string;
  dutyType?: 'FULL_TIME' | 'PART_TIME' | 'DAY' | 'NIGHT' | 'ROTATIONAL';
  workingHours?: '3_4' | '4_6' | '8_10' | '10_12';
  shiftPreferences?: Array<'DAY' | 'NIGHT' | 'ROTATIONAL' | 'FLEXIBLE'>;
  requiredSkills?: string[];
  qualification?: string;
  foodProvided?: boolean;
  accommodationProvided?: boolean;
  transportProvided?: boolean;
  joiningPreference?: 'IMMEDIATE' | 'SCHEDULED';
  interviewInstructions?: string;
  serviceType?: 'ONE_TIME' | 'HOURLY' | 'SESSION' | 'HALF_DAY' | 'FULL_DAY' | 'DAILY' | 'MULTIPLE_VISITS' | 'WEEKLY' | 'MONTHLY_PACKAGE';
  scheduleEndDate?: string;
  preferredTimeSlot?: string;
  requiredUnits?: number;
  paymentBasis?: 'PER_VISIT' | 'SESSION' | 'HOUR' | 'DAY' | 'WEEK' | 'MONTH' | 'PACKAGE';
  equipmentRequirements?: string;
  materialsRequirements?: string;
  workerPreference?: string;
  dutyCategory?: 'PATIENT_CARE' | 'GDA' | 'NURSE' | 'ELDER_CARE' | 'BABY_CARE' | 'JAPA_MAID' | 'COOK' | 'DOMESTIC_HELPER' | 'CARETAKER' | 'COUPLE_CARETAKER';
  patientAge?: number;
  patientGender?: Gender;
  healthRequirements?: string;
  careResponsibilities?: Array<'PERSONAL_CARE' | 'FEEDING' | 'BATHING' | 'MOBILITY_ASSISTANCE' | 'MONITORING' | 'BABY_CARE' | 'COOKING' | 'CLEANING'>;
  separateRoom?: boolean;
  sleepingArrangements?: string;
  foodFacility?: boolean;
  bathroomFacility?: boolean;
  restPreference?: string;
  weeklyOffPreference?: string;
  reliefArrangements?: string;
  nightAssistance?: boolean;
}

export type UpdateRequirementPayload =
  Partial<CreateRequirementPayload>;

export interface RequirementCandidate {
  id: string;
  requirementId: string;
  workerProfileId: string;

  status: RequirementCandidateStatus;

  matchScore?: number | null;
  matchReason?: string | null;
  rank?: number | null;

  notifiedAt?: string | null;
  interestedAt?: string | null;
  shortlistedAt?: string | null;
  offeredAt?: string | null;
  acceptedAt?: string | null;
  assignedAt?: string | null;
  availabilityConfirmedAt?: string | null;
  customerAcceptedAt?: string | null;
  finalConfirmedAt?: string | null;
  joinedAt?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;

  createdAt?: string;
  updatedAt?: string;

  workerProfile?: PublicWorkerProfile;
}

export interface WorkerRequirementOffer {
  id: string;
  requirementId: string;
  status: RequirementCandidateStatus;
  matchScore?: number | null;
  matchReason?: string | null;
  offeredAt?: string | null;
  acceptedAt?: string | null;
  assignedAt?: string | null;
  rejectedAt?: string | null;
  interestedAt?: string | null;
  availabilityConfirmedAt?: string | null;
  customerAcceptedAt?: string | null;
  finalConfirmedAt?: string | null;
  joinedAt?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  createdAt?: string;
  isReplaced?: boolean;
  companyName?: string | null;
  replacementRequest?: {
    id: string;
    reason: string;
    originalWorkerName: string;
  } | null;
  requirement: {
    id: string;
    businessModel: BusinessModel;
    source: RequirementSource;
    status: RequirementStatus;
    city: string;
    state?: string | null;
    address?: string | null;
    shiftTiming?: ShiftTiming | null;
    salaryBudget?: number | null;
    minExperience: number;
    joiningDate: string;
    requiredWorkerCount: number;
    employmentTypes: EmploymentType[];
    workMode?: WorkMode | null;
    workGeography?: WorkGeography | null;
    category: { id: string; name: string };
    subCategory: { id: string; name: string };
    partner: {
      displayName: string;
      partnerType: import('./partner').PartnerType;
      status: import('./partner').PartnerStatus;
    } | null;
  };
}

export interface WorkerPartnerAssociation {
  displayName: string;
  partnerType: import('./partner').PartnerType;
  status: import('./partner').PartnerStatus;
  registeredAt: string;
}

export interface WorkerRequirementOfferActionResult {
  id: string;
  requirementId: string;
  workerProfileId?: string;
  status: RequirementCandidateStatus;
  offeredAt?: string | null;
  acceptedAt?: string | null;
  assignedAt?: string | null;
  rejectedAt?: string | null;
  interestedAt?: string | null;
  availabilityConfirmedAt?: string | null;
  finalConfirmedAt?: string | null;
  requirement?: {
    id: string;
    status: RequirementStatus;
  };
}

export interface RequirementActivity {
  id: string;
  action: string;
  actorId?: string;
  actorRole: string;
  previousStatus?: string | null;
  newStatus?: string | null;
  reason?: string | null;
  nextFollowUpAt?: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
  actor?: { name: string };
}

export interface Requirement {
  id: string;
  businessModel: BusinessModel;
  createdById: string;
  customerId?: string | null;
  customerWhatsAppNumber?: string | null;
  customerType?: 'INDIVIDUAL' | 'BUSINESS' | null;
  customer?: { id: string; name: string; phone: string } | null;

  categoryId: string;
  subCategoryId: string;

  city: string;
  state?: string | null;
  area?: string | null;
  address?: string | null;
  pinCode?: string | null;

  shiftTiming?: ShiftTiming | null;
  salaryBudget?: number | null;
  minBudget?: number | null;
  maxBudget?: number | null;
  minExperience: number;
  preferredWorkerGender?: Gender | null;
  minWorkerAge?: number | null;
  maxWorkerAge?: number | null;

  joiningDate: string;
  requiredWorkerCount: number;

  employmentTypes: EmploymentType[];
  workMode?: WorkMode | null;
  workGeography?: WorkGeography | null;
  preferredCountries: string[];

  assignmentMode: AssignmentMode;
  backupPoolSize: number;
  preferredWorkerProfileId?: string | null;
  details?: RequirementDetails | null;

  status: RequirementStatus;
  source?: RequirementSource;

  createdAt: string;
  updatedAt: string;
  openedAt?: string | null;
  completedAt?: string | null;
  cancelledAt?: string | null;

  category?: Category;
  subCategory?: SubCategory;
  candidates?: RequirementCandidate[];
  replacementRequests?: RequirementReplacementRequest[];
  activity?: RequirementActivity[];
}

// ── CRM / Admin Operations ───────────────────────────────────────────────────

export interface CrmRequirementListItem {
  id: string;
  businessModel: BusinessModel;

  city: string;
  state?: string | null;

  joiningDate: string;
  requiredWorkerCount: number;

  assignmentMode: AssignmentMode;
  backupPoolSize: number;

  status: RequirementStatus;

  createdAt: string;
  updatedAt: string;

  category?: {
    id: string;
    name: string;
    slug: string;
    sequence?: number;
  };

  subCategory?: {
    id: string;
    name: string;
    slug: string;
    categoryId: string;
  };

  _count?: {
    candidates: number;
  };
}

export interface CrmPipelineCounts {
  recommended: number;
  shortlisted: number;
  primary: number;
  backup: number;
  offered: number;
  assigned: number;
  rejected: number;
  expired: number;
}

export interface CrmFulfillment {
  required: number;
  assigned: number;
  remaining: number;
}

export interface CrmRequirementPipeline {
  requirementId: string;
  status: RequirementStatus;

  assignmentMode: AssignmentMode;

  requiredWorkerCount: number;
  backupPoolSize: number;

  pipeline: CrmPipelineCounts;

  fulfillment: CrmFulfillment;
}

export interface CrmRequirementsPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface CrmRequirementsResponse {
  data: CrmRequirementListItem[];
  pagination: CrmRequirementsPagination;
}

export interface CrmOverviewRequirements {
  open: number;
  matching: number;
  filled: number;
  inProgress: number;
  active: number;

  workersRequired: number;
  workersAssigned: number;
  workersRemaining: number;
}

export interface CrmOverviewMatching {
  recommended: number;
  shortlisted: number;
  primary: number;
  backup: number;
  offered: number;
  assigned: number;
}

export interface CrmOverviewAttention {
  pendingWorkers: number;
  requirementsNeedingMatching: number;
  requirementsNeedingAssignment: number;
  openComplaints: number;
  pendingBookings: number;
}

export interface CrmRecentRequirement {
  id: string;
  businessModel: BusinessModel;

  city: string;
  state?: string | null;

  joiningDate: string;
  requiredWorkerCount: number;

  assignmentMode: AssignmentMode;
  status: RequirementStatus;

  createdAt: string;
  updatedAt: string;

  category?: {
    id: string;
    name: string;
    slug: string;
  };

  subCategory?: {
    id: string;
    name: string;
    slug: string;
  };

  _count?: {
    candidates: number;
  };
}

export interface CrmRecentAssignment {
  id: string;
  requirementId: string;
  workerProfileId: string;

  assignedAt?: string | null;

  requirement: {
    id: string;

    city: string;
    state?: string | null;

    requiredWorkerCount: number;
    status: RequirementStatus;

    category?: {
      id: string;
      name: string;
    };

    subCategory?: {
      id: string;
      name: string;
    };
  };

  workerProfile?: PublicWorkerProfile;
}

export interface CrmOverview {
  requirements: CrmOverviewRequirements;

  matching: CrmOverviewMatching;

  attention: CrmOverviewAttention;

  recentRequirements: CrmRecentRequirement[];

  recentAssignments: CrmRecentAssignment[];
}

export interface CrmRequirementFilters {
  status?: RequirementStatus;
  search?: string;
  city?: string;
  categoryId?: string;
  subCategoryId?: string;
  page?: number;
  limit?: number;
}

// ── API response envelope types ────────────────────────────────────────────────

export interface ApiListResponse<T> {
  success: true;
  count: number;
  data: T[];
}

export interface ApiItemResponse<T> {
  success: true;
  data: T;
}
