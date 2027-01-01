import axios from 'axios';
import type {
  AuthResponse,
  CreateRequirementPayload,
  LoginRequest,
  RegisterRequest,
  UpdateRequirementPayload,
  WorkerDirectoryFilters,
  Requirement,
  RequirementCandidate,
  RequirementReplacementRequest,
  Category,
  SubCategory,
  PublicWorkerProfile,
  WorkerRequirementOffer,
  WorkerRequirementOfferActionResult,
  WorkerPartnerAssociation,
  // CRM
  CrmOverview,
  CrmRequirementFilters,
  CrmRequirementsResponse,
  CrmRequirementPipeline,
  CrmRequirementListItem,
  CreateBookingRequest,
  MiniAdminAccount,
  MiniAdminTerritory,
  MiniAdminDashboardData,
  MiniAdminWorker,
  MiniAdminBooking,
  MiniAdminRequirement,
  MiniAdminRequirementDetail,
  MiniAdminAuditResponse,
  MiniAdminPartnerSummary,
  MiniAdminReplacementCandidate,
  MiniAdminComplaint,
} from '../types';
import type { AdminPartnerProfile, AdminPartnerVerificationDetails } from '../types/partner';

const API_BASE =
  ((import.meta as any).env?.VITE_API_URL as string) ||
  'http://localhost:5001/api';

export const api = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    console.error(
      'API ERROR:',
      error.response?.status,
      error.config?.method?.toUpperCase(),
      error.config?.url,
      error.response?.data
    );

    return Promise.reject(error);
  }
);

export const authService = {
  login: async (data: LoginRequest): Promise<AuthResponse> => {
    const response = await api.post('/auth/login', data);
    return response.data.data;
  },
  register: async (data: RegisterRequest): Promise<AuthResponse> => {
    const response = await api.post('/auth/register', data);
    return response.data.data;
  },
  validatePartnerWorkerInvitation: async (token: string): Promise<{ phone: string; email: string | null; partnerName: string }> => {
    const response = await api.post('/auth/partner/worker-invitations/validate', { token });
    return response.data.data;
  },
  acceptPartnerWorkerInvitation: async (data: { token: string; name: string; password: string }): Promise<AuthResponse> => {
    const response = await api.post('/auth/partner/worker-invitations/accept', data);
    return response.data.data;
  },
};

