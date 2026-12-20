import {
  ArgumentMetadata,
  BadRequestException,
  Injectable,
  PipeTransform,
} from '@nestjs/common';

/**
 * Validates that a route parameter (like :id) is a positive integer (>= 1).
 * Rejects malformed strings, decimals, zero, and negative numbers with 400.
 */
@Injectable()
export class PositiveIntPipe implements PipeTransform<string, number> {
  transform(value: string, metadata: ArgumentMetadata): number {
    if (!/^\d+$/.test(value)) {
      throw new BadRequestException(
        `Parameter "${metadata.data ?? 'id'}" must be a positive integer`,
      );
    }

    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < 1) {
      throw new BadRequestException(
        `Parameter "${metadata.data ?? 'id'}" must be a positive integer`,
      );
    }

    return parsed;
  }
}
