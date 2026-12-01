import { useQuery } from '@tanstack/react-query';
import { CalendarDays, Mail, MapPin, Phone, ShieldCheck, UserRound } from 'lucide-react';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card';
import { miniAdminService } from '../../services/api';

export default function MiniAdminProfile() {
  const profile = useQuery({ queryKey: ['mini-admin-dashboard'], queryFn: miniAdminService.getDashboard });
  if (profile.isLoading) return <p className="py-12 text-center text-sm text-neutral-500">Loading profile…</p>;
  if (profile.isError || !profile.data) return <Card><CardContent className="py-12 text-center text-sm text-red-600">Unable to load your profile.</CardContent></Card>;

  const { user, territories } = profile.data;
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <section>
        <h1 className="text-3xl font-bold">Profile</h1>
        <p className="mt-1 text-neutral-600 dark:text-neutral-400">Your account details and assigned locations.</p>
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><UserRound className="h-5 w-5" />Personal details</CardTitle>
          <CardDescription>Contact the Main Admin if these account details need to be changed.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2">
          <ProfileField icon={UserRound} label="Full name" value={user.name} />
          <ProfileField icon={Phone} label="Phone" value={user.phone} />
          <ProfileField icon={Mail} label="Email" value={user.email || 'Not provided'} />
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-4 w-4 text-neutral-500" />
            <div><p className="text-xs uppercase tracking-wide text-neutral-500">Role and status</p><div className="mt-1 flex flex-wrap gap-2"><Badge variant="outline">{user.role}</Badge><Badge variant={user.isActive ? 'secondary' : 'destructive'}>{user.accountStatus}</Badge></div></div>
          </div>
          <ProfileField icon={CalendarDays} label="Account created" value={new Date(user.createdAt).toLocaleDateString('en-IN', { dateStyle: 'long' })} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><MapPin className="h-5 w-5" />Assigned territories</CardTitle>
          <CardDescription>Your territory assignments are managed by the Main Admin.</CardDescription>
        </CardHeader>
        <CardContent>
          {territories.length === 0 ? <p className="py-3 text-sm text-neutral-500">No territories assigned.</p> : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {territories.map((territory) => (
                <li key={territory.id} className="flex items-start justify-between gap-3 rounded-lg border p-4">
                  <div><p className="font-semibold">{territory.name}</p><p className="mt-1 text-sm text-neutral-500">{territory.city}, {territory.state}</p></div>
                  <Badge variant={territory.isActive ? 'secondary' : 'outline'}>{territory.isActive ? 'Active' : 'Inactive'}</Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function ProfileField({ icon: Icon, label, value }: { icon: typeof UserRound; label: string; value: string }) {
  return <div className="flex items-start gap-3"><Icon className="mt-0.5 h-4 w-4 text-neutral-500" /><div><p className="text-xs uppercase tracking-wide text-neutral-500">{label}</p><p className="mt-1 font-medium">{value}</p></div></div>;
}
