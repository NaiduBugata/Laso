import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

@Schema({ collection: 'wallets', timestamps: true })
export class Wallet {
  @Prop({ type: String, enum: ['user', 'driver', 'platform'], required: true })
  ownerType!: 'user' | 'driver' | 'platform';

  @Prop({ type: SchemaTypes.ObjectId, required: true })
  ownerId!: Types.ObjectId;

  @Prop({ type: String, required: true, uppercase: true })
  currencyCode!: string;

  @Prop({ type: Number, required: true, default: 0, min: 0 })
  availableBalanceMinor!: number;

  @Prop({ type: Number, required: true, default: 0, min: 0 })
  heldBalanceMinor!: number;

  @Prop({ type: Number, required: true, default: 0, min: 0 })
  owedCommissionMinor!: number;

  @Prop({ type: Number, required: true, default: 0 })
  version!: number;
}
export type WalletDocument = HydratedDocument<Wallet>;
export const WalletSchema = SchemaFactory.createForClass(Wallet);
WalletSchema.index({ ownerType: 1, ownerId: 1, currencyCode: 1 }, { unique: true });

@Schema({ collection: 'ledger_accounts', timestamps: true })
export class LedgerAccount {
  @Prop({ type: String, required: true, unique: true })
  accountCode!: string;

  @Prop({ type: String, enum: ['user', 'driver', 'platform', 'gateway', 'tax'], required: true })
  ownerType!: 'user' | 'driver' | 'platform' | 'gateway' | 'tax';

  @Prop({ type: String, required: true })
  ownerId!: string;

  @Prop({
    type: String,
    enum: ['available', 'held', 'clearing', 'revenue_commission', 'tax_payable', 'driver_payable', 'receivable'],
    required: true,
  })
  accountKind!: string;

  @Prop({ type: String, required: true, uppercase: true })
  currencyCode!: string;

  @Prop({ type: Number, required: true, default: 0 })
  balanceMinor!: number;
}
export type LedgerAccountDocument = HydratedDocument<LedgerAccount>;
export const LedgerAccountSchema = SchemaFactory.createForClass(LedgerAccount);
LedgerAccountSchema.index({ ownerType: 1, ownerId: 1, accountKind: 1, currencyCode: 1 }, { unique: true });

@Schema({ _id: false })
export class LedgerEntrySubdoc {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'LedgerAccount', required: true })
  accountId!: Types.ObjectId;

  @Prop({ type: String, required: true })
  accountCode!: string;

  @Prop({ type: String, enum: ['debit', 'credit'], required: true })
  direction!: 'debit' | 'credit';

  @Prop({ type: Number, required: true, min: 1 })
  amountMinor!: number;
}

@Schema({ collection: 'ledger_journals', timestamps: true })
export class LedgerJournal {
  @Prop({ type: String, required: true, unique: true })
  journalNumber!: string;

  @Prop({ type: String, required: true, index: true })
  category!: string;

  @Prop({ type: String, required: true, uppercase: true })
  currencyCode!: string;

  @Prop({ type: String, required: true })
  referenceType!: string;

  @Prop({ type: String, required: true })
  referenceId!: string;

  @Prop({ type: String, required: true, unique: true })
  idempotencyKey!: string;

  @Prop({ type: String, default: '' })
  description!: string;

  @Prop({ type: [LedgerEntrySubdoc], required: true })
  entries!: LedgerEntrySubdoc[];

  @Prop({ type: Boolean, default: false, index: true })
  isTestSynthetic!: boolean;
}
export type LedgerJournalDocument = HydratedDocument<LedgerJournal>;
export const LedgerJournalSchema = SchemaFactory.createForClass(LedgerJournal);
LedgerJournalSchema.index({ referenceType: 1, referenceId: 1 });

@Schema({ collection: 'wallet_transactions', timestamps: true })
export class WalletTransaction {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Wallet', required: true, index: true })
  walletId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'LedgerJournal', required: true })
  journalId!: Types.ObjectId;

  @Prop({ type: String, enum: ['credit', 'debit', 'hold', 'release'], required: true })
  entryType!: 'credit' | 'debit' | 'hold' | 'release';

  @Prop({ type: String, required: true })
  category!: string;

  @Prop({ type: Number, required: true, min: 1 })
  amountMinor!: number;

  @Prop({ type: Number, required: true, min: 0 })
  balanceAfterMinor!: number;

  @Prop({ type: String, required: true, uppercase: true })
  currencyCode!: string;

  @Prop({ type: String, required: true })
  referenceType!: string;

  @Prop({ type: String, required: true })
  referenceId!: string;

  @Prop({ type: String, required: true })
  idempotencyKey!: string;

  @Prop({ type: String, default: '' })
  description!: string;
}
export type WalletTransactionDocument = HydratedDocument<WalletTransaction>;
export const WalletTransactionSchema = SchemaFactory.createForClass(WalletTransaction);
WalletTransactionSchema.index({ walletId: 1, createdAt: -1 });
WalletTransactionSchema.index({ walletId: 1, idempotencyKey: 1 }, { unique: true });

