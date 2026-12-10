import { Body, Controller, Get, HttpStatus, Injectable, Module, Post, Query } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ClientSession, Model, Types } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { AuthenticatedPrincipal, CurrentUser, Roles } from '../../common/decorators/auth.decorators';
import { DomainException } from '../../common/filters/http-exception.filter';
import { assertNonNegativeSafeInt } from '../../contracts/money.types';
import { UserRole } from '../../contracts/enums';
import { MongoTransactionService } from '../../database/database.module';
import {
  LedgerAccount,
  LedgerAccountDocument,
  LedgerJournal,
  LedgerJournalDocument,
  Wallet,
  WalletDocument,
  WalletTransaction,
  WalletTransactionDocument,
} from '../../database/schemas/financials.schemas';

export interface JournalPostInput {
  category: string;
  currencyCode: string;
  referenceType: string;
  referenceId: string;
  idempotencyKey: string;
  description: string;
  debits: Array<{ ownerType: 'user' | 'driver' | 'platform' | 'gateway' | 'tax'; ownerId: string; accountKind: string; amountMinor: number }>;
  credits: Array<{ ownerType: 'user' | 'driver' | 'platform' | 'gateway' | 'tax'; ownerId: string; accountKind: string; amountMinor: number }>;
}

@Injectable()
export class WalletLedgerService {
  constructor(
    @InjectModel(Wallet.name) private readonly walletModel: Model<WalletDocument>,
    @InjectModel(LedgerAccount.name) private readonly ledgerAccountModel: Model<LedgerAccountDocument>,
    @InjectModel(LedgerJournal.name) private readonly journalModel: Model<LedgerJournalDocument>,
    @InjectModel(WalletTransaction.name) private readonly walletTxModel: Model<WalletTransactionDocument>,
    private readonly txService: MongoTransactionService,
  ) {}

  async getOrCreateWallet(
    ownerType: 'user' | 'driver' | 'platform',
    ownerId: Types.ObjectId,
    currencyCode = 'BTN',
    session?: ClientSession,
  ): Promise<WalletDocument> {
    return this.walletModel.findOneAndUpdate(
      { ownerType, ownerId, currencyCode: currencyCode.toUpperCase() },
      { $setOnInsert: { availableBalanceMinor: 0, heldBalanceMinor: 0, owedCommissionMinor: 0, version: 0 } },
      { upsert: true, new: true, session },
    );
  }

  private async ensureLedgerAccount(
    ownerType: 'user' | 'driver' | 'platform' | 'gateway' | 'tax',
    ownerId: string,
    accountKind: string,
    currencyCode: string,
    session: ClientSession,
  ): Promise<LedgerAccountDocument> {
    const accountCode = `${ownerType}:${ownerId}:${accountKind}:${currencyCode.toUpperCase()}`;
    return this.ledgerAccountModel.findOneAndUpdate(
      { accountCode },
      { $setOnInsert: { ownerType, ownerId, accountKind, currencyCode: currencyCode.toUpperCase(), balanceMinor: 0 } },
      { upsert: true, new: true, session },
    );
  }

  async postBalancedJournal(input: JournalPostInput, session: ClientSession): Promise<LedgerJournalDocument> {
    const totalDebits = input.debits.reduce((sum, d) => sum + assertNonNegativeSafeInt(d.amountMinor, 'debit'), 0);
    const totalCredits = input.credits.reduce((sum, c) => sum + assertNonNegativeSafeInt(c.amountMinor, 'credit'), 0);
    if (totalDebits <= 0 || totalDebits !== totalCredits) {
      throw new Error(`UNBALANCED_LEDGER_JOURNAL: debits=${totalDebits} credits=${totalCredits}`);
    }

    const entries: LedgerJournal['entries'] = [];
    for (const d of input.debits) {
      const acct = await this.ensureLedgerAccount(d.ownerType, d.ownerId, d.accountKind, input.currencyCode, session);
      await this.ledgerAccountModel.updateOne({ _id: acct._id }, { $inc: { balanceMinor: -d.amountMinor } }, { session });
      entries.push({ accountId: acct._id, accountCode: acct.accountCode, direction: 'debit', amountMinor: d.amountMinor });
    }
    for (const c of input.credits) {
      const acct = await this.ensureLedgerAccount(c.ownerType, c.ownerId, c.accountKind, input.currencyCode, session);
      await this.ledgerAccountModel.updateOne({ _id: acct._id }, { $inc: { balanceMinor: c.amountMinor } }, { session });
      entries.push({ accountId: acct._id, accountCode: acct.accountCode, direction: 'credit', amountMinor: c.amountMinor });
    }

    const [journal] = await this.journalModel.create(
      [
        {
          journalNumber: `JRN-${uuidv4().slice(0, 12).toUpperCase()}`,
          category: input.category,
          currencyCode: input.currencyCode.toUpperCase(),
          referenceType: input.referenceType,
          referenceId: input.referenceId,
          idempotencyKey: input.idempotencyKey,
          description: input.description,
          entries,
        },
      ],
      { session },
    );
    return journal;
  }

