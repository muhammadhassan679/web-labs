import { IsString, Length } from 'class-validator';
import { TrimString } from '../../common/validators/trimmed-string.decorators';

export class ReopenRequestDto {
  @TrimString()
  @IsString()
  @Length(10, 500, {
    message: 'reason must be between 10 and 500 characters after trimming',
  })
  reason!: string;
}
