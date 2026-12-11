import { CATEGORY_LABELS, formatEventDate, formatMoney } from '../lib/format';
import type { EventItem } from '../lib/types';
import { BookingPanel } from './BookingPanel';

interface EventCardProps {
  event: EventItem;
  onRequireSignIn: () => void;
}

export function EventCard({ event, onRequireSignIn }: EventCardProps) {
  return (
    <article className="flex h-full flex-col gap-4 rounded-2xl border border-border bg-surface p-5">
      <div className="flex items-start justify-between gap-3">
        <span className="rounded-full bg-accent px-3 py-1 text-xs font-semibold uppercase tracking-wide text-foreground">
          {CATEGORY_LABELS[event.category]}
        </span>
        <p className="font-display text-xl font-bold text-primary">{formatMoney(event.ticketPrice)}</p>
      </div>

      <div className="flex flex-col gap-1">
        <h2 className="font-display text-2xl font-bold leading-tight">{event.name}</h2>
        <p className="text-muted">{event.venue}</p>
      </div>

      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-muted">Date</dt>
          <dd className="font-medium">{formatEventDate(event.eventDate)}</dd>
        </div>
        <div>
          <dt className="text-muted">Seats left</dt>
          <dd className="font-medium">{event.seatsAvailable}</dd>
        </div>
      </dl>

      <div className="mt-auto border-t border-border pt-4">
        <BookingPanel event={event} onRequireSignIn={onRequireSignIn} />
      </div>
    </article>
  );
}
