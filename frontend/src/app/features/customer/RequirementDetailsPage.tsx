import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useParams, useNavigate } from 'react-router';
import { toast } from 'sonner';

import CustomerLayout from '../../layouts/CustomerLayout';
import PartnerLayout from '../../layouts/PartnerLayout';
import { useAuth } from '../../hooks/useAuth';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';

import { requirementService, matchingService } from '../../services/api';

import type {
  RequirementCandidate,
  RequirementCandidateStatus,
  RequirementStatus,
  ShiftTiming,
} from '../../types';
import { formatWorkerLocations } from '../../utils/workerLocations';

import {
  MapPin,
  CalendarDays,
  Wallet,
  Users,
  Star,
  RefreshCw,
  Layers,
  UserCheck,
  BriefcaseBusiness,
  CheckCircle2,
  User,
  ArrowLeft,
  Info,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

const REQUIREMENT_STATUS_STYLES: Record<RequirementStatus, string> = {
  DRAFT: 'bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300',
  OPEN: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
  MATCHING: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
  CUSTOMER_REVIEW: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300',
  FILLED: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300',
  IN_PROGRESS: 'bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300',
  COMPLETED: 'bg-black text-white dark:bg-white dark:text-black',
  CANCELLED: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300',
  EXPIRED: 'bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300',
};

const STATUS_STYLES: Record<RequirementCandidateStatus, string> = {
  RECOMMENDED:
    'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300',
  INTERESTED:
    'bg-cyan-100 dark:bg-cyan-900/20 text-cyan-700 dark:text-cyan-300',
  AVAILABILITY_CONFIRMED:
    'bg-sky-100 dark:bg-sky-900/20 text-sky-700 dark:text-sky-300',
  SHORTLISTED:
    'bg-blue-100 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300',
  PRIMARY:
    'bg-purple-100 dark:bg-purple-900/20 text-purple-700 dark:text-purple-300',
  BACKUP:
    'bg-amber-100 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300',
  CUSTOMER_ACCEPTED:
    'bg-indigo-100 dark:bg-indigo-900/20 text-indigo-700 dark:text-indigo-300',
  OFFERED:
    'bg-blue-100 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300',
  ASSIGNED:
    'bg-green-100 dark:bg-green-900/20 text-green-700 dark:text-green-300',
  FINAL_CONFIRMED:
    'bg-lime-100 dark:bg-lime-900/20 text-lime-700 dark:text-lime-300',
  JOINED:
    'bg-emerald-100 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300',
  ACTIVE_DUTY:
    'bg-teal-100 dark:bg-teal-900/20 text-teal-700 dark:text-teal-300',
  COMPLETED:
    'bg-black text-white dark:bg-white dark:text-black',
  REJECTED:
    'bg-red-100 dark:bg-red-900/20 text-red-700 dark:text-red-300',
  EXPIRED:
    'bg-neutral-100 dark:bg-neutral-800 text-neutral-400 dark:text-neutral-500',
};

// Coloured left edge so a candidate's state reads at a glance.
const STATUS_ACCENT: Record<RequirementCandidateStatus, string> = {
  RECOMMENDED: 'border-l-neutral-400 dark:border-l-neutral-600',
  INTERESTED: 'border-l-cyan-500',
  AVAILABILITY_CONFIRMED: 'border-l-sky-500',
  SHORTLISTED: 'border-l-blue-500',
  PRIMARY: 'border-l-purple-500',
  BACKUP: 'border-l-amber-500',
  CUSTOMER_ACCEPTED: 'border-l-indigo-500',
  OFFERED: 'border-l-blue-500',
  ASSIGNED: 'border-l-green-500',
  FINAL_CONFIRMED: 'border-l-lime-500',
  JOINED: 'border-l-emerald-500',
  ACTIVE_DUTY: 'border-l-teal-500',
  COMPLETED: 'border-l-black dark:border-l-white',
  REJECTED: 'border-l-red-500',
  EXPIRED: 'border-l-neutral-300 dark:border-l-neutral-700',
};

const ASSIGNABLE_STATUSES: RequirementCandidateStatus[] = [
  'RECOMMENDED',
  'SHORTLISTED',
  'PRIMARY',
  'BACKUP',
];

function scoreTone(score?: number | null) {
  if (score == null) return 'bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400';
  if (score >= 80) return 'bg-green-100 text-green-700 dark:bg-green-900/20 dark:text-green-300';
  if (score >= 60) return 'bg-amber-100 text-amber-700 dark:bg-amber-900/20 dark:text-amber-300';
  return 'bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300';
}

function formatAssignmentMode(mode: string) {
  switch (mode) {
    case 'PREFERRED_SINGLE':
      return 'Preferred Worker';

    case 'SINGLE_WITH_BACKUP':
      return 'Primary + Backup';

    case 'BULK_WORKFORCE':
      return 'Bulk Workforce';

    default:
      return mode;
  }
}

const SHIFT_TIMING_LABELS: Record<ShiftTiming, string> = {
  DAY: 'Day',
  NIGHT: 'Night',
  LIVE_IN_24_HOURS: 'Live-in / 24 Hours',
};

function RequirementInfo({
  label,
  children,
  className = '',
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`min-w-0 ${className}`}>
      <p className="text-xs text-neutral-500">{label}</p>
      <p className="mt-0.5 text-sm font-medium break-words">{children}</p>
    </div>
  );
}

