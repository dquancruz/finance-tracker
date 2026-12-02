import { buildAmortizationSchedule, rescheduleRemaining } from './amortization';

const START_DATE = new Date(2024, 0, 1); // Jan 1, 2024 (local time)

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

describe('buildAmortizationSchedule — rounding in minor units', () => {
  const build = (
    principal: number,
    n: number,
    rate: number,
    type: 'none' | 'simple' | 'compound',
  ) => buildAmortizationSchedule(principal, n, rate, type, START_DATE);

  it('puts the remainder on the last installment (GTQ 100.00 / 3)', () => {
    expect(build(10000, 3, 0, 'none').map((r) => r.totalDueMinor)).toEqual([3333, 3333, 3334]);
  });

  it('never makes the last installment smaller than the rest (200.00 / 3)', () => {
    expect(build(20000, 3, 0, 'none').map((r) => r.totalDueMinor)).toEqual([6666, 6666, 6668]);
  });

  it('splits principal and interest separately with simple interest', () => {
    // 1000.00 at 10% for 3 months = 25.00 of interest
    const rows = build(100000, 3, 0.1, 'simple');
    expect(rows.map((r) => r.principalMinor)).toEqual([33333, 33333, 33334]);
    expect(rows.map((r) => r.interestMinor)).toEqual([833, 833, 834]);
    expect(rows.map((r) => r.totalDueMinor)).toEqual([34166, 34166, 34168]);
  });

  it.each(['none', 'simple', 'compound'] as const)(
    'returns integers that add up to the principal (%s)',
    (type) => {
      const rows = build(999999, 7, 0.19, type);
      expect(sum(rows.map((r) => r.principalMinor))).toBe(999999);
      for (const r of rows) {
        expect(Number.isInteger(r.principalMinor)).toBe(true);
        expect(Number.isInteger(r.interestMinor)).toBe(true);
        expect(r.totalDueMinor).toBe(r.principalMinor + r.interestMinor);
      }
    },
  );

  it('keeps compound payments level and settles the balance on the last row', () => {
    const rows = build(1000000, 12, 0.12, 'compound');
    expect(new Set(rows.slice(0, -1).map((r) => r.totalDueMinor))).toEqual(new Set([88849]));
    expect(Math.abs(rows[11]!.totalDueMinor - 88849)).toBeLessThanOrEqual(12);
  });

  it.each(['none', 'simple', 'compound'] as const)(
    'has no negative principal when it is smaller than the term (%s)',
    (type) => {
      const rows = build(5, 12, 0.5, type);
      expect(sum(rows.map((r) => r.principalMinor))).toBe(5);
      expect(rows.every((r) => r.principalMinor >= 0)).toBe(true);
    },
  );

  it('rejects a principal that is not in minor units', () => {
    expect(() => build(10.5, 3, 0, 'none')).toThrow(RangeError);
  });
});

describe('buildAmortizationSchedule — no interest', () => {
  const schedule = buildAmortizationSchedule(1200, 12, 0, 'none', START_DATE);

  it('produces a schedule with length equal to numInstallments', () => {
    expect(schedule).toHaveLength(12);
  });

  it('sums principal across all rows to the original amount', () => {
    const totalPrincipal = schedule.reduce((sum, row) => sum + row.principalMinor, 0);
    expect(totalPrincipal).toBeCloseTo(1200, 1);
  });

  it('has zero interest on every row', () => {
    for (const row of schedule) {
      expect(row.interestMinor).toBe(0);
    }
  });

  it('assigns sequential installment numbers starting at 1', () => {
    schedule.forEach((row, i) => {
      expect(row.installmentNumber).toBe(i + 1);
    });
  });
});

describe('buildAmortizationSchedule — simple interest', () => {
  const schedule = buildAmortizationSchedule(1200, 12, 0.12, 'simple', START_DATE);

  it('produces a schedule with length equal to numInstallments', () => {
    expect(schedule).toHaveLength(12);
  });

  it('sums principal across all rows to the original amount', () => {
    const totalPrincipal = schedule.reduce((sum, row) => sum + row.principalMinor, 0);
    expect(totalPrincipal).toBeCloseTo(1200, 1);
  });

  it('has positive interest on every row', () => {
    for (const row of schedule) {
      expect(row.interestMinor).toBeGreaterThan(0);
    }
  });
});

