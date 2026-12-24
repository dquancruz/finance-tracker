import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { IAccountWithBalance, ICursorPage } from '@finance-tracker/shared';
import { Model, QueryFilter } from 'mongoose';
import { Debt, DebtDocument } from '../debts/schemas/debt.schema';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import {
  RecurringRule,
  RecurringRuleDocument,
} from '../recurring-rules/schemas/recurring-rule.schema';
import {
  Transaction,
  TransactionDocument,
} from '../transactions/schemas/transaction.schema';
import { DEFAULT_PAGE_SIZE, toCursorPage } from '../common/cursor-pagination';
import { CreateAccountDto } from './dto/create-account.dto';
import { QueryAccountDto } from './dto/query-account.dto';
import { UpdateAccountDto } from './dto/update-account.dto';
import { Account, AccountDocument } from './schemas/account.schema';

const CREDIT_LIMIT_ERROR = 'Only credit cards have a credit limit';

@Injectable()
export class AccountsService {
  constructor(
    @InjectModel(Account.name)
    private readonly accountModel: Model<AccountDocument>,
    @InjectModel(Transaction.name)
    private readonly transactionModel: Model<TransactionDocument>,
    @InjectModel(RecurringRule.name)
    private readonly ruleModel: Model<RecurringRuleDocument>,
    @InjectModel(Debt.name)
    private readonly debtModel: Model<DebtDocument>,
    private readonly realtime: RealtimeGateway,
  ) {}

  /** The only way an account is read: never another user's or a deleted one. */
  private async findOwned(
    id: string,
    userId: string,
  ): Promise<AccountDocument> {
    const account = await this.accountModel
      .findOne({ _id: id, userId, deletedAt: { $exists: false } })
      .exec();
    if (!account) throw new NotFoundException('Account not found');
    return account;
  }

  /**
   * The balance is derived: the opening balance, plus income and transfers in,
   * minus expenses and transfers out. Dates in the future count too.
   */
  private async withBalances(
    userId: string,
    accounts: AccountDocument[],
  ): Promise<IAccountWithBalance[]> {
    const ids = accounts.map((account) => String(account._id));
    const live = { userId, deletedAt: { $exists: false } };
    const [own, incoming] = await Promise.all([
      this.transactionModel.aggregate<{ _id: string; total: number }>([
        { $match: { ...live, accountId: { $in: ids } } },
        {
          $group: {
            _id: '$accountId',
            total: {
              $sum: {
                $cond: [
                  { $eq: ['$type', 'income'] },
                  '$amountMinor',
                  { $multiply: ['$amountMinor', -1] },
                ],
              },
            },
          },
        },
      ]),
      this.transactionModel.aggregate<{ _id: string; total: number }>([
        { $match: { ...live, toAccountId: { $in: ids } } },
        {
          $group: {
            _id: '$toAccountId',
            // another currency arrives as its own amount
            total: {
              $sum: { $ifNull: ['$toAmountMinor', '$amountMinor'] },
            },
          },
        },
      ]),
    ]);

    const totals = new Map<string, number>();
    for (const { _id, total } of [...own, ...incoming]) {
      totals.set(_id, (totals.get(_id) ?? 0) + total);
    }
    return accounts.map((account) => {
      const plain = account.toObject();
      const id = String(plain._id);
      return {
        ...plain,
        _id: id,
        balanceMinor: account.openingBalanceMinor + (totals.get(id) ?? 0),
      } as unknown as IAccountWithBalance;
    });
  }

  /** Every live account, archived ones included, with its balance. */
  async findAllWithBalances(userId: string): Promise<IAccountWithBalance[]> {
    const docs = await this.accountModel
      .find({ userId, deletedAt: { $exists: false } })
      .exec();
    return this.withBalances(userId, docs);
  }

  private async withBalance(
    userId: string,
    account: AccountDocument,
  ): Promise<IAccountWithBalance> {
    const [result] = await this.withBalances(userId, [account]);
    return result;
  }

  async create(
    userId: string,
    dto: CreateAccountDto,
  ): Promise<IAccountWithBalance> {
    if (dto.creditLimitMinor !== undefined && dto.type !== 'credit_card') {
      throw new BadRequestException(CREDIT_LIMIT_ERROR);
    }
    const account = new this.accountModel({ ...dto, userId });
    const saved = await account.save();
    this.realtime.emitChange(userId, 'account:created', [String(saved._id)]);
    return this.withBalance(userId, saved);
  }

