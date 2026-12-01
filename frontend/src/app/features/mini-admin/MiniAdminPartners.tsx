import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { AdminPartnerVerificationDetails } from '../../types/partner';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../../components/ui/dialog';
import { Label } from '../../components/ui/label';
import { Textarea } from '../../components/ui/textarea';
import { miniAdminService } from '../../services/api';

type PartnerAction = 'approve' | 'reject' | 'suspend' | 'reactivate';
type ReviewAction = {
  partnerId: string;
  partnerName: string;
  recordId: string;
  recordType: 'submission' | 'document';
  action: 'approve' | 'reject';
};
type ApiError = { response?: { data?: { message?: string } } };

const errorMessage = (error: ApiError, fallback: string) => error.response?.data?.message || fallback;

export default function MiniAdminPartners() {
  const queryClient = useQueryClient();
  const [expandedPartnerId, setExpandedPartnerId] = useState<string | null>(null);
  const [pendingStatus, setPendingStatus] = useState<{ partnerId: string; partnerName: string; action: PartnerAction } | null>(null);
  const [pendingReview, setPendingReview] = useState<ReviewAction | null>(null);
  const [reviewReason, setReviewReason] = useState('');

  const partners = useQuery({ queryKey: ['mini-admin-partners'], queryFn: miniAdminService.getPartners });
  const verification = useQuery<AdminPartnerVerificationDetails>({
    queryKey: ['mini-admin-partner-verification', expandedPartnerId],
    queryFn: () => miniAdminService.getPartnerDetails(expandedPartnerId!),
    enabled: Boolean(expandedPartnerId),
  });

  const refresh = async (partnerId?: string) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['mini-admin-partners'] }),
      queryClient.invalidateQueries({ queryKey: ['mini-admin-partner-verification', partnerId] }),
      queryClient.invalidateQueries({ queryKey: ['mini-admin-audit'] }),
    ]);
  };

  const statusMutation = useMutation({
    mutationFn: ({ partnerId, action }: { partnerId: string; action: PartnerAction }) => miniAdminService.setPartnerStatus(partnerId, action),
    onSuccess: async (_data, variables) => { await refresh(variables.partnerId); setPendingStatus(null); toast.success(`Partner ${({ approve: 'approved', reject: 'rejected', suspend: 'suspended', reactivate: 'reactivated' } as const)[variables.action]} successfully`); },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Unable to update partner status.')),
  });
  const reviewMutation = useMutation({
    mutationFn: (action: ReviewAction & { reason?: string }) => {
      if (action.recordType === 'submission') return action.action === 'approve'
        ? miniAdminService.approvePartnerSubmission(action.partnerId, action.recordId)
        : miniAdminService.rejectPartnerSubmission(action.partnerId, action.recordId, action.reason ?? '');
      return action.action === 'approve'
        ? miniAdminService.approvePartnerDocument(action.partnerId, action.recordId)
        : miniAdminService.rejectPartnerDocument(action.partnerId, action.recordId, action.reason ?? '');
    },
    onSuccess: async (_data, action) => {
      await refresh(action.partnerId);
      setPendingReview(null);
      setReviewReason('');
      toast.success(`${action.recordType === 'submission' ? 'Verification submission' : 'Document'} ${action.action}d`);
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Unable to review this record.')),
  });

  const details = verification.data?.id === expandedPartnerId ? verification.data : null;
  const statusForPartner = (partnerId: string) => partners.data?.find((partner) => partner.id === partnerId)?.status;

  return (
    <div className="space-y-6">
      <section>
        <h1 className="text-3xl font-bold">Partner management</h1>
        <p className="mt-1 text-neutral-600 dark:text-neutral-400">Review partners whose registered territory is assigned to you.</p>
      </section>

      {partners.isLoading ? <p className="py-10 text-center text-sm text-neutral-500">Loading partners…</p> : null}
      {partners.isError ? <Card><CardContent className="py-10 text-center text-sm text-red-600">Unable to load partners in your territories.</CardContent></Card> : null}
      {!partners.isLoading && !partners.isError && partners.data?.length === 0 ? <Card><CardContent className="py-12 text-center text-sm text-neutral-500">No partner accounts are registered in your active territories.</CardContent></Card> : null}

      <div className="space-y-4">
        {partners.data?.map((partner) => {
          const expanded = expandedPartnerId === partner.id;
          return (
            <Card key={partner.id}>
              <CardHeader className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                <div>
                  <div className="flex flex-wrap items-center gap-2"><CardTitle>{partner.user.name}</CardTitle><Badge variant={partner.status === 'APPROVED' ? 'secondary' : partner.status === 'REJECTED' ? 'destructive' : 'outline'}>{partner.status}</Badge></div>
                  <p className="mt-1 text-sm text-neutral-500">{partner.partnerType.replace(/_/g, ' ')} · {partner.user.phone}</p>
                  <p className="mt-1 text-sm text-neutral-500">{partner.businessName || 'Business name not provided'} · {partner.city}, {partner.state}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => setExpandedPartnerId(expanded ? null : partner.id)}>{expanded ? 'Hide details' : 'Review details'}</Button>
                  {partner.status === 'PENDING' ? <>
                    <Button size="sm" onClick={() => setPendingStatus({ partnerId: partner.id, partnerName: partner.user.name, action: 'approve' })}>Approve</Button>
                    <Button size="sm" variant="destructive" onClick={() => setPendingStatus({ partnerId: partner.id, partnerName: partner.user.name, action: 'reject' })}>Reject</Button>
                  </> : null}
                  {partner.status === 'APPROVED' ? <Button size="sm" variant="outline" onClick={() => setPendingStatus({ partnerId: partner.id, partnerName: partner.user.name, action: 'suspend' })}>Suspend</Button> : null}
                  {partner.status === 'SUSPENDED' ? <Button size="sm" variant="outline" onClick={() => setPendingStatus({ partnerId: partner.id, partnerName: partner.user.name, action: 'reactivate' })}>Reactivate</Button> : null}
                </div>
              </CardHeader>
              {expanded ? <CardContent className="space-y-5 border-t pt-5">
                {verification.isLoading ? <p className="text-sm text-neutral-500">Loading verification details…</p> : null}
                {verification.isError ? <p className="text-sm text-red-600">Unable to load verification details for this partner.</p> : null}
                {details ? <PartnerDetails partner={details} onReview={(review) => { setReviewReason(''); setPendingReview(review); }} /> : null}
              </CardContent> : null}
            </Card>
          );
        })}
      </div>

      <Dialog open={!!pendingStatus} onOpenChange={(open) => { if (!open && !statusMutation.isPending) setPendingStatus(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{pendingStatus?.action} partner</DialogTitle></DialogHeader>
          <p className="text-sm text-neutral-600">Confirm {pendingStatus?.action} of {pendingStatus?.partnerName}. The existing partner status rules will be applied.</p>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setPendingStatus(null)} disabled={statusMutation.isPending}>Cancel</Button><Button variant={pendingStatus?.action === 'reject' || pendingStatus?.action === 'suspend' ? 'destructive' : 'default'} disabled={!pendingStatus || statusMutation.isPending} onClick={() => pendingStatus && statusMutation.mutate(pendingStatus)}>{statusMutation.isPending ? 'Saving…' : 'Confirm'}</Button></div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!pendingReview} onOpenChange={(open) => { if (!open && !reviewMutation.isPending) { setPendingReview(null); setReviewReason(''); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{pendingReview?.action === 'approve' ? 'Approve' : 'Reject'} {pendingReview?.recordType}</DialogTitle></DialogHeader>
          <p className="text-sm text-neutral-600">This reviews the {pendingReview?.recordType} for {pendingReview?.partnerName}; it does not change the partner account status.</p>
          {pendingReview?.action === 'reject' ? <div className="space-y-2"><Label htmlFor="mini-partner-review-reason">Rejection reason (required)</Label><Textarea id="mini-partner-review-reason" value={reviewReason} onChange={(event) => setReviewReason(event.target.value)} maxLength={1000} /></div> : null}
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setPendingReview(null)} disabled={reviewMutation.isPending}>Cancel</Button><Button variant={pendingReview?.action === 'reject' ? 'destructive' : 'default'} disabled={!pendingReview || reviewMutation.isPending || (pendingReview.action === 'reject' && !reviewReason.trim())} onClick={() => pendingReview && reviewMutation.mutate({ ...pendingReview, reason: reviewReason.trim() })}>{reviewMutation.isPending ? 'Saving…' : 'Confirm'}</Button></div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PartnerDetails({ partner, onReview }: { partner: AdminPartnerVerificationDetails; onReview: (action: ReviewAction) => void }) {
  return <>
    <section>
      <h3 className="font-semibold">Business and contact</h3>
      <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
        <Detail label="Business name" value={partner.businessName} />
        <Detail label="Contact person" value={partner.contactPerson} />
        <Detail label="Business email" value={partner.email} />
        <Detail label="Alternate phone" value={partner.alternatePhone} />
        <Detail label="Registration number" value={partner.businessRegistrationNumber} />
        <Detail label="PAN" value={partner.panNumber} />
        <Detail label="GSTIN" value={partner.gstin} />
        <Detail label="Website" value={partner.website} />
        <Detail label="Address" value={[partner.addressLine1, partner.addressLine2, partner.city, partner.district, partner.state, partner.postalCode, partner.country].filter(Boolean).join(', ')} />
      </dl>
    </section>
    <section className="space-y-3">
      <h3 className="font-semibold">Sensitive-field submissions</h3>
      {partner.verificationSubmissions.length === 0 ? <p className="text-sm text-neutral-500">No verification submissions.</p> : partner.verificationSubmissions.map((submission) => (
        <div key={submission.id} className="rounded-lg border p-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium">{submission.status} · {new Date(submission.submittedAt).toLocaleString('en-IN')}</p>{submission.status === 'PENDING' ? <div className="flex gap-2"><Button size="sm" onClick={() => onReview({ partnerId: partner.id, partnerName: partner.user.name, recordId: submission.id, recordType: 'submission', action: 'approve' })}>Approve changes</Button><Button size="sm" variant="destructive" onClick={() => onReview({ partnerId: partner.id, partnerName: partner.user.name, recordId: submission.id, recordType: 'submission', action: 'reject' })}>Reject changes</Button></div> : null}</div>
          <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">{Object.entries(submission.proposedChanges).map(([key, value]) => <Detail key={key} label={key.replace(/([A-Z])/g, ' $1')} value={value} />)}</dl>
          {submission.rejectionReason ? <p className="mt-2 text-sm text-red-700">Reason: {submission.rejectionReason}</p> : null}
        </div>
      ))}
    </section>
    <section className="space-y-3">
      <h3 className="font-semibold">Documents</h3>
      <p className="text-xs text-neutral-500">Document preview/download is unavailable in the existing Admin workflow.</p>
      {partner.documents.length === 0 ? <p className="text-sm text-neutral-500">No documents submitted.</p> : partner.documents.map((document) => <div key={document.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"><div><p className="text-sm font-medium">{document.documentType.replace(/_/g, ' ')} · {document.fileName}</p><p className="text-xs text-neutral-500">{document.verificationStatus} · {document.mimeType ?? 'Unknown type'} · {new Date(document.createdAt).toLocaleDateString('en-IN')}</p>{document.rejectionReason ? <p className="text-sm text-red-700">Reason: {document.rejectionReason}</p> : null}</div>{document.verificationStatus === 'PENDING' ? <div className="flex gap-2"><Button size="sm" onClick={() => onReview({ partnerId: partner.id, partnerName: partner.user.name, recordId: document.id, recordType: 'document', action: 'approve' })}>Approve</Button><Button size="sm" variant="destructive" onClick={() => onReview({ partnerId: partner.id, partnerName: partner.user.name, recordId: document.id, recordType: 'document', action: 'reject' })}>Reject</Button></div> : null}</div>)}
    </section>
  </>;
}

function Detail({ label, value }: { label: string; value: string | null }) {
  return <div><dt className="text-xs uppercase tracking-wide text-neutral-500">{label}</dt><dd className="mt-1 break-words font-medium">{value || 'Not provided'}</dd></div>;
}
