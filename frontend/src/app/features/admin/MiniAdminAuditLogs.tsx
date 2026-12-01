import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Activity, ArrowLeft, ArrowRight } from 'lucide-react';
import AdminLayout from '../../layouts/AdminLayout';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { adminService } from '../../services/api';

const actions = [
  'WORKER_APPROVED', 'WORKER_REJECTED', 'WORKER_SUSPENDED', 'WORKER_REACTIVATED',
  'PARTNER_STATUS_CHANGED', 'PARTNER_VERIFICATION_SUBMISSION_APPROVED', 'PARTNER_VERIFICATION_SUBMISSION_REJECTED',
  'PARTNER_DOCUMENT_VERIFIED', 'PARTNER_DOCUMENT_REJECTED', 'BOOKING_FORCE_COMPLETED', 'BOOKING_CANCELLED', 'BOOKING_REASSIGNED',
  'COMPLAINT_RESOLVED', 'COMPLAINT_REJECTED', 'REQUIREMENT_MATCHES_GENERATED', 'REQUIREMENT_ASSIGNMENT_POOL_BUILT',
  'REQUIREMENT_WORKER_OFFERED', 'ASSIGNMENT_REPLACEMENT_REQUESTED', 'ASSIGNMENT_REPLACEMENT_CANCELLED',
];
const entityTypes = ['WORKER', 'PARTNER', 'PARTNER_VERIFICATION_SUBMISSION', 'PARTNER_DOCUMENT', 'BOOKING', 'COMPLAINT', 'REQUIREMENT', 'REQUIREMENT_CANDIDATE', 'REPLACEMENT_REQUEST'];

export default function MiniAdminAuditLogs() {
  const [miniAdminId, setMiniAdminId] = useState('');
  const [action, setAction] = useState('');
  const [entityType, setEntityType] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const admins = useQuery({ queryKey: ['admin-mini-admins'], queryFn: adminService.getMiniAdmins });
  const logs = useQuery({
    queryKey: ['mini-admin-audit', miniAdminId, action, entityType, dateFrom, dateTo, page],
    queryFn: () => adminService.getMiniAdminAuditLogs({ miniAdminId: miniAdminId || undefined, action: action || undefined, entityType: entityType || undefined, dateFrom: dateFrom || undefined, dateTo: dateTo || undefined, page, limit: 25 }),
  });

  const resetPage = (setter: (value: string) => void) => (value: string) => { setter(value); setPage(1); };
  const recordLink = (type: string, id: string) => {
    switch (type) {
      case 'REQUIREMENT': return `/admin/crm/requirements/${id}`;
      case 'WORKER': return '/admin/workers';
      case 'PARTNER':
      case 'PARTNER_DOCUMENT':
      case 'PARTNER_VERIFICATION_SUBMISSION': return '/admin/partners';
      case 'BOOKING': return '/admin/bookings';
      case 'COMPLAINT': return '/admin/complaints';
      case 'REPLACEMENT_REQUEST': return '/admin/crm/requirements';
      default: return undefined;
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-3xl font-bold">Mini Admin activity</h1><p className="mt-1 text-neutral-600 dark:text-neutral-400">Audited operational changes across all territories.</p></div><Button asChild variant="outline"><Link to="/admin"><ArrowLeft className="mr-2 h-4 w-4" />Dashboard</Link></Button></div>

        <Card>
          <CardHeader><CardTitle>Filters</CardTitle></CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <label className="space-y-1 text-sm"><span>Mini Admin</span><select className="h-9 w-full rounded-md border bg-background px-2" value={miniAdminId} onChange={(event) => resetPage(setMiniAdminId)(event.target.value)}><option value="">All Mini Admins</option>{admins.data?.map((admin) => <option key={admin.id} value={admin.id}>{admin.name} · {admin.phone}</option>)}</select></label>
            <label className="space-y-1 text-sm"><span>Action</span><select className="h-9 w-full rounded-md border bg-background px-2" value={action} onChange={(event) => resetPage(setAction)(event.target.value)}><option value="">All actions</option>{actions.map((value) => <option key={value} value={value}>{value.replace(/_/g, ' ')}</option>)}</select></label>
            <label className="space-y-1 text-sm"><span>Record type</span><select className="h-9 w-full rounded-md border bg-background px-2" value={entityType} onChange={(event) => resetPage(setEntityType)(event.target.value)}><option value="">All record types</option>{entityTypes.map((value) => <option key={value} value={value}>{value.replace(/_/g, ' ')}</option>)}</select></label>
            <label className="space-y-1 text-sm"><span>From</span><input type="date" className="h-9 w-full rounded-md border bg-background px-2" value={dateFrom} onChange={(event) => resetPage(setDateFrom)(event.target.value)} /></label>
            <label className="space-y-1 text-sm"><span>To</span><input type="date" className="h-9 w-full rounded-md border bg-background px-2" value={dateTo} onChange={(event) => resetPage(setDateTo)(event.target.value)} /></label>
          </CardContent>
        </Card>

        {logs.isLoading ? <p className="py-10 text-center text-sm text-neutral-500">Loading activity…</p> : null}
        {logs.isError ? <Card><CardContent className="py-10 text-center text-sm text-red-600">Unable to load Mini Admin activity.</CardContent></Card> : null}
        {!logs.isLoading && !logs.isError && logs.data?.items.length === 0 ? <Card><CardContent className="py-12 text-center text-sm text-neutral-500">No activity matches these filters.</CardContent></Card> : null}
        <div className="space-y-3">
          {logs.data?.items.map((log) => {
            const link = recordLink(log.entityType, log.entityId);
            return <Card key={log.id}><CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex gap-3"><Activity className="mt-1 h-4 w-4 shrink-0 text-neutral-500" /><div><div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{log.action.replace(/_/g, ' ')}</p><Badge variant="outline">{log.entityType.replace(/_/g, ' ')}</Badge></div><p className="mt-1 text-sm">{log.actor.name} · {log.actor.phone}</p><p className="mt-1 text-xs text-neutral-500">{new Date(log.createdAt).toLocaleString('en-IN')}</p>{log.reason ? <p className="mt-2 text-sm">Reason: {log.reason}</p> : null}<p className="mt-1 text-sm">Affected: {log.entityName || log.entityId}</p>{log.entityName ? <p className="break-all font-mono text-xs text-neutral-500">Record ID: {log.entityId}</p> : null}<details className="mt-2 text-xs text-neutral-500"><summary className="cursor-pointer">Change details</summary><pre className="mt-1 whitespace-pre-wrap break-all">{JSON.stringify(log.metadata, null, 2)}</pre></details></div></div>
              {link ? <Button asChild size="sm" variant="outline"><Link to={link}>Open record</Link></Button> : null}
            </CardContent></Card>;
          })}
        </div>
        {logs.data ? <div className="flex items-center justify-between"><p className="text-sm text-neutral-500">{logs.data.total} records · Page {logs.data.page}{logs.data.totalPages ? ` of ${logs.data.totalPages}` : ''}</p><div className="flex gap-2"><Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}><ArrowLeft className="mr-1 h-4 w-4" />Previous</Button><Button variant="outline" size="sm" disabled={page >= logs.data.totalPages} onClick={() => setPage((current) => current + 1)}>Next<ArrowRight className="ml-1 h-4 w-4" /></Button></div></div> : null}
      </div>
    </AdminLayout>
  );
}
