import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchRecurringRules } from './recurring-rules';
import { fetchTransactions } from './transactions';

const page = (id: string, nextCursor: string | null) =>
  new Response(JSON.stringify({ data: [{ _id: id }], nextCursor }));

describe('movement lists', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sends only the filters that are set, plus the cursor', async () => {
    const fetchMock = vi.fn().mockResolvedValue(page('a', null));
    vi.stubGlobal('fetch', fetchMock);

    await fetchTransactions(
      { accountId: 'x', type: undefined, dateFrom: '2026-12-01' },
      'last',
      't',
    );

    expect(fetchMock.mock.calls[0][0]).toMatch(
      /\/transactions\?accountId=x&dateFrom=2026-12-01&cursor=last$/,
    );
  });

  it('reads every page of rules', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(page('a', 'a'))
      .mockResolvedValueOnce(page('b', null));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchRecurringRules('t')).resolves.toEqual([
      { _id: 'a' },
      { _id: 'b' },
    ]);
    expect(fetchMock.mock.calls[1][0]).toContain('cursor=a');
  });
});
