import { Module } from '@nestjs/common';
import { EventsModule } from '../events/events.module';
import { SeedService } from './seed.service';

@Module({
  imports: [EventsModule],
  providers: [SeedService],
})
export class SeedModule {}
