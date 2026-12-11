import { Module } from '@nestjs/common';
import { EventsModule } from '../events/events.module';
import { BookingsController } from './bookings.controller';
import { BookingRepository } from './booking.repository';
import { BookingsService } from './bookings.service';

@Module({
  imports: [EventsModule],
  controllers: [BookingsController],
  providers: [BookingsService, BookingRepository],
})
export class BookingsModule {}