export const miniAdminService = {
  validateInvitation: async (token: string): Promise<{ name: string }> => {
    const response = await api.post('/auth/mini-admin/invitations/validate', { token });
    return response.data.data;
  },
  acceptInvitation: async (token: string, password: string): Promise<AuthResponse> => {
    const response = await api.post('/auth/mini-admin/invitations/accept', { token, password });
    return response.data.data;
  },
  getDashboard: async (): Promise<MiniAdminDashboardData> => {
    const response = await api.get('/mini-admin/me');
    return response.data.data;
  },
  getWorkers: async (status: 'all' | 'pending' | 'verified' | 'rejected' | 'suspended' = 'all'): Promise<MiniAdminWorker[]> => {
    const response = await api.get('/mini-admin/workers', { params: { status } });
    return response.data.data;
  },
  getPendingWorkers: async (): Promise<MiniAdminWorker[]> => {
    const response = await api.get('/mini-admin/workers/pending');
    return response.data.data;
  },
  getWorker: async (userId: string): Promise<MiniAdminWorker> => {
    const response = await api.get(`/mini-admin/workers/${userId}`);
    return response.data.data;
  },
  approveWorker: async (userId: string): Promise<MiniAdminWorker> => {
    const response = await api.patch(`/mini-admin/workers/${userId}/approve`);
    return response.data.data;
  },
  rejectWorker: async (userId: string, reason: string): Promise<MiniAdminWorker> => {
    const response = await api.patch(`/mini-admin/workers/${userId}/reject`, { reason });
    return response.data.data;
  },
  suspendWorker: async (userId: string, reason: string): Promise<MiniAdminWorker> => {
    const response = await api.patch(`/mini-admin/workers/${userId}/suspend`, { reason });
    return response.data.data;
  },
  reactivateWorker: async (userId: string): Promise<MiniAdminWorker> => {
    const response = await api.patch(`/mini-admin/workers/${userId}/reactivate`);
    return response.data.data;
  },
  getPartners: async (): Promise<MiniAdminPartnerSummary[]> => {
    const response = await api.get('/mini-admin/partners');
    return response.data.data;
  },
  getComplaints: async (): Promise<MiniAdminComplaint[]> => {
    const response = await api.get('/mini-admin/complaints');
    return response.data.data;
  },
  resolveComplaint: async (complaintId: string, adminNotes?: string) => {
    const response = await api.patch(`/mini-admin/complaints/${complaintId}/resolve`, { adminNotes });
    return response.data.data;
  },
  rejectComplaint: async (complaintId: string, adminNotes?: string) => {
    const response = await api.patch(`/mini-admin/complaints/${complaintId}/reject`, { adminNotes });
    return response.data.data;
  },
  getPartnerDetails: async (partnerProfileId: string): Promise<AdminPartnerVerificationDetails> => {
    const response = await api.get(`/mini-admin/partners/${partnerProfileId}/verification`);
    return response.data.data;
  },
  setPartnerStatus: async (partnerProfileId: string, action: 'approve' | 'reject' | 'suspend' | 'reactivate') => {
    const response = await api.patch(`/mini-admin/partners/${partnerProfileId}/status`, { action });
    return response.data.data;
  },
  approvePartnerSubmission: async (partnerId: string, submissionId: string) => {
    const response = await api.patch(`/mini-admin/partners/${partnerId}/submissions/${submissionId}/approve`);
    return response.data.data;
  },
  rejectPartnerSubmission: async (partnerId: string, submissionId: string, reason: string) => {
    const response = await api.patch(`/mini-admin/partners/${partnerId}/submissions/${submissionId}/reject`, { reason });
    return response.data.data;
  },
  approvePartnerDocument: async (partnerId: string, documentId: string) => {
    const response = await api.patch(`/mini-admin/partners/${partnerId}/documents/${documentId}/approve`);
    return response.data.data;
  },
  rejectPartnerDocument: async (partnerId: string, documentId: string, reason: string) => {
    const response = await api.patch(`/mini-admin/partners/${partnerId}/documents/${documentId}/reject`, { reason });
    return response.data.data;
  },
  getBookings: async (): Promise<MiniAdminBooking[]> => {
    const response = await api.get('/mini-admin/bookings');
    return response.data.data;
  },
  getBooking: async (bookingId: string): Promise<MiniAdminBooking> => {
    const response = await api.get(`/mini-admin/bookings/${bookingId}`);
    return response.data.data;
  },
  forceCompleteBooking: async (bookingId: string): Promise<MiniAdminBooking> => {
    const response = await api.patch(`/mini-admin/bookings/${bookingId}/complete`);
    return response.data.data;
  },
  cancelBooking: async (bookingId: string, reason: string): Promise<MiniAdminBooking> => {
    const response = await api.patch(`/mini-admin/bookings/${bookingId}/cancel`, { reason });
    return response.data.data;
  },
  getReplacementCandidates: async (bookingId: string): Promise<MiniAdminReplacementCandidate[]> => {
    const response = await api.get(`/mini-admin/bookings/${bookingId}/replacement-candidates`);
    return response.data.data;
  },
  reassignBooking: async (bookingId: string, newWorkerId: string): Promise<MiniAdminBooking> => {
    const response = await api.patch(`/mini-admin/bookings/${bookingId}/reassign`, { newWorkerId });
    return response.data.data;
  },
  getRequirements: async (): Promise<MiniAdminRequirement[]> => {
    const response = await api.get('/mini-admin/requirements');
    return response.data.data;
  },
  getRequirement: async (requirementId: string): Promise<MiniAdminRequirementDetail> => {
    const response = await api.get(`/mini-admin/requirements/${requirementId}`);
    return response.data.data;
  },
  generateRequirementMatches: async (requirementId: string) => {
    const response = await api.post(`/mini-admin/requirements/${requirementId}/match`);
    return response.data.data;
  },
  buildAssignmentPool: async (requirementId: string) => {
    const response = await api.post(`/mini-admin/requirements/${requirementId}/assignment-pool`);
    return response.data.data;
  },
  verifyRequirementCandidate: async (requirementId: string, candidateId: string) => {
    const response = await api.patch(`/mini-admin/requirements/${requirementId}/candidates/${candidateId}/verify`);
    return response.data.data;
  },
  designateRequirementCandidate: async (requirementId: string, candidateId: string, designation: 'PRIMARY' | 'BACKUP') => {
    const response = await api.patch(`/mini-admin/requirements/${requirementId}/candidates/${candidateId}/designation`, { designation });
    return response.data.data;
  },
  updateRequirementCandidateDuty: async (requirementId: string, candidateId: string, status: 'JOINED' | 'ACTIVE_DUTY' | 'COMPLETED', details?: { reason?: string; nextFollowUpAt?: string }) => {
    const response = await api.patch(`/mini-admin/requirements/${requirementId}/candidates/${candidateId}/duty`, { status, ...details });
    return response.data.data;
  },
  offerRequirementWorker: async (requirementId: string, workerProfileId: string, replacementRequestId?: string) => {
    const response = await api.post(`/mini-admin/requirements/${requirementId}/assign`, {
      workerProfileId,
      ...(replacementRequestId ? { replacementRequestId } : {}),
    });
    return response.data.data;
  },
  requestAssignmentReplacement: async (requirementId: string, candidateId: string, reason: string) => {
    const response = await api.post(`/mini-admin/requirements/${requirementId}/candidates/${candidateId}/replacements`, { reason });
    return response.data.data;
  },
  cancelAssignmentReplacement: async (requirementId: string, replacementRequestId: string) => {
    const response = await api.patch(`/mini-admin/requirements/${requirementId}/replacements/${replacementRequestId}/cancel`);
    return response.data.data;
  },
};

