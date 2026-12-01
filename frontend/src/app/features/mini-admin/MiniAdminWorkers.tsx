import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { MapPin, Search, UserRound } from 'lucide-react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../../components/ui/dialog';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { Textarea } from '../../components/ui/textarea';
import { miniAdminService } from '../../services/api';

type WorkerFilter = 'all' | 'pending' | 'verified' | 'rejected' | 'suspended';
const isWorkerFilter = (value: string): value is WorkerFilter =>
  value === 'all' || value === 'pending' || value === 'verified' || value === 'rejected' || value === 'suspended';

const locationLabel = (worker: { locations: Array<{ city: string; state: string | null }>; city: string | null; state: string | null }) => {
  const locations = worker.locations.length
    ? worker.locations.map((location) => `${location.city}${location.state ? `, ${location.state}` : ''}`)
    : [worker.city && worker.state ? `${worker.city}, ${worker.state}` : worker.city].filter(Boolean);
  return [...new Set(locations)].join(' · ') || 'Location not provided';
};

export default function MiniAdminWorkers() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryFilter = searchParams.get('status');
  const [search, setSearch] = useState('');
  const [suspendTarget, setSuspendTarget] = useState<{ userId: string; name: string } | null>(null);
  const [suspensionReason, setSuspensionReason] = useState('');
  const status: WorkerFilter = queryFilter === 'verified' || queryFilter === 'rejected' || queryFilter === 'suspended' || queryFilter === 'pending' ? queryFilter : 'all';
  const workers = useQuery({ queryKey: ['mini-admin-workers', status], queryFn: () => miniAdminService.getWorkers(status) });

  const filteredWorkers = useMemo(() => {
    const searchText = search.trim().toLocaleLowerCase();
    if (!searchText) return workers.data ?? [];
    return (workers.data ?? []).filter((worker) =>
      [worker.user.name, worker.user.phone, ...worker.skills.map(({ subCategory }) => subCategory.name), locationLabel(worker)]
        .some((value) => value.toLocaleLowerCase().includes(searchText))
    );
  }, [search, workers.data]);

  const setStatus = (nextStatus: WorkerFilter) => {
    if (nextStatus === 'all') setSearchParams({});
    else setSearchParams({ status: nextStatus });
  };

  const refreshWorkerData = () => {
    void queryClient.invalidateQueries({ queryKey: ['mini-admin-workers'] });
    void queryClient.invalidateQueries({ queryKey: ['mini-admin-dashboard'] });
    void queryClient.invalidateQueries({ queryKey: ['mini-admin-audit'] });
  };
  const suspendMutation = useMutation({
    mutationFn: ({ userId, reason }: { userId: string; reason: string }) => miniAdminService.suspendWorker(userId, reason),
    onSuccess: () => { refreshWorkerData(); setSuspendTarget(null); setSuspensionReason(''); toast.success('Worker suspended'); },
    onError: (error: { response?: { data?: { message?: string } } }) => toast.error(error.response?.data?.message || 'Unable to suspend worker.'),
  });
  const reactivateMutation = useMutation({
    mutationFn: miniAdminService.reactivateWorker,
    onSuccess: () => { refreshWorkerData(); toast.success('Worker reactivated'); },
    onError: (error: { response?: { data?: { message?: string } } }) => toast.error(error.response?.data?.message || 'Unable to reactivate worker.'),
  });

  const confirmSuspend = () => {
    if (!suspendTarget || !suspensionReason.trim()) {
      toast.error('Enter a suspension reason.');
      return;
    }
    suspendMutation.mutate({ userId: suspendTarget.userId, reason: suspensionReason.trim() });
  };

  return (
    <div className="space-y-6">
      <section>
        <h1 className="text-3xl font-bold">Worker management</h1>
        <p className="mt-1 text-neutral-600 dark:text-neutral-400">Worker profiles within your active assigned territories.</p>
      </section>

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-[1fr_14rem]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            <Input className="pl-9" placeholder="Search by name, phone, skill or location" value={search} onChange={(event) => setSearch(event.target.value)} />
          </div>
          <select aria-label="Filter workers" className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={status} onChange={(event) => { if (isWorkerFilter(event.target.value)) setStatus(event.target.value); }}>
            <option value="all">All workers</option>
            <option value="pending">Pending verification</option>
            <option value="verified">Verified</option>
            <option value="rejected">Rejected</option>
            <option value="suspended">Suspended</option>
          </select>
        </CardContent>
      </Card>

      {workers.isLoading ? <p className="py-10 text-center text-sm text-neutral-500">Loading workers…</p> : null}
      {workers.isError ? <Card><CardContent className="py-10 text-center text-sm text-red-600">Unable to load workers. Please try again.</CardContent></Card> : null}
      {!workers.isLoading && !workers.isError && filteredWorkers.length === 0 ? (
        <Card><CardContent className="py-12 text-center text-sm text-neutral-500">No workers match this filter.</CardContent></Card>
      ) : null}
      <div className="grid gap-4 xl:grid-cols-2">
        {filteredWorkers.map((worker) => (
          <Card key={worker.id}>
            <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
              <div className="flex min-w-0 items-center gap-3">
                {worker.profilePhotoUrl ? <img src={worker.profilePhotoUrl} alt="" className="h-12 w-12 rounded-full object-cover" /> : <div className="flex h-12 w-12 items-center justify-center rounded-full bg-neutral-100 dark:bg-neutral-800"><UserRound className="h-6 w-6 text-neutral-500" /></div>}
                <div className="min-w-0">
                  <CardTitle className="truncate text-lg">{worker.user.name}</CardTitle>
                  <p className="mt-1 text-sm text-neutral-500">{worker.user.phone}</p>
                </div>
              </div>
              <Badge variant={worker.isVerified ? 'secondary' : worker.rejectionReason ? 'destructive' : 'outline'}>
                {worker.isVerified ? 'Verified' : worker.rejectionReason ? 'Rejected' : 'Pending'}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-start gap-2 text-sm text-neutral-600 dark:text-neutral-300">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
                <span>{locationLabel(worker)}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {worker.skills.map(({ id, subCategory }) => <Badge key={id} variant="secondary">{subCategory.name}</Badge>)}
                {worker.isSuspended ? <Badge variant="destructive">Suspended</Badge> : null}
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><p className="text-neutral-500">Experience</p><p className="font-medium">{worker.experience} years</p></div>
                <div><p className="text-neutral-500">Rating</p><p className="font-medium">{worker.totalReviews ? `${worker.rating.toFixed(1)} (${worker.totalReviews})` : 'No reviews'}</p></div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline" size="sm"><Link to={`/mini-admin/workers/${worker.userId}`}>View worker profile</Link></Button>
                {worker.isVerified && !worker.isSuspended ? (
                  <Button variant="outline" size="sm" onClick={() => { setSuspensionReason(''); setSuspendTarget({ userId: worker.userId, name: worker.user.name }); }}>Suspend</Button>
                ) : null}
                {worker.isSuspended ? (
                  <Button variant="outline" size="sm" onClick={() => reactivateMutation.mutate(worker.userId)} disabled={reactivateMutation.isPending}>Reactivate</Button>
                ) : null}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={!!suspendTarget} onOpenChange={(open) => { if (!open && !suspendMutation.isPending) setSuspendTarget(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Suspend {suspendTarget?.name ?? 'worker'}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="mini-admin-suspension-reason">Suspension reason (required)</Label>
              <Textarea id="mini-admin-suspension-reason" value={suspensionReason} onChange={(event) => setSuspensionReason(event.target.value)} maxLength={1000} />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setSuspendTarget(null)} disabled={suspendMutation.isPending}>Cancel</Button>
              <Button variant="destructive" onClick={confirmSuspend} disabled={suspendMutation.isPending}>{suspendMutation.isPending ? 'Suspending…' : 'Confirm suspension'}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
