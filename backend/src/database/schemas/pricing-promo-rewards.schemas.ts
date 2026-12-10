import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';
import { PointLocationSubdoc } from './auth-user.schemas';

@Schema({ _id: false })
export class BoundedPlaceSnapshot {
  @Prop({ type: String, required: true })
  address!: string;

  @Prop({ type: String, default: '' })
  name!: string;

  @Prop({ type: String, default: '' })
  city!: string;

  @Prop({ type: String, default: '' })
  countryCode!: string;

  @Prop({ type: PointLocationSubdoc, required: true })
  location!: PointLocationSubdoc;
}

@Schema({ _id: false })
export class ParcelPricingFormulaSubdoc {
  @Prop({ type: Number, required: true })
  baseChargeMinor!: number;

  @Prop({ type: Number, required: true })
  vehicleFixedMinor!: number;

  @Prop({ type: Number, required: true })
  perKmMinor!: number;

  @Prop({ type: Number, required: true })
  perKgMinor!: number;

  @Prop({ type: Number, required: true })
  additionalItemMinor!: number;

  @Prop({ type: Number, required: true })
  per1000Cm3Minor!: number;

  @Prop({ type: Number, required: true })
  intercityPerKmMinor!: number;

  @Prop({ type: Number, required: true })
  longDistancePerKmMinor!: number;

  @Prop({ type: Number, required: true })
  internationalFixedMinor!: number;

  @Prop({ type: Number, required: true })
  internationalPerKmMinor!: number;
}

@Schema({ collection: 'pricing_rules', timestamps: true })
export class PricingRule {
  @Prop({ type: Number, required: true, default: 1 })
  version!: number;

  @Prop({ type: String, required: true, index: true })
  regionSlug!: string;

  @Prop({ type: String, required: true, index: true })
  vehicleCategorySlug!: string;

  @Prop({ type: Number, required: true, index: true }) // 10,11,12,20 or 0 for parcel
  rideType!: number;

  @Prop({ type: String, required: true, uppercase: true })
  currencyCode!: string;

  @Prop({ type: Number, required: true, min: 0 })
  baseFareMinor!: number;

  @Prop({ type: Number, required: true, min: 0 })
  perKmMinor!: number;

  @Prop({ type: Number, default: 0, min: 0 })
  perMinMinor!: number;

  @Prop({ type: Number, required: true, min: 0 })
  minimumFareMinor!: number;

  @Prop({ type: Number, default: 0, min: 0 })
  waitingPerMinMinor!: number;

  @Prop({ type: Number, default: 2000, min: 0 })
  cancellationFeeMinor!: number;

  @Prop({ type: Number, default: 180, min: 0 })
  freeCancelSeconds!: number;

  @Prop({ type: Number, default: 1500, min: 0, max: 5000 }) // 1500 = 15%
  platformFeeBps!: number;

  @Prop({ type: Number, default: 2.5, min: 1.0 })
  surgeMultiplierCap!: number;

  @Prop({ type: ParcelPricingFormulaSubdoc, default: null })
  parcelFormula?: ParcelPricingFormulaSubdoc | null;

  @Prop({ type: Date, default: () => new Date() })
  effectiveFrom!: Date;

  @Prop({ type: Date, default: null })
  effectiveTo?: Date | null;

  @Prop({ type: Boolean, default: true, index: true })
  isActive!: boolean;
}
export type PricingRuleDocument = HydratedDocument<PricingRule>;
export const PricingRuleSchema = SchemaFactory.createForClass(PricingRule);
PricingRuleSchema.index({ regionSlug: 1, vehicleCategorySlug: 1, rideType: 1, isActive: 1, version: -1 });

