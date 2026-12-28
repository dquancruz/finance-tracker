import type { IDebt, IDebtInstallment } from '@finance-tracker/shared';
import { describe, expect, it } from 'vitest';
import {
  debtProgress,
  installmentStatus,
  interestLabel,
  isDue,
  scheduleDifference,
} from './debt-view';
import { formatCurrency } from './format';

const row = (fields: Partial<IDebtInstallment>) =>
  ({
    n: 1,
    dueDate: new Date('2026-12-15'),
    principalMinor: 1000,
    totalDueMinor: 1100,
    ...fields,
  }) as IDebtInstallment;

describe('debtProgress', () => {
  it('counts paid ones and the principal still owed', () => {
    const debt = {
      schedule: [
        row({ paidAt: new Date(), paidExternally: true }),
        row({ n: 2 }),
        row({ n: 3 }),
      ],
    } as IDebt;

    expect(debtProgress(debt)).toMatchObject({
      paid: 1,
      total: 3,
      next: { n: 2 },
      outstandingMinor: 2000,
    });
  });
});

describe('installmentStatus', () => {
  it('tells the four states apart', () => {
    expect(installmentStatus(row({}), '2026-12-15')).toBe('Pending');
    expect(installmentStatus(row({}), '2026-12-16')).toBe('Overdue');
    expect(installmentStatus(row({ paidAt: new Date() }), '2027-01-01')).toBe(
      'Paid',
    );
    expect(
      installmentStatus(
        row({ paidAt: new Date(), paidExternally: true }),
        '2027-01-01',
      ),
    ).toBe('Paid outside the app');
  });
});

describe('isDue', () => {
  it('is true from the due date on', () => {
    expect(isDue(row({}), '2026-12-14')).toBe(false);
    expect(isDue(row({}), '2026-12-15')).toBe(true);
    expect(isDue(row({}), '2026-12-16')).toBe(true);
  });
});

describe('scheduleDifference', () => {
  it('shows what was paid over or under the table', () => {
    expect(scheduleDifference(row({ paidMinor: 4600 }), 'GTQ')).toBe(
      `+${formatCurrency(3500, 'GTQ')} vs. schedule`,
    );
    expect(scheduleDifference(row({ paidMinor: 1000 }), 'GTQ')).toBe(
      `-${formatCurrency(100, 'GTQ')} vs. schedule`,
    );
    expect(scheduleDifference(row({ paidMinor: 1100 }), 'GTQ')).toBeNull();
    expect(scheduleDifference(row({}), 'GTQ')).toBeNull();
  });
});

describe('interestLabel', () => {
  it('shows the stored fraction as a yearly percentage', () => {
    expect(interestLabel({ interestType: 'compound', interestRate: 0.18 })).toBe(
      '18% a year',
    );
    expect(interestLabel({ interestType: 'simple', interestRate: 0.0725 })).toBe(
      '7.25% a year',
    );
  });

  it('says so when there is no interest', () => {
    expect(interestLabel({ interestType: 'none', interestRate: 0.18 })).toBe('no interest');
    expect(interestLabel({ interestType: 'simple' })).toBe('no interest');
  });
});