export const categoryService = {
  getAll: async (sort: 'sequence' | 'name' = 'sequence'): Promise<Category[]> => {
    // Keep internal worker, partner, and CRM workflows on the existing
    // all-category endpoint. The public /categories route filters hidden items.
    const response = await api.get('/worker/categories');
    const categories: Category[] = response.data.data ?? [];
    return [...categories].sort((left, right) => {
      if (sort === 'name') return left.name.localeCompare(right.name);
      return (left.sequence ?? Number.MAX_SAFE_INTEGER) - (right.sequence ?? Number.MAX_SAFE_INTEGER) ||
        left.name.localeCompare(right.name);
    });
  },
  getVisible: async (sort: 'sequence' | 'name' = 'sequence'): Promise<Category[]> => {
    const response = await api.get('/categories', { params: { sort } });
    const categories: Category[] = response.data.data ?? [];
    return categories
      .filter((category) => category.isVisible !== false)
      .map((category) => ({
        ...category,
        subCategories: (category.subCategories ?? []).filter(
          (subCategory) => subCategory.isVisible !== false
        ),
      }));
  },
  getAllForAdmin: async (): Promise<Category[]> => {
    const response = await api.get('/admin/categories');
    return response.data.data;
  },
  createCategory: async (data: { name: string; slug: string }): Promise<Category> => {
    const response = await api.post('/admin/categories', data);
    return response.data.data;
  },
  updateCategory: async (
    categoryId: string,
    data: { name?: string; isVisible?: boolean }
  ): Promise<Category> => {
    const response = await api.patch(`/admin/categories/${categoryId}`, data);
    return response.data.data;
  },
  createSubCategory: async (
    categoryId: string,
    data: { name: string; slug: string }
  ): Promise<SubCategory> => {
    const response = await api.post(`/admin/categories/${categoryId}/subcategories`, data);
    return response.data.data;
  },
  updateSubCategory: async (
    subCategoryId: string,
    data: { name?: string; isVisible?: boolean }
  ): Promise<SubCategory> => {
    const response = await api.patch(`/admin/subcategories/${subCategoryId}`, data);
    return response.data.data;
  },
};

export const getCustomerVisibleSubCategoryIds = (categories: Category[]): Set<string> =>
  new Set(
    categories
      .filter((category) => category.isVisible !== false)
      .flatMap((category) =>
        (category.subCategories ?? [])
          .filter((subCategory) => subCategory.isVisible !== false)
          .map((subCategory) => subCategory.id)
      )
  );

export const isCustomerVisibleSubCategory = (subCategory: {
  id?: string;
  isVisible?: boolean;
  category?: { isVisible?: boolean };
} | null | undefined, visibleSubCategoryIds?: ReadonlySet<string>): boolean =>
  !!subCategory &&
  subCategory.isVisible !== false &&
  subCategory.category?.isVisible !== false &&
  (!visibleSubCategoryIds || (!!subCategory.id && visibleSubCategoryIds.has(subCategory.id)));

