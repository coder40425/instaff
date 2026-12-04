import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '../../components/ui/dialog';
import { Label } from '../../components/ui/label';
import { Textarea } from '../../components/ui/textarea';
import { miniAdminService } from '../../services/api';
import type { MiniAdminComplaint } from '../../types';

type ComplaintAction = 'resolve' | 'reject';
type ApiError = { response?: { data?: { message?: string } } };

export default function MiniAdminComplaints() {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<{ complaint: MiniAdminComplaint; action: ComplaintAction } | null>(null);
  const [notes, setNotes] = useState('');
  const complaints = useQuery<MiniAdminComplaint[]>({ queryKey: ['mini-admin-complaints'], queryFn: miniAdminService.getComplaints });

  const mutation = useMutation({
    mutationFn: ({ complaintId, action, adminNotes }: { complaintId: string; action: ComplaintAction; adminNotes: string }) =>
      action === 'resolve'
        ? miniAdminService.resolveComplaint(complaintId, adminNotes)
        : miniAdminService.rejectComplaint(complaintId, adminNotes),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['mini-admin-complaints'] }),
        queryClient.invalidateQueries({ queryKey: ['mini-admin-audit'] }),
        queryClient.invalidateQueries({ queryKey: ['mini-admin-dashboard'] }),
      ]);
      toast.success(`Complaint ${selected?.action === 'resolve' ? 'resolved' : 'rejected'}`);
      setSelected(null);
      setNotes('');
    },
    onError: (error: ApiError) => toast.error(error.response?.data?.message || 'Unable to update complaint.'),
  });

  return (
    <div className="space-y-6">
      <section><h1 className="text-3xl font-bold">Complaints</h1><p className="mt-1 text-neutral-600 dark:text-neutral-400">Resolve complaints attached to bookings in your active territories.</p></section>
      {complaints.isLoading ? <p className="py-10 text-center text-sm text-neutral-500">Loading complaints…</p> : null}
      {complaints.isError ? <Card><CardContent className="py-10 text-center text-sm text-red-600">Unable to load complaints in your territories.</CardContent></Card> : null}
      {!complaints.isLoading && !complaints.isError && complaints.data?.length === 0 ? <Card><CardContent className="py-12 text-center text-sm text-neutral-500">No complaints found in your territories.</CardContent></Card> : null}
      <div className="space-y-4">
        {complaints.data?.map((complaint) => (
          <Card key={complaint.id}>
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <div><CardTitle>{complaint.reason}</CardTitle><p className="mt-1 text-sm text-neutral-500">{complaint.booking.city} · {new Date(complaint.createdAt).toLocaleString('en-IN')}</p><p className="mt-1 text-xs text-neutral-500">Booking {complaint.bookingId}</p></div>
              <Badge variant={complaint.status === 'OPEN' ? 'outline' : complaint.status === 'RESOLVED' ? 'secondary' : 'destructive'}>{complaint.status}</Badge>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm">Customer: {complaint.booking.customerName} · Worker: {complaint.booking.workerName}</p>
              {complaint.description ? <p className="whitespace-pre-wrap text-sm text-neutral-600 dark:text-neutral-300">{complaint.description}</p> : null}
              {complaint.adminNotes ? <p className="rounded-md bg-neutral-50 p-3 text-sm dark:bg-neutral-900">Admin notes: {complaint.adminNotes}</p> : null}
              {complaint.status === 'OPEN' ? <div className="flex gap-2"><Button size="sm" onClick={() => { setNotes(''); setSelected({ complaint, action: 'resolve' }); }}>Resolve</Button><Button size="sm" variant="destructive" onClick={() => { setNotes(''); setSelected({ complaint, action: 'reject' }); }}>Reject</Button></div> : null}
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={Boolean(selected)} onOpenChange={(open) => { if (!open && !mutation.isPending) setSelected(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{selected?.action === 'resolve' ? 'Resolve complaint' : 'Reject complaint'}</DialogTitle></DialogHeader>
          <p className="text-sm text-neutral-600">Confirm this action for “{selected?.complaint.reason}”.</p>
          <div className="space-y-2"><Label htmlFor="mini-admin-complaint-notes">Notes (optional)</Label><Textarea id="mini-admin-complaint-notes" value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={2000} /></div>
          <DialogFooter><Button variant="outline" onClick={() => setSelected(null)} disabled={mutation.isPending}>Back</Button><Button variant={selected?.action === 'reject' ? 'destructive' : 'default'} disabled={!selected || mutation.isPending} onClick={() => selected && mutation.mutate({ complaintId: selected.complaint.id, action: selected.action, adminNotes: notes.trim() })}>{mutation.isPending ? 'Saving…' : 'Confirm'}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