  /** Oldest first. Archived accounts only on request. */
  async findAllForUser(
    userId: string,
    query: QueryAccountDto,
  ): Promise<ICursorPage<IAccountWithBalance>> {
    const filter: QueryFilter<AccountDocument> = {
      userId,
      deletedAt: { $exists: false },
    };
    if (query.includeArchived !== 'true') filter.archivedAt = null;
    if (query.cursor) filter._id = { $gt: query.cursor };

    const limit = query.limit ?? DEFAULT_PAGE_SIZE;
    const docs = await this.accountModel
      .find(filter)
      .sort({ _id: 1 })
      .limit(limit + 1)
      .exec();
    const page = toCursorPage(docs, limit);
    return {
      data: await this.withBalances(userId, page.data),
      nextCursor: page.nextCursor,
    };
  }

  async findOneForUser(
    id: string,
    userId: string,
  ): Promise<IAccountWithBalance> {
    return this.withBalance(userId, await this.findOwned(id, userId));
  }

  /**
   * One atomic write, so that concurrent edits cannot leave a limit on an
   * account that is not a credit card: setting a limit without a type only
   * matches while the account is still a card, and changing to another type
   * removes the limit in the same operation.
   */
  async update(
    id: string,
    userId: string,
    dto: UpdateAccountDto,
  ): Promise<IAccountWithBalance> {
    const { archived, ...fields } = dto;
    if (fields.type && fields.type !== 'credit_card') {
      const installments = await this.debtModel.countDocuments({
        userId,
        accountId: id,
        deletedAt: { $exists: false },
      });
      if (installments > 0) {
        throw new BadRequestException(
          'A card with installment debts stays a card',
        );
      }
    }
    const settingLimit = fields.creditLimitMinor != null;
    if (settingLimit && fields.type && fields.type !== 'credit_card') {
      throw new BadRequestException(CREDIT_LIMIT_ERROR);
    }

    // A transformed DTO has every declared field, undefined when not sent
    const set: Record<string, unknown> = {};
    const unset: Record<string, 1> = {};
    for (const [key, value] of Object.entries(fields)) {
      if (value === null) unset[key] = 1;
      else if (value !== undefined) set[key] = value;
    }
    if (fields.type && fields.type !== 'credit_card')
      unset.creditLimitMinor = 1;
    if (archived === false) unset.archivedAt = 1;

    const filter: QueryFilter<AccountDocument> = {
      _id: id,
      userId,
      deletedAt: { $exists: false },
    };
    if (settingLimit && !fields.type) filter.type = 'credit_card';

    const account = await this.accountModel
      .findOneAndUpdate(
        filter,
        {
          $set: set,
          $unset: unset,
          // $min keeps the original date when archiving again
          ...(archived === true && { $min: { archivedAt: new Date() } }),
        },
        { returnDocument: 'after', runValidators: true },
      )
      .exec();
    if (!account) {
      // Either there is no such account (404) or it is not a card
      await this.findOwned(id, userId);
      throw new BadRequestException(CREDIT_LIMIT_ERROR);
    }
    this.realtime.emitChange(userId, 'account:updated', [id]);
    return this.withBalance(userId, account);
  }

  async softDelete(id: string, userId: string): Promise<IAccountWithBalance> {
    const account = await this.findOwned(id, userId);
    const either = (prefix: string) => [
      { [`${prefix}accountId`]: id },
      { [`${prefix}toAccountId`]: id },
    ];
    const live = { userId, deletedAt: { $exists: false } };
    const [transactions, rules, debts] = await Promise.all([
      this.transactionModel.countDocuments({ ...live, $or: either('') }),
      this.ruleModel.countDocuments({ ...live, $or: either('template.') }),
      this.debtModel.countDocuments({ ...live, accountId: id }),
    ]);
    if (transactions > 0 || rules > 0 || debts > 0) {
      throw new BadRequestException(
        'The account has transactions, recurring rules or debts: archive it instead',
      );
    }
    account.deletedAt = new Date();
    const deleted = await account.save();
    this.realtime.emitChange(userId, 'account:deleted', [id]);
    return this.withBalance(userId, deleted);
  }
}
