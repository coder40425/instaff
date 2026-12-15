import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, MapPin, UsersRound } from 'lucide-react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { miniAdminService } from '../../services/api';

export default function MiniAdminRequirements() {
  const requirements = useQuery({ queryKey: ['mini-admin-requirements'], queryFn: miniAdminService.getRequirements });
  return (
    <div className="space-y-6">
      <section><h1 className="text-3xl font-bold">Requirements</h1><p className="mt-1 text-neutral-600 dark:text-neutral-400">Requirements recorded for your active territories.</p></section>
      {requirements.isLoading ? <p className="py-10 text-center text-sm text-neutral-500">Loading requirements…</p> : null}
      {requirements.isError ? <Card><CardContent className="py-10 text-center text-sm text-red-600">Unable to load requirements.</CardContent></Card> : null}
      {!requirements.isLoading && !requirements.isError && requirements.data?.length === 0 ? <Card><CardContent className="py-12 text-center text-sm text-neutral-500">No requirements found in your territories.</CardContent></Card> : null}
      <div className="grid gap-4 xl:grid-cols-2">
        {requirements.data?.map((requirement) => (
          <Card key={requirement.id}>
            <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
              <div className="min-w-0"><CardTitle className="truncate text-lg">{requirement.subCategory.name}</CardTitle><div className="mt-1 flex flex-wrap items-center gap-2"><p className="text-sm text-neutral-500">{requirement.category.name}</p><Badge variant="outline">{requirement.businessModel === 'BULK_MANPOWER' ? 'Bulk Manpower' : requirement.businessModel === 'LIVE_IN_24_HOURS' ? 'Live-in 24 Hours' : requirement.businessModel === 'GIG_WORK' ? 'Gig Work' : 'Regular Employment'}</Badge></div></div>
              <Badge variant="outline">{requirement.status.replace(/_/g, ' ')}</Badge>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-4 text-sm text-neutral-600 dark:text-neutral-300">
                <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 text-neutral-400" />{requirement.city}{requirement.state ? `, ${requirement.state}` : ''}</span>
                <span className="inline-flex items-center gap-1.5"><UsersRound className="h-4 w-4 text-neutral-400" />{requirement.requiredWorkerCount} workers</span>
                <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-4 w-4 text-neutral-400" />Join {new Date(requirement.joiningDate).toLocaleDateString('en-IN')}</span>
              </div>
              <Button asChild size="sm" variant="outline"><Link to={`/mini-admin/requirements/${requirement.id}`}>View requirement</Link></Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
