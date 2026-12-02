import { buildAmortizationSchedule } from './amortization';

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
    expect(build(10000, 3, 0, 'none').map((r) => r.totalDue)).toEqual([3333, 3333, 3334]);
  });

  it('never makes the last installment smaller than the rest (200.00 / 3)', () => {
    expect(build(20000, 3, 0, 'none').map((r) => r.totalDue)).toEqual([6666, 6666, 6668]);
  });

  it('splits principal and interest separately with simple interest', () => {
    // 1000.00 at 10% for 3 months = 25.00 of interest
    const rows = build(100000, 3, 0.1, 'simple');
    expect(rows.map((r) => r.principal)).toEqual([33333, 33333, 33334]);
    expect(rows.map((r) => r.interest)).toEqual([833, 833, 834]);
    expect(rows.map((r) => r.totalDue)).toEqual([34166, 34166, 34168]);
  });

  it.each(['none', 'simple', 'compound'] as const)(
    'returns integers that add up to the principal (%s)',
    (type) => {
      const rows = build(999999, 7, 0.19, type);
      expect(sum(rows.map((r) => r.principal))).toBe(999999);
      for (const r of rows) {
        expect(Number.isInteger(r.principal)).toBe(true);
        expect(Number.isInteger(r.interest)).toBe(true);
        expect(r.totalDue).toBe(r.principal + r.interest);
      }
    },
  );

  it('keeps compound payments level and settles the balance on the last row', () => {
    const rows = build(1000000, 12, 0.12, 'compound');
    expect(new Set(rows.slice(0, -1).map((r) => r.totalDue))).toEqual(new Set([88849]));
    expect(Math.abs(rows[11]!.totalDue - 88849)).toBeLessThanOrEqual(12);
  });

  it.each(['none', 'simple', 'compound'] as const)(
    'has no negative principal when it is smaller than the term (%s)',
    (type) => {
      const rows = build(5, 12, 0.5, type);
      expect(sum(rows.map((r) => r.principal))).toBe(5);
      expect(rows.every((r) => r.principal >= 0)).toBe(true);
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
    const totalPrincipal = schedule.reduce((sum, row) => sum + row.principal, 0);
    expect(totalPrincipal).toBeCloseTo(1200, 1);
  });

  it('has zero interest on every row', () => {
    for (const row of schedule) {
      expect(row.interest).toBe(0);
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
    const totalPrincipal = schedule.reduce((sum, row) => sum + row.principal, 0);
    expect(totalPrincipal).toBeCloseTo(1200, 1);
  });

  it('has positive interest on every row', () => {
    for (const row of schedule) {
      expect(row.interest).toBeGreaterThan(0);
    }
  });
});

describe('buildAmortizationSchedule — compound interest', () => {
  const schedule = buildAmortizationSchedule(1200, 12, 0.12, 'compound', START_DATE);

  it('produces a schedule with length equal to numInstallments', () => {
    expect(schedule).toHaveLength(12);
  });

  it('sums principal across all rows to the original amount', () => {
    const totalPrincipal = schedule.reduce((sum, row) => sum + row.principal, 0);
    expect(totalPrincipal).toBeCloseTo(1200, 1);
  });

  it('has positive interest on every row', () => {
    for (const row of schedule) {
      expect(row.interest).toBeGreaterThan(0);
    }
  });

  it('has decreasing interest amounts (French amortization property)', () => {
    for (let i = 1; i < schedule.length; i++) {
      const current = schedule[i];
      const previous = schedule[i - 1];
      if (current && previous) {
        expect(current.interest).toBeLessThanOrEqual(previous.interest + 0.01);
      }
    }
  });
});

describe('buildAmortizationSchedule — interest rounds to the nearest unit', () => {
  it('compound', () => {
    // 1% of 100.50 is 100.5 centavos
    const rows = buildAmortizationSchedule(10050, 2, 0.12, 'compound', START_DATE);
    expect(rows[0]!.interest).toBe(101);
  });

  it('simple', () => {
    // 1666.67 centavos of total interest
    const rows = buildAmortizationSchedule(100000, 2, 0.1, 'simple', START_DATE);
    expect(rows.map((r) => r.interest)).toEqual([833, 834]);
  });
});
