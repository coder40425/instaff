import { FormEvent, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../../hooks/useAuth';
import { authService } from '../../services/api';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';

const messageOf = (error: unknown) =>
  (error as any)?.response?.data?.message || (error as Error | null)?.message || 'Please try again.';

export default function PartnerWorkerInvitationPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { login } = useAuth();
  const token = new URLSearchParams(location.search).get('token') || '';
  const [preview, setPreview] = useState<{ phone: string; email: string | null; partnerName: string } | null>(null);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [checking, setChecking] = useState(Boolean(token));
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState(token ? '' : 'This invitation link is missing its token.');

  useEffect(() => {
    let current = true;
    if (!token) {
      setChecking(false);
      return () => { current = false; };
    }
    authService.validatePartnerWorkerInvitation(token)
      .then((data) => {
        if (!current) return;
        setPreview(data);
        setMessage('');
      })
      .catch((error) => {
        if (!current) return;
        setMessage(messageOf(error));
      })
      .finally(() => { if (current) setChecking(false); });
    return () => { current = false; };
  }, [token]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (password.length < 8 || password.length > 72) {
      setMessage('Choose a password between 8 and 72 characters.');
      return;
    }
    if (password !== confirmation) {
      setMessage('The passwords do not match.');
      return;
    }
    try {
      setSubmitting(true);
      const response = await authService.acceptPartnerWorkerInvitation({ token, name, password });
      login(response.token, response.user);
      navigate('/worker/profile', { replace: true });
    } catch (error) {
      setMessage(messageOf(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-neutral-50 px-4 py-10 dark:bg-neutral-950">
      <Card className="w-full max-w-md">
        <CardHeader>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-neutral-500">NearPassway</p>
          <CardTitle className="text-2xl">Join a Partner workforce</CardTitle>
          <CardDescription>{preview ? `${preview.partnerName} invited you to register as a Worker.` : 'Use the secure link shared by your Partner.'}</CardDescription>
        </CardHeader>
        <CardContent>
          {checking && <p className="py-4 text-sm text-neutral-500">Checking invitation…</p>}
          {!checking && !preview && (
            <div className="space-y-4">
              <p role="alert" className="text-sm text-red-600">{message}</p>
              <Button asChild variant="outline"><Link to="/auth/login">Go to login</Link></Button>
            </div>
          )}
          {!checking && preview && (
            <form onSubmit={submit} className="space-y-4">
              <div className="space-y-2"><Label htmlFor="invite-worker-phone">Invited phone number</Label><Input id="invite-worker-phone" readOnly value={preview.phone} /></div>
              {preview.email && <div className="space-y-2"><Label htmlFor="invite-worker-email">Invited email</Label><Input id="invite-worker-email" readOnly value={preview.email} /></div>}
              <div className="space-y-2"><Label htmlFor="invite-worker-name">Your name</Label><Input id="invite-worker-name" autoComplete="name" minLength={2} maxLength={100} required value={name} onChange={(event) => setName(event.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="invite-worker-password">Create password</Label><Input id="invite-worker-password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={password} onChange={(event) => setPassword(event.target.value)} /><p className="text-xs text-neutral-500">Use 8–72 characters.</p></div>
              <div className="space-y-2"><Label htmlFor="invite-worker-confirm">Confirm password</Label><Input id="invite-worker-confirm" type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></div>
              {message && <p role="alert" className="text-sm text-red-600">{message}</p>}
              <Button className="w-full" type="submit" disabled={submitting}>{submitting ? 'Creating account…' : 'Register and continue'}</Button>
              <p className="text-xs text-neutral-500">This invitation can only create a new NearPassway Worker account once.</p>
            </form>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
