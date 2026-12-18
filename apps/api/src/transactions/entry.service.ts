import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { ITransactionTemplate } from '@finance-tracker/shared';
import { Model } from 'mongoose';
import { Account, AccountDocument } from '../accounts/schemas/account.schema';
import { CategoriesService } from '../categories/categories.service';

/** A checked movement and the currency it is in. */
export interface ResolvedEntry {
  entry: ITransactionTemplate;
  currency: string;
}

export interface EntryOptions {
  /** Accounts the movement already used: allowed even if archived. */
  keptAccountIds?: string[];
  /** A category it already had: not looked up again. */
  keptCategoryId?: string;
}

/**
 * The rules shared by transactions and recurring rules about which accounts,
 * categories and amounts go together.
 */
@Injectable()
export class EntryService {
  constructor(
    @InjectModel(Account.name)
    private readonly accountModel: Model<AccountDocument>,
    private readonly categoriesService: CategoriesService,
  ) {}

  private async usableAccount(
    id: string,
    userId: string,
    options: EntryOptions,
  ): Promise<AccountDocument> {
    const account = await this.accountModel
      .findOne({ _id: id, userId, deletedAt: { $exists: false } })
      .exec();
    if (!account) throw new BadRequestException('Account not found');
    if (account.archivedAt && !options.keptAccountIds?.includes(id)) {
      throw new BadRequestException('The account is archived');
    }
    return account;
  }

  async resolve(
    userId: string,
    entry: ITransactionTemplate,
    options: EntryOptions = {},
  ): Promise<ResolvedEntry> {
    const account = await this.usableAccount(entry.accountId, userId, options);

    if (entry.type === 'transfer') {
      if (entry.categoryId) {
        throw new BadRequestException('A transfer has no category');
      }
      if (!entry.toAccountId || entry.toAccountId === entry.accountId) {
        throw new BadRequestException('A transfer needs another account');
      }
      const target = await this.usableAccount(
        entry.toAccountId,
        userId,
        options,
      );
      const crossCurrency = target.currency !== account.currency;
      if (crossCurrency && entry.toAmountMinor === undefined) {
        throw new BadRequestException(
          'Send toAmountMinor for a transfer between currencies',
        );
      }
      if (!crossCurrency && entry.toAmountMinor !== undefined) {
        throw new BadRequestException(
          'toAmountMinor is only for transfers between currencies',
        );
      }
    } else {
      if (entry.toAccountId || entry.toAmountMinor !== undefined) {
        throw new BadRequestException('Only transfers have a destination');
      }
      if (entry.categoryId && entry.categoryId !== options.keptCategoryId) {
        const category = await this.categoriesService.findOneForUser(
          entry.categoryId,
          userId,
        );
        const kind = category.kind ?? 'expense';
        if (kind !== entry.type) {
          throw new BadRequestException(
            `The category is for ${kind}, not ${entry.type}`,
          );
        }
      }
    }

    return { entry, currency: account.currency };
  }
}
