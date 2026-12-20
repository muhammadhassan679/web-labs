import { IsBoolean, IsOptional, IsString, Length } from 'class-validator';
import { TrimString } from '../../common/validators/trimmed-string.decorators';

export class UpdateCategoryDto {
  @IsOptional()
  @TrimString()
  @IsString()
  @Length(3, 50, {
    message: 'name must be between 3 and 50 characters after trimming',
  })
  name?: string;

  @IsOptional()
  @TrimString()
  @IsString()
  @Length(10, 300, {
    message: 'description must be between 10 and 300 characters after trimming',
  })
  description?: string;

  @IsOptional()
  @IsBoolean({ message: 'active must be a real boolean' })
  active?: boolean;
}
