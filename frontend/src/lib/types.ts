export const EVENT_CATEGORIES = ['concert', 'conference', 'sports', 'theatre'] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];

export type UserRole = 'user' | 'admin';
export type BookingStatus = 'confirmed' | 'cancelled';
export type View = 'events' | 'bookings' | 'admin' | 'account';

export interface PublicUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
}

export interface AuthResponse {
  accessToken: string;
  user: PublicUser;
}

export interface EventItem {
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

export interface BookingItem {
  id: number;
  eventId: number;
  tickets: number;
  pricePerTicket: number;
  totalPrice: number;
  status: BookingStatus;
  bookedAt: string;
  cancelledAt: string | null;
  event: EventItem;
}
