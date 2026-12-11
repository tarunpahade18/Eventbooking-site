import { useState } from 'react';
import { apiFetch, revalidateCatalogue } from '../lib/api';
import { errorMessage, formatMoney } from '../lib/format';
import { useSession } from '../lib/session';
import type { BookingItem, EventItem } from '../lib/types';

interface BookingPanelProps {
  event: EventItem;
  onRequireSignIn: () => void;
}

type Feedback = { kind: 'success' | 'error'; text: string } | null;

export function BookingPanel({ event, onRequireSignIn }: BookingPanelProps) {
  const { session } = useSession();
  const [tickets, setTickets] = useState(1);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  if (event.hasStarted) {
    return <p className="text-sm text-muted">This event has already started.</p>;
  }
  if (event.seatsAvailable === 0) {
    return <p className="text-sm font-medium text-danger">Sold out</p>;
  }
  if (!session) {
    return (
      <button
        type="button"
        onClick={onRequireSignIn}
        className="w-full rounded-lg border border-primary px-4 py-2 font-medium text-primary hover:bg-background"
      >
        Sign in to book
      </button>
    );
  }

  const token = session.token;
  const ticketInputId = `tickets-${event.id}`;

  async function handleBook() {
    setPending(true);
    setFeedback(null);
    try {
      const booking = await apiFetch<BookingItem>(`/events/${event.id}/book`, {
        method: 'POST',
        body: { tickets },
        token,
      });
      setFeedback({
        kind: 'success',
        text: `Booked ${booking.tickets} ticket(s) for ${formatMoney(booking.totalPrice)}.`,
      });
      await revalidateCatalogue();
    } catch (error) {
      setFeedback({ kind: 'error', text: errorMessage(error) });
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={ticketInputId} className="text-sm font-medium">
            Tickets
          </label>
          <input
            id={ticketInputId}
            type="number"
            inputMode="numeric"
            min={1}
            max={event.seatsAvailable}
            value={tickets}
            onChange={(changeEvent) => setTickets(Number(changeEvent.target.value))}
            className="w-24 rounded-lg border border-border bg-background px-3 py-2 focus-visible:outline-2 focus-visible:outline-primary"
          />
        </div>
        <button
          type="button"
          onClick={handleBook}
          disabled={pending}
          className="flex-1 rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60"
        >
          {pending ? 'Booking...' : 'Book tickets'}
        </button>
      </div>
      {feedback && (
        <p role={feedback.kind === 'error' ? 'alert' : 'status'} className={feedback.kind === 'error' ? 'text-sm text-danger' : 'text-sm text-primary'}>
          {feedback.text}
        </p>
      )}
    </div>
  );
}