export const workerService = {
  // CUSTOMER DISCOVERY
  getAll: async (
    params?: WorkerDirectoryFilters
  ): Promise<PublicWorkerProfile[]> => {
    const response = await api.get("/workers", {
      params,
    });

    const workers: PublicWorkerProfile[] =
      response.data.data ?? [];

    // Backend is the actual security boundary.
    // This is only a defensive UI check.
    return workers.filter(
      (worker) => worker.isVerified === true
    );
  },

  getById: async (
    id: string
  ): Promise<PublicWorkerProfile | null> => {
    try {
      const response = await api.get(`/workers/${id}`);

      const worker:
        | PublicWorkerProfile
        | undefined = response.data.data;

      if (!worker || worker.isVerified !== true) {
        return null;
      }

      return worker;
    } catch (error: any) {
      if (error.response?.status === 404) {
        return null;
      }

      throw error;
    }
  },

  // EVERYTHING BELOW THIS STAYS EXACTLY AS IT IS

  // WORKER
  updateAvailability: async (isAvailable: boolean) => {
    const response = await api.patch('/worker/availability', {
      isAvailable,
    });

    return response.data.data;
  },

  updateLocation: async (data: {
    latitude: number;
    longitude: number;
    city: string;
    state: string;
  }) => {
    const response = await api.patch('/worker/location', data);

    return response.data.data;
  },

  getEarnings: async () => {
    const response = await api.get('/worker/earnings');
    return response.data.data;
  },

  getLocations: async () => {
    const response = await api.get('/worker/locations');
    return response.data.data;
  },

  addLocation: async (data: {
    city: string;
    state?: string;
    area?: string;
    latitude?: number;
    longitude?: number;
    isPrimary?: boolean;
  }) => {
    const response = await api.post(
      '/worker/locations',
      data
    );

    return response.data.data;
  },

  deleteLocation: async (locationId: string) => {
    const response = await api.delete(
      `/worker/locations/${locationId}`
    );

    return response.data.data;
  },

  setPrimaryLocation: async (locationId: string, isPrimary = true) => {
    const response = await api.patch(
      `/worker/locations/${locationId}/primary`,
      { isPrimary },
    );

    return response.data.data;
  },

  getRequirementOffers: async (): Promise<WorkerRequirementOffer[]> => {
    const response = await api.get('/worker/requirements/offers');
    return response.data.data;
  },

  getPartnerAssociation: async (): Promise<WorkerPartnerAssociation | null> => {
    const response = await api.get('/worker/partner');
    return response.data.data;
  },

  uploadDocument: async (
    file: File,
    documentType: WorkerDocumentType,
    replaceDocumentId?: string,
    onProgress?: (progress: number) => void,
  ): Promise<WorkerDocument> => {
    const form = new FormData();
    form.append('file', file);
    form.append('documentType', documentType);
    if (replaceDocumentId) form.append('replaceDocumentId', replaceDocumentId);
    const response = await api.post('/worker/documents', form, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      onUploadProgress: (event) => {
        if (event.total) onProgress?.(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      },
    });
    return response.data.data;
  },

  saveDocumentLink: async (data: {
    documentType: WorkerDocumentType;
    url: string;
    fileName: string;
    replaceDocumentId?: string;
  }): Promise<WorkerDocument> => {
    const response = await api.post('/worker/documents/link', data);
    return response.data.data;
  },

  deleteDocument: async (documentId: string): Promise<void> => {
    await api.delete(`/worker/documents/${documentId}`);
  },

  downloadDocument: async (documentId: string): Promise<Blob> => {
    const response = await api.get(`/worker/documents/${documentId}/access`, { responseType: 'blob' });
    return response.data;
  },

  acceptRequirementOffer: async (
    candidateId: string
  ): Promise<WorkerRequirementOfferActionResult> => {
    const response = await api.post(
      `/worker/requirements/offers/${candidateId}/accept`
    );
    return response.data.data;
  },

  rejectRequirementOffer: async (
    candidateId: string
  ): Promise<WorkerRequirementOfferActionResult> => {
    const response = await api.post(
      `/worker/requirements/offers/${candidateId}/reject`
    );
    return response.data.data;
  },

  expressRequirementInterest: async (candidateId: string): Promise<WorkerRequirementOfferActionResult> => {
    const response = await api.post(`/worker/requirements/offers/${candidateId}/interest`);
    return response.data.data;
  },

  confirmRequirementAvailability: async (candidateId: string): Promise<WorkerRequirementOfferActionResult> => {
    const response = await api.post(`/worker/requirements/offers/${candidateId}/availability-confirmation`);
    return response.data.data;
  },

  finalConfirmRequirement: async (candidateId: string): Promise<WorkerRequirementOfferActionResult> => {
    const response = await api.post(`/worker/requirements/offers/${candidateId}/final-confirm`);
    return response.data.data;
  },
};


