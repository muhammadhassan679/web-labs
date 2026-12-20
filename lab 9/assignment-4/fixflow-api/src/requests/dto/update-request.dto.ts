import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Min,
} from 'class-validator';
import { Priority } from '../../common/enums/priority.enum';
import { TrimString } from '../../common/validators/trimmed-string.decorators';

export class UpdateRequestDto {
  @IsOptional()
  @TrimString()
  @IsString()
  @Length(5, 100, {
    message: 'title must be between 5 and 100 characters after trimming',
  })
  title?: string;

  @IsOptional()
  @TrimString()
  @IsString()
  @Length(20, 1000, {
    message: 'description must be between 20 and 1000 characters after trimming',
  })
  description?: string;

  @IsOptional()
  @IsInt({ message: 'categoryId must be a positive integer' })
  @Min(1, { message: 'categoryId must be a positive integer' })
  categoryId?: number;

  @IsOptional()
  @TrimString()
  @IsString()
  @Length(2, 80, {
    message: 'building must be between 2 and 80 characters after trimming',
  })
  building?: string;

  @IsOptional()
  @TrimString()
  @IsString()
  @Length(1, 30, {
    message: 'room must be between 1 and 30 characters after trimming',
  })
  room?: string;

  @IsOptional()
  @IsEnum(Priority, {
    message: `priority must be one of: ${Object.values(Priority).join(', ')}`,
  })
  priority?: Priority;
}
