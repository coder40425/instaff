import { Link, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, MapPin, UserRound } from 'lucide-react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { miniAdminService } from '../../services/api';

const valueOrMissing = (value: string | number | null | undefined) => value === null || value === undefined || value === '' ? 'Not provided' : String(value);

export default function MiniAdminWorkerDetails() {
  const { userId = '' } = useParams();
  const query = useQuery({ queryKey: ['mini-admin-worker', userId], queryFn: () => miniAdminService.getWorker(userId), enabled: Boolean(userId) });

  if (query.isLoading) return <p className="py-12 text-center text-sm text-neutral-500">Loading worker profile…</p>;
  if (query.isError || !query.data) return <Card><CardContent className="py-12 text-center text-sm text-red-600">This worker could not be found in your active territories.</CardContent></Card>;

  const worker = query.data;
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Button asChild variant="ghost" size="sm"><Link to="/mini-admin/workers"><ArrowLeft className="mr-1 h-4 w-4" />Back to workers</Link></Button>
      <Card>
        <CardHeader className="flex flex-row items-center gap-4">
          {worker.profilePhotoUrl ? <img src={worker.profilePhotoUrl} alt="" className="h-16 w-16 rounded-full object-cover" /> : <div className="flex h-16 w-16 items-center justify-center rounded-full bg-neutral-100 dark:bg-neutral-800"><UserRound className="h-8 w-8 text-neutral-500" /></div>}
          <div className="min-w-0">
            <CardTitle className="text-2xl">{worker.user.name}</CardTitle>
            <p className="mt-1 text-sm text-neutral-500">{worker.user.phone}{worker.user.email ? ` · ${worker.user.email}` : ''}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Badge variant={worker.isVerified ? 'secondary' : worker.rejectionReason ? 'destructive' : 'outline'}>{worker.isVerified ? 'Verified' : worker.rejectionReason ? 'Rejected' : 'Pending verification'}</Badge>
              {worker.isSuspended ? <Badge variant="destructive">Suspended</Badge> : null}
              {worker.isAvailable ? <Badge variant="outline">Available</Badge> : null}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <section>
            <h2 className="mb-3 font-semibold">Personal and verification details</h2>
            <div className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <Detail label="Aadhaar" value={`Ending ${worker.aadhaarLastFour}`} />
              <Detail label="Date of birth" value={worker.dateOfBirth ? new Date(worker.dateOfBirth).toLocaleDateString('en-IN') : 'Not provided'} />
              <Detail label="Gender" value={valueOrMissing(worker.gender)} />
              <Detail label="Education" value={valueOrMissing(worker.education)} />
              <Detail label="Experience" value={`${worker.experience} years`} />
              <Detail label="Expected salary" value={`₹${worker.expectedSalary.toLocaleString('en-IN')}`} />
              <Detail label="Work mode" value={valueOrMissing(worker.workMode)} />
              <Detail label="Work geography" value={valueOrMissing(worker.workGeography)} />
              <Detail label="Availability timings" value={valueOrMissing(worker.availableTimings)} />
              <Detail label="Languages" value={worker.languagesKnown.join(', ') || 'Not provided'} />
              <Detail label="Employment types" value={worker.employmentTypes.join(', ') || 'Not provided'} />
              <Detail label="Can relocate" value={worker.canRelocate ? 'Yes' : 'No'} />
            </div>
          </section>

          <section>
            <h2 className="mb-3 flex items-center gap-2 font-semibold"><MapPin className="h-4 w-4" />Work locations</h2>
            {worker.locations.length ? (
              <ul className="flex flex-wrap gap-2">
                {worker.locations.map((location) => <li key={location.id}><Badge variant="outline">{location.city}{location.state ? `, ${location.state}` : ''}{location.isPrimary ? ' · Primary' : ''}</Badge></li>)}
              </ul>
            ) : <p className="text-sm text-neutral-500">No work locations provided.</p>}
          </section>

          <section>
            <h2 className="mb-3 font-semibold">Skills and profile</h2>
            <div className="flex flex-wrap gap-2">
              {worker.skills.map(({ id, subCategory }) => <Badge key={id} variant="secondary">{subCategory.category.name}: {subCategory.name}</Badge>)}
              {worker.skills.length === 0 ? <span className="text-sm text-neutral-500">No skills listed.</span> : null}
            </div>
            {worker.aboutYourself ? <p className="mt-4 whitespace-pre-wrap text-sm text-neutral-600 dark:text-neutral-300">{worker.aboutYourself}</p> : null}
            {worker.certifications ? <div className="mt-4"><p className="text-xs font-medium uppercase tracking-wide text-neutral-500">Certifications</p><p className="mt-1 whitespace-pre-wrap text-sm">{worker.certifications}</p></div> : null}
            {worker.rejectionReason ? <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/20 dark:text-red-200"><strong>Rejection reason:</strong> {worker.rejectionReason}</div> : null}
          </section>
        </CardContent>
      </Card>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div><p className="text-neutral-500">{label}</p><p className="mt-0.5 break-words font-medium">{value}</p></div>;
}
