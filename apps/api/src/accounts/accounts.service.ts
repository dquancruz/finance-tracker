import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { IAccountWithBalance, ICursorPage } from '@finance-tracker/shared';
import { Model, QueryFilter } from 'mongoose';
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
   * The balance is derived: the opening balance plus the account's
   * transactions, of which there are none until they exist (PR-2.2).
   */
  private withBalance(account: AccountDocument): IAccountWithBalance {
    const plain = account.toObject();
    return {
      ...plain,
      _id: String(plain._id),
      balanceMinor: account.openingBalanceMinor,
    } as unknown as IAccountWithBalance;
  }

  async create(
    userId: string,
    dto: CreateAccountDto,
  ): Promise<IAccountWithBalance> {
    if (dto.creditLimitMinor !== undefined && dto.type !== 'credit_card') {
      throw new BadRequestException(CREDIT_LIMIT_ERROR);
    }
    const account = new this.accountModel({ ...dto, userId });
    return this.withBalance(await account.save());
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
      data: page.data.map((account) => this.withBalance(account)),
      nextCursor: page.nextCursor,
    };
  }

  async findOneForUser(
    id: string,
    userId: string,
  ): Promise<IAccountWithBalance> {
    return this.withBalance(await this.findOwned(id, userId));
  }

  async update(
    id: string,
    userId: string,
    dto: UpdateAccountDto,
  ): Promise<IAccountWithBalance> {
    const account = await this.findOwned(id, userId);
    const { archived, ...fields } = dto;

    const type = fields.type ?? account.type;
    if (fields.creditLimitMinor != null && type !== 'credit_card') {
      throw new BadRequestException(CREDIT_LIMIT_ERROR);
    }

    // A transformed DTO has every declared field, undefined when not sent
    for (const [key, value] of Object.entries(fields)) {
      if (value !== undefined) account.set(key, value ?? undefined);
    }
    if (type !== 'credit_card') account.set('creditLimitMinor', undefined);

    // Archiving again keeps the original date
    if (archived === true) account.archivedAt ??= new Date();
    if (archived === false) account.set('archivedAt', undefined);

    return this.withBalance(await account.save());
  }

  async softDelete(id: string, userId: string): Promise<IAccountWithBalance> {
    const account = await this.findOwned(id, userId);
    account.deletedAt = new Date();
    return this.withBalance(await account.save());
  }
}
