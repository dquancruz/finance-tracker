import {
  addMonths,
  calendarDayEnd,
  calendarToday,
  computeNextDueDate,
  daysUntilDue,
  isDueSoon,
  occurrenceOnOrAfter,
} from './recurrence';

// Calendar dates are UTC midnight, as the API stores "YYYY-MM-DD"
const day = (date: string) => new Date(date);
const iso = (date: Date) => date.toISOString().slice(0, 10);

it('runs behind UTC, where reading a calendar date locally gives the day before', () => {
  expect(day('2026-12-01').getDate()).toBe(30);
});

describe('addMonths', () => {
  it.each([
    ['2026-01-15', 1, '2026-02-15'],
    ['2026-12-01', 1, '2027-01-01'],
    ['2026-03-01', 1, '2026-04-01'],
    ['2026-01-31', 1, '2026-02-28'],
    ['2026-01-31', 3, '2026-04-30'],
    ['2028-02-29', 12, '2029-02-28'],
  ])('%s plus %i month(s) is %s', (from, months, expected) => {
    expect(addMonths(day(from), months).toISOString()).toBe(
      `${expected}T00:00:00.000Z`,
    );
  });
});

describe('computeNextDueDate', () => {
  it.each([
    ['daily', '2026-11-30', '2026-12-01'],
    ['weekly', '2026-12-01', '2026-12-08'],
    ['monthly', '2026-12-01', '2027-01-01'],
    ['yearly', '2026-12-01', '2027-12-01'],
  ] as const)('%s from %s is %s', (frequency, from, expected) => {
    expect(iso(computeNextDueDate(day(from), frequency))).toBe(expected);
  });
});

describe('relative to today', () => {
  // 20:00 on Nov 30 in Guatemala, already Dec 1 in UTC
  const evening = new Date('2026-12-01T02:00:00Z');

  beforeEach(() => jest.useFakeTimers().setSystemTime(evening));
  afterEach(() => jest.useRealTimers());

  it('takes today from the clock of the machine', () => {
    expect(calendarToday().toISOString()).toBe('2026-11-30T00:00:00.000Z');
  });

  it('ends a day at its last instant', () => {
    expect(calendarDayEnd().toISOString()).toBe('2026-11-30T23:59:59.999Z');
    expect(calendarDayEnd(3).toISOString()).toBe('2026-12-03T23:59:59.999Z');
  });

  it.each([
    ['2026-11-29', -1],
    ['2026-11-30', 0],
    ['2026-12-01', 1],
    ['2026-12-05', 5],
  ])('%s is %i day(s) away', (due, days) => {
    expect(daysUntilDue(day(due))).toBe(days);
  });

  it('counts today as due soon, but not yesterday', () => {
    expect(isDueSoon(day('2026-11-30'))).toBe(true);
    expect(isDueSoon(day('2026-12-03'))).toBe(true);
    expect(isDueSoon(day('2026-12-04'))).toBe(false);
    expect(isDueSoon(day('2026-11-29'))).toBe(false);
  });
});

describe('occurrenceOnOrAfter', () => {
  const day = (text: string) => new Date(text);
  const next = (start: string, frequency: 'daily' | 'weekly' | 'monthly' | 'yearly', from: string) =>
    occurrenceOnOrAfter(day(start), frequency, day(from)).toISOString().slice(0, 10);

  it.each([
    ['the start itself', '2026-01-31', 'monthly', '2026-01-31', '2026-01-31'],
    ['the start when asked from before it', '2026-05-10', 'daily', '2026-01-01', '2026-05-10'],
    ['a clamped month end', '2026-01-31', 'monthly', '2026-02-01', '2026-02-28'],
    ['the 31st again after February', '2026-01-31', 'monthly', '2026-03-01', '2026-03-31'],
    ['a leap day in a common year', '2024-02-29', 'yearly', '2025-01-01', '2025-02-28'],
    ['the leap day again', '2024-02-29', 'yearly', '2027-03-01', '2028-02-29'],
    ['a week later', '2026-01-01', 'weekly', '2026-01-02', '2026-01-08'],
    ['a day years later', '2020-01-01', 'daily', '2026-06-15', '2026-06-15'],
  ] as const)('gives %s', (_, start, frequency, from, expected) => {
    expect(next(start, frequency, from)).toBe(expected);
  });
});
