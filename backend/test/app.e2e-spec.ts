import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'crypto';
import { rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

const DATABASE_PATH = join(tmpdir(), `ticket-booking-e2e-${randomUUID()}.db`);
const ADMIN = { email: 'admin@test.local', password: 'admin-pass-123' };
const USER_PASSWORD = 'user-pass-123';
const PAST_DATE = '2020-01-01T18:00:00.000Z';

const futureDate = (msFromNow = 7 * 24 * 60 * 60 * 1000) =>
  new Date(Date.now() + msFromNow).toISOString();

const authHeader = (token: string) => ({ Authorization: `Bearer ${token}` });

let app: INestApplication;
let server: ReturnType<INestApplication['getHttpServer']>;
let adminToken: string;

const registerUser = async (email: string) => {
  const res = await request(server)
    .post('/api/auth/register')
    .send({ name: 'Test User', email, password: USER_PASSWORD });
  expect(res.status).toBe(201);
  return { token: res.body.accessToken as string, user: res.body.user };
};

const eventPayload = (overrides: Record<string, unknown> = {}) => ({
  eventCode: `EVT-${randomUUID().slice(0, 8)}`,
  name: 'Jazz Night',
  venue: 'Blue Hall',
  category: 'concert',
  eventDate: futureDate(),
  ticketPrice: 40,
  seatsAvailable: 10,
  ...overrides,
});

const createEvent = async (overrides: Record<string, unknown> = {}) => {
  const res = await request(server)
    .post('/api/events')
    .set(authHeader(adminToken))
    .send(eventPayload(overrides));
  expect(res.status).toBe(201);
  return res.body;
};

const bookTickets = (token: string, eventId: number, tickets: unknown) =>
  request(server)
    .post(`/api/events/${eventId}/book`)
    .set(authHeader(token))
    .send({ tickets });

const getEvent = async (eventId: number) => {
  const res = await request(server).get('/api/events');
  return res.body.find((event: { id: number }) => event.id === eventId);
};

beforeAll(async () => {
  process.env.DATABASE_PATH = DATABASE_PATH;
  process.env.JWT_SECRET = 'test-secret';
  process.env.ADMIN_EMAIL = ADMIN.email;
  process.env.ADMIN_PASSWORD = ADMIN.password;
  process.env.SEED_DEMO_DATA = 'false';

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  server = app.getHttpServer();

  const res = await request(server)
    .post('/api/auth/login')
    .send({ email: ADMIN.email, password: ADMIN.password });
  adminToken = res.body.accessToken;
});

afterAll(async () => {
  await app?.close();
  for (const suffix of ['', '-wal', '-shm']) {
    rmSync(`${DATABASE_PATH}${suffix}`, { force: true });
  }
});

describe('Auth', () => {
  it('registers a user and returns a token without exposing the password hash', async () => {
    const res = await request(server)
      .post('/api/auth/register')
      .send({ name: 'Ada', email: 'ada@test.local', password: USER_PASSWORD });

    expect(res.status).toBe(201);
    expect(typeof res.body.accessToken).toBe('string');
    expect(res.body.user).toMatchObject({ email: 'ada@test.local', name: 'Ada', role: 'user' });
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.user.password).toBeUndefined();
  });

  it('ignores a client-supplied role during registration', async () => {
    const res = await request(server)
      .post('/api/auth/register')
      .send({ name: 'Eve', email: 'eve@test.local', password: USER_PASSWORD, role: 'admin' });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('user');
  });

  it('rejects a duplicate email with a clear message', async () => {
    await registerUser('dup@test.local');
    const res = await request(server)
      .post('/api/auth/register')
      .send({ name: 'Dup', email: 'dup@test.local', password: USER_PASSWORD });

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already registered/i);
  });

  it('rejects invalid registration input', async () => {
    const res = await request(server)
      .post('/api/auth/register')
      .send({ name: '', email: 'not-an-email', password: 'short' });

    expect(res.status).toBe(400);
  });

  it('logs in with valid credentials and rejects wrong passwords', async () => {
    await registerUser('login@test.local');

    const ok = await request(server)
      .post('/api/auth/login')
      .send({ email: 'login@test.local', password: USER_PASSWORD });
    expect(ok.status).toBe(200);
    expect(typeof ok.body.accessToken).toBe('string');

    const wrong = await request(server)
      .post('/api/auth/login')
      .send({ email: 'login@test.local', password: 'wrong-password' });
    expect(wrong.status).toBe(401);
  });

  it('requires a valid token for protected endpoints', async () => {
    const missing = await request(server).get('/api/bookings/me');
    expect(missing.status).toBe(401);

    const invalid = await request(server)
      .get('/api/bookings/me')
      .set(authHeader('not-a-real-token'));
    expect(invalid.status).toBe(401);
  });
});

