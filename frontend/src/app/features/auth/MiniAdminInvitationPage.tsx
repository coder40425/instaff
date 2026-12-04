import { FormEvent, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { miniAdminService } from '../../services/api';
import { useAuth } from '../../hooks/useAuth';

export default function MiniAdminInvitationPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { login } = useAuth();
  const token = new URLSearchParams(location.search).get('token') || '';
  const [name, setName] = useState('');
  const [checking, setChecking] = useState(Boolean(token));
  const [valid, setValid] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState(token ? '' : 'This invitation link is missing its token.');

  useEffect(() => {
    let current = true;
    if (!token) {
      setChecking(false);
      setValid(false);
      return () => { current = false; };
    }
    miniAdminService.validateInvitation(token)
      .then((preview) => {
        if (!current) return;
        setName(preview.name);
        setValid(true);
        setMessage('');
      })
      .catch((error: any) => {
        if (!current) return;
        setValid(false);
        setMessage(error?.response?.data?.message || 'This invitation is invalid, expired, or already used.');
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
      const response = await miniAdminService.acceptInvitation(token, password);
      login(response.token, response.user);
      toast.success('Password set. Welcome to NearPassway.');
      navigate('/mini-admin', { replace: true });
    } catch (error: any) {
      setMessage(error?.response?.data?.message || 'Password setup failed. Please try again.');
      setValid(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-neutral-50 px-4 py-10 dark:bg-neutral-950">
      <Card className="w-full max-w-md">
        <CardHeader>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-neutral-500">NearPassway</p>
          <CardTitle className="text-2xl">Set up your Mini Admin account</CardTitle>
          <CardDescription>{name ? `Welcome, ${name}. Create a password to activate your account.` : 'Use the secure link from your invitation email.'}</CardDescription>
        </CardHeader>
        <CardContent>
          {checking && <p className="py-4 text-sm text-neutral-500">Checking invitation…</p>}
          {!checking && !valid && (
            <div className="space-y-4">
              <p role="alert" className="text-sm text-red-600">{message}</p>
              <Button asChild variant="outline"><Link to="/auth/login">Go to login</Link></Button>
            </div>
          )}
          {!checking && valid && (
            <form onSubmit={submit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="invitation-password">Password</Label>
                <Input id="invitation-password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={password} onChange={(event) => setPassword(event.target.value)} />
                <p className="text-xs text-neutral-500">Use 8–72 characters.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="invitation-confirm-password">Confirm password</Label>
                <Input id="invitation-confirm-password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
              </div>
              {message && <p role="alert" className="text-sm text-red-600">{message}</p>}
              <Button className="w-full" type="submit" disabled={submitting}>{submitting ? 'Setting password…' : 'Set password and continue'}</Button>
            </form>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
