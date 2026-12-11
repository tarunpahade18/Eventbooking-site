import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { EventCategory, EventRecord } from '../events/event.model';
import { BookingRecord, BookingStatus } from './booking.model';

interface BookingRow {
  id: number;
  user_id: number;
  event_id: number;
  tickets: number;
  price_per_ticket_cents: number;
  total_price_cents: number;
  status: BookingStatus;
  booked_at: string;
  cancelled_at: string | null;
}

interface BookingWithEventRow extends BookingRow {
  event_code: string;
  event_name: string;
  event_venue: string;
  event_category: EventCategory;
  event_date: string;
  event_ticket_price_cents: number;
  event_seats_available: number;
}

export interface NewBookingValues {
  userId: number;
  eventId: number;
  tickets: number;
  pricePerTicketCents: number;
  totalPriceCents: number;
  bookedAt: string;
}

export interface BookingWithEvent {
  booking: BookingRecord;
  event: EventRecord;
}

const SELECT_BOOKING = `
  SELECT id, user_id, event_id, tickets, price_per_ticket_cents, total_price_cents,
         status, booked_at, cancelled_at
  FROM bookings`;

@Injectable()
export class BookingRepository {
  constructor(private readonly db: DatabaseService) {}

  findById(id: number): BookingRecord | undefined {
    const row = this.db.get<BookingRow>(`${SELECT_BOOKING} WHERE id = ?`, [id]);
    return row && toRecord(row);
  }

  insert(values: NewBookingValues): BookingRecord {
    const { lastInsertRowid } = this.db.run(
      `INSERT INTO bookings
         (user_id, event_id, tickets, price_per_ticket_cents, total_price_cents, status, booked_at)
       VALUES (?, ?, ?, ?, ?, 'confirmed', ?)`,
      [
        values.userId,
        values.eventId,
        values.tickets,
        values.pricePerTicketCents,
        values.totalPriceCents,
        values.bookedAt,
      ],
    );
    const created = this.findById(lastInsertRowid);
    if (!created) {
      throw new Error(`Booking ${lastInsertRowid} was not found immediately after insert.`);
    }
    return created;
  }

  /** Marks a confirmed booking as cancelled; returns false if it was not confirmed. */
  markCancelled(id: number, cancelledAt: string): boolean {
    const { changes } = this.db.run(
      "UPDATE bookings SET status = 'cancelled', cancelled_at = ? WHERE id = ? AND status = 'confirmed'",
      [cancelledAt, id],
    );
    return changes === 1;
  }

  listByUser(userId: number): BookingWithEvent[] {
    const rows = this.db.all<BookingWithEventRow>(
      `SELECT b.id, b.user_id, b.event_id, b.tickets, b.price_per_ticket_cents, b.total_price_cents,
              b.status, b.booked_at, b.cancelled_at,
              e.event_code, e.name AS event_name, e.venue AS event_venue, e.category AS event_category,
              e.event_date, e.ticket_price_cents AS event_ticket_price_cents,
              e.seats_available AS event_seats_available
       FROM bookings b
       JOIN events e ON e.id = b.event_id
       WHERE b.user_id = ?
       ORDER BY b.booked_at DESC, b.id DESC`,
      [userId],
    );
    return rows.map((row) => ({
      booking: toRecord(row),
      event: {
        id: row.event_id,
        eventCode: row.event_code,
        name: row.event_name,
        venue: row.event_venue,
        category: row.event_category,
        eventDate: row.event_date,
        ticketPriceCents: row.event_ticket_price_cents,
        seatsAvailable: row.event_seats_available,
      },
    }));
  }
}

function toRecord(row: BookingRow): BookingRecord {
  return {
    id: row.id,
    userId: row.user_id,
    eventId: row.event_id,
    tickets: row.tickets,
    pricePerTicketCents: row.price_per_ticket_cents,
    totalPriceCents: row.total_price_cents,
    status: row.status,
    bookedAt: row.booked_at,
    cancelledAt: row.cancelled_at,
  };
}
