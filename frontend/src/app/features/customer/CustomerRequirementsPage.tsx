import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import CustomerLayout from '../../layouts/CustomerLayout';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';
import { requirementService } from '../../services/api';
import type { BusinessModel, Requirement, RequirementStatus } from '../../types';

const MODEL_LABELS: Record<BusinessModel, string> = {
  REGULAR_EMPLOYMENT: 'Regular Employment',
  GIG_WORK: 'Gig Work',
  BULK_MANPOWER: 'Bulk Manpower',
  LIVE_IN_24_HOURS: 'Live-in 24 Hours',
};

const STATUS_LABELS: Record<RequirementStatus, string> = {
  DRAFT: 'Draft',
  OPEN: 'Published',
  MATCHING: 'Matching',
  CUSTOMER_REVIEW: 'Ready for your review',
  FILLED: 'Assigned',
  IN_PROGRESS: 'Active duty',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  EXPIRED: 'Expired',
};

function RequirementCard({ requirement }: { requirement: Requirement }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold">
              {requirement.subCategory?.name ?? 'Requirement'}
            </h2>
            <Badge variant="outline">{MODEL_LABELS[requirement.businessModel]}</Badge>
            <Badge>{STATUS_LABELS[requirement.status]}</Badge>
          </div>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            {[requirement.category?.name, requirement.city, requirement.state]
              .filter(Boolean).join(' · ')}
          </p>
          <p className="text-xs text-neutral-500">
            ID {requirement.id} · Created {new Date(requirement.createdAt).toLocaleDateString()}
            {' · '}{requirement.requiredWorkerCount} worker{requirement.requiredWorkerCount === 1 ? '' : 's'}
          </p>
        </div>
        <Button asChild variant="outline" className="shrink-0">
          <Link to={`/customer/requirements/${requirement.id}`}>View progress</Link>
        </Button>
      </CardContent>
    </Card>
  );
}

export default function CustomerRequirementsPage() {
  const query = useQuery({
    queryKey: ['customer-requirements'],
    queryFn: requirementService.getMy,
  });
  const requirements = (query.data ?? []) as Requirement[];

  return (
    <CustomerLayout>
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold">My Requirements</h1>
            <p className="mt-1 text-neutral-600 dark:text-neutral-400">
              Review matching progress and follow each requirement through assignment.
            </p>
          </div>
          <Button asChild>
            <Link to="/customer/requirements/new">Create Requirement</Link>
          </Button>
        </header>

        {query.isLoading ? (
          <Card><CardContent className="py-12 text-center text-sm text-neutral-500">Loading requirements…</CardContent></Card>
        ) : query.isError ? (
          <Card><CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <p role="alert" className="text-sm text-red-600">Requirements could not be loaded.</p>
            <Button variant="outline" onClick={() => query.refetch()} disabled={query.isFetching}>Retry</Button>
          </CardContent></Card>
        ) : requirements.length === 0 ? (
          <Card><CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <p className="font-medium">No requirements yet</p>
            <p className="text-sm text-neutral-500">Create one to start matching with eligible workers.</p>
            <Button asChild><Link to="/customer/requirements/new">Create Requirement</Link></Button>
          </CardContent></Card>
        ) : (
          <div className="space-y-3">
            {requirements.map((requirement) => (
              <RequirementCard key={requirement.id} requirement={requirement} />
            ))}
          </div>
        )}
      </div>
    </CustomerLayout>
  );
}
