import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchDebts, unpayDebt } from './debts';

describe('debts client', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reads every page', async () => {
    const page = (id: string, nextCursor: string | null) =>
      new Response(JSON.stringify({ data: [{ _id: id }], nextCursor }));
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(page('a', 'a'))
      .mockResolvedValueOnce(page('b', null));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchDebts('t')).resolves.toEqual([
      { _id: 'a' },
      { _id: 'b' },
    ]);
    expect(fetchMock.mock.calls[1][0]).toContain('cursor=a');
  });

  it('unmarks one installment', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}'));
    vi.stubGlobal('fetch', fetchMock);

    await unpayDebt('d1', 3, 't');

    const [url, init] = fetchMock.mock.calls[0];
    expect([url, init.method, init.body]).toEqual([
      expect.stringMatching(/\/debts\/d1\/unpay$/),
      'POST',
      '{"installment":3}',
    ]);
  });
});