export const bookingService = {
  create: async (data: CreateBookingRequest) => {
    const response = await api.post('/bookings', data);
    return response.data;
  },
  getMyBookings:    async () => { const r = await api.get('/bookings/my');          return r.data.data; },
  getWorkerBookings: async () => { const r = await api.get('/bookings/worker/my');  return r.data.data; },
  acceptBooking:    async (id: string) => { const r = await api.patch(`/bookings/${id}/accept`);            return r.data; },
  rejectBooking:    async (id: string) => { const r = await api.patch(`/bookings/${id}/reject`);            return r.data; },
  startService:     async (id: string, visitId?: string) => { const r = await api.patch(`/bookings/${id}/customer-start`, visitId ? { visitId } : {}); return r.data; },
  completeService:  async (id: string, visitId?: string) => { const r = await api.patch(`/bookings/${id}/customer-complete`, visitId ? { visitId } : {}); return r.data; },
  cancelBooking:    async (id: string, reason: string) => { const r = await api.patch(`/bookings/${id}/cancel`, { reason }); return r.data; },
  cancelWorkerBooking: async (id: string, reason: string) => { const r = await api.patch(`/bookings/worker/${id}/cancel`, { reason }); return r.data; },
  markNoShow:       async (id: string) => { const r = await api.patch(`/bookings/${id}/no-show`);           return r.data; },
  markPaid: async (id: string, paymentMethod: string) => {
    const r = await api.patch(`/bookings/${id}/pay`, { paymentMethod });
    return r.data;
  },
  requestReplacement: async (id: string, reason: string) => {
    const r = await api.patch(`/bookings/${id}/replacement`, { reason });
    return r.data;
  },
  // Worker confirms customer paid via UPI → credits wallet
  confirmPayment: async (id: string) => {
    const r = await api.patch(`/bookings/${id}/confirm-payment`);
    return r.data;
  },
};

export const reviewService = {
  create: async (data: { bookingId: string; rating: number; comment?: string }) => {
    const response = await api.post('/reviews', data);
    return response.data;
  },
  getWorkerReviews: async (workerId: string) => {
    const response = await api.get(`/reviews/worker/${workerId}`);
    return response.data.data;
  },
};

export const complaintService = {
  create: async (data: { bookingId: string; againstUserId: string; reason: string; description?: string }) => {
    const response = await api.post('/complaints', data);
    return response.data;
  },
  getMy:  async () => { const r = await api.get('/complaints/my');    return r.data.data; },
  getAll: async () => { const r = await api.get('/complaints/admin'); return r.data.data; },
  resolve: async (id: string, adminNotes?: string) => {
    const r = await api.patch(`/complaints/admin/${id}/resolve`, { adminNotes });
    return r.data;
  },
  reject: async (id: string, adminNotes?: string) => {
    const r = await api.patch(`/complaints/admin/${id}/reject`, { adminNotes });
    return r.data;
  },
};

