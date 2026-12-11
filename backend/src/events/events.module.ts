import { Module } from '@nestjs/common';
import { EventsController } from './events.controller';
import { EventRepository } from './event.repository';
import { EventsService } from './events.service';

@Module({
  controllers: [EventsController],
  providers: [EventsService, EventRepository],
  exports: [EventRepository],
})
export class EventsModule {}
