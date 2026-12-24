import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  buildAmortizationSchedule,
  calendarToday,
  DEFAULT_CURRENCY,
  rescheduleRemaining,
} from '@finance-tracker/finance-utils';
import type { ICursorPage, InterestType } from '@finance-tracker/shared';
import { Model, QueryFilter, Types } from 'mongoose';
import { Account, AccountDocument } from '../accounts/schemas/account.schema';
import {
  CursorQueryDto,
  DEFAULT_PAGE_SIZE,
  toCursorPage,
} from '../common/cursor-pagination';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { EntryService } from '../transactions/entry.service';
import {
  Transaction,
  TransactionDocument,
} from '../transactions/schemas/transaction.schema';
import {
  CreateDebtDto,
  PayDebtDto,
  UnpayDebtDto,
  UpdateDebtDto,
} from './dto/debt.dto';
import { Debt, DebtDocument, DebtInstallment } from './schemas/debt.schema';

const RATE_REQUIRED = 'A debt with interest needs an interestRate';
const RATE_WITHOUT_INTEREST = 'Send interestType along with interestRate';

/** An installment of nothing could never be paid: no expense can be 0. */
function assertPayable(
  rows: Array<{ totalDueMinor: number; paidAt?: Date }>,
): void {
  if (rows.some((row) => !row.paidAt && row.totalDueMinor < 1)) {
    throw new BadRequestException(
      'The amount is too small for that many installments',
    );
  }
}

/** The shared amortization names the installment number differently. */
const toRow = ({
  installmentNumber,
  ...row
}: { installmentNumber: number } & Omit<DebtInstallment, 'n'>) => ({
  n: installmentNumber,
  ...row,
});

@Injectable()
export class DebtsService {
  constructor(
    @InjectModel(Debt.name)
    private readonly debtModel: Model<DebtDocument>,
    @InjectModel(Account.name)
    private readonly accountModel: Model<AccountDocument>,
    @InjectModel(Transaction.name)
    private readonly transactionModel: Model<TransactionDocument>,
    private readonly entryService: EntryService,
    private readonly realtime: RealtimeGateway,
  ) {}

  private async findOwned(id: string, userId: string): Promise<DebtDocument> {
    const debt = await this.debtModel
      .findOne({ _id: id, userId, deletedAt: { $exists: false } })
      .exec();
    if (!debt) throw new NotFoundException('Debt not found');
    return debt;
  }

  /** The currency of the debt, checking the card it is on. */
  private async currencyFor(
    userId: string,
    dto: CreateDebtDto,
  ): Promise<string> {
    if (!dto.accountId) return dto.currency ?? DEFAULT_CURRENCY;
    if (dto.kind !== 'card_installment') {
      throw new BadRequestException('Only card installments have an account');
    }
    const card = await this.accountModel
      .findOne({
        _id: dto.accountId,
        userId,
        deletedAt: { $exists: false },
      })
      .exec();
    if (!card || card.archivedAt || card.type !== 'credit_card') {
      throw new BadRequestException('accountId must be one of your cards');
    }
    if (dto.currency && dto.currency !== card.currency) {
      throw new BadRequestException(
        'A card installment is in the currency of its card',
      );
    }
    return card.currency;
  }

  async create(userId: string, dto: CreateDebtDto): Promise<DebtDocument> {
    const interestType = dto.interestType ?? 'none';
    if (interestType !== 'none' && dto.interestRate === undefined) {
      throw new BadRequestException(RATE_REQUIRED);
    }
    // dropping the rate silently would create an interest-free schedule
    if (interestType === 'none' && dto.interestRate) {
      throw new BadRequestException(RATE_WITHOUT_INTEREST);
    }
    const currency = await this.currencyFor(userId, dto);
    const startDate = new Date(dto.startDate);
    const interestRate = interestType === 'none' ? undefined : dto.interestRate;
    const schedule = buildAmortizationSchedule(
      dto.principalMinor,
      dto.numInstallments,
      interestRate ?? 0,
      interestType,
      startDate,
    ).map(toRow);
    const { paidInstallments = 0, ...fields } = dto;
    if (paidInstallments > dto.numInstallments) {
      throw new BadRequestException(
        'paidInstallments cannot exceed numInstallments',
      );
    }
    const rows = schedule.map((row, index) =>
      index < paidInstallments
        ? { ...row, paidAt: row.dueDate, paidExternally: true }
        : row,
    );
    assertPayable(rows);

    const saved = await new this.debtModel({
      ...fields,
      userId,
      currency,
      interestType,
      interestRate,
      startDate,
      schedule: rows,
      ...(paidInstallments === dto.numInstallments && {
        closedAt: rows[rows.length - 1].dueDate,
      }),
    }).save();
    this.realtime.emitChange(userId, 'debt:created', [String(saved._id)]);
    return saved;
  }

