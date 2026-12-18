import { NotFoundException } from '@nestjs/common';
import { ObjectIdPipe } from './object-id';

describe('ObjectIdPipe', () => {
  it('passes an object id and answers 404 to anything else', () => {
    const pipe = new ObjectIdPipe();

    expect(pipe.transform('0123456789abcdef01234567')).toBe(
      '0123456789abcdef01234567',
    );
    expect(pipe.transform('0123456789ABCDEF01234567')).toBe(
      '0123456789abcdef01234567',
    );
    expect(() => pipe.transform('nope')).toThrow(NotFoundException);
  });
});
