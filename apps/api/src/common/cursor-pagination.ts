import type { ICursorPage } from '@finance-tracker/shared';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { IsObjectIdField } from './object-id-field';

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export class CursorQueryDto {
  /** `nextCursor` of the previous page. */
  @IsOptional()
  @IsObjectIdField()
  cursor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  limit?: number;
}

/**
 * Builds a page out of up to `limit + 1` documents: the extra one only tells
 * whether another page exists.
 */
export function toCursorPage<T extends { _id: unknown }>(
  docs: T[],
  limit: number,
): ICursorPage<T> {
  const data = docs.slice(0, limit);
  return {
    data,
    nextCursor: docs.length > limit ? String(data[data.length - 1]._id) : null,
  };
}
