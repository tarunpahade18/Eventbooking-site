import { useState } from 'react';
import useSWR from 'swr';
import { apiFetch, revalidateCatalogue } from '../lib/api';
import { errorMessage, formatEventDate, formatMoney } from '../lib/format';
import { useSession } from '../lib/session';
import type { BookingItem } from '../lib/types';

const fetchBookings = ([path, token]: [string, string]) => apiFetch<BookingItem[]>(path, { token });

export function MyBookings() {
  const { session } = useSession();
  const token = session?.token ?? null;
  const { data: bookings, error, isLoading } = useSWR<BookingItem[]>(
    token ? ['/bookings/me', token] : null,
    fetchBookings,
  );
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  async function cancelBooking(booking: BookingItem) {
    if (!token) {
      return;
    }
    setCancellingId(booking.id);
    setActionError(null);
    try {
      await apiFetch<BookingItem>(`/bookings/${booking.id}/cancel`, { method: 'POST', token });
      await revalidateCatalogue();
    } catch (caught) {
      setActionError(errorMessage(caught));
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <section aria-labelledby="bookings-heading" className="flex flex-col gap-6">
      <h1 id="bookings-heading" className="font-display text-4xl font-bold tracking-tight">
        My bookings
      </h1>

      {actionError && (
        <p role="alert" className="text-danger">
          {actionError}
        </p>
      )}
      {error && (
        <p role="alert" className="text-danger">
          Bookings could not be loaded: {errorMessage(error)}
        </p>
      )}
      {isLoading && <p className="text-muted">Loading your bookings...</p>}
      {!isLoading && !error && bookings?.length === 0 && (
        <p className="text-muted">You have not booked any events yet.</p>
      )}

      {bookings && bookings.length > 0 && (
        <ul className="flex flex-col gap-4">
          {bookings.map((booking) => {
            const canCancel = booking.status === 'confirmed' && !booking.event.hasStarted;
            return (
              <li
                key={booking.id}
                className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex flex-col gap-1">
                  <h2 className="font-display text-xl font-bold">{booking.event.name}</h2>
                  <p className="text-sm text-muted">
                    {booking.event.venue} · {formatEventDate(booking.event.eventDate)}
                  </p>
                  <p className="text-sm">
                    {booking.tickets} ticket(s) · {formatMoney(booking.totalPrice)} paid ·{' '}
                    <span className={booking.status === 'confirmed' ? 'font-medium text-primary' : 'font-medium text-muted'}>
                      {booking.status === 'confirmed' ? 'Confirmed' : 'Cancelled'}
                    </span>
                  </p>
                </div>
                {canCancel && (
                  <button
                    type="button"
                    onClick={() => cancelBooking(booking)}
                    disabled={cancellingId === booking.id}
                    className="self-start rounded-lg border border-danger px-4 py-2 font-medium text-danger hover:bg-background disabled:opacity-60 sm:self-center"
                  >
                    {cancellingId === booking.id ? 'Cancelling...' : `Cancel ${booking.event.name} booking`}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
