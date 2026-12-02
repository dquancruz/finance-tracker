import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsMongoId } from 'class-validator';

/**
 * An id referencing another document. Lower-cased, because references are
 * stored and matched as strings while `_id` lookups ignore the case.
 */
export const IsObjectIdField = () =>
  applyDecorators(
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' ? value.toLowerCase() : value,
    ),
    IsMongoId(),
  );