  async findAllForUser(
    userId: string,
    query: CursorQueryDto,
  ): Promise<ICursorPage<DebtDocument>> {
    const filter: QueryFilter<DebtDocument> = {
      userId,
      deletedAt: { $exists: false },
    };
    if (query.cursor) filter._id = { $gt: query.cursor };
    const limit = query.limit ?? DEFAULT_PAGE_SIZE;
    const docs = await this.debtModel
      .find(filter)
      .sort({ _id: 1 })
      .limit(limit + 1)
      .exec();
    return toCursorPage(docs, limit);
  }

  findOneForUser(id: string, userId: string): Promise<DebtDocument> {
    return this.findOwned(id, userId);
  }

  /** A change of interest recalculates the unpaid installments. */
  async update(
    id: string,
    userId: string,
    dto: UpdateDebtDto,
  ): Promise<DebtDocument> {
    const debt = await this.findOwned(id, userId);
    const set: Record<string, unknown> = {};
    const unset: Record<string, 1> = {};
    if (dto.name !== undefined) set.name = dto.name;
    if (dto.lender === null) unset.lender = 1;
    else if (dto.lender !== undefined) set.lender = dto.lender;

    const interestType: InterestType = dto.interestType ?? debt.interestType;
    if (interestType === 'none' && dto.interestRate) {
      throw new BadRequestException(RATE_WITHOUT_INTEREST);
    }
    const rate =
      interestType === 'none'
        ? undefined
        : (dto.interestRate ?? debt.interestRate);
    if (interestType !== 'none' && rate === undefined) {
      throw new BadRequestException(RATE_REQUIRED);
    }
    if (interestType !== debt.interestType || rate !== debt.interestRate) {
      set.interestType = interestType;
      if (rate === undefined) unset.interestRate = 1;
      else set.interestRate = rate;
      const rows = debt.schedule.map((row) => ({
        installmentNumber: row.n,
        dueDate: row.dueDate,
        principalMinor: row.principalMinor,
        interestMinor: row.interestMinor,
        totalDueMinor: row.totalDueMinor,
        paidAt: row.paidAt,
        transactionId: row.transactionId,
        paidExternally: row.paidExternally,
        paidMinor: row.paidMinor,
      }));
      const schedule = rescheduleRemaining(
        rows,
        debt.principalMinor,
        rate ?? 0,
        interestType,
      ).map(toRow);
      assertPayable(schedule);
      set.schedule = schedule;
    }

    // Only if nothing, such as a payment, changed it since it was read
    const updated = await this.debtModel
      .findOneAndUpdate(
        { _id: id, userId, updatedAt: debt.get('updatedAt') as Date },
        { $set: set, $unset: unset },
        { returnDocument: 'after', runValidators: true },
      )
      .exec();
    if (!updated) {
      throw new ConflictException('The debt changed meanwhile: try again');
    }
    this.realtime.emitChange(userId, 'debt:updated', [id]);
    return updated;
  }

  async softDelete(id: string, userId: string): Promise<DebtDocument> {
    const debt = await this.findOwned(id, userId);
    debt.deletedAt = new Date();
    const deleted = await debt.save();
    try {
      // With no debt to reopen, its payments become ordinary expenses
      await this.transactionModel
        .updateMany({ userId, debtId: id }, { $unset: { debtId: 1 } })
        .exec();
    } finally {
      // the debt is gone whether or not its payments could be let go
      this.realtime.emitChange(userId, 'debt:deleted', [id]);
    }
    return deleted;
  }

  /** The payment is already saved: it is announced even if closing fails. */
  private async closeAndAnnounce(
    id: string,
    userId: string,
    paidAt: Date,
  ): Promise<void> {
    try {
      await this.closeIfPaid(id, paidAt);
    } finally {
      this.realtime.emitChange(userId, 'debt:paid', [id]);
    }
  }

