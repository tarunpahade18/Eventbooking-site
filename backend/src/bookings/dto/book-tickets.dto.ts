import { IsInt, Min } from 'class-validator';

export class BookTicketsDto {
  @IsInt({ message: 'tickets must be a whole number.' })
  @Min(1, { message: 'tickets must be at least 1.' })
  tickets!: number;
}
