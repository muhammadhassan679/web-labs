import { IsString, Length } from 'class-validator';
import { TrimString } from '../../common/validators/trimmed-string.decorators';

export class ResolveRequestDto {
  @TrimString()
  @IsString()
  @Length(20, 1000, {
    message:
      'resolutionNote must be between 20 and 1000 characters after trimming',
  })
  resolutionNote!: string;
}