  async creditWallet(
    ownerType: 'user' | 'driver' | 'platform',
    ownerId: Types.ObjectId,
    amountMinor: number,
    currencyCode: string,
    category: string,
    referenceType: string,
    referenceId: string,
    idempotencyKey: string,
    description: string,
    sourceAccount: { ownerType: 'gateway' | 'platform' | 'user'; ownerId: string; accountKind: string },
    session: ClientSession,
  ): Promise<WalletDocument> {
    assertNonNegativeSafeInt(amountMinor, 'creditWallet');
    await this.getOrCreateWallet(ownerType, ownerId, currencyCode, session);

    const updated = await this.walletModel.findOneAndUpdate(
      { ownerType, ownerId, currencyCode: currencyCode.toUpperCase() },
      { $inc: { availableBalanceMinor: amountMinor, version: 1 } },
      { new: true, session },
    );
    if (!updated) throw new Error('Wallet credit update failed');

    const journal = await this.postBalancedJournal(
      {
        category,
        currencyCode,
        referenceType,
        referenceId,
        idempotencyKey: `jrn:${idempotencyKey}`,
        description,
        debits: [{ ...sourceAccount, amountMinor }],
        credits: [{ ownerType, ownerId: ownerId.toString(), accountKind: 'available', amountMinor }],
      },
      session,
    );

    await this.walletTxModel.create(
      [
        {
          walletId: updated._id,
          journalId: journal._id,
          entryType: 'credit',
          category,
          amountMinor,
          balanceAfterMinor: updated.availableBalanceMinor,
          currencyCode: currencyCode.toUpperCase(),
          referenceType,
          referenceId,
          idempotencyKey,
          description,
        },
      ],
      { session },
    );

    return updated;
  }

  async debitWallet(
    ownerType: 'user' | 'driver',
    ownerId: Types.ObjectId,
    amountMinor: number,
    currencyCode: string,
    category: string,
    referenceType: string,
    referenceId: string,
    idempotencyKey: string,
    description: string,
    destAccount: { ownerType: 'platform' | 'gateway' | 'driver'; ownerId: string; accountKind: string },
    session: ClientSession,
  ): Promise<WalletDocument> {
    assertNonNegativeSafeInt(amountMinor, 'debitWallet');
    const updated = await this.walletModel.findOneAndUpdate(
      {
        ownerType,
        ownerId,
        currencyCode: currencyCode.toUpperCase(),
        availableBalanceMinor: { $gte: amountMinor },
      },
      { $inc: { availableBalanceMinor: -amountMinor, version: 1 } },
      { new: true, session },
    );
    if (!updated) {
      throw new DomainException('WALLET_INSUFFICIENT_FUNDS', 'Insufficient available wallet balance.', HttpStatus.BAD_REQUEST);
    }

    const journal = await this.postBalancedJournal(
      {
        category,
        currencyCode,
        referenceType,
        referenceId,
        idempotencyKey: `jrn:${idempotencyKey}`,
        description,
        debits: [{ ownerType, ownerId: ownerId.toString(), accountKind: 'available', amountMinor }],
        credits: [{ ...destAccount, amountMinor }],
      },
      session,
    );

    await this.walletTxModel.create(
      [
        {
          walletId: updated._id,
          journalId: journal._id,
          entryType: 'debit',
          category,
          amountMinor,
          balanceAfterMinor: updated.availableBalanceMinor,
          currencyCode: currencyCode.toUpperCase(),
          referenceType,
          referenceId,
          idempotencyKey,
          description,
        },
      ],
      { session },
    );
    return updated;
  }

