import { Injectable } from '@nestjs/common';
import { DatabaseService, SqlValue } from '../database/database.service';
import { EventCategory, EventRecord } from './event.model';

interface EventRow {
  id: number;
  event_code: string;
  name: string;
  venue: string;
  category: EventCategory;
  event_date: string;
  ticket_price_cents: number;
  seats_available: number;
}

export interface EventValues {
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  eventDate: string;
  ticketPriceCents: number;
  seatsAvailable: number;
}

export interface EventSearchCriteria {
  name?: string;
  venue?: string;
  category?: EventCategory;
  from?: string;
  to?: string;
  minPriceCents?: number;
  maxPriceCents?: number;
}

const SELECT_EVENT = `
  SELECT id, event_code, name, venue, category, event_date, ticket_price_cents, seats_available
  FROM events`;

@Injectable()
export class EventRepository {
  constructor(private readonly db: DatabaseService) {}

  findById(id: number): EventRecord | undefined {
    const row = this.db.get<EventRow>(`${SELECT_EVENT} WHERE id = ?`, [id]);
    return row && toRecord(row);
  }

  findByCode(eventCode: string): EventRecord | undefined {
    const row = this.db.get<EventRow>(`${SELECT_EVENT} WHERE event_code = ?`, [eventCode]);
    return row && toRecord(row);
  }

  count(): number {
    return this.db.get<{ total: number }>('SELECT COUNT(*) AS total FROM events')?.total ?? 0;
  }

  /** Returns events that have not started yet, matching every supplied criterion. */
  searchUpcoming(criteria: EventSearchCriteria, nowIso: string): EventRecord[] {
    const clauses = ['event_date > ?'];
    const params: SqlValue[] = [nowIso];

    if (criteria.name) {
      clauses.push('instr(lower(name), lower(?)) > 0');
      params.push(criteria.name);
    }
    if (criteria.venue) {
      clauses.push('instr(lower(venue), lower(?)) > 0');
      params.push(criteria.venue);
    }
    if (criteria.category) {
      clauses.push('category = ?');
      params.push(criteria.category);
    }
    if (criteria.from) {
      clauses.push('event_date >= ?');
      params.push(criteria.from);
    }
    if (criteria.to) {
      clauses.push('event_date <= ?');
      params.push(criteria.to);
    }
    if (criteria.minPriceCents !== undefined) {
      clauses.push('ticket_price_cents >= ?');
      params.push(criteria.minPriceCents);
    }
    if (criteria.maxPriceCents !== undefined) {
      clauses.push('ticket_price_cents <= ?');
      params.push(criteria.maxPriceCents);
    }

    const rows = this.db.all<EventRow>(
      `${SELECT_EVENT} WHERE ${clauses.join(' AND ')} ORDER BY event_date ASC, id ASC`,
      params,
    );
    return rows.map(toRecord);
  }

  insert(values: EventValues): number {
    const { lastInsertRowid } = this.db.run(
      `INSERT INTO events (event_code, name, venue, category, event_date, ticket_price_cents, seats_available)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        values.eventCode,
        values.name,
        values.venue,
        values.category,
        values.eventDate,
        values.ticketPriceCents,
        values.seatsAvailable,
      ],
    );
    return lastInsertRowid;
  }

  update(id: number, values: EventValues): void {
    this.db.run(
      `UPDATE events
       SET event_code = ?, name = ?, venue = ?, category = ?, event_date = ?, ticket_price_cents = ?
       WHERE id = ?`,
      [
        values.eventCode,
        values.name,
        values.venue,
        values.category,
        values.eventDate,
        values.ticketPriceCents,
        id,
      ],
    );
  }

  addSeats(id: number, seats: number): void {
    this.db.run('UPDATE events SET seats_available = seats_available + ? WHERE id = ?', [seats, id]);
  }

  /** Atomically takes seats only if enough remain; returns false when the stock is insufficient. */
  reserveSeats(id: number, tickets: number): boolean {
    const { changes } = this.db.run(
      'UPDATE events SET seats_available = seats_available - ? WHERE id = ? AND seats_available >= ?',
      [tickets, id, tickets],
    );
    return changes === 1;
  }

  delete(id: number): boolean {
    return this.db.run('DELETE FROM events WHERE id = ?', [id]).changes > 0;
  }
}

function toRecord(row: EventRow): EventRecord {
  return {
    id: row.id,
    eventCode: row.event_code,
    name: row.name,
    venue: row.venue,
    category: row.category,
    eventDate: row.event_date,
    ticketPriceCents: row.ticket_price_cents,
    seatsAvailable: row.seats_available,
  };
}
