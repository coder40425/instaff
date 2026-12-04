import { useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check, MapPin, UserRound, X } from 'lucide-react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Textarea } from '../../components/ui/textarea';
import { miniAdminService } from '../../services/api';

export default function MiniAdminPendingWorkers() {
  const queryClient = useQueryClient();
  const [rejectingUserId, setRejectingUserId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const pending = useQuery({ queryKey: ['mini-admin-pending-workers'], queryFn: miniAdminService.getPendingWorkers });

  const refreshWorkerData = () => {
    void queryClient.invalidateQueries({ queryKey: ['mini-admin-pending-workers'] });
    void queryClient.invalidateQueries({ queryKey: ['mini-admin-workers'] });
    void queryClient.invalidateQueries({ queryKey: ['mini-admin-dashboard'] });
    void queryClient.invalidateQueries({ queryKey: ['mini-admin-audit'] });
  };

  const approve = useMutation({
    mutationFn: miniAdminService.approveWorker,
    onSuccess: () => { toast.success('Worker verified'); refreshWorkerData(); },
    onError: (error: { response?: { data?: { message?: string } } }) => toast.error(error.response?.data?.message || 'Unable to verify worker.'),
  });
  const reject = useMutation({
    mutationFn: ({ userId, rejectionReason }: { userId: string; rejectionReason: string }) => miniAdminService.rejectWorker(userId, rejectionReason),
    onSuccess: () => { toast.success('Worker verification rejected'); setRejectingUserId(null); setReason(''); refreshWorkerData(); },
    onError: (error: { response?: { data?: { message?: string } } }) => toast.error(error.response?.data?.message || 'Unable to reject worker.'),
  });

  const submitRejection = (userId: string) => {
    if (!reason.trim()) {
      toast.error('Enter a reason for rejecting this verification.');
      return;
    }
    reject.mutate({ userId, rejectionReason: reason.trim() });
  };

  return (
    <div className="space-y-6">
      <section>
        <h1 className="text-3xl font-bold">Pending worker verification</h1>
        <p className="mt-1 text-neutral-600 dark:text-neutral-400">Review and decide on workers in your active territories.</p>
      </section>

      <p className="rounded-lg border bg-white p-3 text-sm text-neutral-600 dark:bg-neutral-900 dark:text-neutral-300">
        The current worker schema stores profile details but has no uploaded worker-document records. Aadhaar is masked here; the listed profile fields are the available verification information.
      </p>

      {pending.isLoading ? <p className="py-10 text-center text-sm text-neutral-500">Loading verification queue…</p> : null}
      {pending.isError ? <Card><CardContent className="py-10 text-center text-sm text-red-600">Unable to load the verification queue. Please try again.</CardContent></Card> : null}
      {!pending.isLoading && !pending.isError && pending.data?.length === 0 ? <Card><CardContent className="py-12 text-center text-sm text-neutral-500">There are no workers awaiting verification in your territories.</CardContent></Card> : null}

      <div className="space-y-4">
        {pending.data?.map((worker) => (
          <Card key={worker.id}>
            <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
              <div className="flex min-w-0 items-center gap-3">
                {worker.profilePhotoUrl ? <img src={worker.profilePhotoUrl} alt="" className="h-12 w-12 rounded-full object-cover" /> : <div className="flex h-12 w-12 items-center justify-center rounded-full bg-neutral-100 dark:bg-neutral-800"><UserRound className="h-6 w-6 text-neutral-500" /></div>}
                <div className="min-w-0">
                  <CardTitle className="truncate text-lg">{worker.user.name}</CardTitle>
                  <p className="mt-1 text-sm text-neutral-500">{worker.user.phone} · Aadhaar ending {worker.aadhaarLastFour}</p>
                </div>
              </div>
              <Badge variant="outline">Pending</Badge>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 text-sm sm:grid-cols-3">
                <div><p className="text-neutral-500">Experience</p><p className="font-medium">{worker.experience} years</p></div>
                <div><p className="text-neutral-500">Expected salary</p><p className="font-medium">₹{worker.expectedSalary.toLocaleString('en-IN')}</p></div>
                <div><p className="text-neutral-500">Account email</p><p className="font-medium">{worker.user.email || 'Not provided'}</p></div>
              </div>
              <div className="flex items-start gap-2 text-sm text-neutral-600 dark:text-neutral-300">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
                <span>{worker.locations.map(({ city, state }) => `${city}${state ? `, ${state}` : ''}`).join(' · ') || 'Location not provided'}</span>
              </div>
              {worker.aboutYourself ? <p className="text-sm text-neutral-600 dark:text-neutral-300">{worker.aboutYourself}</p> : null}
              <div className="flex flex-wrap gap-1.5">
                {worker.skills.map(({ id, subCategory }) => <Badge key={id} variant="secondary">{subCategory.name}</Badge>)}
                {worker.certifications ? <Badge variant="outline">Certifications supplied</Badge> : null}
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t pt-4">
                <Button asChild variant="outline" size="sm"><Link to={`/mini-admin/workers/${worker.userId}`}>View full profile</Link></Button>
                <Button size="sm" onClick={() => approve.mutate(worker.userId)} disabled={approve.isPending || reject.isPending}>
                  <Check className="mr-1 h-4 w-4" />Approve verification
                </Button>
                {rejectingUserId !== worker.userId ? (
                  <Button size="sm" variant="outline" onClick={() => { setRejectingUserId(worker.userId); setReason(''); }} disabled={approve.isPending || reject.isPending}>
                    <X className="mr-1 h-4 w-4" />Reject
                  </Button>
                ) : null}
              </div>
              {rejectingUserId === worker.userId ? (
                <div className="space-y-2 rounded-lg border border-red-200 bg-red-50/50 p-3 dark:border-red-900 dark:bg-red-950/10">
                  <label className="text-sm font-medium" htmlFor={`rejection-${worker.userId}`}>Reason for rejection</label>
                  <Textarea id={`rejection-${worker.userId}`} value={reason} onChange={(event) => setReason(event.target.value)} maxLength={1000} placeholder="Explain what the worker needs to correct." />
                  <div className="flex justify-end gap-2">
                    <Button variant="ghost" size="sm" onClick={() => setRejectingUserId(null)} disabled={reject.isPending}>Keep pending</Button>
                    <Button variant="destructive" size="sm" onClick={() => submitRejection(worker.userId)} disabled={reject.isPending}>{reject.isPending ? 'Submitting…' : 'Submit rejection'}</Button>
                  </div>
                </div>
              ) : null}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
