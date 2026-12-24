import { ArgumentMetadata, ValidationPipe } from '@nestjs/common';
import { SimulateInstallmentDto } from '../../simulations/dto/simulate-installment.dto';
import { CreateGoalDto, UpdateGoalDto } from './goal.dto';

// Same options as the global pipe in main.ts
const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});
const check = (metatype: ArgumentMetadata['metatype'], value: unknown) =>
  pipe.transform(value, { type: 'body', metatype });

const goal = { name: 'Trip', targetMinor: 1000 };
const installment = { amountMinor: 1000, numInstallments: 12 };

describe('goal and simulation DTOs', () => {
  it.each([
    ['a status that follows from the amounts', { status: 'achieved' }],
    ['no target', { targetMinor: 0 }],
    ['a decimal amount', { currentMinor: 1.5 }],
    ['a negative amount', { currentMinor: -1 }],
    ['a negative contribution', { monthlyContributionMinor: -1 }],
    ['an amount over the maximum', { targetMinor: 1e13 }],
    ['a day that does not exist', { targetDate: '2026-02-30' }],
    ['an owner', { userId: 'someone-else' }],
    ['a linked account', { linkedAccountId: '0'.repeat(24) }],
  ])('rejects %s on creation', async (_, extra) => {
    await expect(check(CreateGoalDto, { ...goal, ...extra })).rejects.toThrow();
  });

  it.each([
    ['the currency', { currency: 'USD' }],
    ['a deletion date', { deletedAt: null }],
    ['a null target', { targetMinor: null }],
    ['a null current amount', { currentMinor: null }],
    ['the achieved status', { status: 'achieved' }],
  ])('does not let an update change %s', async (_, body) => {
    await expect(check(UpdateGoalDto, body)).rejects.toThrow();
  });

  it('lets an update clear optional fields with null', async () => {
    await expect(
      check(UpdateGoalDto, { targetDate: null, icon: null, color: null }),
    ).resolves.toBeDefined();
  });

  it.each([
    ['no amount', { amountMinor: 0 }],
    ['no installments', { numInstallments: 0 }],
    ['too many installments', { numInstallments: 601 }],
    ['a negative rate', { interestRate: -0.1 }],
    ['an unknown interest type', { interestType: 'flat' }],
    ['a lower case currency', { currency: 'usd' }],
  ])('rejects a simulation with %s', async (_, extra) => {
    await expect(
      check(SimulateInstallmentDto, { ...installment, ...extra }),
    ).rejects.toThrow();
  });
});
