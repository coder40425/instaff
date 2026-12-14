import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, MailPlus, RefreshCw, UsersRound, UserX } from 'lucide-react';
import { toast } from 'sonner';
import PartnerLayout from '../../layouts/PartnerLayout';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { partnerService } from '../../services/partnerApi';
import type { PartnerWorkerInvitation } from '../../types/partner';

const messageOf = (error: unknown) =>
  (error as any)?.response?.data?.message || (error as Error | null)?.message || 'Please try again.';

const invitationStatusLabel = (status: PartnerWorkerInvitation['status']) =>
  status.charAt(0) + status.slice(1).toLowerCase();

export default function PartnerWorkers() {
  const queryClient = useQueryClient();
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [latestInvitation, setLatestInvitation] = useState<{
    invitationUrl: string;
    emailSent: boolean;
    emailError?: string;
    expiresAt: string;
  } | null>(null);
  const workersQuery = useQuery({ queryKey: ['partner-workers'], queryFn: partnerService.getWorkers });
  const invitationsQuery = useQuery({ queryKey: ['partner-worker-invitations'], queryFn: partnerService.getWorkerInvitations });

  const inviteMutation = useMutation({
    mutationFn: partnerService.inviteWorker,
    onSuccess: async (result) => {
      setLatestInvitation(result);
      setPhone('');
      setEmail('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['partner-worker-invitations'] }),
        queryClient.invalidateQueries({ queryKey: ['partner-profile'] }),
      ]);
      if (result.emailSent) toast.success('Invitation email sent. You can also copy the registration link.');
      else toast.error(result.emailError || 'Email delivery failed. Copy and share the invitation link.');
    },
    onError: (error) => toast.error(messageOf(error)),
  });
  const revokeMutation = useMutation({
    mutationFn: partnerService.revokeWorkerInvitation,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['partner-worker-invitations'] });
      toast.success('Invitation revoked.');
    },
    onError: (error) => toast.error(messageOf(error)),
  });
  const removeMutation = useMutation({
    mutationFn: partnerService.removeWorker,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['partner-workers'] }),
        queryClient.invalidateQueries({ queryKey: ['partner-profile'] }),
      ]);
      toast.success('Worker removed from your workforce.');
    },
    onError: (error) => toast.error(messageOf(error)),
  });

  const submitInvite = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    inviteMutation.mutate({ phone: phone.trim(), email: email.trim() });
  };

  const copyInvitation = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Invitation link copied.');
    } catch {
      toast.error('Could not copy the link. Select and copy it from the field.');
    }
  };

  return (
    <PartnerLayout>
      <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
        <header>
          <h1 className="text-2xl font-bold">My Workers</h1>
          <p className="mt-1 text-sm text-neutral-500">Invite new workers to register and join your Partner workforce.</p>
        </header>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><MailPlus className="h-5 w-5" />Invite a worker</CardTitle>
            <CardDescription>We’ll email a secure registration link. You can copy and share the link if email delivery fails.</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end" onSubmit={submitInvite}>
              <div className="space-y-2">
                <Label htmlFor="worker-invite-phone">Worker phone</Label>
                <Input id="worker-invite-phone" type="tel" autoComplete="tel" required minLength={10} maxLength={20} value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+91 98765 43210" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="worker-invite-email">Worker email</Label>
                <Input id="worker-invite-email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="worker@example.com" />
              </div>
              <Button type="submit" disabled={inviteMutation.isPending}>
                <MailPlus className="mr-2 h-4 w-4" />{inviteMutation.isPending ? 'Creating link…' : 'Send invitation'}
              </Button>
            </form>

            {latestInvitation && (
              <div className={'mt-5 space-y-3 rounded-lg border p-4 ' + (latestInvitation.emailSent ? 'border-green-200 bg-green-50/70 dark:border-green-900 dark:bg-green-950/20' : 'border-amber-300 bg-amber-50/80 dark:border-amber-900 dark:bg-amber-950/20')}>
                <div>
                  <p className="font-medium">{latestInvitation.emailSent ? 'Invitation email sent' : 'Email delivery failed'}</p>
                  <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
                    {latestInvitation.emailSent ? 'The worker can register using the email link or the link below.' : (latestInvitation.emailError || 'The valid invitation is ready to copy and share directly.')}
                  </p>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input aria-label="Worker registration invitation link" readOnly value={latestInvitation.invitationUrl} onFocus={(event) => event.currentTarget.select()} />
                  <Button type="button" variant="outline" className="shrink-0" onClick={() => copyInvitation(latestInvitation.invitationUrl)}><Copy className="mr-2 h-4 w-4" />Copy invitation link</Button>
                </div>
                <p className="text-xs text-neutral-500">Expires {new Date(latestInvitation.expiresAt).toLocaleString()} · single use</p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <div><CardTitle>My workforce</CardTitle><CardDescription>Workers who completed registration and created a profile through your invitation.</CardDescription></div>
            <Button variant="outline" size="sm" onClick={() => workersQuery.refetch()} disabled={workersQuery.isFetching} aria-label="Refresh workforce"><RefreshCw className={'h-4 w-4 ' + (workersQuery.isFetching ? 'animate-spin' : '')} /></Button>
          </CardHeader>
          <CardContent>
            {workersQuery.isLoading ? <p className="py-8 text-center text-sm text-neutral-500">Loading workforce…</p>
              : workersQuery.isError ? <p role="alert" className="py-8 text-center text-sm text-red-600">{messageOf(workersQuery.error)}</p>
              : !workersQuery.data?.length ? <div className="py-10 text-center"><UsersRound className="mx-auto h-8 w-8 text-neutral-400" /><p className="mt-3 font-medium">No workers in your workforce yet</p><p className="mt-1 text-sm text-neutral-500">Send an invitation to get started.</p></div>
              : <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {workersQuery.data.map((worker) => (
                  <li key={worker.id} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="font-medium">{worker.user?.name || 'Worker'}</p>
                      <p className="text-sm text-neutral-500">{[worker.city, worker.state].filter(Boolean).join(', ') || 'Location not provided'}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge variant="outline">{worker.isVerified ? (worker.isAvailable ? 'Available' : 'Unavailable') : 'Verification pending'}</Badge>
                      <Button variant="ghost" size="sm" disabled={removeMutation.isPending} onClick={() => removeMutation.mutate(worker.id)} aria-label={'Remove ' + (worker.user?.name || 'worker')}><UserX className="mr-1.5 h-4 w-4" />Remove</Button>
                    </div>
                  </li>
                ))}
              </ul>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <div><CardTitle>Invitations</CardTitle><CardDescription>Registration status for invitations created by your Partner account.</CardDescription></div>
            <Button variant="outline" size="sm" onClick={() => invitationsQuery.refetch()} disabled={invitationsQuery.isFetching} aria-label="Refresh invitations"><RefreshCw className={'h-4 w-4 ' + (invitationsQuery.isFetching ? 'animate-spin' : '')} /></Button>
          </CardHeader>
          <CardContent>
            {invitationsQuery.isLoading ? <p className="py-8 text-center text-sm text-neutral-500">Loading invitations…</p>
              : invitationsQuery.isError ? <p role="alert" className="py-8 text-center text-sm text-red-600">{messageOf(invitationsQuery.error)}</p>
              : !invitationsQuery.data?.length ? <p className="py-8 text-center text-sm text-neutral-500">No invitations yet.</p>
              : <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {invitationsQuery.data.map((invitation) => (
                  <li key={invitation.id} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="font-medium">{invitation.acceptedWorkerProfile?.user.name || invitation.invitedPhone}</p>
                      <p className="text-sm text-neutral-500">{invitation.invitedEmail || invitation.invitedPhone} · {new Date(invitation.createdAt).toLocaleDateString()}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge variant={invitation.status === 'ACCEPTED' ? 'default' : 'outline'}>{invitationStatusLabel(invitation.status)}</Badge>
                      {invitation.status === 'PENDING' && <Button variant="outline" size="sm" disabled={revokeMutation.isPending} onClick={() => revokeMutation.mutate(invitation.id)}>Revoke</Button>}
                    </div>
                  </li>
                ))}
              </ul>}
          </CardContent>
        </Card>
      </div>
    </PartnerLayout>
  );
}
