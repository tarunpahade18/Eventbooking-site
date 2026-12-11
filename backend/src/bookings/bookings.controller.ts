import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PublicUser } from '../users/user.model';
import { BookingResponse } from './booking.model';
import { BookingsService } from './bookings.service';
import { BookTicketsDto } from './dto/book-tickets.dto';

@Controller()
@UseGuards(JwtAuthGuard)
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Post('events/:id/book')
  book(
    @Param('id', ParseIntPipe) eventId: number,
    @Body() dto: BookTicketsDto,
    @CurrentUser() user: PublicUser,
  ): BookingResponse {
    return this.bookings.book(user.id, eventId, dto.tickets, new Date());
  }

  @Get('bookings/me')
  listMine(@CurrentUser() user: PublicUser): BookingResponse[] {
    return this.bookings.listForUser(user.id, new Date());
  }

  @Post('bookings/:id/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(
    @Param('id', ParseIntPipe) bookingId: number,
    @CurrentUser() user: PublicUser,
  ): BookingResponse {
    return this.bookings.cancel(user.id, bookingId, new Date());
  }
}