@Schema({ collection: 'payments', timestamps: true })
export class Payment {
  @Prop({ type: String, required: true, unique: true, index: true })
  publicId!: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: String, enum: ['ride', 'parcel', 'wallet_topup', 'ride_pass'], required: true })
  entityType!: 'ride' | 'parcel' | 'wallet_topup' | 'ride_pass';

  @Prop({ type: String, required: true })
  entityId!: string;

  @Prop({ type: String, required: true })
  gateway!: string;

  @Prop({ type: String, default: null })
  gatewayOrderId?: string | null;

  @Prop({ type: String, default: null })
  gatewayPaymentId?: string | null;

  @Prop({ type: Number, required: true, min: 1 })
  amountMinor!: number;

  @Prop({ type: String, required: true, uppercase: true })
  currencyCode!: string;

  @Prop({ type: String, enum: ['initiated', 'authorized', 'captured', 'failed', 'refunded'], default: 'initiated', index: true })
  status!: 'initiated' | 'authorized' | 'captured' | 'failed' | 'refunded';

  @Prop({ type: String, required: true, unique: true })
  idempotencyKey!: string;

  @Prop({ type: SchemaTypes.Mixed, default: {} })
  metadata!: Record<string, unknown>;

  @Prop({ type: String, enum: ['live', 'sandbox', 'cash'], default: 'sandbox', index: true })
  paymentMode!: 'live' | 'sandbox' | 'cash';

  @Prop({ type: Boolean, default: false, index: true })
  isTestSynthetic!: boolean;
}
export type PaymentDocument = HydratedDocument<Payment>;
export const PaymentSchema = SchemaFactory.createForClass(Payment);
PaymentSchema.index(
  { gateway: 1, gatewayPaymentId: 1 },
  { unique: true, partialFilterExpression: { gatewayPaymentId: { $type: 'string' } } },
);

@Schema({ collection: 'refunds', timestamps: true })
export class Refund {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Payment', required: true, index: true })
  paymentId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true })
  userId!: Types.ObjectId;

  @Prop({ type: Number, required: true, min: 1 })
  amountMinor!: number;

  @Prop({ type: String, required: true, uppercase: true })
  currencyCode!: string;

  @Prop({ type: String, required: true })
  reason!: string;

  @Prop({ type: String, enum: ['pending', 'succeeded', 'failed'], default: 'pending' })
  status!: 'pending' | 'succeeded' | 'failed';

  @Prop({ type: String, default: null })
  gatewayRefundId?: string | null;

  @Prop({ type: String, required: true, unique: true })
  idempotencyKey!: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'AdminUser', default: null })
  processedByAdminId?: Types.ObjectId | null;
}
export type RefundDocument = HydratedDocument<Refund>;
export const RefundSchema = SchemaFactory.createForClass(Refund);

@Schema({ collection: 'driver_payouts', timestamps: true })
export class DriverPayout {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Driver', required: true, index: true })
  driverId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Wallet', required: true })
  walletId!: Types.ObjectId;

  @Prop({ type: Number, required: true, min: 1 })
  amountMinor!: number;

  @Prop({ type: String, required: true, uppercase: true })
  currencyCode!: string;

  @Prop({ type: String, default: 'XXXX' })
  bankAccountLast4!: string;

  @Prop({ type: String, default: null })
  transferReference?: string | null;

  @Prop({ type: String, enum: ['queued', 'approved', 'processing', 'completed', 'rejected', 'failed'], default: 'queued', index: true })
  status!: 'queued' | 'approved' | 'processing' | 'completed' | 'rejected' | 'failed';

  @Prop({ type: String, required: true, unique: true })
  idempotencyKey!: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'AdminUser', default: null })
  approvedByAdminId?: Types.ObjectId | null;

  @Prop({ type: String, default: null })
  rejectionReason?: string | null;

  @Prop({ type: Date, default: null })
  completedAt?: Date | null;
}
export type DriverPayoutDocument = HydratedDocument<DriverPayout>;
export const DriverPayoutSchema = SchemaFactory.createForClass(DriverPayout);

@Schema({ collection: 'webhook_events', timestamps: true })
export class WebhookEvent {
  @Prop({ type: String, required: true })
  gateway!: string;

  @Prop({ type: String, required: true })
  eventId!: string;

  @Prop({ type: String, required: true })
  eventType!: string;

  @Prop({ type: Boolean, required: true })
  signatureVerified!: boolean;

  @Prop({ type: SchemaTypes.Mixed, default: {} })
  payload!: Record<string, unknown>;

  @Prop({ type: String, enum: ['received', 'processed', 'ignored', 'failed'], default: 'received' })
  status!: 'received' | 'processed' | 'ignored' | 'failed';

  @Prop({ type: Date, default: null })
  processedAt?: Date | null;
}
export type WebhookEventDocument = HydratedDocument<WebhookEvent>;
export const WebhookEventSchema = SchemaFactory.createForClass(WebhookEvent);
WebhookEventSchema.index({ gateway: 1, eventId: 1 }, { unique: true });
