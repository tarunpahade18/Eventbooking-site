import { useState, type FormEvent } from 'react';
import useSWR from 'swr';
import { apiFetch } from '../lib/api';
import { CATEGORY_LABELS, errorMessage } from '../lib/format';
import { EVENT_CATEGORIES, type EventCategory, type EventItem } from '../lib/types';
import { EventCard } from './EventCard';

interface EventFilters {
  name: string;
  category: EventCategory | '';
}

const NO_FILTERS: EventFilters = { name: '', category: '' };

interface EventsPageProps {
  onRequireSignIn: () => void;
}

function buildEventsPath({ name, category }: EventFilters): string {
  const params = new URLSearchParams();
  if (name) {
    params.set('name', name);
  }
  if (category) {
    params.set('category', category);
  }
  const query = params.toString();
  return query ? `/events/search?${query}` : '/events';
}

const fetchEvents = (path: string) => apiFetch<EventItem[]>(path);

export function EventsPage({ onRequireSignIn }: EventsPageProps) {
  const [draft, setDraft] = useState<EventFilters>(NO_FILTERS);
  const [applied, setApplied] = useState<EventFilters>(NO_FILTERS);
  const { data: events, error, isLoading } = useSWR(buildEventsPath(applied), fetchEvents);

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setApplied({ ...draft, name: draft.name.trim() });
  }

  function handleReset() {
    setDraft(NO_FILTERS);
    setApplied(NO_FILTERS);
  }

  return (
    <section aria-labelledby="events-heading" className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 id="events-heading" className="font-display text-4xl font-bold tracking-tight sm:text-5xl">
          Upcoming events
        </h1>
        <p className="max-w-2xl text-muted">
          Find concerts, sports, theatre and conferences, then book your seats in a few clicks.
        </p>
      </div>

      <form
        onSubmit={handleSearch}
        role="search"
        className="grid gap-4 rounded-2xl border border-border bg-surface p-4 sm:grid-cols-[1fr_200px_auto_auto] sm:items-end sm:p-5"
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor="event-name" className="text-sm font-medium">
            Event name
          </label>
          <input
            id="event-name"
            type="search"
            value={draft.name}
            maxLength={120}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
            placeholder="Search by name"
            className="rounded-lg border border-border bg-background px-3 py-2 focus-visible:outline-2 focus-visible:outline-primary"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="event-category" className="text-sm font-medium">
            Category
          </label>
          <select
            id="event-category"
            value={draft.category}
            onChange={(event) => setDraft({ ...draft, category: event.target.value as EventFilters['category'] })}
            className="rounded-lg border border-border bg-background px-3 py-2 focus-visible:outline-2 focus-visible:outline-primary"
          >
            <option value="">All categories</option>
            {EVENT_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {CATEGORY_LABELS[category]}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          className="rounded-lg bg-primary px-5 py-2 font-medium text-primary-foreground hover:opacity-90"
        >
          Search
        </button>
        <button
          type="button"
          onClick={handleReset}
          className="rounded-lg border border-border px-5 py-2 font-medium hover:bg-background"
        >
          Reset
        </button>
      </form>

      <EventsList events={events} error={error} isLoading={isLoading} onRequireSignIn={onRequireSignIn} />
    </section>
  );
}

interface EventsListProps {
  events: EventItem[] | undefined;
  error: unknown;
  isLoading: boolean;
  onRequireSignIn: () => void;
}

function EventsList({ events, error, isLoading, onRequireSignIn }: EventsListProps) {
  if (error) {
    return (
      <p role="alert" className="text-danger">
        Events could not be loaded: {errorMessage(error)}
      </p>
    );
  }
  if (isLoading) {
    return <p className="text-muted">Loading events...</p>;
  }
  if (!events || events.length === 0) {
    return <p className="text-muted">No upcoming events match your search.</p>;
  }

  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {events.map((event) => (
        <li key={event.id}>
          <EventCard event={event} onRequireSignIn={onRequireSignIn} />
        </li>
      ))}
    </ul>
  );
}
