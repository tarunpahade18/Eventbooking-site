import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { trimValue } from '../../common/transforms';
import { EVENT_CATEGORIES, EventCategory } from '../event.model';

export class CreateEventDto {
  @Transform(trimValue)
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  @Matches(/^[A-Za-z0-9_-]+$/, {
    message: 'eventCode may only contain letters, numbers, dashes and underscores.',
  })
  eventCode!: string;

  @Transform(trimValue)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @Transform(trimValue)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  venue!: string;

  @IsIn(EVENT_CATEGORIES)
  category!: EventCategory;

  @IsISO8601()
  eventDate!: string;

  @IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  ticketPrice!: number;

  @IsInt()
  @Min(0)
  @Max(1000000)
  seatsAvailable!: number;
}
