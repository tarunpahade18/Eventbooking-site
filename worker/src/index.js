/**
 * Cloudflare Worker that runs the event booking app on Cloudflare.
 *
 * It serves the built Vite frontend from the ASSETS binding and implements the
 * same REST API as backend/ (NestJS + SQLite) on top of D1, which is SQLite too,
 * so the schema in worker/schema.sql matches backend/src/database/schema.ts.
 *
 * Routes (all under /api, same paths and payloads as the NestJS API):
 *   POST   /api/auth/register
 *   POST   /api/auth/login
 *   GET    /api/events
 *   GET    /api/events/search?name&venue&category&from&to&minPrice&maxPrice
 *   POST   /api/events                  (admin)
 *   PUT    /api/events/:id              (admin)
 *   DELETE /api/events/:id              (admin)
 *   POST   /api/events/:id/add-seats    (admin)
 *   POST   /api/events/:id/book         (signed in)
 *   GET    /api/bookings/me             (signed in)
 *   POST   /api/bookings/:id/cancel     (signed in)
 */

const CATEGORIES = ['concert', 'conference', 'sports', 'theatre'];
const TOKEN_TTL_SECONDS = 60 * 60 * 24;
const PBKDF2_ITERATIONS = 100000;

const DEMO_EVENTS = [
  { eventCode: 'JAZZ-01', name: 'Midnight Jazz Quartet', venue: 'Blue Note Hall', category: 'concert', daysFromNow: 3, ticketPrice: 45, seatsAvailable: 120 },
  { eventCode: 'FC-DERBY-07', name: 'Harbor FC vs Rovers', venue: 'Riverside Stadium', category: 'sports', daysFromNow: 5, ticketPrice: 35, seatsAvailable: 500 },
  { eventCode: 'HAMLET-11', name: 'Hamlet, Reimagined', venue: 'Old Market Theatre', category: 'theatre', daysFromNow: 9, ticketPrice: 60, seatsAvailable: 150 },
  { eventCode: 'BUILD-26', name: 'Future Build Conference', venue: 'Harbor Convention Centre', category: 'conference', daysFromNow: 14, ticketPrice: 189, seatsAvailable: 300 },
  { eventCode: 'INDIE-02', name: 'Indie Nights Festival', venue: 'Lakeside Park', category: 'concert', daysFromNow: 30, ticketPrice: 85, seatsAvailable: 800 },
];

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/* ------------------------------------------------------------------ utils */

const textEncoder = new TextEncoder();

function json(data, status = 200) {
  return new Response(data === undefined ? null : JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

function toCents(amount) {
  return Math.round(Number(amount) * 100);
}

function fromCents(cents) {
  return cents / 100;
}

function toBase64(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function toBase64Url(bytes) {
  return toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value) {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/');
  return fromBase64(padded + '='.repeat((4 - (padded.length % 4)) % 4));
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function readJsonBody(request) {
  const raw = await request.text();
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new HttpError(400, 'Request body must be a JSON object.');
    }
    return parsed;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, 'Request body must be valid JSON.');
  }
}

/* --------------------------------------------------------------- password */

async function deriveKey(password, salt, iterations, length) {
  const key = await crypto.subtle.importKey('raw', textEncoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    key,
    length * 8,
  );
  return new Uint8Array(bits);
}

/** scrypt is not available in Workers, so passwords use PBKDF2-SHA256 instead. */
async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const derived = await deriveKey(password, salt, PBKDF2_ITERATIONS, 32);
  return ['pbkdf2', 'sha256', String(PBKDF2_ITERATIONS), toBase64(salt), toBase64(derived)].join('$');
}

async function verifyPassword(password, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 5 || parts[0] !== 'pbkdf2' || parts[1] !== 'sha256') return false;
  const iterations = Number(parts[2]);
  if (!Number.isFinite(iterations) || iterations <= 0) return false;
  const expected = fromBase64(parts[4]);
  const actual = await deriveKey(password, fromBase64(parts[3]), iterations, expected.length);
  return timingSafeEqual(expected, actual);
}

/* -------------------------------------------------------------------- jwt */

