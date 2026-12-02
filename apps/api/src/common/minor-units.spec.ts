import { model } from 'mongoose';
import { CategorySchema } from '../categories/schemas/category.schema';
import { CategoryBudgetOverrideSchema } from '../categories/schemas/category-budget-override.schema';
import {
  ExpenseSchema,
  InstallmentExpenseSchema,
} from '../expenses/schemas/expense.schema';

interface Doc {
  validate: () => Promise<unknown>;
  get: (path: string) => unknown;
}
type DocClass = new (data: object) => Doc;

// Real schemas, no database: documents are only built and validated
const Expense = model('MinorExpense', ExpenseSchema.clone());
const Installment = Expense.discriminator(
  'installment',
  InstallmentExpenseSchema,
) as unknown as DocClass;
const Category = model('MinorCategory', CategorySchema) as unknown as DocClass;
const Override = model(
  'MinorOverride',
  CategoryBudgetOverrideSchema,
) as unknown as DocClass;

const invalidPaths = async (doc: Doc): Promise<string[]> => {
  try {
    await doc.validate();
    return [];
  } catch (error) {
    return Object.keys((error as { errors: object }).errors);
  }
};

describe('money fields of the schemas', () => {
  const plan = (value: number) =>
    new Installment({
      amountMinor: value,
      totalAmountMinor: value,
      installmentAmountMinor: value,
      paymentSchedule: [
        {
          principalMinor: value,
          interestMinor: value,
          totalDueMinor: value,
          paidAmountMinor: value,
        },
      ],
    });
  const moneyPaths = [
    'amountMinor',
    'totalAmountMinor',
    'installmentAmountMinor',
    'paymentSchedule.0.principalMinor',
    'paymentSchedule.0.interestMinor',
    'paymentSchedule.0.totalDueMinor',
    'paymentSchedule.0.paidAmountMinor',
  ];

  it('stores integers and rejects fractions in every expense field', async () => {
    expect(plan(1250).get('paymentSchedule.0.paidAmountMinor')).toBe(1250);
    const integer = await invalidPaths(plan(1250));
    const fraction = await invalidPaths(plan(12.5));

    expect(integer.filter((path) => moneyPaths.includes(path))).toEqual([]);
    expect(fraction).toEqual(expect.arrayContaining(moneyPaths));
  });

  it.each([
    ['category', Category],
    ['override', Override],
  ])('does the same for a %s budget', async (_, Model) => {
    const valid = new Model({ budgetLimitMinor: 100 });

    expect(valid.get('budgetLimitMinor')).toBe(100);
    expect(await invalidPaths(valid)).not.toContain('budgetLimitMinor');
    expect(await invalidPaths(new Model({ budgetLimitMinor: 1.5 }))).toContain(
      'budgetLimitMinor',
    );
  });
});