@Schema({ collection: 'fare_quotes', timestamps: true })
export class FareQuote {
  @Prop({ type: String, required: true, unique: true, index: true })
  quoteId!: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: String, required: true })
  regionSlug!: string;

  @Prop({ type: String, required: true })
  vehicleCategorySlug!: string;

  @Prop({ type: Number, required: true })
  rideType!: number;

  @Prop({ type: BoundedPlaceSnapshot, required: true })
  pickup!: BoundedPlaceSnapshot;

  @Prop({ type: BoundedPlaceSnapshot, required: true })
  destination!: BoundedPlaceSnapshot;

  @Prop({ type: Number, required: true, min: 0 })
  distanceMeters!: number;

  @Prop({ type: Number, required: true, min: 0 })
  durationSeconds!: number;

  @Prop({ type: String, default: '' })
  encodedPolyline!: string;

  @Prop({ type: String, default: 'unknown' })
  routeProvider!: string;

  @Prop({ type: Boolean, default: false })
  isRoadRoute!: boolean;

  @Prop({ type: String, required: true, uppercase: true })
  currencyCode!: string;

  @Prop({ type: SchemaTypes.Mixed, required: true })
  breakdown!: Record<string, number>;

  @Prop({ type: Number, required: true, min: 0 })
  finalFareMinor!: number;

  @Prop({ type: Number, required: true })
  pricingRuleVersion!: number;

  @Prop({ type: String, required: true })
  quoteToken!: string;

  @Prop({ type: Date, required: true })
  expiresAt!: Date;

  @Prop({ type: Date, default: null })
  consumedAt?: Date | null;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Ride', default: null })
  consumedByRideId?: Types.ObjectId | null;
}
export type FareQuoteDocument = HydratedDocument<FareQuote>;
export const FareQuoteSchema = SchemaFactory.createForClass(FareQuote);
FareQuoteSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 3600 });

@Schema({ collection: 'promo_codes', timestamps: true })
export class PromoCode {
  @Prop({ type: String, required: true, unique: true, uppercase: true, trim: true })
  code!: string;

  @Prop({ type: String, required: true })
  title!: string;

  @Prop({ type: String, default: '' })
  description!: string;

  @Prop({ type: String, enum: ['flat', 'percentage'], required: true })
  discountType!: 'flat' | 'percentage';

  @Prop({ type: Number, required: true, min: 1 })
  discountValue!: number;

  @Prop({ type: Number, required: true, min: 0 })
  maxDiscountMinor!: number;

  @Prop({ type: Number, default: 0, min: 0 })
  minFareMinor!: number;

  @Prop({ type: String, required: true, uppercase: true })
  currencyCode!: string;

  @Prop({ type: String, default: null })
  regionSlug?: string | null;

  @Prop({ type: [String], default: [] })
  eligibleCategories!: string[];

  @Prop({ type: Date, required: true })
  validFrom!: Date;

  @Prop({ type: Date, required: true })
  validUntil!: Date;

  @Prop({ type: Number, default: 1000, min: 1 })
  globalMaxUses!: number;

  @Prop({ type: Number, default: 1, min: 1 })
  perUserMaxUses!: number;

  @Prop({ type: Number, default: 0, min: 0 })
  currentUses!: number;

  @Prop({ type: Boolean, default: true, index: true })
  isActive!: boolean;
}
export type PromoCodeDocument = HydratedDocument<PromoCode>;
export const PromoCodeSchema = SchemaFactory.createForClass(PromoCode);

@Schema({ collection: 'promo_redemptions', timestamps: true })
export class PromoRedemption {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'PromoCode', required: true, index: true })
  promoCodeId!: Types.ObjectId;

  @Prop({ type: String, required: true })
  code!: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Ride', default: null })
  rideId?: Types.ObjectId | null;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'ParcelOrder', default: null })
  parcelOrderId?: Types.ObjectId | null;

  @Prop({ type: Number, required: true, min: 0 })
  discountAppliedMinor!: number;

  @Prop({ type: String, enum: ['reserved', 'applied', 'released'], default: 'reserved' })
  status!: 'reserved' | 'applied' | 'released';
}
export type PromoRedemptionDocument = HydratedDocument<PromoRedemption>;
export const PromoRedemptionSchema = SchemaFactory.createForClass(PromoRedemption);
PromoRedemptionSchema.index({ promoCodeId: 1, userId: 1 });
PromoRedemptionSchema.index(
  { promoCodeId: 1, rideId: 1 },
  { unique: true, partialFilterExpression: { rideId: { $type: 'objectId' } } },
);