export const adminService = {
  getMiniAdminAuditLogs: async (params: {
    miniAdminId?: string;
    action?: string;
    entityType?: string;
    dateFrom?: string;
    dateTo?: string;
    page?: number;
    limit?: number;
  } = {}): Promise<MiniAdminAuditResponse> => {
    const r = await api.get('/admin/activity-logs/mini-admins', { params });
    return r.data.data;
  },
  getMiniAdminTerritories: async (): Promise<MiniAdminTerritory[]> => {
    const r = await api.get('/admin/mini-admins/territories');
    return r.data.data;
  },
  createTerritory: async (data: { name: string; city: string; state: string }): Promise<MiniAdminTerritory> => {
    const r = await api.post('/admin/mini-admins/territories', data);
    return r.data.data;
  },
  setTerritoryActive: async (territoryId: string, isActive: boolean): Promise<MiniAdminTerritory> => {
    const r = await api.patch(`/admin/mini-admins/territories/${territoryId}/status`, { isActive });
    return r.data.data;
  },
  getMiniAdmins: async (): Promise<MiniAdminAccount[]> => {
    const r = await api.get('/admin/mini-admins');
    return r.data.data;
  },
  createMiniAdmin: async (data: { name: string; phone: string; email: string; territoryIds: string[] }): Promise<MiniAdminAccount> => {
    const r = await api.post('/admin/mini-admins', data);
    return r.data.data;
  },
  updateMiniAdminTerritories: async (userId: string, territoryIds: string[]): Promise<MiniAdminAccount> => {
    const r = await api.put(`/admin/mini-admins/${userId}/territories`, { territoryIds });
    return r.data.data;
  },
  deactivateMiniAdmin: async (userId: string): Promise<void> => {
    await api.patch(`/admin/mini-admins/${userId}/deactivate`);
  },
  getAnalytics:      async () => { const r = await api.get('/admin/analytics');       return r.data.data; },
  getPendingPartners: async (): Promise<AdminPartnerProfile[]> => { const r = await api.get('/admin/partners/pending'); return r.data.data; },
  getAllPartners:    async (): Promise<AdminPartnerProfile[]> => { const r = await api.get('/admin/partners'); return r.data.data; },
  approvePartner:    async (id: string) => { const r = await api.patch(`/admin/partners/${id}/approve`); return r.data.data; },
  rejectPartner:     async (id: string) => { const r = await api.patch(`/admin/partners/${id}/reject`); return r.data.data; },
  suspendPartner:    async (id: string) => { const r = await api.patch(`/admin/partners/${id}/suspend`); return r.data.data; },
  reactivatePartner: async (id: string) => { const r = await api.patch(`/admin/partners/${id}/reactivate`); return r.data.data; },
  getPartnerVerificationDetails: async (id: string): Promise<AdminPartnerVerificationDetails> => {
    const r = await api.get(`/admin/partners/${id}/verification`);
    return r.data.data;
  },
  approvePartnerSubmission: async (partnerId: string, submissionId: string) => {
    const r = await api.patch(`/admin/partners/${partnerId}/submissions/${submissionId}/approve`);
    return r.data.data;
  },
  rejectPartnerSubmission: async (partnerId: string, submissionId: string, reason: string) => {
    const r = await api.patch(`/admin/partners/${partnerId}/submissions/${submissionId}/reject`, { reason });
    return r.data.data;
  },
  approvePartnerDocument: async (partnerId: string, documentId: string) => {
    const r = await api.patch(`/admin/partners/${partnerId}/documents/${documentId}/approve`);
    return r.data.data;
  },
  rejectPartnerDocument: async (partnerId: string, documentId: string, reason: string) => {
    const r = await api.patch(`/admin/partners/${partnerId}/documents/${documentId}/reject`, { reason });
    return r.data.data;
  },
  // Admin-only: sees pending/rejected workers awaiting verification.
  getPendingWorkers: async () => { const r = await api.get('/admin/workers/pending'); return r.data.data; },
  // IMPORTANT: these routes take the USER id, not the worker profile id. Do not change.
  approveWorker:     async (userId: string) => { const r = await api.patch(`/admin/workers/${userId}/approve`);     return r.data; },
  rejectWorker:      async (userId: string, reason: string) => { const r = await api.patch(`/admin/workers/${userId}/reject`,  { reason }); return r.data; },
  suspendWorker:     async (userId: string, reason: string) => { const r = await api.patch(`/admin/workers/${userId}/suspend`, { reason }); return r.data; },
  reactivateWorker:  async (userId: string) => { const r = await api.patch(`/admin/workers/${userId}/reactivate`); return r.data; },
  getAllBookings:     async () => { const r = await api.get('/admin/bookings');        return r.data.data; },
  forceCompleteBooking: async (id: string) => { const r = await api.patch(`/admin/bookings/${id}/complete`); return r.data; },
  forceCancelBooking:   async (id: string, reason: string) => { const r = await api.patch(`/admin/bookings/${id}/cancel`, { reason }); return r.data; },
  getReplacementCandidates: async (bookingId: string) => {
    const r = await api.get(`/admin/bookings/${bookingId}/replacement-candidates`);
    return r.data.data;
  },
  assignReplacement: async (bookingId: string, workerId: string) => {
    const r = await api.patch(`/admin/bookings/${bookingId}/reassign`, { newWorkerId: workerId });
    return r.data;
  },
  // Payment info
  getPaymentInfo: async () => { const r = await api.get('/admin/payment-info');       return r.data.data; },
  updatePaymentInfo: async (data: { upiId: string; upiName: string; qrImageUrl?: string }) => {
    const r = await api.put('/admin/payment-info', data);
    return r.data.data;
  },
  // Wallets
  getAllWallets: async () => { const r = await api.get('/admin/wallets');              return r.data.data; },
  getWalletDetail: async (workerProfileId: string) => {
    const r = await api.get(`/admin/wallets/${workerProfileId}`);
    return r.data.data;
  },
  settleWallet: async (workerProfileId: string, note?: string) => {
    const r = await api.patch(`/admin/wallets/${workerProfileId}/settle`, { note });
    return r.data;
  },
};

export type WorkerEmploymentPreferenceType = "REGULAR_EMPLOYMENT" | "GIG_WORK" | "LIVE_IN";

export type WorkerDocumentType =
  | "AADHAAR" | "PAN" | "QUALIFICATION_CERTIFICATE" | "RESUME" | "PASSPORT_PHOTO"
  | "FULL_PHOTO" | "WORK_PHOTO" | "WORK_VIDEO" | "OTHER" | "IDENTITY_DOCUMENT"
| "POLICE_VERIFICATION_CERTIFICATE";

export type WorkerDocument = {
  id: string;
  documentType: WorkerDocumentType;
  fileName: string;
  mimeType: string | null;
  fileSize: number | null;
  createdAt: string;
  source: "PRIVATE_UPLOAD" | "EXTERNAL_LINK";
  externalUrl?: string;
  verificationStatus: "UNVERIFIED";
};

export type RegularEmploymentRatePayload = {
  id?: string;
  dutyHours: number;
  monthlySalary: number;
  rateType: "FIXED" | "NEGOTIABLE";
};

export type GigWorkRatePayload = {
  id?: string;
  serviceType: string;
  rate: number;
  rateUnit: string;
  durationNote?: string;
};

