import { api } from './api';
import type { PartnerAssociatedWorker, PartnerDashboardSummary, PartnerProfile, PartnerProfileUpdate, PartnerWorkerInvitation, CreatedPartnerWorkerInvitation } from '../types/partner';

export const partnerService = {
  getProfile: async (): Promise<PartnerProfile> => {
    const response = await api.get('/partner/profile');
    return response.data.data;
  },

  getDashboardSummary: async (): Promise<PartnerDashboardSummary> => {
    const response = await api.get('/partner/dashboard-summary');
    return response.data.data;
  },

  updateProfile: async (data: PartnerProfileUpdate): Promise<PartnerProfile> => {
    const response = await api.put('/partner/profile', data);
    return response.data.data;
  },

  getWorkers: async (): Promise<PartnerAssociatedWorker[]> => {
    const response = await api.get('/partner/workers');
    return response.data.data ?? [];
  },

  getWorkerInvitations: async (): Promise<PartnerWorkerInvitation[]> => {
    const response = await api.get('/partner/worker-invitations');
    return response.data.data;
  },

  inviteWorker: async (data: { phone: string; email: string }): Promise<CreatedPartnerWorkerInvitation> => {
    const response = await api.post('/partner/worker-invitations', data);
    return response.data.data;
  },

  revokeWorkerInvitation: async (invitationId: string): Promise<{ invitationId: string; status: 'REVOKED' }> => {
    const response = await api.post(`/partner/worker-invitations/${invitationId}/revoke`);
    return response.data.data;
  },

  removeWorker: async (workerProfileId: string): Promise<{ workerProfileId: string; partnerId: null }> => {
    const response = await api.delete(`/partner/workers/${workerProfileId}`);
    return response.data.data;
  },
};
