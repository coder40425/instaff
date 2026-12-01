import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Activity, BriefcaseBusiness, CalendarDays, CheckCircle2, ClipboardCheck, MapPin, UsersRound } from 'lucide-react';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card';
import { miniAdminService } from '../../services/api';

const numberFormat = new Intl.NumberFormat('en-IN');

export default function MiniAdminDashboard() {
  const dashboard = useQuery({ queryKey: ['mini-admin-dashboard'], queryFn: miniAdminService.getDashboard });

  if (dashboard.isLoading) return <p className="py-12 text-center text-sm text-neutral-500">Loading your territory dashboard…</p>;
  if (dashboard.isError || !dashboard.data) {
    return (
      <Card className="mx-auto max-w-xl border-red-200">
        <CardContent className="space-y-3 py-10 text-center">
          <h1 className="text-lg font-semibold">Unable to load your dashboard</h1>
          <p className="text-sm text-neutral-500">Your access may have been deactivated. Log out and contact the Main Admin if you need help.</p>
        </CardContent>
      </Card>
    );
  }

  const { user, territories, stats, recentActivity } = dashboard.data;
  const metrics = [
    { label: 'Workers', value: stats.totalWorkers, icon: UsersRound, href: '/mini-admin/workers' },
    { label: 'Pending verification', value: stats.pendingWorkers, icon: ClipboardCheck, href: '/mini-admin/workers/pending' },
    { label: 'Verified workers', value: stats.verifiedWorkers, icon: CheckCircle2, href: '/mini-admin/workers?status=verified' },
    { label: 'Rejected workers', value: stats.rejectedWorkers, icon: UsersRound, href: '/mini-admin/workers?status=rejected' },
    { label: 'Bookings', value: stats.totalBookings, icon: CalendarDays, href: '/mini-admin/bookings' },
    { label: 'Requirements', value: stats.totalRequirements, icon: BriefcaseBusiness, href: '/mini-admin/requirements' },
  ];

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm text-neutral-500">Territory operations</p>
        <h1 className="mt-1 text-3xl font-bold">Welcome, {user.name}</h1>
        <p className="mt-2 text-neutral-600 dark:text-neutral-400">An overview of workers and activity in your assigned territories.</p>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {metrics.map(({ label, value, icon: Icon, href }) => (
          <Link key={label} to={href} className="group">
            <Card className="h-full transition-colors group-hover:border-neutral-400 dark:group-hover:border-neutral-600">
              <CardContent className="flex items-center justify-between gap-4 p-5">
                <div>
                  <p className="text-sm text-neutral-500">{label}</p>
                  <p className="mt-2 text-3xl font-bold">{numberFormat.format(value)}</p>
                </div>
                <Icon className="h-8 w-8 text-neutral-400" />
              </CardContent>
            </Card>
          </Link>
        ))}
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><MapPin className="h-5 w-5" />Assigned territories</CardTitle>
            <CardDescription>Territories assigned to your account by the Main Admin.</CardDescription>
          </CardHeader>
          <CardContent>
            {territories.length === 0 ? (
              <p className="py-4 text-sm text-neutral-500">No territories are assigned. Contact the Main Admin.</p>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2">
                {territories.map((territory) => (
                  <li key={territory.id} className="rounded-lg border p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">{territory.name}</p>
                        <p className="mt-1 text-sm text-neutral-500">{territory.city}, {territory.state}</p>
                      </div>
                      <Badge variant={territory.isActive ? 'secondary' : 'outline'}>{territory.isActive ? 'Active' : 'Inactive'}</Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Activity className="h-5 w-5" />Recent records</CardTitle>
            <CardDescription>Recently created worker profiles, bookings and requirements in active territories.</CardDescription>
          </CardHeader>
          <CardContent>
            {recentActivity.length === 0 ? (
              <p className="py-4 text-sm text-neutral-500">No recent records in your active territories.</p>
            ) : (
              <ul className="divide-y">
                {recentActivity.map((activity) => (
                  <li key={activity.id} className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <Badge variant="outline">{activity.type.toLowerCase()}</Badge>
                      <p className="mt-1 text-sm">{activity.description}</p>
                    </div>
                    <time className="shrink-0 text-xs text-neutral-500" dateTime={activity.createdAt}>
                      {new Date(activity.createdAt).toLocaleDateString('en-IN')}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
