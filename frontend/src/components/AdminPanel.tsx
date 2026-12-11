import useSWR from 'swr';
import { apiFetch } from '../lib/api';
import { errorMessage, formatEventDate, formatMoney } from '../lib/format';
import type { EventItem } from '../lib/types';
import { CreateEventForm } from './CreateEventForm';
import { AdminEventRow } from './AdminEventRow';

const fetchEvents = (path: string) => apiFetch<EventItem[]>(path);

export function AdminPanel() {
  const { data: events, error, isLoading, mutate } = useSWR('/events', fetchEvents);

  return (
    <section aria-labelledby="admin-heading" className="flex flex-col gap-10">
      <div className="flex flex-col gap-2">
        <h1 id="admin-heading" className="font-display text-4xl font-bold tracking-tight">
          Manage events
        </h1>
        <p className="text-muted">Create events, add seats and remove events that are no longer running.</p>
      </div>

      <CreateEventForm onCreated={() => void mutate()} />

      <section aria-labelledby="admin-events-heading" className="flex flex-col gap-4">
        <h2 id="admin-events-heading" className="font-display text-2xl font-bold">
          Upcoming events
        </h2>
        {error && (
          <p role="alert" className="text-danger">
            Events could not be loaded: {errorMessage(error)}
          </p>
        )}
        {isLoading && <p className="text-muted">Loading events...</p>}
        {events && events.length === 0 && <p className="text-muted">No upcoming events yet.</p>}
        {events && events.length > 0 && (
          <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-border text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Event</th>
                  <th scope="col" className="px-4 py-3 font-medium">Date</th>
                  <th scope="col" className="px-4 py-3 font-medium">Price</th>
                  <th scope="col" className="px-4 py-3 font-medium">Seats</th>
                  <th scope="col" className="px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {events.map((event) => (
                  <tr key={event.id} className="border-b border-border last:border-0 align-top">
                    <td className="px-4 py-3">
                      <p className="font-medium">{event.name}</p>
                      <p className="text-muted">
                        {event.eventCode} · {event.venue}
                      </p>
                    </td>
                    <td className="px-4 py-3">{formatEventDate(event.eventDate)}</td>
                    <td className="px-4 py-3">{formatMoney(event.ticketPrice)}</td>
                    <td className="px-4 py-3">{event.seatsAvailable}</td>
                    <td className="px-4 py-3">
                      <AdminEventRow event={event} onChanged={() => void mutate()} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </section>
  );
}
