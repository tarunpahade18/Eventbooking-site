import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { toCents } from '../common/money';
import { EventRecord, EventResponse, toEventResponse } from './event.model';
import { EventRepository, EventSearchCriteria, EventValues } from './event.repository';
import { AddSeatsDto } from './dto/add-seats.dto';
import { CreateEventDto } from './dto/create-event.dto';
import { SearchEventsDto } from './dto/search-events.dto';
import { UpdateEventDto } from './dto/update-event.dto';

@Injectable()
export class EventsService {
  constructor(private readonly events: EventRepository) {}

  listUpcoming(now: Date): EventResponse[] {
    return this.events
      .searchUpcoming({}, now.toISOString())
      .map((event) => toEventResponse(event, now));
  }

  search(query: SearchEventsDto, now: Date): EventResponse[] {
    if (query.minPrice !== undefined && query.maxPrice !== undefined && query.minPrice > query.maxPrice) {
      throw new BadRequestException('minPrice cannot be greater than maxPrice.');
    }

    const criteria: EventSearchCriteria = {
      name: query.name,
      venue: query.venue,
      category: query.category,
      from: query.from ? toIsoString(query.from) : undefined,
      to: query.to ? toIsoString(query.to) : undefined,
      minPriceCents: query.minPrice !== undefined ? toCents(query.minPrice) : undefined,
      maxPriceCents: query.maxPrice !== undefined ? toCents(query.maxPrice) : undefined,
    };
    return this.events
      .searchUpcoming(criteria, now.toISOString())
      .map((event) => toEventResponse(event, now));
  }

  create(dto: CreateEventDto, now: Date): EventResponse {
    this.assertEventCodeAvailable(dto.eventCode);
    const id = this.events.insert(toEventValues(dto));
    return toEventResponse(this.requireEvent(id), now);
  }

  update(id: number, dto: UpdateEventDto, now: Date): EventResponse {
    const existing = this.requireEvent(id);
    if (dto.eventCode !== undefined) {
      this.assertEventCodeAvailable(dto.eventCode, id);
    }

    this.events.update(id, {
      eventCode: dto.eventCode ?? existing.eventCode,
      name: dto.name ?? existing.name,
      venue: dto.venue ?? existing.venue,
      category: dto.category ?? existing.category,
      eventDate: dto.eventDate !== undefined ? toIsoString(dto.eventDate) : existing.eventDate,
      ticketPriceCents:
        dto.ticketPrice !== undefined ? toCents(dto.ticketPrice) : existing.ticketPriceCents,
      seatsAvailable: existing.seatsAvailable,
    });
    return toEventResponse(this.requireEvent(id), now);
  }

  remove(id: number): void {
    this.requireEvent(id);
    this.events.delete(id);
  }

  addSeats(id: number, dto: AddSeatsDto, now: Date): EventResponse {
    this.requireEvent(id);
    this.events.addSeats(id, dto.seats);
    return toEventResponse(this.requireEvent(id), now);
  }

  requireEvent(id: number): EventRecord {
    const event = this.events.findById(id);
    if (!event) {
      throw new NotFoundException('Event not found.');
    }
    return event;
  }

  private assertEventCodeAvailable(eventCode: string, ignoreId?: number): void {
    const existing = this.events.findByCode(eventCode);
    if (existing && existing.id !== ignoreId) {
      throw new ConflictException(`An event with event code "${eventCode}" already exists.`);
    }
  }
}

function toEventValues(dto: CreateEventDto): EventValues {
  return {
    eventCode: dto.eventCode,
    name: dto.name,
    venue: dto.venue,
    category: dto.category,
    eventDate: toIsoString(dto.eventDate),
    ticketPriceCents: toCents(dto.ticketPrice),
    seatsAvailable: dto.seatsAvailable,
  };
}

function toIsoString(value: string): string {
  return new Date(value).toISOString();
}