@Schema({ collection: 'ride_pass_plans', timestamps: true })
export class RidePassPlan {
  @Prop({ type: String, required: true, unique: true, uppercase: true })
  planCode!: string;

  @Prop({ type: String, required: true })
  name!: string;

  @Prop({ type: String, required: true })
  regionSlug!: string;

  @Prop({ type: Number, required: true, min: 1, max: 100 })
  discountPct!: number;

  @Prop({ type: Number, required: true, min: 1 })
  maxRides!: number;

  @Prop({ type: Number, required: true, min: 1 })
  validityDays!: number;

  @Prop({ type: Number, required: true, min: 1 })
  priceMinor!: number;

  @Prop({ type: String, required: true, uppercase: true })
  currencyCode!: string;

  @Prop({ type: Boolean, default: true })
  isActive!: boolean;
}
export type RidePassPlanDocument = HydratedDocument<RidePassPlan>;
export const RidePassPlanSchema = SchemaFactory.createForClass(RidePassPlan);

@Schema({ collection: 'ride_passes', timestamps: true })
export class RidePass {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: String, required: true })
  planCode!: string;

  @Prop({ type: String, required: true })
  regionSlug!: string;

  @Prop({ type: Number, required: true })
  discountPct!: number;

  @Prop({ type: Number, required: true })
  maxRides!: number;

  @Prop({ type: Number, required: true, min: 0 })
  remainingRides!: number;

  @Prop({ type: Number, required: true })
  pricePaidMinor!: number;

  @Prop({ type: String, required: true, uppercase: true })
  currencyCode!: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Payment', default: null })
  paymentId?: Types.ObjectId | null;

  @Prop({ type: Date, required: true })
  startsAt!: Date;

  @Prop({ type: Date, required: true })
  expiresAt!: Date;

  @Prop({ type: String, enum: ['active', 'expired', 'canceled'], default: 'active', index: true })
  status!: 'active' | 'expired' | 'canceled';
}
export type RidePassDocument = HydratedDocument<RidePass>;
export const RidePassSchema = SchemaFactory.createForClass(RidePass);
RidePassSchema.index({ userId: 1, status: 1, expiresAt: -1 });

@Schema({ collection: 'referral_records', timestamps: true })
export class ReferralRecord {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  referrerUserId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, unique: true })
  referredUserId!: Types.ObjectId;

  @Prop({ type: String, required: true })
  referralCode!: string;

  @Prop({ type: String, enum: ['pending', 'qualified', 'rewarded', 'rejected'], default: 'pending' })
  status!: 'pending' | 'qualified' | 'rewarded' | 'rejected';

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Ride', default: null })
  qualifyingRideId?: Types.ObjectId | null;

  @Prop({ type: Number, default: 5000 })
  rewardMinor!: number;

  @Prop({ type: String, default: 'BTN' })
  currencyCode!: string;
}
export type ReferralRecordDocument = HydratedDocument<ReferralRecord>;
export const ReferralRecordSchema = SchemaFactory.createForClass(ReferralRecord);

@Schema({ collection: 'reward_transactions', timestamps: true })
export class RewardTransaction {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: String, enum: ['earn', 'redeem', 'expire'], required: true })
  entryType!: 'earn' | 'redeem' | 'expire';

  @Prop({ type: Number, default: 0 })
  points!: number;

  @Prop({ type: Number, default: 0 })
  coins!: number;

  @Prop({ type: String, required: true })
  reason!: string;

  @Prop({ type: String, default: null })
  referenceId?: string | null;

  @Prop({ type: Date, default: null })
  expiresAt?: Date | null;
}
export type RewardTransactionDocument = HydratedDocument<RewardTransaction>;
export const RewardTransactionSchema = SchemaFactory.createForClass(RewardTransaction);