async function hmacKey(secret) {
  return crypto.subtle.importKey('raw', textEncoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

async function signToken(payload, secret) {
  const header = { alg: 'HS256', typ: 'JWT' };
  const now = Math.floor(Date.now() / 1000);
  const body = { ...payload, iat: now, exp: now + TOKEN_TTL_SECONDS };
  const unsigned = `${toBase64Url(textEncoder.encode(JSON.stringify(header)))}.${toBase64Url(textEncoder.encode(JSON.stringify(body)))}`;
  const signature = await crypto.subtle.sign('HMAC', await hmacKey(secret), textEncoder.encode(unsigned));
  return `${unsigned}.${toBase64Url(new Uint8Array(signature))}`;
}

async function verifyToken(token, secret) {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const unsigned = `${parts[0]}.${parts[1]}`;
  const valid = await crypto.subtle.verify('HMAC', await hmacKey(secret), fromBase64Url(parts[2]), textEncoder.encode(unsigned));
  if (!valid) return null;
  let payload;
  try {
    payload = JSON.parse(new TextDecoder().decode(fromBase64Url(parts[1])));
  } catch {
    return null;
  }
  if (typeof payload.exp !== 'number' || payload.exp <= Math.floor(Date.now() / 1000)) return null;
  return payload;
}

/* -------------------------------------------------------------- responses */

function toPublicUser(row) {
  return { id: row.id, name: row.name, email: row.email, role: row.role };
}

function hasEventStarted(eventDate, now) {
  return Date.parse(eventDate) <= now.getTime();
}

function toEventResponse(row, now) {
  return {
    id: row.id,
    eventCode: row.event_code,
    name: row.name,
    venue: row.venue,
    category: row.category,
    eventDate: row.event_date,
    ticketPrice: fromCents(row.ticket_price_cents),
    seatsAvailable: row.seats_available,
    hasStarted: hasEventStarted(row.event_date, now),
  };
}

function toBookingResponse(booking, event, now) {
  return {
    id: booking.id,
    eventId: booking.event_id,
    tickets: booking.tickets,
    pricePerTicket: fromCents(booking.price_per_ticket_cents),
    totalPrice: fromCents(booking.total_price_cents),
    status: booking.status,
    bookedAt: booking.booked_at,
    cancelledAt: booking.cancelled_at,
    event: toEventResponse(event, now),
  };
}

/* ------------------------------------------------------------- validation */

function requireString(value, field, maxLength) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new HttpError(400, `${field} must be a non-empty string.`);
  }
  const trimmed = value.trim();
  if (maxLength && trimmed.length > maxLength) {
    throw new HttpError(400, `${field} must be shorter than or equal to ${maxLength} characters.`);
  }
  return trimmed;
}

function requireEmail(value) {
  const email = requireString(value, 'email', 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpError(400, 'email must be an email address.');
  }
  return email;
}

function requireInt(value, field, min, max) {
  const number = typeof value === 'string' ? Number(value) : value;
  if (!Number.isInteger(number)) {
    throw new HttpError(400, `${field} must be an integer number.`);
  }
  if (number < min || (max !== undefined && number > max)) {
    throw new HttpError(400, `${field} must not be less than ${min}${max !== undefined ? ` and not greater than ${max}` : ''}.`);
  }
  return number;
}

function requireMoney(value) {
  const number = typeof value === 'string' ? Number(value) : value;
  if (typeof number !== 'number' || !Number.isFinite(number) || number < 0 || number > 100000) {
    throw new HttpError(400, 'ticketPrice must be a number between 0 and 100000.');
  }
  if (Math.round(number * 100) !== Number((number * 100).toFixed(4)) && !Number.isInteger(Math.round(number * 100))) {
    throw new HttpError(400, 'ticketPrice must have at most 2 decimal places.');
  }
  return toCents(number);
}

function requireIsoDate(value, field) {
  const date = new Date(value);
  if (typeof value !== 'string' || Number.isNaN(date.getTime())) {
    throw new HttpError(400, `${field} must be a valid ISO 8601 date string.`);
  }
  return date.toISOString();
}

function requireCategory(value) {
  if (!CATEGORIES.includes(value)) {
    throw new HttpError(400, 'category must be one of the following values: concert, conference, sports, theatre');
  }
  return value;
}

