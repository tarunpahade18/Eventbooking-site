import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { EventRecord, hasEventStarted } from '../events/event.model';
import { EventRepository } from '../events/event.repository';
import { BookingRecord, BookingResponse, toBookingResponse } from './booking.model';
import { BookingRepository } from './booking.repository';

@Injectable()
export class BookingsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly events: EventRepository,
    private readonly bookings: BookingRepository,
  ) {}

  book(userId: number, eventId: number, tickets: number, now: Date): BookingResponse {
    return this.db.transaction(() => {
      const event = this.requireEvent(eventId);
      if (hasEventStarted(event.eventDate, now)) {
        throw new ConflictException('This event has already started and can no longer be booked.');
      }
      if (event.seatsAvailable === 0) {
        throw new ConflictException('This event is sold out.');
      }
      if (tickets > event.seatsAvailable) {
        throw new ConflictException(
          `Only ${event.seatsAvailable} seat(s) are left, so ${tickets} ticket(s) cannot be booked.`,
        );
      }
      if (!this.events.reserveSeats(eventId, tickets)) {
        throw new ConflictException('Seats changed while booking. Please try again.');
      }

      const booking = this.bookings.insert({
        userId,
        eventId,
        tickets,
        pricePerTicketCents: event.ticketPriceCents,
        totalPriceCents: event.ticketPriceCents * tickets,
        bookedAt: now.toISOString(),
      });
      return toBookingResponse(booking, { ...event, seatsAvailable: event.seatsAvailable - tickets }, now);
    });
  }

  listForUser(userId: number, now: Date): BookingResponse[] {
    return this.bookings
      .listByUser(userId)
      .map(({ booking, event }) => toBookingResponse(booking, event, now));
  }

  cancel(userId: number, bookingId: number, now: Date): BookingResponse {
    const existing = this.requireBooking(bookingId);
    if (existing.userId !== userId) {
      throw new ForbiddenException('Only the user who made this booking can cancel it.');
    }
    if (existing.status === 'cancelled') {
      throw new ConflictException('This booking has already been cancelled.');
    }

    return this.db.transaction(() => {
      const event = this.requireEvent(existing.eventId);
      if (hasEventStarted(event.eventDate, now)) {
        throw new ConflictException(
          'This event has already started, so this booking can no longer be cancelled.',
        );
      }
      if (!this.bookings.markCancelled(bookingId, now.toISOString())) {
        throw new ConflictException('This booking has already been cancelled.');
      }
      this.events.addSeats(event.id, existing.tickets);

      const cancelled: BookingRecord = {
        ...existing,
        status: 'cancelled',
        cancelledAt: now.toISOString(),
      };
      return toBookingResponse(cancelled, { ...event, seatsAvailable: event.seatsAvailable + existing.tickets }, now);
    });
  }

  private requireEvent(id: number): EventRecord {
    const event = this.events.findById(id);
    if (!event) {
      throw new NotFoundException('Event not found.');
    }
    return event;
  }

  private requireBooking(id: number): BookingRecord {
    const booking = this.bookings.findById(id);
    if (!booking) {
      throw new NotFoundException('Booking not found.');
    }
    return booking;
  }
}