describe('Events', () => {
  it('lets an admin create an event with all required fields', async () => {
    const res = await request(server)
      .post('/api/events')
      .set(authHeader(adminToken))
      .send(eventPayload({ name: 'Symphony', category: 'theatre', ticketPrice: 25.5 }));

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      name: 'Symphony',
      venue: 'Blue Hall',
      category: 'theatre',
      ticketPrice: 25.5,
      seatsAvailable: 10,
      hasStarted: false,
    });
    expect(typeof res.body.id).toBe('number');
  });

  it('forbids non-admin users from creating events', async () => {
    const { token } = await registerUser('plain-user@test.local');
    const res = await request(server)
      .post('/api/events')
      .set(authHeader(token))
      .send(eventPayload());

    expect(res.status).toBe(403);
  });

  it('rejects an event with a duplicate event code', async () => {
    const payload = eventPayload({ eventCode: 'DUP-CODE-1' });
    await request(server).post('/api/events').set(authHeader(adminToken)).send(payload);

    const res = await request(server)
      .post('/api/events')
      .set(authHeader(adminToken))
      .send({ ...payload, name: 'Another name' });

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/event code/i);
  });

  it('rejects invalid event details', async () => {
    const res = await request(server)
      .post('/api/events')
      .set(authHeader(adminToken))
      .send(eventPayload({ category: 'opera', ticketPrice: -5, seatsAvailable: 1.5 }));

    expect(res.status).toBe(400);
  });

  it('lists only upcoming events', async () => {
    const upcoming = await createEvent({ name: 'Upcoming Gig' });
    const past = await createEvent({ name: 'Past Gig', eventDate: PAST_DATE });

    const res = await request(server).get('/api/events');
    const ids = res.body.map((event: { id: number }) => event.id);

    expect(res.status).toBe(200);
    expect(ids).toContain(upcoming.id);
    expect(ids).not.toContain(past.id);
  });

  it('searches by name, venue, category, date range and price range', async () => {
    const soonDate = futureDate(3 * 24 * 60 * 60 * 1000);
    const event = await createEvent({
      name: 'Searchable Rock Show',
      venue: 'Riverside Arena',
      category: 'sports',
      ticketPrice: 99,
      eventDate: soonDate,
    });

    const byName = await request(server).get('/api/events/search').query({ name: 'rock show' });
    expect(byName.body.map((e: { id: number }) => e.id)).toContain(event.id);

    const byVenue = await request(server).get('/api/events/search').query({ venue: 'riverside' });
    expect(byVenue.body.map((e: { id: number }) => e.id)).toContain(event.id);

    const byCategory = await request(server)
      .get('/api/events/search')
      .query({ category: 'sports' });
    expect(byCategory.body.every((e: { category: string }) => e.category === 'sports')).toBe(true);
    expect(byCategory.body.map((e: { id: number }) => e.id)).toContain(event.id);

    const byPrice = await request(server)
      .get('/api/events/search')
      .query({ minPrice: 90, maxPrice: 100 });
    expect(byPrice.body.map((e: { id: number }) => e.id)).toContain(event.id);

    const outsideDateRange = await request(server)
      .get('/api/events/search')
      .query({ name: 'Searchable Rock Show', to: futureDate(24 * 60 * 60 * 1000) });
    expect(outsideDateRange.body.map((e: { id: number }) => e.id)).not.toContain(event.id);
  });

  it('lets an admin update event details and rejects duplicate codes on update', async () => {
    const event = await createEvent({ eventCode: 'UPD-ORIG' });
    await createEvent({ eventCode: 'UPD-TAKEN' });

    const updated = await request(server)
      .put(`/api/events/${event.id}`)
      .set(authHeader(adminToken))
      .send({ name: 'Renamed Night', ticketPrice: 55 });
    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({ name: 'Renamed Night', ticketPrice: 55 });

    const clash = await request(server)
      .put(`/api/events/${event.id}`)
      .set(authHeader(adminToken))
      .send({ eventCode: 'UPD-TAKEN' });
    expect(clash.status).toBe(409);

    const notFound = await request(server)
      .put('/api/events/999999')
      .set(authHeader(adminToken))
      .send({ name: 'Ghost' });
    expect(notFound.status).toBe(404);
  });

  it('forbids non-admin users from updating events', async () => {
    const event = await createEvent();
    const { token } = await registerUser('updater@test.local');

    const res = await request(server)
      .put(`/api/events/${event.id}`)
      .set(authHeader(token))
      .send({ name: 'Hacked' });
    expect(res.status).toBe(403);
  });

  it('lets an admin add seats and rejects invalid seat counts', async () => {
    const event = await createEvent({ seatsAvailable: 5 });

    const added = await request(server)
      .post(`/api/events/${event.id}/add-seats`)
      .set(authHeader(adminToken))
      .send({ seats: 50 });
    expect(added.status).toBe(200);
    expect(added.body.seatsAvailable).toBe(55);

    const invalid = await request(server)
      .post(`/api/events/${event.id}/add-seats`)
      .set(authHeader(adminToken))
      .send({ seats: 0 });
    expect(invalid.status).toBe(400);
  });

  it('forbids non-admin users from adding seats', async () => {
    const event = await createEvent();
    const { token } = await registerUser('seat-user@test.local');

    const res = await request(server)
      .post(`/api/events/${event.id}/add-seats`)
      .set(authHeader(token))
      .send({ seats: 5 });
    expect(res.status).toBe(403);
  });

  it('lets an admin delete an event and forbids regular users', async () => {
    const event = await createEvent();
    const { token } = await registerUser('deleter@test.local');

    const forbidden = await request(server)
      .delete(`/api/events/${event.id}`)
      .set(authHeader(token));
    expect(forbidden.status).toBe(403);

    const deleted = await request(server)
      .delete(`/api/events/${event.id}`)
      .set(authHeader(adminToken));
    expect(deleted.status).toBe(204);

    const gone = await request(server)
      .delete(`/api/events/${event.id}`)
      .set(authHeader(adminToken));
    expect(gone.status).toBe(404);
  });
});

