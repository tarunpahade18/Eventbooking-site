import { useState } from 'react';
import { apiFetch } from '../lib/api';
import { errorMessage } from '../lib/format';
import { useSession } from '../lib/session';
import type { EventItem } from '../lib/types';

interface AdminEventRowProps {
  event: EventItem;
  onChanged: () => void;
}

export function AdminEventRow({ event, onChanged }: AdminEventRowProps) {
  const { session } = useSession();
  const [seats, setSeats] = useState(10);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!session) {
    return null;
  }
  const token = session.token;

  async function run(action: () => Promise<unknown>) {
    setPending(true);
    setError(null);
    try {
      await action();
      onChanged();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPending(false);
    }
  }

  function addSeats() {
    return run(() =>
      apiFetch(`/events/${event.id}/add-seats`, { method: 'POST', body: { seats }, token }),
    );
  }

  function deleteEvent() {
    if (!window.confirm(`Delete "${event.name}"? This cannot be undone.`)) {
      return;
    }
    return run(() => apiFetch(`/events/${event.id}`, { method: 'DELETE', token }));
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={`add-seats-${event.id}`} className="sr-only">
          Seats to add to {event.name}
        </label>
        <input
          id={`add-seats-${event.id}`}
          type="number"
          min={1}
          value={seats}
          onChange={(changeEvent) => setSeats(Number(changeEvent.target.value))}
          className="w-20 rounded-lg border border-border bg-background px-2 py-1.5"
        />
        <button
          type="button"
          onClick={addSeats}
          disabled={pending}
          className="rounded-lg border border-primary px-3 py-1.5 font-medium text-primary hover:bg-background disabled:opacity-60"
        >
          Add seats
        </button>
        <button
          type="button"
          onClick={deleteEvent}
          disabled={pending}
          aria-label={`Delete ${event.name}`}
          className="rounded-lg border border-danger px-3 py-1.5 font-medium text-danger hover:bg-background disabled:opacity-60"
        >
          Delete
        </button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
