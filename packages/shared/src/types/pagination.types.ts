/** One page of a collection; `nextCursor` is `null` on the last one. */
export interface ICursorPage<T> {
  data: T[];
  nextCursor: string | null;
}
