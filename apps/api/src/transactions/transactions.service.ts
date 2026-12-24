import {
  BadRequestException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type {
  ICursorPage,
  ITransactionTemplate,
} from '@finance-tracker/shared';
import { Model, QueryFilter } from 'mongoose';
import { Debt, DebtDocument } from '../debts/schemas/debt.schema';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { DEFAULT_PAGE_SIZE, toCursorPage } from '../common/cursor-pagination';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { QueryTransactionDto } from './dto/query-transaction.dto';
import { UpdateTransactionDto } from './dto/update-transaction.dto';
import { EntryService } from './entry.service';
import { Transaction, TransactionDocument } from './schemas/transaction.schema';

@Injectable()
export class TransactionsService implements OnModuleInit {
  constructor(
    @InjectModel(Transaction.name)
    private readonly transactionModel: Model<TransactionDocument>,
    @InjectModel(Debt.name)
    private readonly debtModel: Model<DebtDocument>,
    private readonly entryService: EntryService,
    private readonly realtime: RealtimeGateway,
  ) {}

  /**
   * Recurring rules rely on the unique index to create each due date once, and
   * production does not build indexes on its own (`autoIndex: false`).
   */
  async onModuleInit(): Promise<void> {
    await this.transactionModel.createIndexes();
  }

  private async findOwned(
    id: string,
    userId: string,
  ): Promise<TransactionDocument> {
    const transaction = await this.transactionModel
      .findOne({ _id: id, userId, deletedAt: { $exists: false } })
      .exec();
    if (!transaction) throw new NotFoundException('Transaction not found');
    return transaction;
  }

  async create(
    userId: string,
    dto: CreateTransactionDto,
  ): Promise<TransactionDocument> {
    const { date, ...fields } = dto;
    const { entry, currency } = await this.entryService.resolve(userId, fields);
    const saved = await new this.transactionModel({
      ...entry,
      userId,
      currency,
      date: new Date(date),
    }).save();
    this.realtime.emitChange(userId, 'transaction:created', [
      String(saved._id),
    ]);
    return saved;
  }

  /** Newest first; the cursor is the last transaction already seen. */
  async findAllForUser(
    userId: string,
    query: QueryTransactionDto,
  ): Promise<ICursorPage<TransactionDocument>> {
    const filter: QueryFilter<TransactionDocument> = {
      userId,
      deletedAt: { $exists: false },
    };
    if (query.type) filter.type = query.type;
    if (query.categoryId) filter.categoryId = query.categoryId;
    if (query.dateFrom || query.dateTo) {
      filter.date = {
        ...(query.dateFrom && { $gte: new Date(query.dateFrom) }),
        ...(query.dateTo && { $lte: new Date(query.dateTo) }),
      };
    }

    const and: QueryFilter<TransactionDocument>[] = [];
    if (query.accountId) {
      and.push({
        $or: [{ accountId: query.accountId }, { toAccountId: query.accountId }],
      });
    }
    if (query.cursor) {
      // It may have been deleted since the previous page
      const last = await this.transactionModel
        .findOne({ _id: query.cursor, userId })
        .exec();
      if (!last) throw new BadRequestException('Invalid cursor');
      and.push({
        $or: [
          { date: { $lt: last.date } },
          { date: last.date, _id: { $lt: last._id } },
        ],
      });
    }
    if (and.length > 0) filter.$and = and;

    const limit = query.limit ?? DEFAULT_PAGE_SIZE;
    const docs = await this.transactionModel
      .find(filter)
      .sort({ date: -1, _id: -1 })
      .limit(limit + 1)
      .exec();
    return toCursorPage(docs, limit);
  }

  findOneForUser(id: string, userId: string): Promise<TransactionDocument> {
    return this.findOwned(id, userId);
  }

  async update(
    id: string,
    userId: string,
    dto: UpdateTransactionDto,
  ): Promise<TransactionDocument> {
    const transaction = await this.findOwned(id, userId);

    // What paid an installment keeps its account and amount
    if (
      transaction.debtId &&
      ((dto.accountId && dto.accountId !== transaction.accountId) ||
        (dto.amountMinor && dto.amountMinor !== transaction.amountMinor))
    ) {
      throw new BadRequestException(
        'Delete a debt payment and pay again to change its account or amount',
      );
    }

    const accountId = dto.accountId ?? transaction.accountId;
    const toAccountId = dto.toAccountId ?? transaction.toAccountId;
    const next: ITransactionTemplate = {
      type: transaction.type,
      accountId,
      toAccountId,
      amountMinor: dto.amountMinor ?? transaction.amountMinor,
      categoryId:
        dto.categoryId === undefined
          ? transaction.categoryId
          : (dto.categoryId ?? undefined),
      // An amount received belongs to the pair of accounts it was typed for
      toAmountMinor:
        dto.toAmountMinor ??
        (accountId === transaction.accountId &&
        toAccountId === transaction.toAccountId
          ? transaction.toAmountMinor
          : undefined),
    };
    const { currency } = await this.entryService.resolve(userId, next, {
      keptAccountIds: [
        transaction.accountId,
        ...(transaction.toAccountId ? [transaction.toAccountId] : []),
      ],
      keptCategoryId: transaction.categoryId,
    });
    if (currency !== transaction.currency && dto.amountMinor === undefined) {
      throw new BadRequestException(
        'Send amountMinor when moving to an account in another currency',
      );
    }

    if (transaction.debtId && dto.date !== undefined) {
      // the installment was paid on the day of its expense
      await this.debtModel
        .updateOne(
          { _id: transaction.debtId, userId, 'schedule.transactionId': id },
          { $set: { 'schedule.$.paidAt': new Date(dto.date) } },
        )
        .exec();
    }

    transaction.set({
      accountId,
      toAccountId,
      currency,
      amountMinor: next.amountMinor,
      toAmountMinor: next.toAmountMinor,
      categoryId: next.categoryId,
      ...(dto.date !== undefined && { date: new Date(dto.date) }),
      ...(dto.notes !== undefined && { notes: dto.notes ?? undefined }),
    });
    const saved = await transaction.save();
    this.realtime.emitChange(userId, 'transaction:updated', [id]);
    return saved;
  }

  async softDelete(id: string, userId: string): Promise<TransactionDocument> {
    const transaction = await this.findOwned(id, userId);
    if (transaction.debtId) {
      // Reopened first: if the delete then fails, deleting again completes it
      await this.debtModel
        .updateOne(
          {
            _id: transaction.debtId,
            userId,
            'schedule.transactionId': id,
          },
          {
            $unset: {
              'schedule.$.paidAt': 1,
              'schedule.$.transactionId': 1,
              'schedule.$.paidMinor': 1,
              closedAt: 1,
            },
          },
        )
        .exec();
    }
    transaction.deletedAt = new Date();
    const deleted = await transaction.save();
    this.realtime.emitChange(userId, 'transaction:deleted', [id]);
    return deleted;
  }
}