/* --------------------------------------------------------------- seeding */

let seedChecked = false;

async function ensureSeeded(env, now) {
  if (seedChecked) return;
  const seeded = await env.DB.prepare('SELECT value FROM meta WHERE key = ?').bind('seed_v1').first();
  if (!seeded) {
    const existing = await env.DB.prepare('SELECT COUNT(*) AS total FROM events').first();
    if (!existing || existing.total === 0) {
      const statements = DEMO_EVENTS.map((demo) => {
        const start = new Date(now.getTime() + demo.daysFromNow * 24 * 60 * 60 * 1000);
        start.setUTCHours(19, 0, 0, 0);
        return env.DB.prepare(
          `INSERT INTO events (event_code, name, venue, category, event_date, ticket_price_cents, seats_available)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        ).bind(demo.eventCode, demo.name, demo.venue, demo.category, start.toISOString(), toCents(demo.ticketPrice), demo.seatsAvailable);
      });
      statements.push(env.DB.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)').bind('seed_v1', new Date().toISOString()));
      await env.DB.batch(statements);
    } else {
      await env.DB.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)').bind('seed_v1', new Date().toISOString()).run();
    }
  }

  if (env.ADMIN_EMAIL && env.ADMIN_PASSWORD) {
    const admin = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(String(env.ADMIN_EMAIL).toLowerCase()).first();
    if (!admin) {
      const passwordHash = await hashPassword(String(env.ADMIN_PASSWORD));
      await env.DB.prepare(
        "INSERT INTO users (name, email, password_hash, role, created_at) VALUES (?, ?, ?, 'admin', ?)",
      ).bind('Administrator', String(env.ADMIN_EMAIL).toLowerCase(), passwordHash, new Date().toISOString()).run();
    }
  }

  seedChecked = true;
}

/* ------------------------------------------------------------------ auth */

async function currentUser(request, env) {
  const header = request.headers.get('authorization') || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new HttpError(401, 'Please log in to continue.');
  }
  const payload = await verifyToken(token, env.JWT_SECRET);
  if (!payload) {
    throw new HttpError(401, 'Your session is invalid or has expired. Please log in again.');
  }
  const user = await env.DB.prepare('SELECT id, name, email, role FROM users WHERE id = ?').bind(Number(payload.sub)).first();
  if (!user) {
    throw new HttpError(401, 'This account no longer exists.');
  }
  return user;
}

function requireAdmin(user) {
  if (user.role !== 'admin') {
    throw new HttpError(403, 'Admin access is required for this action.');
  }
}

async function issueSession(user, env) {
  const accessToken = await signToken({ sub: String(user.id), role: user.role }, env.JWT_SECRET);
  return { accessToken, user: toPublicUser(user) };
}

/* ---------------------------------------------------------------- events */

const SELECT_EVENT = 'SELECT id, event_code, name, venue, category, event_date, ticket_price_cents, seats_available FROM events';

async function findEventById(env, id) {
  return env.DB.prepare(`${SELECT_EVENT} WHERE id = ?`).bind(id).first();
}

async function requireEvent(env, id) {
  const event = await findEventById(env, id);
  if (!event) throw new HttpError(404, 'Event not found.');
  return event;
}

async function assertEventCodeAvailable(env, eventCode, ignoreId) {
  const existing = await env.DB.prepare('SELECT id FROM events WHERE event_code = ?').bind(eventCode).first();
  if (existing && existing.id !== ignoreId) {
    throw new HttpError(409, `An event with event code "${eventCode}" already exists.`);
  }
}

function eventValuesFrom(dto, existing) {
  const eventCode = dto.eventCode !== undefined ? requireString(dto.eventCode, 'eventCode', 32) : existing?.event_code;
  if (!/^[A-Za-z0-9_-]+$/.test(String(eventCode))) {
    throw new HttpError(400, 'eventCode may only contain letters, numbers, dashes and underscores.');
  }
  return {
    eventCode,
    name: dto.name !== undefined ? requireString(dto.name, 'name', 120) : existing?.name,
    venue: dto.venue !== undefined ? requireString(dto.venue, 'venue', 120) : existing?.venue,
    category: dto.category !== undefined ? requireCategory(dto.category) : existing?.category,
    eventDate: dto.eventDate !== undefined ? requireIsoDate(dto.eventDate, 'eventDate') : existing?.event_date,
    ticketPriceCents: dto.ticketPrice !== undefined ? requireMoney(dto.ticketPrice) : existing?.ticket_price_cents,
    seatsAvailable: dto.seatsAvailable !== undefined ? requireInt(dto.seatsAvailable, 'seatsAvailable', 0, 1000000) : existing?.seats_available,
  };
}

async function searchEvents(env, params, now) {
  const clauses = ['event_date > ?'];
  const values = [now.toISOString()];

  const name = params.get('name');
  if (name) {
    clauses.push('instr(lower(name), lower(?)) > 0');
    values.push(name);
  }
  const venue = params.get('venue');
  if (venue) {
    clauses.push('instr(lower(venue), lower(?)) > 0');
    values.push(venue);
  }
  const category = params.get('category');
  if (category) {
    clauses.push('category = ?');
    values.push(requireCategory(category));
  }
  const from = params.get('from');
  if (from) {
    clauses.push('event_date >= ?');
    values.push(requireIsoDate(from, 'from'));
  }
  const to = params.get('to');
  if (to) {
    clauses.push('event_date <= ?');
    values.push(requireIsoDate(to, 'to'));
  }
  const minPrice = params.get('minPrice');
  const maxPrice = params.get('maxPrice');
  if (minPrice !== null && maxPrice !== null && Number(minPrice) > Number(maxPrice)) {
    throw new HttpError(400, 'minPrice cannot be greater than maxPrice.');
  }
  if (minPrice !== null && minPrice !== '') {
    clauses.push('ticket_price_cents >= ?');
    values.push(toCents(Number(minPrice)));
  }
  if (maxPrice !== null && maxPrice !== '') {
    clauses.push('ticket_price_cents <= ?');
    values.push(toCents(Number(maxPrice)));
  }

  const { results } = await env.DB.prepare(
    `${SELECT_EVENT} WHERE ${clauses.join(' AND ')} ORDER BY event_date ASC, id ASC`,
  ).bind(...values).all();
  return (results || []).map((row) => toEventResponse(row, now));
}

/* --------------------------------------------------------------- routing */

async function handleRequest(request, env, url) {
  const now = new Date();
  const method = request.method.toUpperCase();
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const segments = path.split('/').filter(Boolean); // ['api', ...]

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204 });
  }

  await ensureSeeded(env, now);

  // /api/auth/register | /api/auth/login
  if (segments[1] === 'auth' && segments.length === 3 && method === 'POST') {
    const body = await readJsonBody(request);
    if (segments[2] === 'register') {
      const name = requireString(body.name, 'name', 80);
      const email = requireEmail(body.email);
      if (typeof body.password !== 'string' || body.password.length < 8) {
        throw new HttpError(400, 'password must be at least 8 characters long.');
      }
      if (body.password.length > 72) {
        throw new HttpError(400, 'password must be shorter than or equal to 72 characters.');
      }
      const existing = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
      if (existing) throw new HttpError(409, 'This email is already registered.');
      const passwordHash = await hashPassword(body.password);
      const inserted = await env.DB.prepare(
        "INSERT INTO users (name, email, password_hash, role, created_at) VALUES (?, ?, ?, 'user', ?)",
      ).bind(name, email, passwordHash, now.toISOString()).run();
      const user = await env.DB.prepare('SELECT id, name, email, role FROM users WHERE id = ?')
        .bind(inserted.meta.last_row_id).first();
      return json(await issueSession(user, env), 201);
    }
    if (segments[2] === 'login') {
      const email = requireEmail(body.email);
      if (typeof body.password !== 'string' || body.password === '') {
        throw new HttpError(400, 'password should not be empty.');
      }
      const user = await env.DB.prepare('SELECT id, name, email, role, password_hash FROM users WHERE email = ?')
        .bind(email).first();
      const matches = user ? await verifyPassword(body.password, user.password_hash) : false;
      if (!user || !matches) throw new HttpError(401, 'Invalid email or password.');
      return json(await issueSession(user, env), 200);
    }
    throw new HttpError(404, 'Cannot POST ' + path);
  }

  // /api/bookings/me and /api/bookings/:id/cancel
  if (segments[1] === 'bookings') {
    const user = await currentUser(request, env);
    if (segments[2] === 'me' && segments.length === 3 && method === 'GET') {
      const { results } = await env.DB.prepare(
        `SELECT b.id, b.user_id, b.event_id, b.tickets, b.price_per_ticket_cents, b.total_price_cents,
                b.status, b.booked_at, b.cancelled_at,
                e.event_code, e.name AS event_name, e.venue AS event_venue, e.category AS event_category,
                e.event_date, e.ticket_price_cents AS event_ticket_price_cents,
                e.seats_available AS event_seats_available
         FROM bookings b JOIN events e ON e.id = b.event_id
         WHERE b.user_id = ? ORDER BY b.booked_at DESC, b.id DESC`,
      ).bind(user.id).all();
      return json((results || []).map((row) => toBookingResponse(row, {
        id: row.event_id,
        event_code: row.event_code,
        name: row.event_name,
        venue: row.event_venue,
        category: row.event_category,
        event_date: row.event_date,
        ticket_price_cents: row.event_ticket_price_cents,
        seats_available: row.event_seats_available,
      }, now)), 200);
    }
    if (segments[2] && segments[3] === 'cancel' && segments.length === 4 && method === 'POST') {
      const bookingId = requireInt(segments[2], 'id', 1);
      const booking = await env.DB.prepare(
        `SELECT id, user_id, event_id, tickets, price_per_ticket_cents, total_price_cents, status, booked_at, cancelled_at
         FROM bookings WHERE id = ?`,
      ).bind(bookingId).first();
      if (!booking) throw new HttpError(404, 'Booking not found.');
      if (booking.user_id !== user.id) {
        throw new HttpError(403, 'Only the user who made this booking can cancel it.');
      }
      if (booking.status === 'cancelled') throw new HttpError(409, 'This booking has already been cancelled.');
      const event = await requireEvent(env, booking.event_id);
      if (hasEventStarted(event.event_date, now)) {
        throw new HttpError(409, 'This event has already started, so this booking can no longer be cancelled.');
      }
      const cancelledAt = now.toISOString();
      const [update] = await env.DB.batch([
        env.DB.prepare("UPDATE bookings SET status = 'cancelled', cancelled_at = ? WHERE id = ? AND status = 'confirmed'").bind(cancelledAt, bookingId),
        env.DB.prepare('UPDATE events SET seats_available = seats_available + ? WHERE id = ?').bind(booking.tickets, event.id),
      ]);
      if (!update.meta.changes) throw new HttpError(409, 'This booking has already been cancelled.');
      return json(toBookingResponse(
        { ...booking, status: 'cancelled', cancelled_at: cancelledAt },
        { ...event, seats_available: event.seats_available + booking.tickets },
        now,
      ), 200);
    }
    throw new HttpError(404, `Cannot ${method} ${path}`);
  }

  if (segments[1] !== 'events') {
    throw new HttpError(404, `Cannot ${method} ${path}`);
  }

  // /api/events
  if (segments.length === 2) {
    if (method === 'GET') return json(await searchEvents(env, url.searchParams, now), 200);
    if (method === 'POST') {
      requireAdmin(await currentUser(request, env));
      const body = await readJsonBody(request);
      const values = eventValuesFrom(body, null);
      if (!values.eventCode || !values.name || !values.venue || !values.category || !values.eventDate) {
        throw new HttpError(400, 'eventCode, name, venue, category, eventDate, ticketPrice and seatsAvailable are required.');
      }
      await assertEventCodeAvailable(env, values.eventCode, undefined);
      const inserted = await env.DB.prepare(
        `INSERT INTO events (event_code, name, venue, category, event_date, ticket_price_cents, seats_available)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).bind(values.eventCode, values.name, values.venue, values.category, values.eventDate, values.ticketPriceCents, values.seatsAvailable ?? 0).run();
      const created = await requireEvent(env, inserted.meta.last_row_id);
      return json(toEventResponse(created, now), 201);
    }
    throw new HttpError(404, `Cannot ${method} ${path}`);
  }

  // /api/events/search
  if (segments[2] === 'search' && segments.length === 3 && method === 'GET') {
    return json(await searchEvents(env, url.searchParams, now), 200);
  }

  const eventId = requireInt(segments[2], 'id', 1);

  // /api/events/:id/book
  if (segments[3] === 'book' && segments.length === 4 && method === 'POST') {
    const user = await currentUser(request, env);
    const body = await readJsonBody(request);
    const tickets = requireInt(body.tickets, 'tickets', 1);
    const event = await requireEvent(env, eventId);
    if (hasEventStarted(event.event_date, now)) {
      throw new HttpError(409, 'This event has already started and can no longer be booked.');
    }
    if (event.seats_available === 0) throw new HttpError(409, 'This event is sold out.');
    if (tickets > event.seats_available) {
      throw new HttpError(409, `Only ${event.seats_available} seat(s) are left, so ${tickets} ticket(s) cannot be booked.`);
    }
    const totalPriceCents = event.ticket_price_cents * tickets;
    const [reservation, insertion] = await env.DB.batch([
      env.DB.prepare('UPDATE events SET seats_available = seats_available - ? WHERE id = ? AND seats_available >= ?').bind(tickets, eventId, tickets),
      env.DB.prepare(
        `INSERT INTO bookings (user_id, event_id, tickets, price_per_ticket_cents, total_price_cents, status, booked_at)
         VALUES (?, ?, ?, ?, ?, 'confirmed', ?)`,
      ).bind(user.id, eventId, tickets, event.ticket_price_cents, totalPriceCents, now.toISOString()),
    ]);
    if (!reservation.meta.changes) throw new HttpError(409, 'Seats changed while booking. Please try again.');
    const booking = await env.DB.prepare(
      `SELECT id, user_id, event_id, tickets, price_per_ticket_cents, total_price_cents, status, booked_at, cancelled_at
       FROM bookings WHERE id = ?`,
    ).bind(insertion.meta.last_row_id).first();
    return json(toBookingResponse(booking, { ...event, seats_available: event.seats_available - tickets }, now), 201);
  }

  // /api/events/:id/add-seats
  if (segments[3] === 'add-seats' && segments.length === 4 && method === 'POST') {
    requireAdmin(await currentUser(request, env));
    const body = await readJsonBody(request);
    const seats = requireInt(body.seats, 'seats', 1);
    await requireEvent(env, eventId);
    await env.DB.prepare('UPDATE events SET seats_available = seats_available + ? WHERE id = ?').bind(seats, eventId).run();
    return json(toEventResponse(await requireEvent(env, eventId), now), 200);
  }

  // /api/events/:id
  if (segments.length === 3) {
    if (method === 'GET') {
      return json(toEventResponse(await requireEvent(env, eventId), now), 200);
    }
    if (method === 'PUT') {
      requireAdmin(await currentUser(request, env));
      const existing = await requireEvent(env, eventId);
      const body = await readJsonBody(request);
      const values = eventValuesFrom(body, existing);
      if (body.eventCode !== undefined) await assertEventCodeAvailable(env, values.eventCode, eventId);
      await env.DB.prepare(
        `UPDATE events SET event_code = ?, name = ?, venue = ?, category = ?, event_date = ?, ticket_price_cents = ?
         WHERE id = ?`,
      ).bind(values.eventCode, values.name, values.venue, values.category, values.eventDate, values.ticketPriceCents, eventId).run();
      return json(toEventResponse(await requireEvent(env, eventId), now), 200);
    }
    if (method === 'DELETE') {
      requireAdmin(await currentUser(request, env));
      await requireEvent(env, eventId);
      await env.DB.prepare('DELETE FROM events WHERE id = ?').bind(eventId).run();
      return new Response(null, { status: 204 });
    }
  }

  throw new HttpError(404, `Cannot ${method} ${path}`);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api')) {
      return env.ASSETS.fetch(request);
    }
    try {
      return await handleRequest(request, env, url);
    } catch (error) {
      if (error instanceof HttpError) {
        return json({ statusCode: error.status, message: error.message }, error.status);
      }
      console.error('Unhandled error', error);
      return json({ statusCode: 500, message: 'Internal server error.' }, 500);
    }
  },
};
