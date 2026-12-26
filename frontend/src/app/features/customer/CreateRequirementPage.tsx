import { useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useLocation } from 'react-router';
import { toast } from 'sonner';
import CustomerLayout from '../../layouts/CustomerLayout';
import PartnerLayout from '../../layouts/PartnerLayout';
import { useAuth } from '../../hooks/useAuth';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { Textarea } from '../../components/ui/textarea';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '../../components/ui/select';
import { categoryService, requirementService } from '../../services/api';
import type {
  BusinessModel,
  Category,
  SubCategory,
  CreateRequirementPayload,
  EmploymentType,
  WorkMode,
  WorkGeography,
  ShiftTiming,
  Worker,
  Requirement,
} from '../../types';
import { BriefcaseBusiness, ClipboardList, MapPin, Calendar, Users, IndianRupee } from 'lucide-react';

const EMPLOYMENT_TYPES: { value: EmploymentType; label: string }[] = [
  { value: 'PERMANENT', label: 'Permanent' },
  { value: 'CONTRACT', label: 'Contract' },
  { value: 'PART_TIME', label: 'Part-Time' },
  { value: 'FULL_TIME', label: 'Full-Time' },
  { value: 'TEMPORARY', label: 'Temporary' },
];

const BULK_EMPLOYMENT_TYPES: { value: EmploymentType; label: string }[] = [
  { value: 'PERMANENT', label: 'Bulk Permanent' },
  { value: 'CONTRACT', label: 'Bulk Contract' },
  { value: 'TEMPORARY', label: 'Bulk Temporary' },
];

const COUNTRY_OPTIONS = [
  'United States', 'United Kingdom', 'Canada', 'Australia',
  'Germany', 'United Arab Emirates', 'Singapore', 'Japan', 'Other',
];

interface RequirementForm {
  categoryId: string;
  subCategoryId: string;
  customerType?: 'INDIVIDUAL' | 'BUSINESS';
  customerWhatsAppNumber?: string;
  city: string;
  state?: string;
  area?: string;
  address?: string;
  pinCode?: string;
  jobRole: string;
  description: string;
  specialInstructions?: string;
  shiftTiming?: ShiftTiming;
  salaryBudget?: number;
  minBudget?: number;
  maxBudget?: number;
  minExperience?: number;
  preferredWorkerGender?: 'MALE' | 'FEMALE' | 'OTHER';
  minWorkerAge?: number;
  maxWorkerAge?: number;
  joiningDate: string;
  requiredWorkerCount?: number;
  employmentTypes?: EmploymentType[];
  workMode?: WorkMode;
  workGeography?: WorkGeography;
  preferredCountries?: string[];
  backupPoolSize?: number;
  dutyType?: 'FULL_TIME' | 'PART_TIME' | 'DAY' | 'NIGHT' | 'ROTATIONAL';
  workingHours?: '3_4' | '4_6' | '8_10' | '10_12';
  shiftPreferences?: Array<'DAY' | 'NIGHT' | 'ROTATIONAL' | 'FLEXIBLE'>;
  requiredSkillsText?: string;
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
  patientGender?: 'MALE' | 'FEMALE' | 'OTHER';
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

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader><CardTitle className="text-lg">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
}

