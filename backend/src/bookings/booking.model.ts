import { fromCents } from '../common/money';
import { EventRecord, EventResponse, toEventResponse } from '../events/event.model';

export type BookingStatus = 'confirmed' | 'cancelled';

export interface BookingRecord {
  id: number;
  userId: number;
  eventId: number;
  tickets: number;
  pricePerTicketCents: number;
  totalPriceCents: number;
  status: BookingStatus;
  bookedAt: string;
  cancelledAt: string | null;
}

export interface BookingResponse {
  id: number;
  eventId: number;
  tickets: number;
  pricePerTicket: number;
  totalPrice: number;
  status: BookingStatus;
  bookedAt: string;
  cancelledAt: string | null;
  event: EventResponse;
}

export function toBookingResponse(booking: BookingRecord, event: EventRecord, now: Date): BookingResponse {
  return {
    id: booking.id,
    eventId: booking.eventId,
    tickets: booking.tickets,
    pricePerTicket: fromCents(booking.pricePerTicketCents),
    totalPrice: fromCents(booking.totalPriceCents),
    status: booking.status,
    bookedAt: booking.bookedAt,
    cancelledAt: booking.cancelledAt,
    event: toEventResponse(event, now),
  };
}
