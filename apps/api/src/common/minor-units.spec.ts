import { model } from 'mongoose';
import { CategorySchema } from '../categories/schemas/category.schema';
import { CategoryBudgetOverrideSchema } from '../categories/schemas/category-budget-override.schema';

interface Doc {
  validate: () => Promise<unknown>;
  get: (path: string) => unknown;
}
type DocClass = new (data: object) => Doc;

// Real schemas, no database: documents are only built and validated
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
  it.each([
    ['category', Category],
    ['override', Override],
  ])(
    'stores integers and rejects fractions in a %s budget',
    async (_, Model) => {
      const valid = new Model({ budgetLimitMinor: 100 });

      expect(valid.get('budgetLimitMinor')).toBe(100);
      expect(await invalidPaths(valid)).not.toContain('budgetLimitMinor');
      expect(
        await invalidPaths(new Model({ budgetLimitMinor: 1.5 })),
      ).toContain('budgetLimitMinor');
    },
  );
});