  async holdFunds(
    userId: Types.ObjectId,
    amountMinor: number,
    currencyCode: string,
    referenceType: string,
    referenceId: string,
    idempotencyKey: string,
    session: ClientSession,
  ): Promise<WalletDocument> {
    assertNonNegativeSafeInt(amountMinor, 'holdFunds');
    await this.getOrCreateWallet('user', userId, currencyCode, session);
    const updated = await this.walletModel.findOneAndUpdate(
      {
        ownerType: 'user',
        ownerId: userId,
        currencyCode: currencyCode.toUpperCase(),
        availableBalanceMinor: { $gte: amountMinor },
      },
      { $inc: { availableBalanceMinor: -amountMinor, heldBalanceMinor: amountMinor, version: 1 } },
      { new: true, session },
    );
    if (!updated) {
      throw new DomainException('WALLET_INSUFFICIENT_FUNDS', 'Insufficient wallet balance to authorize booking.', HttpStatus.BAD_REQUEST);
    }

    const journal = await this.postBalancedJournal(
      {
        category: 'wallet_hold',
        currencyCode,
        referenceType,
        referenceId,
        idempotencyKey: `jrn:${idempotencyKey}`,
        description: `Hold funds for ${referenceType} ${referenceId}`,
        debits: [{ ownerType: 'user', ownerId: userId.toString(), accountKind: 'available', amountMinor }],
        credits: [{ ownerType: 'user', ownerId: userId.toString(), accountKind: 'held', amountMinor }],
      },
      session,
    );

    await this.walletTxModel.create(
      [
        {
          walletId: updated._id,
          journalId: journal._id,
          entryType: 'hold',
          category: 'wallet_hold',
          amountMinor,
          balanceAfterMinor: updated.availableBalanceMinor,
          currencyCode: currencyCode.toUpperCase(),
          referenceType,
          referenceId,
          idempotencyKey,
          description: `Authorization hold for ${referenceType}`,
        },
      ],
      { session },
    );
    return updated;
  }

  async releaseHold(
    userId: Types.ObjectId,
    amountMinor: number,
    currencyCode: string,
    referenceType: string,
    referenceId: string,
    idempotencyKey: string,
    session: ClientSession,
  ): Promise<WalletDocument | null> {
    if (amountMinor <= 0) return null;
    const updated = await this.walletModel.findOneAndUpdate(
      {
        ownerType: 'user',
        ownerId: userId,
        currencyCode: currencyCode.toUpperCase(),
        heldBalanceMinor: { $gte: amountMinor },
      },
      { $inc: { availableBalanceMinor: amountMinor, heldBalanceMinor: -amountMinor, version: 1 } },
      { new: true, session },
    );
    if (!updated) return null;

    const journal = await this.postBalancedJournal(
      {
        category: 'wallet_release',
        currencyCode,
        referenceType,
        referenceId,
        idempotencyKey: `jrn:${idempotencyKey}`,
        description: `Release hold for ${referenceType} ${referenceId}`,
        debits: [{ ownerType: 'user', ownerId: userId.toString(), accountKind: 'held', amountMinor }],
        credits: [{ ownerType: 'user', ownerId: userId.toString(), accountKind: 'available', amountMinor }],
      },
      session,
    );

    await this.walletTxModel.create(
      [
        {
          walletId: updated._id,
          journalId: journal._id,
          entryType: 'release',
          category: 'wallet_release',
          amountMinor,
          balanceAfterMinor: updated.availableBalanceMinor,
          currencyCode: currencyCode.toUpperCase(),
          referenceType,
          referenceId,
          idempotencyKey,
          description: `Released hold for ${referenceType}`,
        },
      ],
      { session },
    );
    return updated;
  }

