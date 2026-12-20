import { Transform } from 'class-transformer';

/**
 * Trims leading and trailing whitespace on string inputs.
 * Use ONLY on human-readable text fields; never use on passwords.
 */
export function TrimString(): PropertyDecorator {
  return Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  );
}
