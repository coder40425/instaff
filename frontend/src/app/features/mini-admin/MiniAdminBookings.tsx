import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, MapPin } from 'lucide-react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { miniAdminService } from '../../services/api';

export default function MiniAdminBookings() {
  const bookings = useQuery({ queryKey: ['mini-admin-bookings'], queryFn: miniAdminService.getBookings });
  return (
    <div className="space-y-6">
      <section><h1 className="text-3xl font-bold">Bookings</h1><p className="mt-1 text-neutral-600 dark:text-neutral-400">Bookings linked to workers operating in your active territories. Open a booking to use its existing completion, cancellation, and replacement actions.</p></section>
      {bookings.isLoading ? <p className="py-10 text-center text-sm text-neutral-500">Loading bookings…</p> : null}
      {bookings.isError ? <Card><CardContent className="py-10 text-center text-sm text-red-600">Unable to load bookings.</CardContent></Card> : null}
      {!bookings.isLoading && !bookings.isError && bookings.data?.length === 0 ? <Card><CardContent className="py-12 text-center text-sm text-neutral-500">No bookings found in your territories.</CardContent></Card> : null}
      <div className="grid gap-4 xl:grid-cols-2">
        {bookings.data?.map((booking) => (
          <Card key={booking.id}>
            <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
              <div className="min-w-0"><CardTitle className="truncate text-lg">{booking.subCategory.name}</CardTitle><p className="mt-1 text-sm text-neutral-500">{booking.subCategory.category.name} · Worker: {booking.workerName}</p></div>
              <Badge variant={booking.status === 'COMPLETED' ? 'secondary' : booking.status === 'CANCELLED' || booking.status === 'REJECTED' ? 'destructive' : 'outline'}>{booking.status.replace(/_/g, ' ')}</Badge>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-4 text-sm text-neutral-600 dark:text-neutral-300">
                <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 text-neutral-400" />{booking.city}</span>
                <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-4 w-4 text-neutral-400" />{new Date(booking.scheduledDate).toLocaleString('en-IN')}</span>
                <span>{booking.durationMinutes} minutes</span>
              </div>
              {booking.replacementRequested ? <Badge variant="outline">Replacement requested</Badge> : null}
              <div><Button asChild size="sm" variant="outline"><Link to={`/mini-admin/bookings/${booking.id}`}>View booking</Link></Button></div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
