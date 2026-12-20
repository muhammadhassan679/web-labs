import { IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator';
import { TrimString } from '../../common/validators/trimmed-string.decorators';

export class CreateFeedbackDto {
  @IsInt({ message: 'rating must be an integer between 1 and 5' })
  @Min(1, { message: 'rating must be between 1 and 5' })
  @Max(5, { message: 'rating must be between 1 and 5' })
  rating!: number;

  @IsOptional()
  @TrimString()
  @IsString()
  @Length(1, 500, {
    message: 'comment must be between 1 and 500 characters after trimming',
  })
  comment?: string;
}