export type WorkerEmploymentPreferencePayload = {
  type: WorkerEmploymentPreferenceType;
  priority: number;
  employmentTypes?: string[];
  selectedOptions?: string[];
  dutyHourOptions?: string[];
  shiftPreferences?: string[];
  availabilityOptions?: string[];
  regularRates?: RegularEmploymentRatePayload[];
  gigRates?: GigWorkRatePayload[];
  foodPreference?: "VEG" | "NON_VEG" | "BOTH";
  accommodationProvided?: boolean;
  weeklyOff?: string;
  nightResponsibility?: boolean;
  outstationWilling?: boolean;
  expectedMonthlySalary?: number;
  joiningDate?: string;
  details?: {
    previousSalary?: number;
    minimumExpectedSalary?: number;
    expectedSalary?: number;
    geography?: "LOCAL" | "DOMESTIC" | "INTERNATIONAL" | "BOTH";
    workMode?: "ON_SITE" | "REMOTE" | "HYBRID";
    experienceLevel?: "FRESHER" | "EXPERIENCED";
    durationUnit?: "HOURS" | "VISITS" | "SESSIONS" | "DAYS";
    flexibleArrangements?: boolean;
    workFromHome?: boolean;
  };
};

export type UpdateWorkerProfilePayload = {
  aadhaarNumber?: string;
  profilePhotoUrl?: string;
  skillIds?: string[];
  gender?: string;
  age?: number;
  professionalRole?: string;
  experienceMonths?: number;
  alternateContactNumbers?: string[];
  dateOfBirth?: string;
  height?: number;
  weight?: number;
  languagesKnown?: string[];
  education?: string;
  maritalStatus?: string;
  experience?: number;
  expectedSalary?: number;

  employmentTypes?: string[];
  employmentPreferences?: WorkerEmploymentPreferencePayload[];
  removedEmploymentPreferenceTypes?: WorkerEmploymentPreferenceType[];
  workMode?: string;
  workGeography?: string;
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
  city?: string;
  state?: string;
  latitude?: number;
  longitude?: number;
  locations?: Array<{
    city: string;
    state?: string;
    area?: string;
    latitude?: number;
    longitude?: number;
    isPrimary?: boolean;
  }>;
};

export const profileService = {
  updateCustomer: async (data: { gender?: string; address?: string; city?: string; state?: string; latitude?: number; longitude?: number }) => {
    const response = await api.put('/customer/profile', data);
    return response.data;
  },
  getCustomerProfile: async () => {
    const response = await api.get('/customer/profile');
    return response.data.data;
  },
  createCustomerProfile: async (data: any) => {
    const response = await api.post('/customer/profile', data);
    return response.data;
  },
  updateWorker: async (data: UpdateWorkerProfilePayload) => {
    const response = await api.put('/worker/profile', data);
    return response.data;
  },
  getWorkerProfile: async () => {
    const response = await api.get('/worker/profile');
    return response.data.data;
  },
  getPaymentInfo: async () => {
    const response = await api.get('/worker/payment-info');
    return response.data.data;
  },
};

export const walletService = {
  getMyWallet: async () => {
    const response = await api.get('/worker/wallet');
    return response.data.data;
  },
};


export const requirementService = {
  create: async (data: CreateRequirementPayload): Promise<Requirement> => {
    const response = await api.post('/requirements', data);
    return response.data.data;
  },

  getMy: async (): Promise<Requirement[]> => {
    const response = await api.get('/requirements/my');
    return response.data.data;
  },

  getById: async (id: string): Promise<Requirement> => {
    const response = await api.get(`/requirements/${id}`);
    return response.data.data;
  },

  update: async (
    id: string,
    data: UpdateRequirementPayload
  ): Promise<Requirement> => {
    const response = await api.patch(
      `/requirements/${id}`,
      data
    );

    return response.data.data;
  },

  open: async (id: string): Promise<Requirement> => {
    const response = await api.patch(
      `/requirements/${id}/open`
    );

    return response.data.data;
  },

  cancel: async (id: string): Promise<Requirement> => {
    const response = await api.patch(
      `/requirements/${id}/cancel`
    );

    return response.data.data;
  },

  acceptCandidate: async (requirementId: string, candidateId: string): Promise<RequirementCandidate> => {
    const response = await api.post(`/requirements/${requirementId}/candidates/${candidateId}/accept`);
    return response.data.data;
  },
};

