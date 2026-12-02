import { compoundAmortization, simpleInterestTotal } from './interest';
import { assertMinor, roundMinor, splitIntoInstallments } from './money';
import { addMonths } from './recurrence';

export interface ScheduleRow {
  installmentNumber: number;
  dueDate: Date;
  principal: number;
  interest: number;
  totalDue: number;
}

/**
 * `principal` and every amount in the returned rows are integers in minor
 * units. Principal adds up exactly; what cannot be divided goes to the last row.
 */
export function buildAmortizationSchedule(
  principal: number,
  numInstallments: number,
  annualRate: number,
  interestType: 'none' | 'simple' | 'compound',
  startDate: Date,
): ScheduleRow[] {
  assertMinor(principal);
  const principals = splitIntoInstallments(principal, numInstallments);
  const row = (index: number, principalPart: number, interest: number): ScheduleRow => ({
    installmentNumber: index + 1,
    dueDate: addMonths(startDate, index + 1),
    principal: principalPart,
    interest,
    totalDue: principalPart + interest,
  });

  if (interestType === 'none' || annualRate === 0) {
    return principals.map((p, i) => row(i, p, 0));
  }

  if (interestType === 'simple') {
    const totalInterest = roundMinor(
      simpleInterestTotal(principal, annualRate, numInstallments),
    );
    const interests = splitIntoInstallments(totalInterest, numInstallments);
    return principals.map((p, i) => row(i, p, interests[i]!));
  }

  // Compound — standard amortization (French method)
  const monthlyPayment = roundMinor(
    compoundAmortization(principal, annualRate, numInstallments).monthlyPayment,
  );
  const r = annualRate / 12;
  let remaining = principal;

  return principals.map((_, i) => {
    const interest = roundMinor(remaining * r);
    const isLast = i === numInstallments - 1;
    // The last row settles the balance; a rounded payment never overpays it
    const principalPart = isLast ? remaining : Math.min(monthlyPayment - interest, remaining);
    remaining -= principalPart;
    return row(i, principalPart, interest);
  });
}