function formatDateTime(value?: string | null) {
  return value
    ? new Date(value).toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : null;
}

/* Icon tile used for the key facts at the top of the page. */
function FactTile({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-lg bg-neutral-50 p-3 dark:bg-neutral-900/60">
      <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-white text-neutral-600 shadow-sm dark:bg-neutral-800 dark:text-neutral-300">
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0">
        <p className="text-xs text-neutral-500">{label}</p>
        <p className="text-sm font-semibold break-words">{children}</p>
      </div>
    </div>
  );
}

/* Section heading: icon, title, count and a one-line hint. */
function SectionHeader({
  icon: Icon,
  iconClass = 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300',
  title,
  count,
  hint,
}: {
  icon?: LucideIcon;
  iconClass?: string;
  title: string;
  count?: number;
  hint?: string;
}) {
  return (
    <CardHeader className="pb-3">
      <div className="flex items-center gap-3">
        {Icon && (
          <div className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg ${iconClass}`}>
            <Icon className="h-4 w-4" />
          </div>
        )}
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <CardTitle className="text-base">{title}</CardTitle>
            {count != null && (
              <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
                {count}
              </span>
            )}
          </div>
          {hint && <p className="mt-0.5 text-xs text-neutral-500">{hint}</p>}
        </div>
      </div>
    </CardHeader>
  );
}

export default function RequirementDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isPartner = user?.role === 'PARTNER';
  const PageLayout = isPartner ? PartnerLayout : CustomerLayout;
  const requirementsPath = isPartner ? '/partner/requirements' : '/customer/requirements';

  const {
    data: requirement,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['requirement', id],
    queryFn: () => requirementService.getById(id!),
    enabled: !!id,
  });

  const invalidate = () => {
    queryClient.invalidateQueries({
      queryKey: ['requirement', id],
    });
  };

  const openMutation = useMutation({
    mutationFn: () => requirementService.open(id!),

    onSuccess: () => {
      toast.success('Requirement opened');
      invalidate();
    },

    onError: (e: any) => {
      toast.error(
        e.response?.data?.message || 'Failed to open requirement'
      );
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => requirementService.cancel(id!),

    onSuccess: () => {
      toast.success('Requirement cancelled');
      invalidate();
    },

    onError: (e: any) => {
      toast.error(
        e.response?.data?.message || 'Failed to cancel requirement'
      );
    },
  });

  const acceptMutation = useMutation({
    mutationFn: (candidateId: string) => requirementService.acceptCandidate(id!, candidateId),
    onSuccess: () => {
      toast.success('Candidate accepted. The worker will confirm the assignment.');
      invalidate();
    },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Unable to accept this candidate'),
  });

  const replacementMutation = useMutation({
    mutationFn: ({ candidateId, reason }: { candidateId: string; reason: string }) =>
      matchingService.requestAssignmentReplacement(id!, candidateId, reason),
    onSuccess: async () => {
      toast.success('Replacement requested');
      await invalidate();
      await queryClient.invalidateQueries({ queryKey: ['partner-dashboard-summary'] });
    },
    onError: (e: any) => {
      toast.error(e.response?.data?.message || 'Failed to request replacement');
    },
  });

  const cancelReplacementMutation = useMutation({
    mutationFn: (replacementRequestId: string) =>
      matchingService.cancelAssignmentReplacement(id!, replacementRequestId),
    onSuccess: async () => {
      toast.success('Replacement request cancelled');
      await invalidate();
      await queryClient.invalidateQueries({ queryKey: ['partner-dashboard-summary'] });
    },
    onError: (e: any) => {
      toast.error(e.response?.data?.message || 'Failed to cancel replacement request');
    },
  });

  if (isLoading) {
    return (
      <PageLayout>
        <div className="flex items-center justify-center py-20 text-neutral-500">
          Loading requirement…
        </div>
      </PageLayout>
    );
  }

  if (isError || !requirement) {
    return (
      <PageLayout>
        <div className="max-w-2xl mx-auto text-center py-20 space-y-4">
          <div className="w-12 h-12 mx-auto rounded-full bg-neutral-100 dark:bg-neutral-900 flex items-center justify-center">
            <BriefcaseBusiness className="w-5 h-5 text-neutral-400" />
          </div>

          <div>
            <p className="font-semibold text-lg">
              Requirement not found
            </p>

            <p className="text-sm text-neutral-500 mt-1">
              This requirement may have been removed or is no longer
              available.
            </p>
          </div>

          <Button
            variant="outline"
            onClick={() => navigate(requirementsPath)}
          >
            Back to Requirements
          </Button>
        </div>
      </PageLayout>
    );
  }

  const candidates: RequirementCandidate[] = [
    ...(requirement.candidates ?? []),
  ].sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));

  const primaryCandidates = candidates.filter(
    (candidate) => candidate.status === 'PRIMARY'
  );

  const replacementRequests = requirement.replacementRequests ?? [];
  const replacedCandidateIds = new Set(
    replacementRequests
      .filter((request) => request.status === 'RESOLVED')
      .map((request) => request.currentAssignmentCandidateId)
  );
  const assignedCandidates = candidates.filter(
    (candidate) =>
      ['ASSIGNED', 'JOINED', 'ACTIVE_DUTY', 'COMPLETED'].includes(candidate.status) &&
      !replacedCandidateIds.has(candidate.id) &&
      ['CUSTOMER_REVIEW', 'FILLED', 'IN_PROGRESS', 'COMPLETED'].includes(requirement.status)
  );

  const customerAcceptedCandidates = candidates.filter((candidate) => candidate.status === 'CUSTOMER_ACCEPTED' || candidate.status === 'FINAL_CONFIRMED');

  const backupCandidates = candidates.filter(
    (candidate) => candidate.status === 'BACKUP'
  );

  const assignedCount = assignedCandidates.length;

  const preferredWorker = candidates.find(
    (candidate) =>
      candidate.workerProfileId ===
      requirement.preferredWorkerProfileId
  )?.workerProfile;

  const summaryMetrics = [
    { label: 'Candidates', value: String(candidates.length) },
    { label: 'Assigned', value: `${assignedCount} / ${requirement.requiredWorkerCount}` },
    { label: 'Primary', value: String(primaryCandidates.length) },
    { label: 'Backups', value: String(backupCandidates.length) },
  ];

  const assignCandidate = (candidate: RequirementCandidate) => acceptMutation.mutate(candidate.id);

  /* Replacement controls shown inside each confirmed assignment. */
  const renderReplacementControls = (candidate: RequirementCandidate) => {
    const activeRequest = replacementRequests.find(
      (request) =>
        request.currentAssignmentCandidateId === candidate.id &&
        ['OPEN', 'OFFERED'].includes(request.status)
    );
    const workerName = candidate.workerProfile?.user?.name ?? 'Worker';

    if (activeRequest) {
      return (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <Badge variant="outline">Replacement {activeRequest.status.toLowerCase()}</Badge>
          <Button
            size="sm"
            variant="outline"
            className="w-full sm:w-auto"
            onClick={() => cancelReplacementMutation.mutate(activeRequest.id)}
            disabled={cancelReplacementMutation.isPending}
          >
            Cancel request
          </Button>
        </div>
      );
    }

    if (['OPEN', 'MATCHING', 'FILLED'].includes(requirement.status)) {
      return (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-neutral-500">
            Stays active until a replacement accepts.
          </p>
          <Button
            size="sm"
            className="w-full sm:w-auto"
            disabled={replacementMutation.isPending}
            onClick={() => {
              const reason = window.prompt(`Why is a replacement needed for ${workerName}?`);
              if (reason?.trim()) replacementMutation.mutate({ candidateId: candidate.id, reason: reason.trim() });
            }}
          >
            Request replacement
          </Button>
        </div>
      );
    }

    return null;
  };

  const sectionProps = {
    onAssign: assignCandidate,
    assigning: acceptMutation.isPending,
    navigate,
  };

  return (
    <PageLayout>
      <div className="max-w-4xl mx-auto space-y-3 px-1 sm:px-0">

        {/* Back */}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate(-1)}
          className="-ml-2 gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </Button>

        {/* ============================================================
            REQUIREMENT HEADER
        ============================================================ */}

        <Card className="overflow-hidden">
          <CardHeader className="pb-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">

              <div className="min-w-0">

                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-xl sm:text-2xl break-words">
                    {requirement.subCategory?.name ??
                      'Worker Requirement'}
                  </CardTitle>

                  <Badge variant="outline">
                    {requirement.businessModel === 'REGULAR_EMPLOYMENT'
                      ? 'Regular Employment'
                      : requirement.businessModel === 'BULK_MANPOWER'
                        ? 'Bulk Manpower'
                        : requirement.businessModel === 'LIVE_IN_24_HOURS'
                          ? 'Live-in 24 Hours'
                          : 'Gig Work'}
                  </Badge>

                  <Badge className={REQUIREMENT_STATUS_STYLES[requirement.status]}>
                    {requirement.status}
                  </Badge>
                </div>

                {requirement.category?.name && (
                  <p className="mt-1 text-sm text-neutral-500">
                    {requirement.category.name}
                  </p>
                )}

              </div>

              <div className="flex flex-wrap gap-2 sm:flex-shrink-0">

                {requirement.status === 'DRAFT' && (
                  <Button size="sm" variant="outline" onClick={() => navigate(`${requirementsPath}/new`, { state: { editRequirement: requirement } })}>
                    Edit draft
                  </Button>
                )}

                {requirement.status === 'DRAFT' && (
                  <Button
                    size="sm"
                    onClick={() => openMutation.mutate()}
                    disabled={openMutation.isPending}
                  >
                    {openMutation.isPending
                      ? 'Opening…'
                      : 'Open Requirement'}
                  </Button>
                )}

                {['DRAFT', 'OPEN', 'MATCHING', 'CUSTOMER_REVIEW', 'EXPIRED'].includes(requirement.status) && (
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => cancelMutation.mutate()}
                    disabled={cancelMutation.isPending}
                  >
                    {cancelMutation.isPending
                      ? 'Cancelling…'
                      : 'Cancel'}
                  </Button>
                )}

              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            <p className="text-xs text-neutral-500">Requirement ID: <span className="font-mono font-medium text-neutral-700 dark:text-neutral-300">{requirement.id}</span></p>

            {/* Key facts */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <FactTile icon={MapPin} label="Location">
                {requirement.city}
                {requirement.state ? `, ${requirement.state}` : ''}
              </FactTile>

              <FactTile icon={CalendarDays} label="Joining Date">
                {new Date(requirement.joiningDate).toLocaleDateString()}
              </FactTile>

              <FactTile icon={Users} label="Required Workers">
                {requirement.requiredWorkerCount}
              </FactTile>

              <FactTile icon={Wallet} label="Budget">
                {requirement.minBudget != null || requirement.maxBudget != null
                  ? `₹${requirement.minBudget ?? 0} – ₹${requirement.maxBudget ?? 'No maximum'}`
                  : requirement.salaryBudget != null ? `₹${requirement.salaryBudget}` : 'Not specified'}
              </FactTile>
            </div>

            {/* Other details */}
            <div className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-neutral-200 pt-4 dark:border-neutral-800 sm:grid-cols-4">
              <RequirementInfo label="Address" className="col-span-2">
                {[requirement.address, requirement.area, requirement.city, requirement.state, requirement.pinCode].filter(Boolean).join(', ') || 'Not specified'}
              </RequirementInfo>

              <RequirementInfo label="Customer">{requirement.customer?.name ?? 'Account owner'}</RequirementInfo>
              <RequirementInfo label="Registered mobile">{requirement.customer?.phone ?? 'Not specified'}</RequirementInfo>
              <RequirementInfo label="WhatsApp">{requirement.customerWhatsAppNumber ?? 'Not specified'}</RequirementInfo>
              <RequirementInfo label="Customer type">{requirement.customerType ?? 'Not specified'}</RequirementInfo>

              <RequirementInfo label="Minimum Experience">
                {requirement.minExperience} yr
                {requirement.minExperience === 1 ? '' : 's'}
              </RequirementInfo>

              <RequirementInfo label="Shift Timing">
                {requirement.shiftTiming
                  ? SHIFT_TIMING_LABELS[requirement.shiftTiming] ??
                    requirement.shiftTiming
                  : 'Not specified'}
              </RequirementInfo>

              <RequirementInfo label="Employment Types" className="col-span-2">
                {requirement.employmentTypes.length > 0
                  ? requirement.employmentTypes
                      .map((type) => type.replace(/_/g, ' '))
                      .join(', ')
                  : 'Not specified'}
              </RequirementInfo>

              <RequirementInfo label="Work Mode">
                {requirement.workMode
                  ? requirement.workMode.replace(/_/g, ' ')
                  : 'Not specified'}
              </RequirementInfo>

              <RequirementInfo label="Work Geography">
                {requirement.workGeography
                  ? requirement.workGeography.replace(/_/g, ' ')
                  : 'Not specified'}
              </RequirementInfo>

              {requirement.preferredCountries.length > 0 && (
                <RequirementInfo label="Preferred Countries">
                  {requirement.preferredCountries.join(', ')}
                </RequirementInfo>
              )}

              <RequirementInfo label="Assignment Mode">
                {formatAssignmentMode(requirement.assignmentMode)}
              </RequirementInfo>

              <RequirementInfo label="Backup Pool Size">
                {requirement.backupPoolSize}
              </RequirementInfo>

              {requirement.preferredWorkerProfileId && (
                <RequirementInfo label="Preferred Worker" className="col-span-2">
                  {preferredWorker?.user?.name ??
                    'Preferred worker selected'}
                  {preferredWorker?.experience != null &&
                    ` · ${preferredWorker.experience} years experience`}
                  {(preferredWorker?.city || preferredWorker?.state) &&
                    ` · ${[preferredWorker.city, preferredWorker.state]
                      .filter(Boolean)
                      .join(', ')}`}
                </RequirementInfo>
              )}
            </div>

            {requirement.details && <div className="border-t border-neutral-200 pt-4 dark:border-neutral-800">
              <h2 className="mb-3 text-sm font-semibold">Requirement details</h2>
              <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                {requirement.details.jobRole && <RequirementInfo label="Job role">{requirement.details.jobRole}</RequirementInfo>}
                {requirement.details.dutyType && <RequirementInfo label="Duty type">{requirement.details.dutyType.replace(/_/g, ' ')}</RequirementInfo>}
                {requirement.details.workingHours && <RequirementInfo label="Working hours">{requirement.details.workingHours.replace(/_/g, '–')} hours</RequirementInfo>}
                {requirement.details.shiftPreferences?.length ? <RequirementInfo label="Shift preferences">{requirement.details.shiftPreferences.join(', ')}</RequirementInfo> : null}
                {requirement.details.requiredSkills?.length ? <RequirementInfo label="Required skills">{requirement.details.requiredSkills.join(', ')}</RequirementInfo> : null}
                {requirement.details.qualification && <RequirementInfo label="Qualification">{requirement.details.qualification}</RequirementInfo>}
                {requirement.details.serviceType && <RequirementInfo label="Service type">{requirement.details.serviceType.replace(/_/g, ' ')}</RequirementInfo>}
                {requirement.details.scheduleEndDate && <RequirementInfo label="Schedule end">{new Date(requirement.details.scheduleEndDate).toLocaleDateString()}</RequirementInfo>}
                {requirement.details.preferredTimeSlot && <RequirementInfo label="Preferred time">{requirement.details.preferredTimeSlot}</RequirementInfo>}
                {requirement.details.requiredUnits != null && <RequirementInfo label="Hours / visits / sessions">{requirement.details.requiredUnits}</RequirementInfo>}
                {requirement.details.paymentBasis && <RequirementInfo label="Payment basis">{requirement.details.paymentBasis.replace(/_/g, ' ')}</RequirementInfo>}
                {requirement.details.dutyCategory && <RequirementInfo label="Live-in duty">{requirement.details.dutyCategory.replace(/_/g, ' ')}</RequirementInfo>}
                {requirement.details.patientAge != null && <RequirementInfo label="Patient or family age">{requirement.details.patientAge}</RequirementInfo>}
                {requirement.details.patientGender && <RequirementInfo label="Patient or family gender">{requirement.details.patientGender}</RequirementInfo>}
                {requirement.details.careResponsibilities?.length ? <RequirementInfo label="Responsibilities">{requirement.details.careResponsibilities.map((value) => value.replace(/_/g, ' ')).join(', ')}</RequirementInfo> : null}
                {requirement.details.nightAssistance !== undefined && <RequirementInfo label="Night assistance">{requirement.details.nightAssistance ? 'Needed' : 'Not needed'}</RequirementInfo>}
                {requirement.details.description && <RequirementInfo label="Description" className="col-span-2 sm:col-span-3">{requirement.details.description}</RequirementInfo>}
                {requirement.details.specialInstructions && <RequirementInfo label="Special instructions" className="col-span-2 sm:col-span-3">{requirement.details.specialInstructions}</RequirementInfo>}
                {requirement.details.interviewInstructions && <RequirementInfo label="Interview instructions" className="col-span-2 sm:col-span-3">{requirement.details.interviewInstructions}</RequirementInfo>}
                {requirement.details.equipmentRequirements && <RequirementInfo label="Equipment requirements">{requirement.details.equipmentRequirements}</RequirementInfo>}
                {requirement.details.materialsRequirements && <RequirementInfo label="Materials requirements">{requirement.details.materialsRequirements}</RequirementInfo>}
                {requirement.details.healthRequirements && <RequirementInfo label="Health or care requirements" className="col-span-2 sm:col-span-3">{requirement.details.healthRequirements}</RequirementInfo>}
              </div>
            </div>}

          </CardContent>
        </Card>

        {/* ============================================================
            MATCHING SUMMARY
        ============================================================ */}

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {summaryMetrics.map((metric) => (
            <div
              key={metric.label}
              className="rounded-lg border border-neutral-200 px-3 py-2.5 dark:border-neutral-800"
            >
              <p className="text-xs text-neutral-500">{metric.label}</p>
              <p className="mt-0.5 text-xl font-bold leading-tight">{metric.value}</p>
            </div>
          ))}
        </div>

        {/* ============================================================
            MATCHING CONTROLS
        ============================================================ */}

        {/* ============================================================
            CONFIRMED ASSIGNMENTS (with replacement controls)
        ============================================================ */}

        <Card>
          <SectionHeader
            icon={CheckCircle2}
            iconClass="bg-green-100 text-green-600 dark:bg-green-900/20 dark:text-green-300"
            title="Confirmed Assignments"
            count={assignedCandidates.length}
          />
          <CardContent className="space-y-2">
            {assignedCandidates.length === 0 ? (
              <p className="text-sm text-neutral-500">
                None yet. Replacement options appear after a worker accepts an assignment.
              </p>
            ) : (
              assignedCandidates.map((candidate) => (
                <CandidateCard
                  key={candidate.id}
                  candidate={candidate}
                  onAssign={() => undefined}
                  assigning={acceptMutation.isPending}
                  navigate={navigate}
                  footer={renderReplacementControls(candidate)}
                />
              ))
            )}
          </CardContent>
        </Card>

        <CandidateSection
          title="Accepted by you"
          hint="Waiting for each worker's final confirmation."
          icon={CheckCircle2}
          candidates={customerAcceptedCandidates}
          {...sectionProps}
        />

        <CandidateSection
          title="Primary candidates"
          hint="Best candidates for this requirement."
          icon={UserCheck}
          iconClass="bg-purple-100 text-purple-600 dark:bg-purple-900/20 dark:text-purple-300"
          candidates={primaryCandidates}
          {...sectionProps}
        />

        <CandidateSection
          title="Backup Pool"
          hint="Available if the primary worker cannot continue."
          icon={Layers}
          iconClass="bg-amber-100 text-amber-600 dark:bg-amber-900/20 dark:text-amber-300"
          candidates={backupCandidates}
          {...sectionProps}
        />

        {/* ============================================================
            REPLACEMENT HISTORY
        ============================================================ */}

        {replacementRequests.length > 0 && (
          <Card>
            <SectionHeader
              title="Replacement History"
              count={replacementRequests.length}
            />
            <CardContent className="space-y-2">
              {replacementRequests.map((request) => (
                <div key={request.id} className="rounded-lg bg-neutral-50 px-3 py-2 text-sm dark:bg-neutral-900">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={request.status === 'RESOLVED' ? 'default' : request.status === 'CANCELLED' ? 'secondary' : 'outline'}>{request.status.toLowerCase()}</Badge>
                    <span>{request.currentAssignmentCandidate?.workerProfile.user.name ?? 'Original worker'}</span>
                    {request.replacementCandidate && <span>→ {request.replacementCandidate.workerProfile.user.name}</span>}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* ============================================================
            HOW MATCHING WORKS
        ============================================================ */}

        <div className="flex items-start gap-2 px-1 pb-2 text-xs leading-relaxed text-neutral-500">
          <Info className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
          <p>
            <span className="font-medium text-neutral-600 dark:text-neutral-300">How matching works: </span>
            Workers first respond to the opportunity and confirm availability. NearPassway admins verify candidates and prepare primary and backup choices. You accept your preferred worker, then the worker confirms before assignment.
          </p>
        </div>

        {!!requirement.activity?.length && (
          <Card>
            <SectionHeader title="Requirement history" count={requirement.activity.length} />
            <CardContent className="space-y-3">
              {requirement.activity.map((event) => (
                <div key={event.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 pb-2 last:border-0 last:pb-0 dark:border-neutral-800">
                  <div>
                    <p className="text-sm font-medium">{event.action.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (letter) => letter.toUpperCase())}</p>
                    {event.previousStatus && event.newStatus && <p className="text-xs text-neutral-500">{event.previousStatus.replace(/_/g, ' ')} → {event.newStatus.replace(/_/g, ' ')}</p>}
                  </div>
                  <time className="text-xs text-neutral-500">{formatDateTime(event.createdAt)}</time>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

      </div>
    </PageLayout>
  );
}


/* ================================================================
   CANDIDATE SECTION
================================================================ */

function CandidateSection({
  title,
  hint,
  icon,
  iconClass,
  candidates,
  onAssign,
  assigning,
  navigate,
}: {
  title: string;
  hint?: string;
  icon?: LucideIcon;
  iconClass?: string;
  candidates: RequirementCandidate[];
  onAssign: (candidate: RequirementCandidate) => void;
  assigning: boolean;
  navigate: ReturnType<typeof useNavigate>;
}) {
  if (candidates.length === 0) return null;

  return (
    <Card>
      <SectionHeader
        icon={icon}
        iconClass={iconClass}
        title={title}
        count={candidates.length}
        hint={hint}
      />
      <CardContent className="space-y-2">
        {candidates.map((candidate) => (
          <CandidateCard
            key={candidate.id}
            candidate={candidate}
            onAssign={() => onAssign(candidate)}
            assigning={assigning}
            navigate={navigate}
          />
        ))}
      </CardContent>
    </Card>
  );
}


/* ================================================================
   CANDIDATE CARD
================================================================ */

function CandidateCard({
  candidate,
  onAssign,
  assigning,
  navigate,
  footer,
}: {
  candidate: RequirementCandidate;
  onAssign: () => void;
  assigning: boolean;
  navigate: ReturnType<typeof useNavigate>;
  footer?: React.ReactNode;
}) {
  const { user } = useAuth();
  const worker = candidate.workerProfile;

  const skillNames = [...(worker?.skills ?? [])]
    .map((skill) => skill.subCategory?.name)
    .filter((name): name is string => Boolean(name))
    .sort((a, b) => a.localeCompare(b));

  const canAssign =
    ASSIGNABLE_STATUSES.includes(candidate.status) &&
    !!worker;

  const matchReasons = candidate.matchReason
    ?.split(',')
    .map((reason) => reason.trim())
    .filter(Boolean) ?? [];

  const showProfile = !!worker && user?.role !== 'PARTNER';
  const showActions = showProfile || canAssign;

  return (
    <div
      className={`rounded-lg border border-l-4 border-neutral-200 p-3 transition-colors hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-900/50 ${STATUS_ACCENT[candidate.status]}`}
    >

      <div className="flex items-start gap-3">

        {/* Avatar */}
        {worker?.profilePhotoUrl ? (
          <img
            src={worker.profilePhotoUrl}
            alt={worker.user?.name ?? 'Worker'}
            className="h-11 w-11 flex-shrink-0 rounded-full border border-neutral-200 object-cover dark:border-neutral-700"
          />
        ) : (
          <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full bg-neutral-100 dark:bg-neutral-800">
            <User className="h-5 w-5 text-neutral-400" />
          </div>
        )}

        {/* Worker details */}
        <div className="min-w-0 flex-1">

          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold break-words">
              {worker?.user?.name ?? 'Unknown worker'}
            </span>
            <Badge className={`text-xs ${STATUS_STYLES[candidate.status]}`}>
              {candidate.status}
            </Badge>
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-500">
            {worker && formatWorkerLocations(worker) && (
              <span className="flex items-center gap-1">
                <MapPin className="h-3 w-3" />
                {formatWorkerLocations(worker)}
              </span>
            )}
            {worker?.experience != null && (
              <span>{worker.experience} yrs experience</span>
            )}
            {worker?.rating != null && worker.rating > 0 && (
              <span className="flex items-center gap-1">
                <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />
                {worker.rating.toFixed(1)}
              </span>
            )}
            {worker?.isAvailable && (
              <span className="text-green-600 dark:text-green-400">Available</span>
            )}
          </div>

          {skillNames.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {skillNames.slice(0, 4).map((skill) => (
                <Badge key={skill} variant="secondary" className="text-xs">
                  {skill}
                </Badge>
              ))}
              {skillNames.length > 4 && (
                <Badge variant="outline" className="text-xs">
                  +{skillNames.length - 4}
                </Badge>
              )}
            </div>
          )}

          {matchReasons.length > 0 && (
            <div className="mt-2.5">
              <p className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Why matched
              </p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {matchReasons.map((reason) => (
                  <span
                    key={reason}
                    className="inline-flex items-center gap-1 rounded-md bg-neutral-100 px-2 py-0.5 text-xs text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                  >
                    <CheckCircle2 className="h-3 w-3 flex-shrink-0 text-green-500" />
                    {reason}
                  </span>
                ))}
              </div>
            </div>
          )}

          {(candidate.offeredAt || candidate.acceptedAt || candidate.assignedAt) && (
            <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-500">
              {candidate.offeredAt && (
                <span>Offered: {formatDateTime(candidate.offeredAt)}</span>
              )}
              {candidate.acceptedAt && (
                <span>Accepted: {formatDateTime(candidate.acceptedAt)}</span>
              )}
              {candidate.assignedAt && (
                <span>Assigned: {formatDateTime(candidate.assignedAt)}</span>
              )}
            </div>
          )}

          {candidate.status === 'OFFERED' && (
            <p className="mt-2 text-xs font-medium text-blue-700 dark:text-blue-300">
              Waiting for the worker to accept this offer.
            </p>
          )}

        </div>

        {/* Match score */}
        <div className={`flex-shrink-0 rounded-lg px-3 py-2 text-center ${scoreTone(candidate.matchScore)}`}>
          <p className="text-lg font-bold leading-none">
            {candidate.matchScore != null
              ? `${candidate.matchScore}%`
              : '—'}
          </p>
          <p className="mt-1 text-xs opacity-80">match</p>
        </div>

      </div>

      {/* Actions */}
      {showActions && (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:justify-end">

          {showProfile && worker && (
            <Button
              variant="outline"
              size="sm"
              className="w-full sm:w-auto"
              onClick={() =>
                navigate(`/customer/workers/${worker.id}`)
              }
            >
              View Profile
            </Button>
          )}

          {canAssign && (
            <Button
              size="sm"
              className="w-full gap-1.5 sm:w-auto"
              onClick={onAssign}
              disabled={assigning}
            >
              <UserCheck className="h-3.5 w-3.5" />

              {assigning ? 'Accepting…' : 'Accept worker'}
            </Button>
          )}

        </div>
      )}

      {/* Optional footer (used for replacement controls) */}
      {footer && (
        <div className="mt-3 border-t border-neutral-200 pt-3 dark:border-neutral-800">
          {footer}
        </div>
      )}

    </div>
  );
}
