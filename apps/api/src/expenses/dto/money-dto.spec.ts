import { BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreateCategoryDto } from '../../categories/dto/create-category.dto';
import { UpdateCategoryDto } from '../../categories/dto/update-category.dto';
import { PayInstallmentDto } from './pay-installment.dto';
import {
  validateCreateExpenseDto,
  validateUpdateExpenseDto,
} from './validate-expense-dto';

const simple = {
  type: 'simple',
  categoryId: 'cat-1',
  amountMinor: 1234,
  date: '2026-01-15',
};
const installment = {
  type: 'installment',
  categoryId: 'cat-1',
  description: 'Laptop',
  totalAmountMinor: 120000,
  numInstallments: 12,
  interestRate: 0.12,
  startDate: '2026-01-15',
};

describe('money DTO limits', () => {
  it('accepts integers within the limits', () => {
    expect(() => validateCreateExpenseDto(simple)).not.toThrow();
    expect(() =>
      validateCreateExpenseDto({
        ...installment,
        totalAmountMinor: 1e12,
        numInstallments: 600,
        interestRate: 10,
      }),
    ).not.toThrow();
  });

  it.each([
    [{ ...simple, amountMinor: 12.5 }],
    [{ ...simple, amountMinor: 1e12 + 1 }],
    [{ ...simple, amountMinor: 0 }],
    [{ ...simple, currency: 'usd' }],
    [{ ...simple, amount: 12.5 }],
    [{ ...installment, totalAmountMinor: 100.5 }],
    [{ ...installment, numInstallments: 2.5 }],
    [{ ...installment, numInstallments: 601 }],
    [{ ...installment, interestRate: 10.1 }],
  ])('rejects %j', (body) => {
    expect(() => validateCreateExpenseDto(body)).toThrow(BadRequestException);
  });

  it('applies the same limits on update', () => {
    expect(() =>
      validateUpdateExpenseDto({ amountMinor: 1.5 }, 'simple'),
    ).toThrow(BadRequestException);
    expect(() =>
      validateUpdateExpenseDto({ amountMinor: 1e12 + 1 }, 'recurring'),
    ).toThrow(BadRequestException);
    expect(() =>
      validateUpdateExpenseDto({ interestRate: 11 }, 'installment'),
    ).toThrow(BadRequestException);
  });

  it('rejects an explicit null currency on an expense', () => {
    expect(() =>
      validateUpdateExpenseDto({ currency: null }, 'simple'),
    ).toThrow(BadRequestException);
  });

  it.each([
    [PayInstallmentDto, { paidAmountMinor: 1.5 }],
    [PayInstallmentDto, { paidAmountMinor: 1e12 + 1 }],
    [CreateCategoryDto, { budgetLimitMinor: 1.5 }],
    [CreateCategoryDto, { budgetLimitMinor: 1e12 + 1 }],
    [CreateCategoryDto, { budgetLimitMinor: -1 }],
    [UpdateCategoryDto, { budgetLimitMinor: 12.5 }],
    [UpdateCategoryDto, { budgetLimitMinor: 1e15 }],
    [UpdateCategoryDto, { budgetLimitMinor: -1 }],
    [UpdateCategoryDto, { budgetCurrency: null }],
  ])('%p rejects %j', (dto, body) => {
    const errors = validateSync(plainToInstance(dto as new () => object, body));
    expect(errors.map((e) => e.property)).toContain(Object.keys(body)[0]);
  });
});
