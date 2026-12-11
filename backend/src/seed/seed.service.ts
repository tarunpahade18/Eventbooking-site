import { Inject, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../config/app.config';
import { toCents } from '../common/money';
import { EventCategory } from '../events/event.model';
import { EventRepository, EventValues } from '../events/event.repository';
import { PasswordHasher } from '../auth/password.hasher';
import { UserRepository } from '../users/user.repository';

interface DemoEvent {
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  daysFromNow: number;
  ticketPrice: number;
  seatsAvailable: number;
}

const DEMO_EVENTS: DemoEvent[] = [
  { eventCode: 'JAZZ-01', name: 'Midnight Jazz Quartet', venue: 'Blue Note Hall', category: 'concert', daysFromNow: 3, ticketPrice: 45, seatsAvailable: 120 },
  { eventCode: 'FC-DERBY-07', name: 'Harbor FC vs Rovers', venue: 'Riverside Stadium', category: 'sports', daysFromNow: 5, ticketPrice: 35, seatsAvailable: 500 },
  { eventCode: 'HAMLET-11', name: 'Hamlet, Reimagined', venue: 'Old Market Theatre', category: 'theatre', daysFromNow: 9, ticketPrice: 60, seatsAvailable: 150 },
  { eventCode: 'BUILD-26', name: 'Future Build Conference', venue: 'Harbor Convention Centre', category: 'conference', daysFromNow: 14, ticketPrice: 189, seatsAvailable: 300 },
  { eventCode: 'INDIE-02', name: 'Indie Nights Festival', venue: 'Lakeside Park', category: 'concert', daysFromNow: 30, ticketPrice: 85, seatsAvailable: 800 },
];

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DEMO_START_HOUR_UTC = 19;

/** Creates the configured admin account and, on an empty database, demo events. */
@Injectable()
export class SeedService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SeedService.name);

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly users: UserRepository,
    private readonly events: EventRepository,
    private readonly passwords: PasswordHasher,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.ensureAdminAccount();
    this.seedDemoEvents(new Date());
  }

  private async ensureAdminAccount(): Promise<void> {
    const admin = this.config.admin;
    if (!admin || this.users.findByEmail(admin.email)) {
      return;
    }

    this.users.create({
      name: 'Administrator',
      email: admin.email,
      passwordHash: await this.passwords.hash(admin.password),
      role: 'admin',
    });
    this.logger.log(`Created admin account ${admin.email}`);
  }

  private seedDemoEvents(now: Date): void {
    if (!this.config.seedDemoData || this.events.count() > 0) {
      return;
    }

    for (const demo of DEMO_EVENTS) {
      this.events.insert(toEventValues(demo, now));
    }
    this.logger.log(`Seeded ${DEMO_EVENTS.length} demo events`);
  }
}

function toEventValues(demo: DemoEvent, now: Date): EventValues {
  const start = new Date(now.getTime() + demo.daysFromNow * MS_PER_DAY);
  start.setUTCHours(DEMO_START_HOUR_UTC, 0, 0, 0);
  return {
    eventCode: demo.eventCode,
    name: demo.name,
    venue: demo.venue,
    category: demo.category,
    eventDate: start.toISOString(),
    ticketPriceCents: toCents(demo.ticketPrice),
    seatsAvailable: demo.seatsAvailable,
  };
}
