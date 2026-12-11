import { fromCents } from '../common/money';

export const EVENT_CATEGORIES = ['concert', 'conference', 'sports', 'theatre'] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];

export interface EventRecord {
  id: number;
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  eventDate: string;
  ticketPriceCents: number;
  seatsAvailable: number;
}

export interface EventResponse {
  id: number;
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  eventDate: string;
  ticketPrice: number;
  seatsAvailable: number;
  hasStarted: boolean;
}

/** An event is treated as started once its start time is reached or passed. */
export function hasEventStarted(eventDate: string, now: Date): boolean {
  return Date.parse(eventDate) <= now.getTime();
}

export function toEventResponse(event: EventRecord, now: Date): EventResponse {
  return {
    id: event.id,
    eventCode: event.eventCode,
    name: event.name,
    venue: event.venue,
    category: event.category,
    eventDate: event.eventDate,
    ticketPrice: fromCents(event.ticketPriceCents),
    seatsAvailable: event.seatsAvailable,
    hasStarted: hasEventStarted(event.eventDate, now),
  };
}
