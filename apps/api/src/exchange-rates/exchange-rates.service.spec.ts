import { ExchangeRatesService } from './exchange-rates.service';

const MINUTE = 60 * 1000;

function answer(rates: Record<string, number>, unix = 1781654400) {
  return {
    ok: true,
    json: () =>
      Promise.resolve({
        result: 'success',
        rates,
        time_last_update_unix: unix,
      }),
  };
}

describe('ExchangeRatesService', () => {
  const fetchMock = jest.fn();
  let service: ExchangeRatesService;

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-12-17T12:00:00Z') });
    fetchMock.mockReset();
    global.fetch = fetchMock;
    service = new ExchangeRatesService();
  });
  afterEach(() => jest.useRealTimers());

  it('gives the source rates with the date it published them', async () => {
    fetchMock.mockResolvedValue(answer({ GTQ: 7.75 }));

    const snapshot = await service.getSnapshot();

    expect(snapshot).toMatchObject({
      status: 'live',
      source: 'open.er-api.com',
      rates: { USD: 1, GTQ: 7.75 },
      asOf: new Date(1781654400 * 1000),
    });
  });

  it('asks the source once an hour', async () => {
    fetchMock.mockResolvedValue(answer({ GTQ: 7.75 }));

    await service.getSnapshot();
    jest.advanceTimersByTime(59 * MINUTE);
    await service.getSnapshot();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(2 * MINUTE);
    await service.getSnapshot();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('uses the fixed table, saying so, when the source never answered', async () => {
    fetchMock.mockRejectedValue(new Error('offline'));

    const snapshot = await service.getSnapshot();

    expect(snapshot.status).toBe('fallback');
    expect(snapshot.asOf).toBeNull();
    expect(snapshot.rates.GTQ).toBe(7.63);
  });

  it('keeps the last real rates, as stale, when the source fails later', async () => {
    fetchMock.mockResolvedValueOnce(answer({ GTQ: 7.75 }));
    await service.getSnapshot();
    jest.advanceTimersByTime(61 * MINUTE);
    fetchMock.mockRejectedValue(new Error('offline'));

    const snapshot = await service.getSnapshot();

    expect(snapshot).toMatchObject({
      status: 'stale',
      rates: { GTQ: 7.75 },
      asOf: new Date(1781654400 * 1000),
    });
  });

  it('tries again after five minutes of failing, not an hour', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    await service.getSnapshot();
    jest.advanceTimersByTime(4 * MINUTE);
    await service.getSnapshot();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(2 * MINUTE);
    fetchMock.mockResolvedValue(answer({ GTQ: 7.8 }));
    const snapshot = await service.getSnapshot();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(snapshot).toMatchObject({ status: 'live', rates: { GTQ: 7.8 } });
  });

  it('treats an unsuccessful answer as a failure', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ result: 'error' }),
    });

    await expect(service.getSnapshot()).resolves.toMatchObject({
      status: 'fallback',
    });
  });
});