  /**
   * Creates the expense that pays an installment. The installment is claimed
   * first, in one atomic write, so two requests cannot both pay it; the claim
   * is undone if the expense cannot be saved.
   */
  async pay(
    id: string,
    userId: string,
    dto: PayDebtDto,
  ): Promise<{ debt: DebtDocument; transaction?: TransactionDocument }> {
    const debt = await this.findOwned(id, userId);
    const row = dto.installment
      ? debt.schedule.find((r) => r.n === dto.installment)
      : debt.schedule.find((r) => !r.paidAt);
    if (!row) {
      throw dto.installment
        ? new NotFoundException('Installment not found')
        : new BadRequestException('Every installment is paid');
    }
    if (row.paidAt) {
      throw new BadRequestException('That installment is already paid');
    }
    if (dto.paidExternally) {
      if (dto.accountId || dto.amountMinor || dto.categoryId) {
        throw new BadRequestException(
          'paidExternally creates no expense: send no account, amount or category',
        );
      }
      const paidAt = dto.date ? new Date(dto.date) : row.dueDate;
      await this.claim(id, userId, row, { paidAt, paidExternally: true });
      await this.closeAndAnnounce(id, userId, paidAt);
      return { debt: await this.findOwned(id, userId) };
    }
    const accountId = dto.accountId ?? debt.accountId;
    if (!accountId) {
      throw new BadRequestException('Send the accountId that pays');
    }

    const { entry, currency } = await this.entryService.resolve(userId, {
      type: 'expense',
      accountId,
      amountMinor: dto.amountMinor ?? row.totalDueMinor,
      categoryId: dto.categoryId,
      notes: `${debt.name} (${row.n}/${debt.numInstallments})`,
    });
    if (currency !== debt.currency && dto.amountMinor === undefined) {
      throw new BadRequestException(
        'Send amountMinor when the account has another currency',
      );
    }

    const date = dto.date ? new Date(dto.date) : calendarToday();
    const transactionId = new Types.ObjectId();
    await this.claim(id, userId, row, {
      paidAt: date,
      transactionId: String(transactionId),
      // comparable with the schedule only in the debt's own currency
      ...(currency === debt.currency && { paidMinor: entry.amountMinor }),
    });

    let transaction: TransactionDocument;
    try {
      transaction = await new this.transactionModel({
        ...entry,
        _id: transactionId,
        userId,
        currency,
        date,
        debtId: id,
      }).save();
    } catch (error) {
      await this.debtModel
        .updateOne(
          { _id: id, 'schedule.transactionId': String(transactionId) },
          {
            $unset: {
              'schedule.$.paidAt': 1,
              'schedule.$.transactionId': 1,
              'schedule.$.paidMinor': 1,
              // another payment may have closed it meanwhile
              closedAt: 1,
            },
          },
        )
        .exec();
      throw error;
    }

    await this.closeAndAnnounce(id, userId, date);
    return { debt: await this.findOwned(id, userId), transaction };
  }

  /** Reopens an installment that was only marked as paid. */
  async unpay(
    id: string,
    userId: string,
    dto: UnpayDebtDto,
  ): Promise<DebtDocument> {
    await this.findOwned(id, userId);
    const reopened = await this.debtModel
      .updateOne(
        {
          _id: id,
          userId,
          deletedAt: { $exists: false },
          schedule: {
            $elemMatch: { n: dto.installment, paidExternally: true },
          },
        },
        {
          $unset: {
            'schedule.$.paidAt': 1,
            'schedule.$.paidExternally': 1,
            closedAt: 1,
          },
        },
      )
      .exec();
    if (reopened.matchedCount === 0) {
      throw new BadRequestException(
        'Only an installment marked as paid can be unmarked; delete the expense of a payment instead',
      );
    }
    this.realtime.emitChange(userId, 'debt:updated', [id]);
    return this.findOwned(id, userId);
  }

  /** Marks an unpaid installment in one atomic write. */
  private async claim(
    id: string,
    userId: string,
    row: DebtInstallment,
    paid: Partial<DebtInstallment>,
  ): Promise<void> {
    const set = Object.fromEntries(
      Object.entries(paid).map(([key, value]) => [`schedule.$.${key}`, value]),
    );
    const claim = await this.debtModel
      .updateOne(
        {
          _id: id,
          userId,
          deletedAt: { $exists: false },
          schedule: {
            $elemMatch: {
              n: row.n,
              paidAt: { $exists: false },
              // not recalculated since it was read
              totalDueMinor: row.totalDueMinor,
            },
          },
        },
        { $set: set },
      )
      .exec();
    if (claim.matchedCount === 0) {
      throw new ConflictException('The debt changed meanwhile: try again');
    }
  }

  private async closeIfPaid(id: string, date: Date): Promise<void> {
    await this.debtModel
      .updateOne(
        {
          _id: id,
          closedAt: { $exists: false },
          schedule: { $not: { $elemMatch: { paidAt: { $exists: false } } } },
        },
        { $set: { closedAt: date } },
      )
      .exec();
  }
}