export default function CreateRequirementPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const location = useLocation();
  const { user } = useAuth();
  const editingRequirement: Requirement | undefined = location.state?.editRequirement;
  const isPartner = user?.role === 'PARTNER';
  const PageLayout = isPartner ? PartnerLayout : CustomerLayout;
  const [selectedModel, setSelectedModel] = useState<BusinessModel | null>(editingRequirement?.businessModel ?? null);
  const [isReviewingBulk, setIsReviewingBulk] = useState(false);
  const [bulkReviewPayload, setBulkReviewPayload] = useState<CreateRequirementPayload | null>(null);
  const [formStep, setFormStep] = useState(0);
  const isBulkManpower = selectedModel === 'BULK_MANPOWER';
  const isGigWork = selectedModel === 'GIG_WORK';
  const isLiveIn = selectedModel === 'LIVE_IN_24_HOURS';
  // Optional: customer may arrive here from a worker's profile with a
  // preferred worker already chosen (mirrors CreateBookingPage's pattern).
  const preferredWorker: Worker | undefined = location.state?.worker;

  const { register, handleSubmit, control, watch, setValue, setError, clearErrors, reset, trigger, formState: { errors } } =
    useForm<RequirementForm>({
      defaultValues: {
        joiningDate: editingRequirement?.joiningDate ? new Date(editingRequirement.joiningDate).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
        customerType: editingRequirement?.customerType ?? 'INDIVIDUAL',
        customerWhatsAppNumber: editingRequirement?.customerWhatsAppNumber ?? user?.phone ?? '',
        categoryId: editingRequirement?.categoryId ?? '',
        subCategoryId: editingRequirement?.subCategoryId ?? '',
        city: editingRequirement?.city ?? '',
        state: editingRequirement?.state ?? '',
        area: editingRequirement?.area ?? '',
        address: editingRequirement?.address ?? '',
        pinCode: editingRequirement?.pinCode ?? '',
        employmentTypes: editingRequirement?.employmentTypes ?? [],
        preferredCountries: editingRequirement?.preferredCountries ?? [],
        backupPoolSize: editingRequirement?.backupPoolSize ?? 2,
        requiredWorkerCount: editingRequirement?.requiredWorkerCount ?? 1,
        salaryBudget: editingRequirement?.salaryBudget ?? undefined,
        minBudget: editingRequirement?.minBudget ?? undefined,
        maxBudget: editingRequirement?.maxBudget ?? undefined,
        minExperience: editingRequirement?.minExperience ?? 0,
        preferredWorkerGender: editingRequirement?.preferredWorkerGender ?? undefined,
        minWorkerAge: editingRequirement?.minWorkerAge ?? undefined,
        maxWorkerAge: editingRequirement?.maxWorkerAge ?? undefined,
        shiftTiming: editingRequirement?.shiftTiming ?? undefined,
        workMode: editingRequirement?.workMode ?? undefined,
        workGeography: editingRequirement?.workGeography ?? undefined,
        jobRole: editingRequirement?.details?.jobRole ?? '',
        description: editingRequirement?.details?.description ?? '',
        specialInstructions: editingRequirement?.details?.specialInstructions ?? '',
        dutyType: editingRequirement?.details?.dutyType,
        workingHours: editingRequirement?.details?.workingHours,
        shiftPreferences: editingRequirement?.details?.shiftPreferences ?? [],
        requiredSkillsText: editingRequirement?.details?.requiredSkills?.join(', ') ?? '',
        qualification: editingRequirement?.details?.qualification ?? '',
        interviewInstructions: editingRequirement?.details?.interviewInstructions ?? '',
        serviceType: editingRequirement?.details?.serviceType,
        scheduleEndDate: editingRequirement?.details?.scheduleEndDate ?? '',
        preferredTimeSlot: editingRequirement?.details?.preferredTimeSlot ?? '',
        requiredUnits: editingRequirement?.details?.requiredUnits,
        paymentBasis: editingRequirement?.details?.paymentBasis,
        equipmentRequirements: editingRequirement?.details?.equipmentRequirements ?? '',
        materialsRequirements: editingRequirement?.details?.materialsRequirements ?? '',
        workerPreference: editingRequirement?.details?.workerPreference ?? '',
        dutyCategory: editingRequirement?.details?.dutyCategory,
        patientAge: editingRequirement?.details?.patientAge,
        patientGender: editingRequirement?.details?.patientGender,
        healthRequirements: editingRequirement?.details?.healthRequirements ?? '',
        careResponsibilities: editingRequirement?.details?.careResponsibilities ?? [],
        foodProvided: editingRequirement?.details?.foodProvided ?? false,
        accommodationProvided: editingRequirement?.details?.accommodationProvided ?? false,
        transportProvided: editingRequirement?.details?.transportProvided ?? false,
        separateRoom: editingRequirement?.details?.separateRoom ?? false,
        foodFacility: editingRequirement?.details?.foodFacility ?? false,
        bathroomFacility: editingRequirement?.details?.bathroomFacility ?? false,
        joiningPreference: editingRequirement?.details?.joiningPreference ?? 'SCHEDULED',
        sleepingArrangements: editingRequirement?.details?.sleepingArrangements ?? '',
        restPreference: editingRequirement?.details?.restPreference ?? '',
        weeklyOffPreference: editingRequirement?.details?.weeklyOffPreference ?? '',
        reliefArrangements: editingRequirement?.details?.reliefArrangements ?? '',
        nightAssistance: editingRequirement?.details?.nightAssistance,
      },
    });

  const { data: categoriesData } = useQuery<Category[]>({
    queryKey: ['categories', isPartner ? 'all' : 'visible', 'name'],
    queryFn: () => isPartner ? categoryService.getAll('name') : categoryService.getVisible('name'),
  });
  const categories: Category[] = [...(categoriesData ?? [])].sort((a, b) => a.name.localeCompare(b.name));

  const categoryId = watch('categoryId');
  const selectedEmploymentTypes = watch('employmentTypes') ?? [];
  const selectedCountries = watch('preferredCountries') ?? [];
  const workGeography = watch('workGeography');
  const selectedShiftPreferences = watch('shiftPreferences') ?? [];
  const selectedCareResponsibilities = watch('careResponsibilities') ?? [];
  const dutyCategory = watch('dutyCategory');

  const selectedCategory = categories.find((c) => c.id === categoryId);
  const subCategoryOptions: SubCategory[] = [...(selectedCategory?.subCategories ?? [])].sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  const createMutation = useMutation({
    mutationFn: (payload: CreateRequirementPayload) => editingRequirement
      ? requirementService.update(editingRequirement.id, payload)
      : requirementService.create(payload),
    onSuccess: (requirement) => {
      toast.success(editingRequirement ? 'Requirement updated successfully.' : 'Requirement created successfully!');
      void queryClient.invalidateQueries({ queryKey: ['customer-requirements'] });
      navigate(`${isPartner ? '/partner' : '/customer'}/requirements/${requirement.id}`);
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to create requirement');
    },
  });

  const onSubmit = (data: RequirementForm) => {
    if (isBulkManpower && (
      !data.employmentTypes ||
      data.employmentTypes.length !== 1 ||
      !BULK_EMPLOYMENT_TYPES.some((type) => type.value === data.employmentTypes?.[0])
    )) {
      setError('employmentTypes', { type: 'validate', message: 'Choose one bulk employment arrangement' });
      return;
    }

    if (!selectedModel) return;
    if (!isBulkManpower && (!data.jobRole?.trim() || (data.description?.trim().length ?? 0) < 10)) {
      toast.error("Enter the job role and a description of at least 10 characters.");
      return;
    }
    if (selectedModel === 'REGULAR_EMPLOYMENT') {
      if (!data.employmentTypes?.length || !data.dutyType || !data.workingHours || !data.shiftPreferences?.length) {
        toast.error("Complete the employment type, duty type, working hours and shift preferences.");
        return;
      }
    }
    if (isGigWork && (!data.serviceType || !data.scheduleEndDate || !data.paymentBasis ||
      new Date(`${data.scheduleEndDate}T00:00:00`).getTime() < new Date(`${data.joiningDate}T00:00:00`).getTime())) {
      toast.error("Complete the gig service type, payment basis and a valid schedule end date.");
      return;
    }
    if (isLiveIn && (!data.dutyCategory || !data.careResponsibilities?.length || data.nightAssistance === undefined)) {
      toast.error("Choose the Live-in duty category, responsibilities and night assistance requirement.");
      return;
    }
    if (preferredWorker && isGigWork && Number(data.requiredWorkerCount ?? 1) !== 1) {
      toast.error("A preferred worker requirement can request one provider.");
      return;
    }

    const optionalNumber = (value: unknown) => value === undefined || value === null || value === '' || Number.isNaN(Number(value)) ? undefined : Number(value);
    const payload: CreateRequirementPayload = {
      businessModel: selectedModel!,
      categoryId: data.categoryId,
      subCategoryId: data.subCategoryId,
      city: data.city,
      state: data.state || undefined,
      area: data.area || undefined,
      address: data.address || undefined,
      pinCode: data.pinCode || undefined,
      customerWhatsAppNumber: data.customerWhatsAppNumber || user?.phone || undefined,
      customerType: data.customerType,
      shiftTiming: isLiveIn ? 'LIVE_IN_24_HOURS' : data.shiftTiming || undefined,
      salaryBudget: optionalNumber(data.salaryBudget),
      minBudget: optionalNumber(data.minBudget),
      maxBudget: optionalNumber(data.maxBudget),
      minExperience: optionalNumber(data.minExperience) ?? 0,
      preferredWorkerGender: data.preferredWorkerGender,
      minWorkerAge: optionalNumber(data.minWorkerAge),
      maxWorkerAge: optionalNumber(data.maxWorkerAge),
      joiningDate: data.joiningDate,
      requiredWorkerCount: isBulkManpower || isGigWork ? Number(data.requiredWorkerCount ?? 1) : 1,
      employmentTypes: (selectedModel === 'REGULAR_EMPLOYMENT' || isBulkManpower) && data.employmentTypes?.length
        ? data.employmentTypes
        : undefined,
      workMode: isBulkManpower ? undefined : data.workMode || undefined,
      workGeography: isBulkManpower ? undefined : data.workGeography || undefined,
      preferredCountries: isBulkManpower ? undefined : data.preferredCountries && data.preferredCountries.length > 0 ? data.preferredCountries : undefined,
      assignmentMode: isBulkManpower ? 'BULK_WORKFORCE' : preferredWorker ? 'PREFERRED_SINGLE' : editingRequirement?.assignmentMode === 'PREFERRED_SINGLE' ? 'PREFERRED_SINGLE' : 'SINGLE_WITH_BACKUP',
      backupPoolSize: isBulkManpower ? Number(data.backupPoolSize ?? 0) : preferredWorker ? undefined : Number(data.backupPoolSize ?? editingRequirement?.backupPoolSize ?? 2),
      preferredWorkerProfileId: isBulkManpower ? undefined : preferredWorker?.id ?? editingRequirement?.preferredWorkerProfileId ?? undefined,
      details: isBulkManpower ? undefined : {
        jobRole: data.jobRole.trim(),
        description: data.description.trim(),
        specialInstructions: data.specialInstructions?.trim() || undefined,
        ...(selectedModel === 'REGULAR_EMPLOYMENT' && {
          dutyType: data.dutyType,
          workingHours: data.workingHours,
          shiftPreferences: data.shiftPreferences,
          requiredSkills: data.requiredSkillsText?.split(',').map((skill) => skill.trim()).filter(Boolean),
          qualification: data.qualification?.trim() || undefined,
          foodProvided: data.foodProvided,
          accommodationProvided: data.accommodationProvided,
          transportProvided: data.transportProvided,
          joiningPreference: data.joiningPreference,
          interviewInstructions: data.interviewInstructions?.trim() || undefined,
        }),
        ...(isGigWork && {
          serviceType: data.serviceType,
          scheduleEndDate: data.scheduleEndDate,
          preferredTimeSlot: data.preferredTimeSlot?.trim() || undefined,
          requiredUnits: optionalNumber(data.requiredUnits),
          paymentBasis: data.paymentBasis,
          equipmentRequirements: data.equipmentRequirements?.trim() || undefined,
          materialsRequirements: data.materialsRequirements?.trim() || undefined,
          workerPreference: data.workerPreference?.trim() || undefined,
        }),
        ...(isLiveIn && {
          dutyCategory: data.dutyCategory,
          patientAge: optionalNumber(data.patientAge),
          patientGender: data.patientGender,
          healthRequirements: data.healthRequirements?.trim() || undefined,
          careResponsibilities: data.careResponsibilities,
          separateRoom: data.separateRoom,
          sleepingArrangements: data.sleepingArrangements?.trim() || undefined,
          foodFacility: data.foodFacility,
          bathroomFacility: data.bathroomFacility,
          restPreference: data.restPreference?.trim() || undefined,
          weeklyOffPreference: data.weeklyOffPreference?.trim() || undefined,
          reliefArrangements: data.reliefArrangements?.trim() || undefined,
          nightAssistance: data.nightAssistance,
        }),
      },
    };
    setBulkReviewPayload(payload);
    setIsReviewingBulk(true);
  };

  if (!selectedModel) {
    const choices: {
      model: BusinessModel;
      title: string;
      subtitle: string;
      description: string;
      available: boolean;
    }[] = [
      {
        model: 'REGULAR_EMPLOYMENT',
        title: 'Regular Employment',
        subtitle: 'Hire Staff',
        description: 'Hire one person for a permanent, contract, temporary, full-time or part-time role.',
        available: true,
      },
      {
        model: 'GIG_WORK',
        title: 'Gig Work',
        subtitle: 'Post an Opportunity',
        description: 'Publish a service opportunity and review interested workers before choosing one.',
        available: true,
      },
      {
        model: 'BULK_MANPOWER',
        title: 'Bulk Manpower',
        subtitle: 'Hire a Team',
        description: 'Request multiple workers for a team or workforce need.',
        available: true,
      },
      {
        model: 'LIVE_IN_24_HOURS',
        title: 'Live-in 24 Hours',
        subtitle: 'Hire Live-in Staff',
        description: 'Find a worker who has selected the dedicated 24-hour Live-in preference.',
        available: true,
      },
    ];

    return (
      <PageLayout>
        <div className="mx-auto max-w-4xl space-y-6 px-1 sm:px-0">
          <div>
            <p className="text-sm font-medium text-neutral-500">Create a requirement</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">What do you need?</h1>
            <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
              Choose the type of work so we can use the right workflow.
            </p>
          </div>

          {preferredWorker && (
            <Card className="border-neutral-200 dark:border-neutral-800">
              <CardContent className="flex items-center gap-3 p-4">
                <Users className="h-5 w-5 text-neutral-500" />
                <p className="text-sm">Selected worker: <span className="font-semibold">{preferredWorker.user?.name}</span></p>
              </CardContent>
            </Card>
          )}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {choices.map((choice) => (
              <button
                key={choice.model}
                type="button"
                disabled={!choice.available}
                onClick={() => {
                  if (choice.model === 'BULK_MANPOWER') {
                    setValue('requiredWorkerCount', 2);
                    setValue('backupPoolSize', 0);
                    setValue('employmentTypes', []);
                    setValue('workMode', undefined);
                    setValue('workGeography', undefined);
                    setIsReviewingBulk(false);
                    setBulkReviewPayload(null);
                  }
                  setFormStep(0);
                  if (choice.model === 'LIVE_IN_24_HOURS') {
                    setValue('shiftTiming', 'LIVE_IN_24_HOURS');
                  }
                  setSelectedModel(choice.model);
                }}
                className={`rounded-xl border p-5 text-left transition-colors ${choice.available
                  ? 'border-neutral-300 hover:border-neutral-900 hover:bg-neutral-50 dark:border-neutral-700 dark:hover:border-neutral-300 dark:hover:bg-neutral-900'
                  : 'cursor-not-allowed border-neutral-200 bg-neutral-50/70 text-neutral-500 dark:border-neutral-800 dark:bg-neutral-900/40 dark:text-neutral-500'}`}
              >
                <BriefcaseBusiness className="h-6 w-6" />
                <h2 className="mt-4 text-lg font-semibold text-neutral-900 dark:text-neutral-100">{choice.title}</h2>
                <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-neutral-500">{choice.subtitle}</p>
                <p className="mt-2 min-h-12 text-sm text-neutral-600 dark:text-neutral-400">{choice.description}</p>
                <p className="mt-4 text-xs font-medium">{choice.available ? 'Continue' : 'Coming soon'}</p>
              </button>
            ))}
          </div>
        </div>
      </PageLayout>
    );
  }

  return (
    <PageLayout>
      <div className="max-w-2xl mx-auto space-y-6 px-1 sm:px-0">
        {
          <Button type="button" variant="ghost" className="-ml-2" onClick={() => {
            if (editingRequirement) {
              navigate(`${isPartner ? '/partner' : '/customer'}/requirements/${editingRequirement.id}`);
              return;
            }
            setSelectedModel(null);
            setIsReviewingBulk(false);
            setBulkReviewPayload(null);
            setFormStep(0);
            reset();
          }}>
            ← Back to business models
          </Button>
        }
        <div className="flex items-start gap-3">
          <div className="hidden sm:flex w-11 h-11 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 items-center justify-center flex-shrink-0">
            <ClipboardList className="w-5 h-5 text-neutral-700 dark:text-neutral-300" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              {isBulkManpower
                ? 'Bulk Manpower – Team Hiring'
                : isGigWork
                  ? 'Gig Work – Service Opportunity'
                  : isLiveIn
                    ? 'Live-in 24 Hours – Staff Hiring'
                    : 'Regular Employment – Staff Hiring'}
            </h1>
            <p className="text-neutral-600 dark:text-neutral-400 mt-1 text-sm sm:text-base">
              {isBulkManpower
                ? 'Request one group of workers for the same role, work location, shift and employment arrangement.'
                : isGigWork
                  ? 'Publish a service opportunity. Workers can express interest, and you can review candidates after Admin verification.'
                  : isLiveIn
                    ? 'Find workers who selected the dedicated 24-hour Live-in employment preference.'
                    : "Tell us what kind of worker(s) you need — we'll match and assign candidates."}
            </p>
          </div>
        </div>

        {preferredWorker && !isBulkManpower && (
          <Card className="border-neutral-200 dark:border-neutral-800">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">
                Preferred Worker
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between gap-4">
                <p className="font-semibold text-lg">{preferredWorker.user?.name}</p>
              </div>
            </CardContent>
          </Card>
        )}

        <form onSubmit={handleSubmit(onSubmit)}>
          {!isReviewingBulk && <Card><CardContent className="p-4">
            <div className="mb-2 flex items-center justify-between text-xs font-medium text-neutral-500"><span>{formStep === 0 ? 'Step 1 of 2 · Customer and role' : 'Step 2 of 2 · Work details'}</span><span>{formStep === 0 ? '50%' : '100%'}</span></div>
            <div className="h-1.5 overflow-hidden rounded bg-neutral-200 dark:bg-neutral-800"><div className="h-full bg-neutral-900 transition-all dark:bg-neutral-100" style={{ width: formStep === 0 ? '50%' : '100%' }} /></div>
          </CardContent></Card>}
          {!isReviewingBulk && <fieldset disabled={isReviewingBulk} className="m-0 min-w-0 space-y-6 border-0 p-0">
          {formStep === 0 && <>
          <Section title="Customer details">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2"><Label htmlFor="customerName">Customer name</Label><Input id="customerName" value={user?.name ?? ''} readOnly aria-readonly="true" /></div>
              <div className="space-y-2"><Label htmlFor="registeredMobile">Registered mobile</Label><Input id="registeredMobile" value={user?.phone ?? ''} readOnly aria-readonly="true" /></div>
              <div className="space-y-2"><Label>Customer type</Label><Controller name="customerType" control={control} defaultValue="INDIVIDUAL" render={({ field }) => <Select value={field.value ?? 'INDIVIDUAL'} onValueChange={field.onChange}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="INDIVIDUAL">Individual</SelectItem><SelectItem value="BUSINESS">Business</SelectItem></SelectContent></Select>} /></div>
              <div className="space-y-2"><Label htmlFor="customerWhatsAppNumber">WhatsApp number</Label><Input id="customerWhatsAppNumber" type="tel" placeholder="Registered mobile or another number" {...register('customerWhatsAppNumber', { pattern: { value: /^(?:[6-9]\d{9}|\+?[1-9]\d{9,14})$/, message: 'Enter a valid WhatsApp number' } })} /><p className="text-xs text-neutral-500">Prefilled with your registered mobile. You can change it.</p>{errors.customerWhatsAppNumber && <p className="text-xs text-red-500">{errors.customerWhatsAppNumber.message}</p>}</div>
            </div>
          </Section>
          <Section title="Role">
            <div className="space-y-2">
              <Label>Category <span className="text-red-500">*</span></Label>
              <Controller
                name="categoryId"
                control={control}
                rules={{ required: 'Please select a category' }}
                render={({ field }) => (
                  <Select
                    onValueChange={(v) => { field.onChange(v); setValue('subCategoryId', ''); }}
                    value={field.value ?? ''}
                  >
                    <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                    <SelectContent>
                      {categories.map((cat) => (
                        <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.categoryId && <p className="text-sm text-red-500">{errors.categoryId.message}</p>}
            </div>

            <div className="space-y-2">
              <Label>Work Type <span className="text-red-500">*</span></Label>
              <Controller
                name="subCategoryId"
                control={control}
                rules={{ required: 'Please select a work type' }}
                render={({ field }) => (
                  <Select onValueChange={field.onChange} value={field.value ?? ''} disabled={!categoryId}>
                    <SelectTrigger><SelectValue placeholder="Select work type" /></SelectTrigger>
                    <SelectContent>
                      {subCategoryOptions.map((sub) => (
                        <SelectItem key={sub.id} value={sub.id}>{sub.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.subCategoryId && <p className="text-sm text-red-500">{errors.subCategoryId.message}</p>}
            </div>
          </Section>

          <Section title={isBulkManpower ? 'Common Work Location' : 'Location'}>
            {isBulkManpower && <p className="text-sm text-neutral-600 dark:text-neutral-400">All requested workers share this work location.</p>}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="city" className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-neutral-500" /> City <span className="text-red-500">*</span>
                </Label>
                <Input id="city" placeholder="Enter city" {...register('city', {
                  required: 'City is required',
                  ...(isBulkManpower ? { validate: (value) => value.trim().length >= 2 || 'Enter a valid work city' } : {}),
                })} />
                {errors.city && <p className="text-sm text-red-500">{errors.city.message}</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="state">State</Label>
                <Input id="state" placeholder="Enter state" {...register('state')} />
              </div>
              {!isBulkManpower && <div className="space-y-2"><Label htmlFor="area">Area / locality</Label><Input id="area" placeholder="Area or locality" {...register('area')} /></div>}
              {!isBulkManpower && <div className="space-y-2"><Label htmlFor="pinCode">PIN code</Label><Input id="pinCode" inputMode="numeric" maxLength={6} placeholder="6-digit PIN code" {...register('pinCode', { pattern: { value: /^\d{6}$/, message: 'Enter a 6-digit PIN code' } })} />{errors.pinCode && <p className="text-xs text-red-500">{errors.pinCode.message}</p>}</div>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="address">Address</Label>
              <Textarea id="address" placeholder="Full address" {...register('address')} />
            </div>
          </Section>
          </>}

          {formStep === 1 && <>
          <Section title={isBulkManpower ? 'Bulk Work Details' : 'Role Details'}>
            {!isBulkManpower && <div className="space-y-4">
              <div className="space-y-2"><Label htmlFor="jobRole">Job role <span className="text-red-500">*</span></Label><Input id="jobRole" placeholder="e.g. Home nurse, cook, electrician" {...register('jobRole', { required: 'Enter the job role', minLength: { value: 2, message: 'Enter at least 2 characters' } })} />{errors.jobRole && <p className="text-xs text-red-500">{errors.jobRole.message}</p>}</div>
              <div className="space-y-2"><Label htmlFor="description">Requirement description <span className="text-red-500">*</span></Label><Textarea id="description" rows={4} placeholder="Describe the work and what a successful hire or service should include." {...register('description', { required: 'Describe the requirement', minLength: { value: 10, message: 'Enter at least 10 characters' }, maxLength: { value: 3000, message: 'Keep the description under 3000 characters' } })} />{errors.description && <p className="text-xs text-red-500">{errors.description.message}</p>}</div>
              <div className="space-y-2"><Label htmlFor="specialInstructions">Special instructions</Label><Textarea id="specialInstructions" rows={2} maxLength={2000} placeholder="Anything else the worker should know" {...register('specialInstructions')} /></div>
            </div>}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {isBulkManpower && (
                <div className="space-y-2">
                  <Label htmlFor="requiredWorkerCount">Total workers required <span className="text-red-500">*</span></Label>
                  <Input
                    id="requiredWorkerCount"
                    type="number"
                    min={2}
                    step={1}
                    {...register('requiredWorkerCount', {
                      valueAsNumber: true,
                      required: 'Enter the total number of workers',
                      min: { value: 2, message: 'Bulk Manpower requires at least two workers' },
                      validate: (value) => Number.isInteger(value) || 'Enter a whole number of workers',
                    })}
                  />
                  {errors.requiredWorkerCount && <p className="text-sm text-red-500">{errors.requiredWorkerCount.message}</p>}
                </div>
              )}
              {isGigWork && <div className="space-y-2"><Label htmlFor="requiredWorkerCount">Number of service providers <span className="text-red-500">*</span></Label><Input id="requiredWorkerCount" type="number" min={1} max={10000} step={1} {...register('requiredWorkerCount', { setValueAs: (value) => value === '' ? 1 : Number(value), min: { value: 1, message: 'Request at least one provider' }, validate: (value) => Number.isInteger(value) || 'Enter a whole number' })} />{errors.requiredWorkerCount && <p className="text-xs text-red-500">{errors.requiredWorkerCount.message}</p>}</div>}
              <div className="space-y-2">
                <Label htmlFor="joiningDate" className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-neutral-500" /> Joining Date <span className="text-red-500">*</span>
                </Label>
                <Input id="joiningDate" type="date" {...register('joiningDate', { required: 'Joining date is required' })} />
                {errors.joiningDate && <p className="text-sm text-red-500">{errors.joiningDate.message}</p>}
              </div>
              {!isLiveIn && <div className="space-y-2">
                <Label>{isBulkManpower ? 'Common shift for all workers' : 'Shift Timing'}{isBulkManpower && <span className="text-red-500"> *</span>}</Label>
                <Controller
                  name="shiftTiming"
                  control={control}
                  rules={isBulkManpower ? { required: 'Choose the common shift' } : undefined}
                  render={({ field }) => (
                    <Select
                      onValueChange={field.onChange}
                      value={field.value ?? ''}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Not specified" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="DAY">Day</SelectItem>
                        <SelectItem value="NIGHT">Night</SelectItem>
                        <SelectItem value="LIVE_IN_24_HOURS">
                          Live-in / 24 Hours
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
                {errors.shiftTiming && <p className="text-sm text-red-500">{errors.shiftTiming.message}</p>}
              </div>}
              {isBulkManpower && <div className="space-y-2">
                <Label htmlFor="salaryBudget" className="flex items-center gap-1.5">
                  <IndianRupee className="w-3.5 h-3.5 text-neutral-500" /> {isBulkManpower || isGigWork ? 'Budget (optional)' : 'Salary Budget (₹/month)'}
                </Label>
                <Input id="salaryBudget" type="number" min={isBulkManpower ? 0.01 : undefined} placeholder="e.g. 15000" {...register('salaryBudget', {
                  valueAsNumber: true,
                  ...(isBulkManpower ? { min: { value: 0.01, message: 'Budget must be positive when provided' } } : {}),
                })} />
                {errors.salaryBudget && <p className="text-sm text-red-500">{errors.salaryBudget.message}</p>}
              </div>}
              <div className="space-y-2">
                <Label htmlFor="minExperience">Minimum Experience (years)</Label>
                <Input id="minExperience" type="number" min={isBulkManpower ? 0 : undefined} step={isBulkManpower ? 'any' : undefined} placeholder="e.g. 2" {...register('minExperience', isBulkManpower
                  ? {
                      setValueAs: (value) => value === '' ? undefined : Number(value),
                      min: { value: 0, message: 'Minimum experience cannot be negative' },
                    }
                  : { valueAsNumber: true })} />
                {errors.minExperience && <p className="text-sm text-red-500">{errors.minExperience.message}</p>}
              </div>
              {!isBulkManpower && <>
                <div className="space-y-2"><Label>{isGigWork ? 'Minimum budget (₹)' : 'Minimum monthly salary (₹)'}</Label><Input type="number" min={0} {...register('minBudget', { setValueAs: (value) => value === '' ? undefined : Number(value), min: { value: 0, message: 'Budget cannot be negative' } })} /></div>
                <div className="space-y-2"><Label>{isGigWork ? 'Maximum budget (₹)' : 'Maximum monthly salary (₹)'}</Label><Input type="number" min={0} {...register('maxBudget', { setValueAs: (value) => value === '' ? undefined : Number(value), min: { value: 0, message: 'Budget cannot be negative' } })} /></div>
              </>}
              {!isBulkManpower && <div className="space-y-2">
                <Label>Work Mode</Label>
                <Controller
                  name="workMode"
                  control={control}
                  render={({ field }) => (
                    <Select onValueChange={field.onChange} value={field.value ?? ''}>
                      <SelectTrigger><SelectValue placeholder="Not specified" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ON_SITE">On-site</SelectItem>
                        <SelectItem value="REMOTE">Remote</SelectItem>
                        <SelectItem value="HYBRID">Hybrid</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>}
              {!isBulkManpower && <div className="space-y-2">
                <Label>Work Geography</Label>
                <Controller
                  name="workGeography"
                  control={control}
                  render={({ field }) => (
                    <Select
                      onValueChange={(v) => {
                        field.onChange(v);
                        if (v === 'DOMESTIC') setValue('preferredCountries', []);
                      }}
                      value={field.value ?? ''}
                    >
                      <SelectTrigger><SelectValue placeholder="Not specified" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="DOMESTIC">Domestic</SelectItem>
                        <SelectItem value="INTERNATIONAL">International</SelectItem>
                        <SelectItem value="BOTH">Domestic and international</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>}
            </div>

            {!isBulkManpower && (workGeography === 'INTERNATIONAL' || workGeography === 'BOTH') && (
              <div className="space-y-2">
                <Label>Preferred Countries</Label>
                <div className="flex flex-wrap gap-2">
                  {COUNTRY_OPTIONS.map((country) => {
                    const selected = selectedCountries.includes(country);
                    return (
                      <button
                        key={country}
                        type="button"
                        onClick={() => {
                          const updated = selected
                            ? selectedCountries.filter((c) => c !== country)
                            : [...selectedCountries, country];
                          setValue('preferredCountries', updated);
                        }}
                        className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${
                          selected
                            ? 'bg-black dark:bg-white text-white dark:text-black border-black dark:border-white'
                            : 'bg-transparent text-neutral-600 dark:text-neutral-400 border-neutral-300 dark:border-neutral-600 hover:border-neutral-500'
                        }`}
                      >
                        {country}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {(selectedModel === 'REGULAR_EMPLOYMENT' || isBulkManpower) && <div className="space-y-2">
              <Label>{isBulkManpower ? 'Common employment arrangement' : 'Employment Types'}{isBulkManpower && <span className="text-red-500"> *</span>}</Label>
              {isBulkManpower && <p className="text-sm text-neutral-500">Choose one arrangement for every worker in this group.</p>}
              <div className="flex flex-wrap gap-2">
                {(isBulkManpower ? BULK_EMPLOYMENT_TYPES : EMPLOYMENT_TYPES).map((type) => {
                  const selected = selectedEmploymentTypes.includes(type.value);
                  return (
                    <button
                      key={type.value}
                      type="button"
                      onClick={() => {
                        const updated = isBulkManpower
                          ? selected ? [] : [type.value]
                          : selected
                            ? selectedEmploymentTypes.filter((t) => t !== type.value)
                            : [...selectedEmploymentTypes, type.value];
                        setValue('employmentTypes', updated);
                        clearErrors('employmentTypes');
                      }}
                      className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${
                        selected
                          ? 'bg-black dark:bg-white text-white dark:text-black border-black dark:border-white'
                          : 'bg-transparent text-neutral-600 dark:text-neutral-400 border-neutral-300 dark:border-neutral-600 hover:border-neutral-500'
                      }`}
                    >
                      {type.label}
                    </button>
                  );
                })}
              </div>
              {errors.employmentTypes && <p className="text-sm text-red-500">{errors.employmentTypes.message}</p>}
            </div>}
          </Section>

          {selectedModel === 'REGULAR_EMPLOYMENT' && <Section title="Regular employment preferences">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2"><Label htmlFor="dutyType">Duty type <span className="text-red-500">*</span></Label><select id="dutyType" className="h-10 w-full rounded-md border bg-background px-3" {...register('dutyType', { required: 'Select a duty type' })}><option value="">Choose duty type</option><option value="FULL_TIME">Full-time</option><option value="PART_TIME">Part-time</option><option value="DAY">Day</option><option value="NIGHT">Night</option><option value="ROTATIONAL">Rotational</option></select>{errors.dutyType && <p className="text-xs text-red-500">{errors.dutyType.message}</p>}</div>
              <div className="space-y-2"><Label htmlFor="workingHours">Working hours <span className="text-red-500">*</span></Label><select id="workingHours" className="h-10 w-full rounded-md border bg-background px-3" {...register('workingHours', { required: 'Select working hours' })}><option value="">Choose hours</option><option value="3_4">3–4 hours</option><option value="4_6">4–6 hours</option><option value="8_10">8–10 hours</option><option value="10_12">10–12 hours</option></select>{errors.workingHours && <p className="text-xs text-red-500">{errors.workingHours.message}</p>}</div>
              <div className="space-y-2"><Label htmlFor="preferredWorkerGender">Preferred worker gender</Label><select id="preferredWorkerGender" className="h-10 w-full rounded-md border bg-background px-3" {...register('preferredWorkerGender', { setValueAs: (value) => value || undefined })}><option value="">No preference</option><option value="FEMALE">Female</option><option value="MALE">Male</option><option value="OTHER">Other</option></select></div>
              <div className="space-y-2"><Label htmlFor="requiredSkillsText">Required skills (comma-separated)</Label><Input id="requiredSkillsText" placeholder="Patient care, cooking, driving" {...register('requiredSkillsText')} /></div>
              <div className="space-y-2"><Label htmlFor="qualification">Qualification</Label><Input id="qualification" placeholder="Education or certificate" {...register('qualification')} /></div>
              <div className="space-y-2"><Label htmlFor="joiningPreference">Joining</Label><select id="joiningPreference" className="h-10 w-full rounded-md border bg-background px-3" {...register('joiningPreference')}><option value="SCHEDULED">Scheduled</option><option value="IMMEDIATE">Immediate</option></select></div>
              <div className="space-y-2"><Label htmlFor="foodProvided">Food facility</Label><select id="foodProvided" className="h-10 w-full rounded-md border bg-background px-3" {...register('foodProvided', { setValueAs: (value) => value === 'true' })}><option value="false">Not provided</option><option value="true">Provided</option></select></div>
              <div className="space-y-2"><Label htmlFor="accommodationProvided">Accommodation</Label><select id="accommodationProvided" className="h-10 w-full rounded-md border bg-background px-3" {...register('accommodationProvided', { setValueAs: (value) => value === 'true' })}><option value="false">Not provided</option><option value="true">Provided</option></select></div>
              <div className="space-y-2"><Label htmlFor="transportProvided">Transport</Label><select id="transportProvided" className="h-10 w-full rounded-md border bg-background px-3" {...register('transportProvided', { setValueAs: (value) => value === 'true' })}><option value="false">Not provided</option><option value="true">Provided</option></select></div>
              <div className="space-y-2 sm:col-span-2"><Label htmlFor="interviewInstructions">Interview instructions</Label><Textarea id="interviewInstructions" {...register('interviewInstructions')} /></div>
            </div>
            <div className="space-y-2"><Label>Shift preferences <span className="text-red-500">*</span></Label><div className="flex flex-wrap gap-2">{(['DAY', 'NIGHT', 'ROTATIONAL', 'FLEXIBLE'] as const).map((shift) => { const active = selectedShiftPreferences.includes(shift); return <button key={shift} type="button" onClick={() => setValue('shiftPreferences', active ? selectedShiftPreferences.filter((value) => value !== shift) : [...selectedShiftPreferences, shift])} className={`rounded-full border px-3 py-1.5 text-sm ${active ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black' : 'border-neutral-300 text-neutral-600 dark:border-neutral-700 dark:text-neutral-400'}`}>{shift}</button>; })}</div></div>
          </Section>}

          {isGigWork && <Section title="Gig service and schedule">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2"><Label htmlFor="serviceType">Service type <span className="text-red-500">*</span></Label><select id="serviceType" className="h-10 w-full rounded-md border bg-background px-3" {...register('serviceType', { required: 'Select a service type' })}><option value="">Choose service type</option><option value="ONE_TIME">One-time</option><option value="HOURLY">Hourly</option><option value="SESSION">Session</option><option value="HALF_DAY">Half-day</option><option value="FULL_DAY">Full-day</option><option value="DAILY">Daily</option><option value="MULTIPLE_VISITS">Multiple visits</option><option value="WEEKLY">Weekly</option><option value="MONTHLY_PACKAGE">Monthly package</option></select>{errors.serviceType && <p className="text-xs text-red-500">{errors.serviceType.message}</p>}</div>
              <div className="space-y-2"><Label htmlFor="scheduleEndDate">Schedule end date <span className="text-red-500">*</span></Label><Input id="scheduleEndDate" type="date" {...register('scheduleEndDate', { required: 'Enter an end date' })} />{errors.scheduleEndDate && <p className="text-xs text-red-500">{errors.scheduleEndDate.message}</p>}</div>
              <div className="space-y-2"><Label htmlFor="preferredTimeSlot">Preferred time slot</Label><Input id="preferredTimeSlot" placeholder="Morning, 9 AM–1 PM, flexible" {...register('preferredTimeSlot')} /></div>
              <div className="space-y-2"><Label htmlFor="requiredUnits">Hours, visits or sessions</Label><Input id="requiredUnits" type="number" min={1} {...register('requiredUnits', { setValueAs: (value) => value === '' ? undefined : Number(value) })} /></div>
              <div className="space-y-2"><Label htmlFor="paymentBasis">Payment basis <span className="text-red-500">*</span></Label><select id="paymentBasis" className="h-10 w-full rounded-md border bg-background px-3" {...register('paymentBasis', { required: 'Select a payment basis' })}><option value="">Choose basis</option><option value="PER_VISIT">Per visit</option><option value="SESSION">Session</option><option value="HOUR">Hour</option><option value="DAY">Day</option><option value="WEEK">Week</option><option value="MONTH">Month</option><option value="PACKAGE">Package</option></select>{errors.paymentBasis && <p className="text-xs text-red-500">{errors.paymentBasis.message}</p>}</div>
              <div className="space-y-2"><Label htmlFor="preferredWorkerGender">Preferred worker gender</Label><select id="preferredWorkerGender" className="h-10 w-full rounded-md border bg-background px-3" {...register('preferredWorkerGender', { setValueAs: (value) => value || undefined })}><option value="">No preference</option><option value="FEMALE">Female</option><option value="MALE">Male</option><option value="OTHER">Other</option></select></div>
              <div className="space-y-2"><Label htmlFor="equipmentRequirements">Equipment requirements</Label><Textarea id="equipmentRequirements" {...register('equipmentRequirements')} /></div>
              <div className="space-y-2"><Label htmlFor="materialsRequirements">Materials requirements</Label><Textarea id="materialsRequirements" {...register('materialsRequirements')} /></div>
              <div className="space-y-2 sm:col-span-2"><Label htmlFor="workerPreference">Experience and worker preference criteria</Label><Textarea id="workerPreference" placeholder="Minimum experience, required skills, or other preference" {...register('workerPreference')} /></div>
            </div>
          </Section>}

          {isLiveIn && <Section title="Live-in care, facilities and rest">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2"><Label htmlFor="dutyCategory">Duty category <span className="text-red-500">*</span></Label><select id="dutyCategory" className="h-10 w-full rounded-md border bg-background px-3" {...register('dutyCategory', { required: 'Select a duty category' })}><option value="">Choose category</option><option value="PATIENT_CARE">Patient care</option><option value="GDA">GDA</option><option value="NURSE">Nurse</option><option value="ELDER_CARE">Elder care</option><option value="BABY_CARE">Baby care</option><option value="JAPA_MAID">Japa maid</option><option value="COOK">Cook</option><option value="DOMESTIC_HELPER">Domestic helper</option><option value="CARETAKER">Caretaker</option><option value="COUPLE_CARETAKER">Couple caretaker</option></select>{errors.dutyCategory && <p className="text-xs text-red-500">{errors.dutyCategory.message}</p>}</div>
              <div className="space-y-2"><Label htmlFor="patientAge">Patient or family age (if relevant)</Label><Input id="patientAge" type="number" min={0} max={120} {...register('patientAge', { setValueAs: (value) => value === '' ? undefined : Number(value) })} /></div>
              <div className="space-y-2"><Label htmlFor="patientGender">Patient or family gender (if relevant)</Label><select id="patientGender" className="h-10 w-full rounded-md border bg-background px-3" {...register('patientGender', { setValueAs: (value) => value || undefined })}><option value="">Not specified</option><option value="FEMALE">Female</option><option value="MALE">Male</option><option value="OTHER">Other</option></select></div>
              {['PATIENT_CARE', 'GDA', 'NURSE', 'ELDER_CARE'].includes(dutyCategory ?? '') && <div className="space-y-2 sm:col-span-2"><Label htmlFor="healthRequirements">Health or care requirements</Label><Textarea id="healthRequirements" placeholder="Only add information relevant to the selected care category." {...register('healthRequirements')} /></div>}
              <div className="space-y-2"><Label htmlFor="separateRoom">Separate room</Label><select id="separateRoom" className="h-10 w-full rounded-md border bg-background px-3" {...register('separateRoom', { setValueAs: (value) => value === 'true' })}><option value="false">Not provided</option><option value="true">Provided</option></select></div>
              <div className="space-y-2"><Label htmlFor="sleepingArrangements">Sleeping arrangements</Label><Input id="sleepingArrangements" {...register('sleepingArrangements')} /></div>
              <div className="space-y-2"><Label htmlFor="foodFacility">Food</Label><select id="foodFacility" className="h-10 w-full rounded-md border bg-background px-3" {...register('foodFacility', { setValueAs: (value) => value === 'true' })}><option value="false">Not provided</option><option value="true">Provided</option></select></div>
              <div className="space-y-2"><Label htmlFor="bathroomFacility">Bathroom</Label><select id="bathroomFacility" className="h-10 w-full rounded-md border bg-background px-3" {...register('bathroomFacility', { setValueAs: (value) => value === 'true' })}><option value="false">Not available</option><option value="true">Available</option></select></div>
              <div className="space-y-2"><Label htmlFor="restPreference">Rest preference</Label><Input id="restPreference" {...register('restPreference')} /></div>
              <div className="space-y-2"><Label htmlFor="weeklyOffPreference">Weekly-off preference</Label><Input id="weeklyOffPreference" {...register('weeklyOffPreference')} /></div>
              <div className="space-y-2"><Label htmlFor="reliefArrangements">Relief arrangements</Label><Input id="reliefArrangements" {...register('reliefArrangements')} /></div>
              <div className="space-y-2"><Label>Night assistance needed <span className="text-red-500">*</span></Label><Controller name="nightAssistance" control={control} rules={{ validate: (value) => value !== undefined || 'Specify whether night assistance is needed' }} render={({ field }) => <Select value={field.value === undefined ? '' : field.value ? 'YES' : 'NO'} onValueChange={(value) => field.onChange(value === 'YES')}><SelectTrigger><SelectValue placeholder="Choose yes or no" /></SelectTrigger><SelectContent><SelectItem value="YES">Yes</SelectItem><SelectItem value="NO">No</SelectItem></SelectContent></Select>} />{errors.nightAssistance && <p className="text-xs text-red-500">{errors.nightAssistance.message}</p>}</div>
            </div>
            <div className="space-y-2"><Label>Responsibilities <span className="text-red-500">*</span></Label><div className="flex flex-wrap gap-2">{([['PERSONAL_CARE', 'Personal care'], ['FEEDING', 'Feeding'], ['BATHING', 'Bathing'], ['MOBILITY_ASSISTANCE', 'Mobility assistance'], ['MONITORING', 'Monitoring'], ['BABY_CARE', 'Baby care'], ['COOKING', 'Cooking'], ['CLEANING', 'Cleaning']] as const).map(([value, label]) => { const active = selectedCareResponsibilities.includes(value); return <button key={value} type="button" onClick={() => setValue('careResponsibilities', active ? selectedCareResponsibilities.filter((item) => item !== value) : [...selectedCareResponsibilities, value])} className={`rounded-full border px-3 py-1.5 text-sm ${active ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black' : 'border-neutral-300 text-neutral-600 dark:border-neutral-700 dark:text-neutral-400'}`}>{label}</button>; })}</div></div>
          </Section>}

          <Section title={isBulkManpower ? 'Matching and backup pool' : 'Candidate matching'}>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              {isBulkManpower
                ? 'We will build a pool for the requested workers plus the backup count. Each worker must confirm before they are assigned.'
                : isGigWork
                  ? 'Workers can review this opportunity and express interest. Admin verifies and shortlists candidates before customer selection.'
                  : 'We’ll match eligible workers first. Admin reviews interested and available candidates before you choose.'}
            </p>
            {(isBulkManpower || !preferredWorker) && (
              <div className="space-y-2">
                <Label htmlFor="backupPoolSize">{isBulkManpower ? 'Backup worker count (optional)' : 'Backup Pool Size'}</Label>
                <Input
                  id="backupPoolSize"
                  type="number"
                  min={0}
                  step={1}
                  {...register('backupPoolSize', isBulkManpower
                    ? {
                        setValueAs: (value) => value === '' ? 0 : Number(value),
                        min: { value: 0, message: 'Backup count cannot be negative' },
                        validate: (value) => Number.isInteger(value) || 'Enter a whole number of backups',
                      }
                    : { setValueAs: (value) => value === '' ? 2 : Number(value) })}
                />
                {errors.backupPoolSize && <p className="text-sm text-red-500">{errors.backupPoolSize.message}</p>}
              </div>
            )}
          </Section>

          </>}
          </fieldset>}

          {!isBulkManpower && isReviewingBulk && bulkReviewPayload && <Card className="border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900">
            <CardHeader className="pb-2"><CardTitle className="text-base">Review requirement</CardTitle></CardHeader>
            <CardContent className="space-y-1 text-sm">
              <p><strong>Customer:</strong> {user?.name} · {user?.phone}</p>
              {bulkReviewPayload.customerWhatsAppNumber && <p><strong>WhatsApp:</strong> {bulkReviewPayload.customerWhatsAppNumber}</p>}
              <p><strong>Role:</strong> {bulkReviewPayload.details?.jobRole} · {selectedCategory?.name} / {subCategoryOptions.find((item) => item.id === bulkReviewPayload.subCategoryId)?.name}</p>
              <p><strong>Workers / providers:</strong> {bulkReviewPayload.requiredWorkerCount}</p>
              <p><strong>Location:</strong> {[bulkReviewPayload.address, bulkReviewPayload.area, bulkReviewPayload.city, bulkReviewPayload.state, bulkReviewPayload.pinCode].filter(Boolean).join(', ')}</p>
              <p><strong>Start date:</strong> {bulkReviewPayload.joiningDate}</p>
              {bulkReviewPayload.details?.scheduleEndDate && <p><strong>End date:</strong> {bulkReviewPayload.details.scheduleEndDate}</p>}
              {bulkReviewPayload.details?.dutyType && <p><strong>Duty:</strong> {bulkReviewPayload.details.dutyType.replace(/_/g, ' ')} · {bulkReviewPayload.details.workingHours?.replace(/_/g, '–')} hours</p>}
              {bulkReviewPayload.details?.serviceType && <p><strong>Service:</strong> {bulkReviewPayload.details.serviceType.replace(/_/g, ' ')} · {bulkReviewPayload.details.paymentBasis?.replace(/_/g, ' ')}</p>}
              {bulkReviewPayload.details?.dutyCategory && <p><strong>Live-in duty:</strong> {bulkReviewPayload.details.dutyCategory.replace(/_/g, ' ')}</p>}
              <p><strong>Budget:</strong> {bulkReviewPayload.minBudget !== undefined || bulkReviewPayload.maxBudget !== undefined ? `₹${bulkReviewPayload.minBudget ?? '0'} – ₹${bulkReviewPayload.maxBudget ?? 'No maximum'}` : 'Not specified'}</p>
              <p><strong>Minimum experience:</strong> {bulkReviewPayload.minExperience ?? 0} years</p>
              {bulkReviewPayload.details?.description && <p className="pt-2"><strong>Description:</strong> {bulkReviewPayload.details.description}</p>}
              {bulkReviewPayload.details?.specialInstructions && <p><strong>Special instructions:</strong> {bulkReviewPayload.details.specialInstructions}</p>}
            </CardContent>
          </Card>}

          {isBulkManpower && isReviewingBulk && bulkReviewPayload && (
            <Card className="border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900">
              <CardHeader className="pb-2"><CardTitle className="text-base">Review Bulk Manpower requirement</CardTitle></CardHeader>
              <CardContent className="space-y-1 text-sm">
                <p><strong>Role:</strong> {selectedCategory?.name} — {subCategoryOptions.find((item) => item.id === bulkReviewPayload.subCategoryId)?.name}</p>
                <p><strong>Total workers requested:</strong> {bulkReviewPayload.requiredWorkerCount}</p>
                <p><strong>Backup pool size:</strong> {bulkReviewPayload.backupPoolSize ?? 0}</p>
                <p><strong>Employment arrangement:</strong> {BULK_EMPLOYMENT_TYPES.find((type) => type.value === bulkReviewPayload.employmentTypes?.[0])?.label}</p>
                <p><strong>Common location:</strong> {bulkReviewPayload.address ? `${bulkReviewPayload.address}, ` : ''}{bulkReviewPayload.city}{bulkReviewPayload.state ? `, ${bulkReviewPayload.state}` : ''}</p>
                <p><strong>Common shift:</strong> {bulkReviewPayload.shiftTiming?.replace(/_/g, ' ')}</p>
                <p><strong>Joining date:</strong> {bulkReviewPayload.joiningDate}</p>
                <p><strong>Salary/budget:</strong> {bulkReviewPayload.salaryBudget ? `₹${bulkReviewPayload.salaryBudget.toLocaleString('en-IN')}` : 'Not specified'}</p>
                <p><strong>Minimum experience:</strong> {bulkReviewPayload.minExperience ?? 0} years</p>
              </CardContent>
            </Card>
          )}

          <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
            <Button type="button" variant="outline" className="flex-1" onClick={() => navigate(-1)}>
              Cancel
            </Button>
            {isReviewingBulk ? (
              <>
                <Button type="button" variant="outline" className="flex-1" onClick={() => {
                  setIsReviewingBulk(false);
                  setBulkReviewPayload(null);
                }}>Edit details</Button>
                <Button type="button" className="flex-1" disabled={createMutation.isPending} onClick={() => {
                  if (bulkReviewPayload) createMutation.mutate(bulkReviewPayload);
                }}>
                  {createMutation.isPending ? 'Creating…' : 'Confirm and create requirement'}
                </Button>
              </>
            ) : (
              <>
                {formStep === 1 && <Button type="button" variant="outline" className="flex-1" onClick={() => setFormStep(0)}>Previous</Button>}
                {formStep === 0
                  ? <Button type="button" className="flex-1" onClick={async () => { if (await trigger(['categoryId', 'subCategoryId', 'city', 'customerWhatsAppNumber', 'pinCode'])) setFormStep(1); }}>Continue to work details</Button>
                  : <Button type="submit" className="flex-1" disabled={createMutation.isPending}>Review requirement</Button>}
              </>
            )}
          </div>
        </form>
      </div>
    </PageLayout>
  );
}
