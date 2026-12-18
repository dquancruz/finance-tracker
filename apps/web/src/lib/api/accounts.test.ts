import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createAccount,
  deleteAccount,
  fetchAccounts,
  updateAccount,
} from './accounts';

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

describe('account writes', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('uses the API contract and keeps the nulls that clear a field', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(() => Promise.resolve(new Response('{}')));
    vi.stubGlobal('fetch', fetchMock);

    await createAccount(
      { name: 'A', type: 'cash', currency: 'GTQ', openingBalanceMinor: 1 },
      't',
    );
    await updateAccount('a1', { creditLimitMinor: null }, 't');
    await deleteAccount('a1', 't');

    expect(
      fetchMock.mock.calls.map(([url, init]) => [url, init.method, init.body]),
    ).toEqual([
      [expect.stringMatching(/\/accounts$/), 'POST', expect.any(String)],
      [
        expect.stringMatching(/\/accounts\/a1$/),
        'PATCH',
        '{"creditLimitMinor":null}',
      ],
      [expect.stringMatching(/\/accounts\/a1$/), 'DELETE', undefined],
    ]);
  });
});
