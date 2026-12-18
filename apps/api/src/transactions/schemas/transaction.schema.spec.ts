import { TransactionSchema } from './transaction.schema';

describe('TransactionSchema', () => {
  it('allows one transaction per due date of a rule, only for rules', () => {
    expect(TransactionSchema.indexes()).toContainEqual([
      { recurringRuleId: 1, dueDate: 1 },
      expect.objectContaining({
        unique: true,
        partialFilterExpression: { recurringRuleId: { $exists: true } },
      }),
    ]);
  });
});