  async settleHeldFareWithCommission(
    userId: Types.ObjectId,
    driverId: Types.ObjectId,
    heldAmountMinor: number,
    finalFareMinor: number,
    platformFeeMinor: number,
    driverCutMinor: number,
    currencyCode: string,
    referenceType: 'ride' | 'parcel',
    referenceId: string,
    idempotencyKey: string,
    paymentMethod: string,
    session: ClientSession,
  ): Promise<void> {
    const code = currencyCode.toUpperCase();
    await this.getOrCreateWallet('driver', driverId, code, session);

    if (paymentMethod === 'wallet') {
      const userWallet = await this.getOrCreateWallet('user', userId, code, session);
      let consumerAfterMinor = userWallet.availableBalanceMinor;
      // First release any excess hold, or capture held funds and charge difference
      if (heldAmountMinor > 0) {
        const toCaptureFromHold = Math.min(heldAmountMinor, finalFareMinor);
        const excessHold = heldAmountMinor - toCaptureFromHold;
        if (excessHold > 0) {
          const released = await this.releaseHold(userId, excessHold, code, referenceType, referenceId, `${idempotencyKey}:rel`, session);
          if (released) consumerAfterMinor = released.availableBalanceMinor;
        }
        if (toCaptureFromHold > 0) {
          await this.walletModel.updateOne(
            { ownerType: 'user', ownerId: userId, currencyCode: code, heldBalanceMinor: { $gte: toCaptureFromHold } },
            { $inc: { heldBalanceMinor: -toCaptureFromHold, version: 1 } },
            { session },
          );
        }
        const extraDue = finalFareMinor - toCaptureFromHold;
        if (extraDue > 0) {
          const updatedUserWallet = await this.walletModel.findOneAndUpdate(
            { ownerType: 'user', ownerId: userId, currencyCode: code },
            { $inc: { availableBalanceMinor: -extraDue, version: 1 } },
            { new: true, session },
          );
          if (updatedUserWallet) consumerAfterMinor = updatedUserWallet.availableBalanceMinor;
        }
      } else if (finalFareMinor > 0) {
        const updatedUserWallet = await this.walletModel.findOneAndUpdate(
          { ownerType: 'user', ownerId: userId, currencyCode: code },
          { $inc: { availableBalanceMinor: -finalFareMinor, version: 1 } },
          { new: true, session },
        );
        if (updatedUserWallet) consumerAfterMinor = updatedUserWallet.availableBalanceMinor;
      }

      if (finalFareMinor > 0 && (driverCutMinor > 0 || platformFeeMinor > 0)) {
        const drvWallet =
          driverCutMinor > 0
            ? await this.walletModel.findOneAndUpdate(
                { ownerType: 'driver', ownerId: driverId, currencyCode: code },
                { $inc: { availableBalanceMinor: driverCutMinor, version: 1 } },
                { new: true, session },
              )
            : null;

        const debits: JournalPostInput['debits'] = [];
        const capturedHold = Math.min(heldAmountMinor, finalFareMinor);
        if (capturedHold > 0) {
          debits.push({ ownerType: 'user', ownerId: userId.toString(), accountKind: 'held', amountMinor: capturedHold });
        }
        const extra = finalFareMinor - capturedHold;
        if (extra > 0) {
          debits.push({ ownerType: 'user', ownerId: userId.toString(), accountKind: 'available', amountMinor: extra });
        }
        if (debits.length > 0) {
          const credits: JournalPostInput['credits'] = [];
          if (driverCutMinor > 0) {
            credits.push({ ownerType: 'driver', ownerId: driverId.toString(), accountKind: 'available', amountMinor: driverCutMinor });
          }
          if (platformFeeMinor > 0) {
            credits.push({ ownerType: 'platform', ownerId: 'laso', accountKind: 'revenue_commission', amountMinor: platformFeeMinor });
          }
          const journal = await this.postBalancedJournal(
            {
              category: `${referenceType}_settlement_wallet`,
              currencyCode: code,
              referenceType,
              referenceId,
              idempotencyKey: `jrn:${idempotencyKey}`,
              description: `Settle ${referenceType} fare ${referenceId}`,
              debits,
              credits,
            },
            session,
          );
          await this.walletTxModel.create(
            [
              {
                walletId: userWallet._id,
                journalId: journal._id,
                entryType: 'debit',
                category: `${referenceType}_payment`,
                amountMinor: finalFareMinor,
                balanceAfterMinor: Math.max(0, consumerAfterMinor),
                currencyCode: code,
                referenceType,
                referenceId,
                idempotencyKey: `usr:${idempotencyKey}`,
                description: `Payment for ${referenceType} ${referenceId}`,
              },
            ],
            { session },
          );
          if (drvWallet && driverCutMinor > 0) {
            await this.walletTxModel.create(
              [
                {
                  walletId: drvWallet._id,
                  journalId: journal._id,
                  entryType: 'credit',
                  category: 'driver_earning',
                  amountMinor: driverCutMinor,
                  balanceAfterMinor: drvWallet.availableBalanceMinor,
                  currencyCode: code,
                  referenceType,
                  referenceId,
                  idempotencyKey: `drv:${idempotencyKey}`,
                  description: `Driver earnings for ${referenceType} ${referenceId}`,
                },
              ],
              { session },
            );
          }
        }
      }
      return;
    }

    // Cash payment: driver collects totalFare cash directly, owes platformFeeMinor commission separately
    if (finalFareMinor > 0 && platformFeeMinor > 0) {
      await this.walletModel.updateOne(
        { ownerType: 'driver', ownerId: driverId, currencyCode: code },
        { $inc: { owedCommissionMinor: platformFeeMinor, version: 1 } },
        { session },
      );
      await this.postBalancedJournal(
        {
          category: `${referenceType}_commission_cash`,
          currencyCode: code,
          referenceType,
          referenceId,
          idempotencyKey: `jrn:${idempotencyKey}`,
          description: `Cash commission accrued for ${referenceType} ${referenceId}`,
          debits: [{ ownerType: 'driver', ownerId: driverId.toString(), accountKind: 'receivable', amountMinor: platformFeeMinor }],
          credits: [{ ownerType: 'platform', ownerId: 'laso', accountKind: 'revenue_commission', amountMinor: platformFeeMinor }],
        },
        session,
      );
    }
  }

