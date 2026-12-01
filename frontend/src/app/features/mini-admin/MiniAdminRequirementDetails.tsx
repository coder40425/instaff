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
import { Label } from '../../components/ui/label';
import { Textarea } from '../../components/ui/textarea';
import { miniAdminService } from '../../services/api';

type ApiError = { response?: { data?: { message?: string } } };
const assignable = new Set(['RECOMMENDED', 'SHORTLISTED', 'PRIMARY', 'BACKUP']);

export default function MiniAdminRequirementDetails() {
  const { requirementId = '' } = useParams();
  const queryClient = useQueryClient();
  const [replacementTarget, setReplacementTarget] = useState<MiniAdminRequirementDetail['candidates'][number] | null>(null);
  const [replacementReason, setReplacementReason] = useState('');
  const [replacementWorkers, setReplacementWorkers] = useState<Record<string, string>>({});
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
  const assignableStatus = item.status === 'OPEN' || item.status === 'MATCHING';
  const activeStatus = assignableStatus || item.status === 'FILLED';
  const handleRequestReplacement = () => {
    if (!replacementTarget || replacementReason.trim().length < 3) return;
    requestReplacementMutation.mutate({ candidateId: replacementTarget.id, reason: replacementReason.trim() });
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Button asChild variant="ghost" size="sm"><Link to="/mini-admin/requirements"><ArrowLeft className="mr-1 h-4 w-4" />Back to requirements</Link></Button>
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div><CardTitle className="text-2xl">{item.subCategory.name}</CardTitle><p className="mt-1 text-neutral-500">{item.category.name}</p></div>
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
        {assignableStatus ? <CardContent className="flex flex-wrap gap-2 border-t pt-4"><Button disabled={matchMutation.isPending} onClick={() => matchMutation.mutate()}>{matchMutation.isPending ? 'Matching…' : 'Generate matches'}</Button><Button variant="outline" disabled={poolMutation.isPending} onClick={() => poolMutation.mutate()}>{poolMutation.isPending ? 'Building…' : 'Build assignment pool'}</Button></CardContent> : null}
      </Card>

      <Card>
        <CardHeader><CardTitle>Matching and assignment pipeline</CardTitle><p className="text-sm text-neutral-500">Offers use the existing assignment rules; the worker must still accept the offer.</p></CardHeader>
        <CardContent className="space-y-3">
          {item.candidates.length === 0 ? <p className="py-6 text-center text-sm text-neutral-500">No territory-matched candidates yet. Generate matches to begin.</p> : null}
          {item.candidates.map((candidate) => {
            const replacementOpen = candidate.replacementRequestsCurrent.some((request) => request.status === 'OPEN' || request.status === 'OFFERED');
            const replacementEverResolved = candidate.replacementRequestsCurrent.some((request) => request.status === 'RESOLVED');
            const mayRequestReplacement = activeStatus && candidate.status === 'ASSIGNED' && !replacementOpen && !replacementEverResolved;
            return <div key={candidate.id} className="rounded-lg border p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-3">{candidate.workerProfile.profilePhotoUrl ? <img src={candidate.workerProfile.profilePhotoUrl} alt="" className="h-10 w-10 rounded-full object-cover" /> : <div className="h-10 w-10 rounded-full bg-neutral-100 dark:bg-neutral-800" />}<div><p className="font-semibold">{candidate.workerProfile.user.name}</p><p className="text-sm text-neutral-500">{candidate.workerProfile.skills.map((skill) => skill.subCategory.name).join(', ') || 'No listed skills'}</p><p className="text-xs text-neutral-500">{candidate.workerProfile.city ? `${candidate.workerProfile.city}${candidate.workerProfile.state ? `, ${candidate.workerProfile.state}` : ''}` : candidate.workerProfile.locations.map((location) => `${location.city}${location.state ? `, ${location.state}` : ''}`).join(' · ')} · {candidate.workerProfile.experience} years’ experience</p></div></div>
                <div className="flex flex-wrap items-center gap-2"><Badge variant={candidate.status === 'ASSIGNED' ? 'secondary' : candidate.status === 'REJECTED' || candidate.status === 'EXPIRED' ? 'destructive' : 'outline'}>{candidate.status}</Badge>{candidate.matchScore !== null ? <span className="text-xs text-neutral-500">Score {Math.round(candidate.matchScore)}</span> : null}</div>
              </div>
              {candidate.matchReason ? <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-300">{candidate.matchReason}</p> : null}
              <div className="mt-3 flex flex-wrap gap-2">
                {assignableStatus && assignable.has(candidate.status) ? <Button size="sm" disabled={offerMutation.isPending} onClick={() => { if (window.confirm(`Send an assignment offer to ${candidate.workerProfile.user.name}?`)) offerMutation.mutate({ workerProfileId: candidate.workerProfileId }); }}>Offer worker</Button> : null}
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
    </div>
  );
}

function Detail({ icon: Icon, label, value }: { icon?: typeof MapPin; label: string; value: string }) {
  return <div className="flex items-start gap-3">{Icon ? <Icon className="mt-0.5 h-4 w-4 text-neutral-500" /> : null}<div><p className="text-xs uppercase tracking-wide text-neutral-500">{label}</p><p className="mt-1 font-medium">{value}</p></div></div>;
}
