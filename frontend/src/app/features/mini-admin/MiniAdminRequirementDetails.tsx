import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, CalendarDays, MapPin, UsersRound } from 'lucide-react';
import type { MiniAdminRequirementDetail } from '../../types';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '../../components/ui/dialog';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { Textarea } from '../../components/ui/textarea';
import { miniAdminService } from '../../services/api';

type ApiError = { response?: { data?: { message?: string } } };
const assignable = new Set(['PRIMARY', 'BACKUP']);

export default function MiniAdminRequirementDetails() {
  const { requirementId = '' } = useParams();
  const queryClient = useQueryClient();
  const [replacementTarget, setReplacementTarget] = useState<MiniAdminRequirementDetail['candidates'][number] | null>(null);
  const [replacementReason, setReplacementReason] = useState('');
  const [replacementWorkers, setReplacementWorkers] = useState<Record<string, string>>({});
  const [dutyTransition, setDutyTransition] = useState<{ candidateId: string; status: 'JOINED' | 'ACTIVE_DUTY' | 'COMPLETED'; workerName: string; label: string } | null>(null);
  const [dutyReason, setDutyReason] = useState('');
  const [dutyFollowUp, setDutyFollowUp] = useState('');
  const requirement = useQuery<MiniAdminRequirementDetail>({ queryKey: ['mini-admin-requirement', requirementId], queryFn: () => miniAdminService.getRequirement(requirementId), enabled: Boolean(requirementId) });
  const refresh = async () => Promise.all([
    queryClient.invalidateQueries({ queryKey: ['mini-admin-requirement', requirementId] }),
    queryClient.invalidateQueries({ queryKey: ['mini-admin-requirements'] }),
    queryClient.invalidateQueries({ queryKey: ['mini-admin-dashboard'] }),
    queryClient.invalidateQueries({ queryKey: ['mini-admin-audit'] }),
  ]);
  const afterMutation = (successMessage: string) => async () => { await refresh(); toast.success(successMessage); };
  const handleMutationError = (error: ApiError) => toast.error(error.response?.data?.message || 'Unable to update this requirement.');
  const matchMutation = useMutation({ mutationFn: () => miniAdminService.generateRequirementMatches(requirementId), onSuccess: afterMutation('Matching candidates refreshed'), onError: handleMutationError });
  const poolMutation = useMutation({ mutationFn: () => miniAdminService.buildAssignmentPool(requirementId), onSuccess: afterMutation('Assignment pool updated'), onError: handleMutationError });
  const verifyMutation = useMutation({ mutationFn: (candidateId: string) => miniAdminService.verifyRequirementCandidate(requirementId, candidateId), onSuccess: afterMutation('Candidate verified and shortlisted'), onError: handleMutationError });
  const designationMutation = useMutation({ mutationFn: ({ candidateId, designation }: { candidateId: string; designation: 'PRIMARY' | 'BACKUP' }) => miniAdminService.designateRequirementCandidate(requirementId, candidateId, designation), onSuccess: (_result, variables) => afterMutation(`Candidate selected as ${variables.designation.toLowerCase()}`)(), onError: handleMutationError });
  const dutyMutation = useMutation({ mutationFn: ({ candidateId, status, reason, nextFollowUpAt }: { candidateId: string; status: 'JOINED' | 'ACTIVE_DUTY' | 'COMPLETED'; reason?: string; nextFollowUpAt?: string }) => miniAdminService.updateRequirementCandidateDuty(requirementId, candidateId, status, { reason, nextFollowUpAt }), onSuccess: (_result, variables) => { setDutyTransition(null); setDutyReason(''); setDutyFollowUp(''); return afterMutation(`Candidate marked ${variables.status.replace(/_/g, ' ').toLowerCase()}`)(); }, onError: handleMutationError });
  const offerMutation = useMutation({ mutationFn: (variables: { workerProfileId: string; replacementRequestId?: string }) => miniAdminService.offerRequirementWorker(requirementId, variables.workerProfileId, variables.replacementRequestId), onSuccess: afterMutation('Assignment offer sent'), onError: handleMutationError });
  const cancelReplacementMutation = useMutation({ mutationFn: (replacementRequestId: string) => miniAdminService.cancelAssignmentReplacement(requirementId, replacementRequestId), onSuccess: afterMutation('Replacement request cancelled'), onError: handleMutationError });
  const requestReplacementMutation = useMutation({
    mutationFn: ({ candidateId, reason }: { candidateId: string; reason: string }) => miniAdminService.requestAssignmentReplacement(requirementId, candidateId, reason),
    onSuccess: async () => { await refresh(); setReplacementTarget(null); setReplacementReason(''); toast.success('Replacement request opened'); },
    onError: (error: ApiError) => toast.error(error.response?.data?.message || 'Unable to request a replacement.'),
  });

  if (requirement.isLoading) return <p className="py-12 text-center text-sm text-neutral-500">Loading requirement…</p>;
  if (requirement.isError || !requirement.data) return <Card><CardContent className="py-12 text-center text-sm text-red-600">This requirement could not be found in your active territories.</CardContent></Card>;

  const item = requirement.data;
  const assignableStatus = ['OPEN', 'MATCHING', 'IN_PROGRESS'].includes(item.status);
  const canBuildPool = assignableStatus || item.status === 'CUSTOMER_REVIEW';
  const activeStatus = canBuildPool || item.status === 'FILLED' || item.status === 'IN_PROGRESS';
  const handleRequestReplacement = () => {
    if (!replacementTarget || replacementReason.trim().length < 3) return;
    requestReplacementMutation.mutate({ candidateId: replacementTarget.id, reason: replacementReason.trim() });
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Button asChild variant="ghost" size="sm"><Link to="/mini-admin/requirements"><ArrowLeft className="mr-1 h-4 w-4" />Back to requirements</Link></Button>
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div><div className="flex flex-wrap items-center gap-2"><CardTitle className="text-2xl">{item.subCategory.name}</CardTitle><Badge variant="outline">{item.businessModel === 'BULK_MANPOWER' ? 'Bulk Manpower' : item.businessModel === 'LIVE_IN_24_HOURS' ? 'Live-in 24 Hours' : item.businessModel === 'GIG_WORK' ? 'Gig Work' : 'Regular Employment'}</Badge></div><p className="mt-1 text-neutral-500">{item.category.name}</p></div>
          <Badge variant="outline">{item.status.replace(/_/g, ' ')}</Badge>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2">
          <Detail icon={MapPin} label="Territory" value={`${item.city}${item.state ? `, ${item.state}` : ''}`} />
          <Detail icon={UsersRound} label="Workers requested" value={String(item.requiredWorkerCount)} />
          <Detail label="Assignment mode" value={item.assignmentMode.replace(/_/g, ' ')} />
          <Detail label="Backup pool size" value={String(item.backupPoolSize)} />
          <Detail icon={CalendarDays} label="Joining date" value={new Date(item.joiningDate).toLocaleDateString('en-IN')} />
          <Detail label="Source" value={item.source.replace(/_/g, ' ')} />
          <Detail label="Created" value={new Date(item.createdAt).toLocaleString('en-IN')} />
          <Detail label="Last updated" value={new Date(item.updatedAt).toLocaleString('en-IN')} />
        </CardContent>
        {assignableStatus || canBuildPool ? <CardContent className="flex flex-wrap gap-2 border-t pt-4">{assignableStatus ? <Button disabled={matchMutation.isPending} onClick={() => matchMutation.mutate()}>{matchMutation.isPending ? 'Matching…' : 'Generate matches'}</Button> : null}{canBuildPool ? <Button variant="outline" disabled={poolMutation.isPending} onClick={() => poolMutation.mutate()}>{poolMutation.isPending ? 'Building…' : 'Build assignment pool'}</Button> : null}</CardContent> : null}
      </Card>

      {!!item.activity?.length ? <Card><CardHeader><CardTitle>Activity history</CardTitle></CardHeader><CardContent className="space-y-3">{item.activity.map((event) => <div key={event.id} className="border-l-2 border-neutral-200 pl-3 dark:border-neutral-700"><div className="flex flex-wrap justify-between gap-2"><p className="font-medium">{event.action.replace(/_/g, ' ')}</p><time className="text-xs text-neutral-500">{new Date(event.createdAt).toLocaleString('en-IN')}</time></div><p className="text-xs text-neutral-500">{event.actor?.name ?? event.actorRole} · {event.previousStatus ?? '—'} → {event.newStatus ?? '—'}</p>{event.reason ? <p className="mt-1 text-sm">{event.reason}</p> : null}{event.nextFollowUpAt ? <p className="mt-1 text-xs text-neutral-500">Follow-up: {new Date(event.nextFollowUpAt).toLocaleString('en-IN')}</p> : null}</div>)}</CardContent></Card> : null}

      <Card>
        <CardHeader><CardTitle>Matching and assignment pipeline</CardTitle><p className="text-sm text-neutral-500">Workers express interest and confirm availability before verification. Customer acceptance and worker final confirmation are required before assignment.</p></CardHeader>
        <CardContent className="space-y-3">
          {item.candidates.length === 0 ? <p className="py-6 text-center text-sm text-neutral-500">No territory-matched candidates yet. Generate matches to begin.</p> : null}
          {item.candidates.map((candidate) => {
            const replacementOpen = candidate.replacementRequestsCurrent.some((request) => request.status === 'OPEN' || request.status === 'OFFERED');
            const replacementEverResolved = candidate.replacementRequestsCurrent.some((request) => request.status === 'RESOLVED');
            const mayRequestReplacement = activeStatus && candidate.status === 'ASSIGNED' && !replacementOpen && !replacementEverResolved;
            const nextDutyStatus = candidate.status === 'ASSIGNED' ? 'JOINED' : candidate.status === 'JOINED' ? 'ACTIVE_DUTY' : candidate.status === 'ACTIVE_DUTY' ? 'COMPLETED' : null;
            return <div key={candidate.id} className="rounded-lg border p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-3">{candidate.workerProfile.profilePhotoUrl ? <img src={candidate.workerProfile.profilePhotoUrl} alt="" className="h-10 w-10 rounded-full object-cover" /> : <div className="h-10 w-10 rounded-full bg-neutral-100 dark:bg-neutral-800" />}<div><p className="font-semibold">{candidate.workerProfile.user.name}</p><p className="text-sm text-neutral-500">{candidate.workerProfile.skills.map((skill) => skill.subCategory.name).join(', ') || 'No listed skills'}</p><p className="text-xs text-neutral-500">{candidate.workerProfile.city ? `${candidate.workerProfile.city}${candidate.workerProfile.state ? `, ${candidate.workerProfile.state}` : ''}` : candidate.workerProfile.locations.map((location) => `${location.city}${location.state ? `, ${location.state}` : ''}`).join(' · ')} · {candidate.workerProfile.experience} years’ experience</p></div></div>
                <div className="flex flex-wrap items-center gap-2"><Badge variant={candidate.status === 'ASSIGNED' ? 'secondary' : candidate.status === 'REJECTED' || candidate.status === 'EXPIRED' ? 'destructive' : 'outline'}>{candidate.status}</Badge>{candidate.matchScore !== null ? <span className="text-xs text-neutral-500">Score {Math.round(candidate.matchScore)}</span> : null}</div>
              </div>
              {candidate.matchReason ? <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-300">{candidate.matchReason}</p> : null}
              <div className="mt-3 flex flex-wrap gap-2">
                {candidate.status === 'AVAILABILITY_CONFIRMED' ? <Button size="sm" disabled={verifyMutation.isPending} onClick={() => verifyMutation.mutate(candidate.id)}>{verifyMutation.isPending ? 'Verifying…' : 'Verify & shortlist'}</Button> : null}
                {canBuildPool && ['SHORTLISTED', 'PRIMARY', 'BACKUP'].includes(candidate.status) && candidate.status !== 'PRIMARY' ? <Button size="sm" variant="outline" disabled={designationMutation.isPending} onClick={() => designationMutation.mutate({ candidateId: candidate.id, designation: 'PRIMARY' })}>Select Primary</Button> : null}
                {canBuildPool && item.assignmentMode !== 'PREFERRED_SINGLE' && ['SHORTLISTED', 'PRIMARY', 'BACKUP'].includes(candidate.status) && candidate.status !== 'BACKUP' ? <Button size="sm" variant="outline" disabled={designationMutation.isPending} onClick={() => designationMutation.mutate({ candidateId: candidate.id, designation: 'BACKUP' })}>Select Backup</Button> : null}
                {nextDutyStatus ? <Button size="sm" disabled={dutyMutation.isPending} onClick={() => { const label = nextDutyStatus === 'JOINED' ? 'Mark joined' : nextDutyStatus === 'ACTIVE_DUTY' ? 'Start duty' : 'Mark completed'; setDutyTransition({ candidateId: candidate.id, status: nextDutyStatus, workerName: candidate.workerProfile.user.name, label }); setDutyReason(''); setDutyFollowUp(''); }}>{nextDutyStatus === 'JOINED' ? 'Mark joined' : nextDutyStatus === 'ACTIVE_DUTY' ? 'Start duty' : 'Mark completed'}</Button> : null}
                {mayRequestReplacement ? <Button size="sm" variant="outline" onClick={() => { setReplacementTarget(candidate); setReplacementReason(''); }}>Request replacement</Button> : null}
              </div>
              {candidate.replacementRequestsCurrent.map((request) => <div key={request.id} className="mt-3 rounded-md bg-neutral-50 p-3 text-sm dark:bg-neutral-900"><div className="flex flex-wrap items-center justify-between gap-2"><p><strong>Replacement {request.status.toLowerCase()}</strong> · {request.reason}</p>{(request.status === 'OPEN' || request.status === 'OFFERED') ? <Button size="sm" variant="outline" disabled={cancelReplacementMutation.isPending} onClick={() => { if (window.confirm('Cancel this replacement request and expire its pending offer?')) cancelReplacementMutation.mutate(request.id); }}>Cancel request</Button> : null}</div>
                {request.status === 'OPEN' ? <div className="mt-3 flex flex-col gap-2 sm:flex-row"><select className="h-9 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm" value={replacementWorkers[request.id] ?? ''} onChange={(event) => setReplacementWorkers((current) => ({ ...current, [request.id]: event.target.value }))}><option value="">Select eligible candidate</option>{item.candidates.filter((entry) => assignable.has(entry.status) && entry.workerProfile.isVerified && !entry.workerProfile.isSuspended && entry.workerProfile.isAvailable).map((entry) => <option key={entry.id} value={entry.workerProfileId}>{entry.workerProfile.user.name} · {entry.status}</option>)}</select><Button size="sm" disabled={!replacementWorkers[request.id] || offerMutation.isPending} onClick={() => { const workerProfileId = replacementWorkers[request.id]; if (workerProfileId && window.confirm('Send a replacement offer using the existing assignment workflow?')) offerMutation.mutate({ workerProfileId, replacementRequestId: request.id }); }}>Offer replacement</Button></div> : null}
              </div>)}
            </div>;
          })}
        </CardContent>
      </Card>

      <Dialog open={Boolean(replacementTarget)} onOpenChange={(open) => { if (!open && !requestReplacementMutation.isPending) setReplacementTarget(null); }}>
        <DialogContent><DialogHeader><DialogTitle>Request worker replacement</DialogTitle></DialogHeader><p className="text-sm text-neutral-600">This opens the existing replacement request workflow for {replacementTarget?.workerProfile.user.name}.</p><div className="space-y-2"><Label htmlFor="mini-admin-replacement-reason">Reason (required)</Label><Textarea id="mini-admin-replacement-reason" value={replacementReason} onChange={(event) => setReplacementReason(event.target.value)} minLength={3} maxLength={1000} /></div><DialogFooter><Button variant="outline" disabled={requestReplacementMutation.isPending} onClick={() => setReplacementTarget(null)}>Cancel</Button><Button disabled={requestReplacementMutation.isPending || replacementReason.trim().length < 3} onClick={handleRequestReplacement}>{requestReplacementMutation.isPending ? 'Submitting…' : 'Submit request'}</Button></DialogFooter></DialogContent>
      </Dialog>
      <Dialog open={Boolean(dutyTransition)} onOpenChange={(open) => { if (!open && !dutyMutation.isPending) setDutyTransition(null); }}>
        <DialogContent><DialogHeader><DialogTitle>{dutyTransition?.label} · {dutyTransition?.workerName}</DialogTitle></DialogHeader>
          <div className="space-y-4"><div className="space-y-2"><Label htmlFor="mini-duty-note">Internal remarks</Label><Textarea id="mini-duty-note" value={dutyReason} onChange={(event) => setDutyReason(event.target.value)} maxLength={1000} placeholder="Add context for the lifecycle history (optional)" /></div><div className="space-y-2"><Label htmlFor="mini-duty-follow-up">Next follow-up date and time</Label><Input id="mini-duty-follow-up" type="datetime-local" value={dutyFollowUp} onChange={(event) => setDutyFollowUp(event.target.value)} /></div></div>
          <DialogFooter><Button variant="outline" disabled={dutyMutation.isPending} onClick={() => setDutyTransition(null)}>Cancel</Button><Button disabled={!dutyTransition || dutyMutation.isPending} onClick={() => { if (!dutyTransition) return; const nextFollowUpAt = dutyFollowUp ? new Date(dutyFollowUp).toISOString() : undefined; dutyMutation.mutate({ candidateId: dutyTransition.candidateId, status: dutyTransition.status, reason: dutyReason.trim() || undefined, nextFollowUpAt }); }}>{dutyMutation.isPending ? 'Saving…' : 'Save transition'}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Detail({ icon: Icon, label, value }: { icon?: typeof MapPin; label: string; value: string }) {
  return <div className="flex items-start gap-3">{Icon ? <Icon className="mt-0.5 h-4 w-4 text-neutral-500" /> : null}<div><p className="text-xs uppercase tracking-wide text-neutral-500">{label}</p><p className="mt-1 font-medium">{value}</p></div></div>;
}