describe('buildAmortizationSchedule — compound interest', () => {
  const schedule = buildAmortizationSchedule(1200, 12, 0.12, 'compound', START_DATE);

  it('produces a schedule with length equal to numInstallments', () => {
    expect(schedule).toHaveLength(12);
  });

  it('sums principal across all rows to the original amount', () => {
    const totalPrincipal = schedule.reduce((sum, row) => sum + row.principalMinor, 0);
    expect(totalPrincipal).toBeCloseTo(1200, 1);
  });

  it('has positive interest on every row', () => {
    for (const row of schedule) {
      expect(row.interestMinor).toBeGreaterThan(0);
    }
  });

  it('has decreasing interest amounts (French amortization property)', () => {
    for (let i = 1; i < schedule.length; i++) {
      const current = schedule[i];
      const previous = schedule[i - 1];
      if (current && previous) {
        expect(current.interestMinor).toBeLessThanOrEqual(previous.interestMinor + 0.01);
      }
    }
  });
});

describe('buildAmortizationSchedule — interest rounds to the nearest unit', () => {
  it('compound', () => {
    // 1% of 100.50 is 100.5 centavos
    const rows = buildAmortizationSchedule(10050, 2, 0.12, 'compound', START_DATE);
    expect(rows[0]!.interestMinor).toBe(101);
  });

  it('simple', () => {
    // 1666.67 centavos of total interest
    const rows = buildAmortizationSchedule(100000, 2, 0.1, 'simple', START_DATE);
    expect(rows.map((r) => r.interestMinor)).toEqual([833, 834]);
  });
});

describe('rescheduleRemaining', () => {
  const plan = buildAmortizationSchedule(120000, 12, 0, 'none', START_DATE);
  const paidAt = new Date(2024, 3, 1);
  const withPaid = (...numbers: number[]) =>
    plan.map((r) => (numbers.includes(r.installmentNumber) ? { ...r, paidAt } : { ...r }));

  it('leaves paid rows alone and charges interest on the outstanding balance', () => {
    const rows = withPaid(1, 2, 3, 4, 5, 6);
    const next = rescheduleRemaining(rows, 120000, 0.12, 'simple');

    for (let i = 0; i < 6; i++) expect(next[i]).toBe(rows[i]);
    // 600.00 outstanding at 1 % a month for 6 months = 36.00
    expect(next.slice(6).map((r) => r.principalMinor)).toEqual(Array(6).fill(10000));
    expect(next.slice(6).map((r) => r.interestMinor)).toEqual(Array(6).fill(600));
    expect(next.slice(6).map((r) => r.dueDate)).toEqual(rows.slice(6).map((r) => r.dueDate));
  });

  it('computes compound payments from the next unpaid row', () => {
    const next = rescheduleRemaining(withPaid(1, 2, 3, 4, 5, 6), 120000, 0.12, 'compound');

    expect(next[6]!.interestMinor).toBe(600);
    expect(sum(next.map((r) => r.principalMinor))).toBe(120000);
  });

  it('skips a paid row that sits between unpaid ones', () => {
    const rows = withPaid(1, 3);
    const next = rescheduleRemaining(rows, 120000, 0.12, 'simple');

    expect(next[2]).toBe(rows[2]);
    expect(next[1]!.installmentNumber).toBe(2);
    expect(sum(next.map((r) => r.principalMinor))).toBe(120000);
  });

  it('keeps a fully paid plan as it is', () => {
    const rows = withPaid(...plan.map((r) => r.installmentNumber));
    expect(rescheduleRemaining(rows, 120000, 0.5, 'compound')).toEqual(rows);
  });

  it('never produces negative amounts when the paid rows exceed the total', () => {
    const next = rescheduleRemaining(withPaid(1, 2), 5000, 0.12, 'simple');
    expect(next.slice(2).every((r) => r.totalDueMinor === 0)).toBe(true);
  });
});
