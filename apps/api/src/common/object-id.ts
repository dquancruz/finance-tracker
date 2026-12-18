import { NotFoundException, PipeTransform } from '@nestjs/common';
import { isObjectIdOrHexString } from 'mongoose';

/** A malformed id names nothing: 404 instead of a CastError turned into 500. */
export class ObjectIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!isObjectIdOrHexString(value)) {
      throw new NotFoundException('Resource not found');
    }
    // references are matched as strings, always in lower case
    return value.toLowerCase();
  }
}
