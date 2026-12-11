import { useState, type FormEvent } from 'react';
import { apiFetch } from '../lib/api';
import { CATEGORY_LABELS, errorMessage } from '../lib/format';
import { useSession } from '../lib/session';
import { EVENT_CATEGORIES, type EventCategory } from '../lib/types';

interface CreateEventFormProps {
  onCreated: () => void;
}

const INPUT_CLASS =
  'rounded-lg border border-border bg-background px-3 py-2 focus-visible:outline-2 focus-visible:outline-primary';

export function CreateEventForm({ onCreated }: CreateEventFormProps) {
  const { session } = useSession();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) {
      return;
    }
    const form = new FormData(event.currentTarget);
    const body = {
      eventCode: String(form.get('eventCode') ?? '').trim(),
      name: String(form.get('name') ?? '').trim(),
      venue: String(form.get('venue') ?? '').trim(),
      category: String(form.get('category')) as EventCategory,
      eventDate: new Date(String(form.get('eventDate'))).toISOString(),
      ticketPrice: Number(form.get('ticketPrice')),
      seatsAvailable: Number(form.get('seatsAvailable')),
    };

    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch('/events', { method: 'POST', body, token: session.token });
      setSuccess(`Created "${body.name}".`);
      event.currentTarget.reset();
      onCreated();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-labelledby="create-event-heading" className="flex flex-col gap-4">
      <h2 id="create-event-heading" className="font-display text-2xl font-bold">
        Create an event
      </h2>
      <form
        onSubmit={handleSubmit}
        className="grid gap-4 rounded-2xl border border-border bg-surface p-5 sm:grid-cols-2 lg:grid-cols-3"
      >
        <Field id="new-event-code" name="eventCode" label="Event code" maxLength={32} />
        <Field id="new-event-name" name="name" label="Event name" maxLength={120} />
        <Field id="new-event-venue" name="venue" label="Venue" maxLength={120} />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="new-event-category" className="text-sm font-medium">
            Category
          </label>
          <select id="new-event-category" name="category" required defaultValue="concert" className={INPUT_CLASS}>
            {EVENT_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {CATEGORY_LABELS[category]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="new-event-date" className="text-sm font-medium">
            Date and time
          </label>
          <input id="new-event-date" name="eventDate" type="datetime-local" required className={INPUT_CLASS} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="new-event-price" className="text-sm font-medium">
            Ticket price (USD)
          </label>
          <input
            id="new-event-price"
            name="ticketPrice"
            type="number"
            min={0}
            step="0.01"
            required
            className={INPUT_CLASS}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="new-event-seats" className="text-sm font-medium">
            Seats available
          </label>
          <input id="new-event-seats" name="seatsAvailable" type="number" min={0} step={1} required className={INPUT_CLASS} />
        </div>

        <div className="flex flex-col gap-3 sm:col-span-2 lg:col-span-3">
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          {success && (
            <p role="status" className="text-sm text-primary">
              {success}
            </p>
          )}
          <button
            type="submit"
            disabled={pending}
            className="self-start rounded-lg bg-primary px-5 py-2.5 font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60"
          >
            {pending ? 'Creating...' : 'Create event'}
          </button>
        </div>
      </form>
    </section>
  );
}

interface FieldProps {
  id: string;
  name: string;
  label: string;
  maxLength: number;
}

function Field({ id, name, label, maxLength }: FieldProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input id={id} name={name} type="text" required maxLength={maxLength} className={INPUT_CLASS} />
    </div>
  );
}
