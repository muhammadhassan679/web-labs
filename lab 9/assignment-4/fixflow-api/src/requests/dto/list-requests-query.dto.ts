import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { Priority } from '../../common/enums/priority.enum';
import { RequestStatus } from '../../common/enums/request-status.enum';
import { TrimString } from '../../common/validators/trimmed-string.decorators';

export class ListRequestsQueryDto {
  @IsOptional()
  @TrimString()
  @IsString()
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'categoryId must be a positive integer' })
  @Min(1, { message: 'categoryId must be a positive integer' })
  categoryId?: number;

  @IsOptional()
  @IsEnum(RequestStatus, {
    message: `status must be one of: ${Object.values(RequestStatus).join(', ')}`,
  })
  status?: RequestStatus;

  @IsOptional()
  @IsEnum(Priority, {
    message: `priority must be one of: ${Object.values(Priority).join(', ')}`,
  })
  priority?: Priority;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'page must be an integer' })
  @Min(1, { message: 'page must be at least 1' })
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit must be an integer' })
  @Min(1, { message: 'limit must be between 1 and 50' })
  @Max(50, { message: 'limit must be between 1 and 50' })
  limit?: number;
}