describe('Bookings', () => {
  it('books tickets, decreases seats and stores the total price', async () => {
    const event = await createEvent({ ticketPrice: 30, seatsAvailable: 10 });
    const { token } = await registerUser('buyer@test.local');

    const res = await bookTickets(token, event.id, 3);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      eventId: event.id,
      tickets: 3,
      totalPrice: 90,
      status: 'confirmed',
    });
    expect(typeof res.body.bookedAt).toBe('string');
    expect((await getEvent(event.id)).seatsAvailable).toBe(7);
  });

  it('keeps the price paid at booking time even after the ticket price changes', async () => {
    const event = await createEvent({ ticketPrice: 20, seatsAvailable: 10 });
    const { token } = await registerUser('price-buyer@test.local');
    const booked = await bookTickets(token, event.id, 2);

    await request(server)
      .put(`/api/events/${event.id}`)
      .set(authHeader(adminToken))
      .send({ ticketPrice: 80 });

    const mine = await request(server).get('/api/bookings/me').set(authHeader(token));
    const stored = mine.body.find((b: { id: number }) => b.id === booked.body.id);
    expect(stored.totalPrice).toBe(40);
  });

  it.each([0, -1, 1.5, 'two', null])('rejects invalid ticket count %p without changing seats', async (tickets) => {
    const event = await createEvent({ seatsAvailable: 4 });
    const { token } = await registerUser(`invalid-${randomUUID()}@test.local`);

    const res = await bookTickets(token, event.id, tickets);

    expect(res.status).toBe(400);
    expect((await getEvent(event.id)).seatsAvailable).toBe(4);
  });

  it('rejects booking more tickets than seats available', async () => {
    const event = await createEvent({ seatsAvailable: 2 });
    const { token } = await registerUser(`greedy-${randomUUID()}@test.local`);

    const res = await bookTickets(token, event.id, 3);

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/2 seat/);
    expect((await getEvent(event.id)).seatsAvailable).toBe(2);
  });

  it('rejects booking a sold-out event', async () => {
    const event = await createEvent({ seatsAvailable: 1 });
    const { token } = await registerUser(`sold-${randomUUID()}@test.local`);
    expect((await bookTickets(token, event.id, 1)).status).toBe(201);

    const res = await bookTickets(token, event.id, 1);

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/sold out/i);
  });

  it('rejects booking an event that has already passed', async () => {
    const event = await createEvent({ eventDate: PAST_DATE });
    const { token } = await registerUser(`late-${randomUUID()}@test.local`);

    const res = await bookTickets(token, event.id, 1);

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/started|passed/i);
  });

  it('returns only the logged-in user’s bookings', async () => {
    const event = await createEvent({ seatsAvailable: 10 });
    const alice = await registerUser(`alice-${randomUUID()}@test.local`);
    const bob = await registerUser(`bob-${randomUUID()}@test.local`);
    const aliceBooking = await bookTickets(alice.token, event.id, 1);
    await bookTickets(bob.token, event.id, 1);

    const res = await request(server).get('/api/bookings/me').set(authHeader(alice.token));

    expect(res.status).toBe(200);
    const ids = res.body.map((b: { id: number }) => b.id);
    expect(ids).toEqual([aliceBooking.body.id]);
    expect(res.body[0].event).toMatchObject({ id: event.id, name: event.name });
  });

  it('lets only the booking owner cancel, and only once', async () => {
    const event = await createEvent({ seatsAvailable: 6 });
    const owner = await registerUser(`owner-${randomUUID()}@test.local`);
    const other = await registerUser(`other-${randomUUID()}@test.local`);
    const booking = await bookTickets(owner.token, event.id, 2);
    const cancelUrl = `/api/bookings/${booking.body.id}/cancel`;

    const forbidden = await request(server).post(cancelUrl).set(authHeader(other.token));
    expect(forbidden.status).toBe(403);

    const cancelled = await request(server).post(cancelUrl).set(authHeader(owner.token));
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.status).toBe('cancelled');
    expect((await getEvent(event.id)).seatsAvailable).toBe(6);

    const twice = await request(server).post(cancelUrl).set(authHeader(owner.token));
    expect(twice.status).toBe(409);
  });

  it('refuses to cancel a booking once the event has started', async () => {
    const event = await createEvent({ eventDate: futureDate(1500), seatsAvailable: 5 });
    const { token } = await registerUser(`timing-${randomUUID()}@test.local`);
    const booking = await bookTickets(token, event.id, 1);

    await new Promise((resolve) => setTimeout(resolve, 1700));

    const res = await request(server)
      .post(`/api/bookings/${booking.body.id}/cancel`)
      .set(authHeader(token));
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/started/i);
  });

  it('returns a 404 when cancelling an unknown booking', async () => {
    const { token } = await registerUser(`ghost-${randomUUID()}@test.local`);

    const res = await request(server).post('/api/bookings/999999/cancel').set(authHeader(token));
    expect(res.status).toBe(404);
  });
});