  async getWalletSummary(ownerType: 'user' | 'driver', ownerId: string, currencyCode = 'BTN') {
    const uid = new Types.ObjectId(ownerId);
    const wallet = await this.getOrCreateWallet(ownerType, uid, currencyCode);
    const txns = await this.walletTxModel
      .find({ walletId: wallet._id })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean()
      .exec();

    return {
      currencyCode: wallet.currencyCode,
      availableBalanceMinor: wallet.availableBalanceMinor,
      heldBalanceMinor: wallet.heldBalanceMinor,
      owedCommissionMinor: wallet.owedCommissionMinor || 0,
      transactions: txns.map((t) => ({
        id: t._id.toString(),
        entryType: t.entryType,
        category: t.category,
        amountMinor: t.amountMinor,
        balanceAfterMinor: t.balanceAfterMinor,
        currencyCode: t.currencyCode,
        referenceType: t.referenceType,
        referenceId: t.referenceId,
        description: t.description,
        createdAt: (t as unknown as { createdAt: Date }).createdAt,
      })),
    };
  }

  async getConsumerWallet(userId: string, currencyCode = 'BTN') {
    return this.getWalletSummary('user', userId, currencyCode);
  }
}

@ApiTags('Wallet')
@ApiBearerAuth()
@Roles(UserRole.CONSUMER)
@Controller('api/v1/wallet')
export class WalletController {
  constructor(private readonly walletLedger: WalletLedgerService) {}

  @Get()
  @ApiOperation({ summary: 'Get consumer wallet balance and immutable ledger transaction history' })
  getWallet(@CurrentUser() user: AuthenticatedPrincipal, @Query('currency') currency?: string) {
    return this.walletLedger.getConsumerWallet(user.userId, currency || 'BTN');
  }
}

@Module({
  controllers: [WalletController],
  providers: [WalletLedgerService],
  exports: [WalletLedgerService],
})
export class WalletModule {}
