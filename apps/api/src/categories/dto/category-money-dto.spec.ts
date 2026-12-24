import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreateCategoryDto } from './create-category.dto';
import { UpdateCategoryDto } from './update-category.dto';

describe('money limits of the category DTOs', () => {
  it.each([
    [CreateCategoryDto, { budgetLimitMinor: 1.5 }],
    [CreateCategoryDto, { budgetLimitMinor: 1e12 + 1 }],
    [CreateCategoryDto, { budgetLimitMinor: -1 }],
    [UpdateCategoryDto, { budgetLimitMinor: 12.5 }],
    [UpdateCategoryDto, { budgetLimitMinor: 1e15 }],
    [UpdateCategoryDto, { budgetLimitMinor: -1 }],
    [UpdateCategoryDto, { budgetCurrency: null }],
  ])('%p rejects %j', (dto, body) => {
    const errors = validateSync(plainToInstance(dto as new () => object, body));

    expect(errors.map((error) => error.property)).toContain(
      Object.keys(body)[0],
    );
  });
});
