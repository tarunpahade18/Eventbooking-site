import { PartialType } from '@nestjs/mapped-types';
import { CreateEventDto } from './create-event.dto';

/** Seat counts are changed through the add-seats endpoint, so they are not updatable here. */
export class UpdateEventDto extends PartialType(CreateEventDto) {}