export const matchingService = {
  // Generate / refresh matching candidates
  generateMatches: async (requirementId: string): Promise<RequirementCandidate[]> => {
    const response = await api.post(
      `/matching/requirements/${requirementId}/match`
    );

    return response.data.data;
  },

  // Build PRIMARY / BACKUP assignment pool
  buildAssignmentPool: async (requirementId: string): Promise<RequirementCandidate[]> => {
    const response = await api.post(
      `/matching/requirements/${requirementId}/assignment-pool`
    );

    return response.data.data;
  },

  // Send the existing assignment offer; takes workerProfileId, NOT userId
  sendAssignmentOffer: async (
    requirementId: string,
    workerProfileId: string,
    replacementRequestId?: string
  ): Promise<RequirementCandidate> => {
    const response = await api.post(
      `/matching/requirements/${requirementId}/assign`,
      {
        workerProfileId,
        ...(replacementRequestId ? { replacementRequestId } : {}),
      }
    );

    return response.data.data;
  },

  requestAssignmentReplacement: async (
    requirementId: string,
    candidateId: string,
    reason: string
  ): Promise<RequirementReplacementRequest> => {
    const response = await api.post(
      `/matching/requirements/${requirementId}/candidates/${candidateId}/replacements`,
      { reason }
    );
    return response.data.data;
  },

  cancelAssignmentReplacement: async (
    requirementId: string,
    replacementRequestId: string
  ): Promise<RequirementReplacementRequest> => {
    const response = await api.patch(
      `/matching/requirements/${requirementId}/replacements/${replacementRequestId}/cancel`
    );
    return response.data.data;
  },
};

// ── CRM / ADMIN OPERATIONS ───────────────────────────────────────────────────

export const crmService = {
  // CRM overview dashboard
  getOverview: async (): Promise<CrmOverview> => {
    const response = await api.get('/admin/crm/overview');

    return response.data.data;
  },

  // Requirement operations list
  getRequirements: async (
    params?: CrmRequirementFilters
  ): Promise<CrmRequirementsResponse> => {
    const response = await api.get(
      '/admin/crm/requirements',
      {
        params,
      }
    );

    return {
      data: response.data.data ?? [],
      pagination: response.data.pagination,
    };
  },

  // Full requirement detail
  getRequirement: async (
    requirementId: string
  ): Promise<Requirement> => {
    if (!requirementId) {
      throw new Error('Requirement ID is required');
    }

    const response = await api.get(
      `/admin/crm/requirements/${requirementId}`
    );

    return response.data.data;
  },

  // Requirement operational pipeline
  getRequirementPipeline: async (
    requirementId: string
  ): Promise<CrmRequirementPipeline> => {
    if (!requirementId) {
      throw new Error('Requirement ID is required');
    }

    const response = await api.get(
      `/admin/crm/requirements/${requirementId}/pipeline`
    );

    return response.data.data;
  },

  // Generate / refresh matching candidates
  generateMatches: async (
    requirementId: string
  ): Promise<RequirementCandidate[]> => {
    if (!requirementId) {
      throw new Error('Requirement ID is required');
    }

    const response = await api.post(
      `/admin/crm/requirements/${requirementId}/match`
    );

    return response.data.data ?? [];
  },

  // Build PRIMARY / BACKUP assignment pool
  buildAssignmentPool: async (
    requirementId: string
  ): Promise<RequirementCandidate[]> => {
    if (!requirementId) {
      throw new Error('Requirement ID is required');
    }

    const response = await api.post(
      `/admin/crm/requirements/${requirementId}/assignment-pool`
    );

    return response.data.data ?? [];
  },

  verifyCandidate: async (requirementId: string, candidateId: string): Promise<RequirementCandidate> => {
    const response = await api.patch(`/admin/crm/requirements/${requirementId}/candidates/${candidateId}/verify`);
    return response.data.data;
  },

  designateCandidate: async (requirementId: string, candidateId: string, designation: 'PRIMARY' | 'BACKUP'): Promise<RequirementCandidate> => {
    const response = await api.patch(`/admin/crm/requirements/${requirementId}/candidates/${candidateId}/designation`, { designation });
    return response.data.data;
  },

  updateCandidateDuty: async (
    requirementId: string,
    candidateId: string,
    status: 'JOINED' | 'ACTIVE_DUTY' | 'COMPLETED',
    details?: { reason?: string; nextFollowUpAt?: string },
  ): Promise<RequirementCandidate> => {
    const response = await api.patch(`/admin/crm/requirements/${requirementId}/candidates/${candidateId}/duty`, { status, ...details });
    return response.data.data;
  },

  // Send the existing CRM assignment offer using workerProfileId
  sendAssignmentOffer: async (
    requirementId: string,
    workerProfileId: string
  ): Promise<RequirementCandidate> => {
    if (!requirementId) {
      throw new Error('Requirement ID is required');
    }

    if (!workerProfileId) {
      throw new Error('workerProfileId is required');
    }

    const response = await api.post(
      `/admin/crm/requirements/${requirementId}/assign`,
      {
        workerProfileId,
      }
    );

    return response.data.data;
  },
};
