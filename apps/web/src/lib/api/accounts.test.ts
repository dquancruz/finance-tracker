import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchAccounts } from './accounts';

describe('fetchAccounts', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('follows the cursor to the last page', async () => {
    const page = (id: string, nextCursor: string | null) =>
      new Response(JSON.stringify({ data: [{ _id: id }], nextCursor }));
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(page('a', 'a'))
      .mockResolvedValueOnce(page('b', null));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchAccounts(true, 't')).resolves.toEqual([
      { _id: 'a' },
      { _id: 'b' },
    ]);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      expect.stringContaining('/accounts?limit=100&includeArchived=true'),
      expect.stringContaining('includeArchived=true&cursor=a'),
    ]);
  });
});
