import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, CalendarDays, MapPin, RefreshCw } from 'lucide-react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../../components/ui/dialog';
import BookingCancellationDialog from '../../components/BookingCancellationDialog';
import BookingCancellationDetails from '../../components/BookingCancellationDetails';
import { miniAdminService } from '../../services/api';
import type { MiniAdminReplacementCandidate } from '../../types';

type ApiError = { response?: { data?: { message?: string } } };

export default function MiniAdminBookingDetails() {
  const { bookingId = '' } = useParams();
  const queryClient = useQueryClient();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reassignOpen, setReassignOpen] = useState(false);
  const booking = useQuery({ queryKey: ['mini-admin-booking', bookingId], queryFn: () => miniAdminService.getBooking(bookingId), enabled: Boolean(bookingId) });
  const candidates = useQuery<MiniAdminReplacementCandidate[]>({ queryKey: ['mini-admin-booking-candidates', bookingId], queryFn: () => miniAdminService.getReplacementCandidates(bookingId), enabled: reassignOpen && Boolean(bookingId) });
  const refresh = async () => Promise.all([
    queryClient.invalidateQueries({ queryKey: ['mini-admin-booking', bookingId] }),
    queryClient.invalidateQueries({ queryKey: ['mini-admin-bookings'] }),
    queryClient.invalidateQueries({ queryKey: ['mini-admin-dashboard'] }),
    queryClient.invalidateQueries({ queryKey: ['mini-admin-audit'] }),
  ]);

  const forceComplete = useMutation({
    mutationFn: () => miniAdminService.forceCompleteBooking(bookingId),
    onSuccess: async () => { await refresh(); toast.success('Booking marked as completed'); },
    onError: (error: ApiError) => toast.error(error.response?.data?.message || 'Unable to complete booking.'),
  });
  const cancel = useMutation({
    mutationFn: (reason: string) => miniAdminService.cancelBooking(bookingId, reason),
    onSuccess: async () => { await refresh(); setCancelOpen(false); toast.success('Booking cancelled'); },
    onError: (error: ApiError) => toast.error(error.response?.data?.message || 'Unable to cancel booking.'),
  });
  const reassign = useMutation({
    mutationFn: (workerId: string) => miniAdminService.reassignBooking(bookingId, workerId),
    onSuccess: async () => { await refresh(); setReassignOpen(false); toast.success('Replacement worker assigned'); },
    onError: (error: ApiError) => toast.error(error.response?.data?.message || 'Unable to reassign booking.'),
  });

  if (booking.isLoading) return <p className="py-12 text-center text-sm text-neutral-500">Loading booking…</p>;
  if (booking.isError || !booking.data) return <Card><CardContent className="py-12 text-center text-sm text-red-600">This booking could not be found in your active territories.</CardContent></Card>;

  const item = booking.data;
  const closed = item.status === 'COMPLETED' || item.status === 'CANCELLED';
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Button asChild variant="ghost" size="sm"><Link to="/mini-admin/bookings"><ArrowLeft className="mr-1 h-4 w-4" />Back to bookings</Link></Button>
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div><CardTitle className="text-2xl">{item.subCategory.name}</CardTitle><p className="mt-1 text-neutral-500">{item.subCategory.category.name} · {item.bookingType.toLowerCase()} booking</p></div>
          <Badge variant={item.status === 'COMPLETED' ? 'secondary' : item.status === 'CANCELLED' || item.status === 'REJECTED' ? 'destructive' : 'outline'}>{item.status.replace(/_/g, ' ')}</Badge>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2">
          <Detail icon={MapPin} label="City" value={item.city} />
          <Detail icon={CalendarDays} label="Scheduled" value={new Date(item.scheduledDate).toLocaleString('en-IN')} />
          <Detail label="Worker" value={item.workerName} />
          <Detail label="Duration" value={`${item.durationMinutes} minutes`} />
          <Detail label="Created" value={new Date(item.createdAt).toLocaleString('en-IN')} />
          <div><p className="text-xs uppercase tracking-wide text-neutral-500">Replacement</p><p className="mt-1 font-medium">{item.replacementRequested ? 'Requested' : 'Not requested'}</p></div>
        </CardContent>
        {item.replacementRequested && item.replacementReason ? <CardContent className="border-t pt-4"><p className="text-xs uppercase tracking-wide text-neutral-500">Replacement request reason</p><p className="mt-1 whitespace-pre-wrap text-sm">{item.replacementReason}</p></CardContent> : null}
        {item.status === 'CANCELLED' ? <CardContent className="border-t pt-4"><BookingCancellationDetails status={item.status} cancelledAt={item.cancelledAt} cancellationReason={item.cancellationReason} cancelledBy={item.cancelledBy} /></CardContent> : null}
        {!closed ? <CardContent className="flex flex-wrap gap-2 border-t pt-4">
          <Button disabled={forceComplete.isPending} onClick={() => { if (window.confirm('Force-complete this booking? The existing completion workflow will run.')) forceComplete.mutate(); }}>{forceComplete.isPending ? 'Completing…' : 'Force complete'}</Button>
          <Button variant="destructive" onClick={() => setCancelOpen(true)}>Cancel booking</Button>
          <Button variant="outline" onClick={() => setReassignOpen(true)}><RefreshCw className="mr-2 h-4 w-4" />Replace worker</Button>
        </CardContent> : null}
      </Card>
      <p className="text-sm text-neutral-500">Replacement candidates are limited to active assigned territories; the existing booking availability and status checks still apply.</p>

      <BookingCancellationDialog open={cancelOpen} title="Cancel booking" description="This will cancel the booking and any scheduled or in-progress visits using the existing cancellation workflow." isSubmitting={cancel.isPending} onOpenChange={setCancelOpen} onConfirm={(reason) => cancel.mutate(reason)} />
      <Dialog open={reassignOpen} onOpenChange={(open) => { if (!reassign.isPending) setReassignOpen(open); }}>
        <DialogContent className="max-w-lg"><DialogHeader><DialogTitle>Choose a replacement worker</DialogTitle></DialogHeader>
          {candidates.isLoading ? <p className="py-5 text-sm text-neutral-500">Loading eligible workers…</p> : null}
          {candidates.isError ? <p className="py-5 text-sm text-red-600">Unable to load eligible replacement workers.</p> : null}
          {!candidates.isLoading && !candidates.isError && candidates.data?.length === 0 ? <p className="py-5 text-sm text-neutral-500">No eligible workers in your active territories.</p> : null}
          <div className="max-h-80 space-y-2 overflow-y-auto">{candidates.data?.map((worker) => <div key={worker.id} className="flex items-center justify-between gap-3 rounded-md border p-3"><div><p className="font-medium">{worker.user.name}</p><p className="text-xs text-neutral-500">{worker.skills.map((skill) => skill.subCategory.name).join(', ')} · {worker.locations.map((location) => `${location.city}${location.state ? `, ${location.state}` : ''}`).join(' / ')}</p></div><Button size="sm" disabled={reassign.isPending} onClick={() => { if (window.confirm(`Assign ${worker.user.name} to this booking?`)) reassign.mutate(worker.userId); }}>Assign</Button></div>)}</div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Detail({ icon: Icon, label, value }: { icon?: typeof MapPin; label: string; value: string }) {
  return <div className="flex items-start gap-3">{Icon ? <Icon className="mt-0.5 h-4 w-4 text-neutral-500" /> : null}<div><p className="text-xs uppercase tracking-wide text-neutral-500">{label}</p><p className="mt-1 font-medium">{value}</p></div></div>;
}
