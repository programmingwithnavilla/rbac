import { BadRequestException } from '@nestjs/common';

/** Shared boundary validation, without adding dependencies to the starter project. */
export function requiredText(
  value: unknown,
  field: string,
  maxLength = 200,
): string {
  if (typeof value !== 'string' || !value.trim() || value.length > maxLength) {
    throw new BadRequestException(
      `${field} must be a non-empty string (max ${maxLength} characters)`,
    );
  }
  return value.trim();
}

export function boundedInteger(
  value: unknown,
  field: string,
  min: number,
  max: number,
): number {
  if (
    typeof value !== 'number' ||
    !Number.isSafeInteger(value) ||
    value < min ||
    value > max
  ) {
    throw new BadRequestException(
      `${field} must be an integer between ${min} and ${max}`,
    );
  }
  return value;
}
