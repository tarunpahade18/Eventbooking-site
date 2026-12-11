import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { EventResponse } from './event.model';
import { EventsService } from './events.service';
import { AddSeatsDto } from './dto/add-seats.dto';
import { CreateEventDto } from './dto/create-event.dto';
import { SearchEventsDto } from './dto/search-events.dto';
import { UpdateEventDto } from './dto/update-event.dto';

/** Browsing is public; every mutation requires an authenticated admin. */
@Controller('events')
export class EventsController {
  constructor(private readonly events: EventsService) {}

  @Get()
  listUpcoming(): EventResponse[] {
    return this.events.listUpcoming(new Date());
  }

  @Get('search')
  search(@Query() query: SearchEventsDto): EventResponse[] {
    return this.events.search(query, new Date());
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  create(@Body() dto: CreateEventDto): EventResponse {
    return this.events.create(dto, new Date());
  }

  @Put(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateEventDto): EventResponse {
    return this.events.update(id, dto, new Date());
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  remove(@Param('id', ParseIntPipe) id: number): void {
    this.events.remove(id);
  }

  @Post(':id/add-seats')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  addSeats(@Param('id', ParseIntPipe) id: number, @Body() dto: AddSeatsDto): EventResponse {
    return this.events.addSeats(id, dto, new Date());
  }
}
