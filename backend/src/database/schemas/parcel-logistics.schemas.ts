import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';
import { ParcelDistanceScope, ParcelSize, ParcelStatus, ParcelVehicleType, PaymentMethod, PaymentStatus } from '../../contracts/enums';
import { BoundedPlaceSnapshot } from './pricing-promo-rewards.schemas';
import { PointLocationSubdoc } from './auth-user.schemas';

@Schema({ _id: false })
export class ParcelItemEntrySubdoc {
  @Prop({ type: String, required: true, trim: true })
  label!: string;

  @Prop({ type: Number, required: true, min: 1 })
  quantity!: number;

  @Prop({ type: Number, required: true, min: 0.01 })
  weightKg!: number;

  @Prop({ type: String, enum: Object.values(ParcelSize), required: true })
  size!: ParcelSize;

  @Prop({ type: Number, required: true, min: 1 })
  lengthCm!: number;

  @Prop({ type: Number, required: true, min: 1 })
  widthCm!: number;

  @Prop({ type: Number, required: true, min: 1 })
  heightCm!: number;
}

@Schema({ _id: false })
export class ParcelFareBreakdownSubdoc {
  @Prop({ type: Number, required: true })
  distanceKm!: number;

  @Prop({ type: Number, required: true })
  baseChargeMinor!: number;

  @Prop({ type: Number, required: true })
  vehicleChargeMinor!: number;

  @Prop({ type: Number, required: true })
  distanceChargeMinor!: number;

  @Prop({ type: Number, required: true })
  weightChargeMinor!: number;

  @Prop({ type: Number, required: true })
  additionalItemChargeMinor!: number;

  @Prop({ type: Number, required: true })
  volumeChargeMinor!: number;

  @Prop({ type: Number, required: true })
  distanceScopeSurchargeMinor!: number;

  @Prop({ type: Number, required: true })
  internationalSurchargeMinor!: number;

  @Prop({ type: Number, required: true })
  totalMinor!: number;
}

@Schema({ collection: 'parcel_orders', timestamps: true })
export class ParcelOrder {
  @Prop({ type: String, required: true, unique: true, index: true })
  publicId!: string;

  @Prop({ type: String, required: true, unique: true, index: true })
  trackingCode!: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Driver', default: null, index: true })
  driverId?: Types.ObjectId | null;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Vehicle', default: null })
  vehicleId?: Types.ObjectId | null;

  @Prop({ type: String, enum: Object.values(ParcelVehicleType), required: true })
  vehicleType!: ParcelVehicleType;

  @Prop({ type: String, required: true })
  regionSlug!: string;

  @Prop({ type: String, enum: Object.values(ParcelDistanceScope), required: true })
  distanceScope!: ParcelDistanceScope;

  @Prop({ type: String, enum: Object.values(ParcelStatus), default: ParcelStatus.CREATED, index: true })
  status!: ParcelStatus;

  @Prop({ type: BoundedPlaceSnapshot, required: true })
  pickup!: BoundedPlaceSnapshot;

  @Prop({ type: BoundedPlaceSnapshot, required: true })
  destination!: BoundedPlaceSnapshot;

  @Prop({ type: String, required: true, trim: true })
  senderName!: string;

  @Prop({ type: String, required: true })
  senderPhoneE164!: string;

  @Prop({ type: String, required: true, trim: true })
  recipientName!: string;

  @Prop({ type: String, required: true })
  recipientPhoneE164!: string;

  @Prop({ type: [ParcelItemEntrySubdoc], required: true })
  shipmentEntries!: ParcelItemEntrySubdoc[];

  @Prop({ type: Number, required: true, min: 1 })
  quantity!: number;

  @Prop({ type: Number, required: true, min: 0.01 })
  totalWeightKg!: number;

  @Prop({ type: Number, required: true, min: 1 })
  totalVolumeCm3!: number;

  @Prop({ type: Number, required: true, min: 0.01 })
  chargeableWeightKg!: number;

  @Prop({ type: { lengthCm: Number, widthCm: Number, heightCm: Number }, required: true, _id: false })
  maxItemDimensionsCm!: { lengthCm: number; widthCm: number; heightCm: number };

  @Prop({ type: Boolean, default: false })
  isFragile!: boolean;

  @Prop({ type: String, default: '' })
  specialHandling!: string;

  @Prop({ type: Number, default: 0, min: 0 })
  declaredValueMinor!: number;

  @Prop({ type: String, default: '' })
  commodityCategory!: string;

  @Prop({ type: String, default: '' })
  customsInformation!: string;

  @Prop({ type: String, default: null })
  pickupCountryCode?: string | null;

  @Prop({ type: String, default: null })
  destinationCountryCode?: string | null;

  @Prop({ type: String, required: true, uppercase: true })
  currencyCode!: string;

  @Prop({ type: ParcelFareBreakdownSubdoc, required: true })
  fareBreakdown!: ParcelFareBreakdownSubdoc;

  @Prop({ type: Number, required: true, min: 0 })
  totalFareMinor!: number;

  @Prop({ type: Number, default: 0, min: 0 })
  platformFeeMinor!: number;

  @Prop({ type: Number, default: 0, min: 0 })
  driverCutMinor!: number;

  @Prop({ type: String, enum: [PaymentMethod.CASH, PaymentMethod.WALLET, PaymentMethod.CARD, PaymentMethod.UPI], default: PaymentMethod.CASH })
  paymentMethod!: PaymentMethod;

  @Prop({ type: String, enum: Object.values(PaymentStatus), default: PaymentStatus.PENDING })
  paymentStatus!: PaymentStatus;

  @Prop({ type: String, required: true })
  pickupOtpHash!: string;

  @Prop({ type: String, required: true })
  pickupOtpEnc!: string;

  @Prop({ type: Number, default: 0 })
  pickupOtpAttempts!: number;

  @Prop({ type: String, required: true })
  deliveryOtpHash!: string;

  @Prop({ type: String, required: true })
  deliveryOtpEnc!: string;

  @Prop({ type: Number, default: 0 })
  deliveryOtpAttempts!: number;

  @Prop({ type: [String], default: [] })
  proofOfPickupPhotoKeys!: string[];

  @Prop({ type: [String], default: [] })
  podPhotoKeys!: string[];

  @Prop({ type: Number, default: 1 })
  sequenceNumber!: number;

  @Prop({ type: String, default: '' })
  encodedPolyline!: string;

  @Prop({ type: String, default: 'unknown' })
  routeProvider!: string;

  @Prop({ type: Boolean, default: false })
  isRoadRoute!: boolean;

  @Prop({ type: String, required: true })
  idempotencyKey!: string;

  @Prop({ type: Date, default: null })
  matchedAt?: Date | null;

  @Prop({ type: Date, default: null })
  pickedUpAt?: Date | null;

  @Prop({ type: Date, default: null })
  inTransitAt?: Date | null;

  @Prop({ type: Date, default: null })
  deliveredAt?: Date | null;

  @Prop({ type: Date, default: null })
  cancelledAt?: Date | null;

  @Prop({ type: String, default: null })
  failureReason?: string | null;

  @Prop({ type: Date, default: null })
  failedAt?: Date | null;

  @Prop({ type: String, default: null })
  returnReason?: string | null;

  @Prop({ type: Date, default: null })
  returnedAt?: Date | null;
}
export type ParcelOrderDocument = HydratedDocument<ParcelOrder>;
export const ParcelOrderSchema = SchemaFactory.createForClass(ParcelOrder);
ParcelOrderSchema.index({ userId: 1, createdAt: -1 });
ParcelOrderSchema.index({ driverId: 1, status: 1 });
ParcelOrderSchema.index({ userId: 1, idempotencyKey: 1 }, { unique: true });
ParcelOrderSchema.index({ 'pickup.location': '2dsphere' });
ParcelOrderSchema.index({ 'destination.location': '2dsphere' });

@Schema({ collection: 'parcel_dispatch_offers', timestamps: true })
export class ParcelDispatchOffer {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'ParcelOrder', required: true, index: true })
  parcelId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Driver', required: true, index: true })
  driverId!: Types.ObjectId;

  @Prop({ type: Number, required: true })
  waveNumber!: number;

  @Prop({ type: String, enum: ['sent', 'accepted', 'rejected', 'expired', 'superseded'], default: 'sent', index: true })
  offerStatus!: 'sent' | 'accepted' | 'rejected' | 'expired' | 'superseded';

  @Prop({ type: Date, required: true })
  expiresAt!: Date;

  @Prop({ type: Date, default: null })
  respondedAt?: Date | null;
}
export type ParcelDispatchOfferDocument = HydratedDocument<ParcelDispatchOffer>;
export const ParcelDispatchOfferSchema = SchemaFactory.createForClass(ParcelDispatchOffer);
ParcelDispatchOfferSchema.index({ parcelId: 1, driverId: 1, waveNumber: 1 }, { unique: true });

@Schema({ collection: 'parcel_state_events', timestamps: true })
export class ParcelStateEvent {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'ParcelOrder', required: true, index: true })
  parcelId!: Types.ObjectId;

  @Prop({ type: String, required: true })
  fromStatus!: string;

  @Prop({ type: String, required: true })
  toStatus!: string;

  @Prop({ type: String, enum: ['user', 'driver', 'system', 'admin'], required: true })
  actorType!: 'user' | 'driver' | 'system' | 'admin';

  @Prop({ type: String, required: true })
  actorId!: string;

  @Prop({ type: PointLocationSubdoc, default: null })
  location?: PointLocationSubdoc | null;

  @Prop({ type: Number, required: true })
  sequenceNumber!: number;

  @Prop({ type: SchemaTypes.Mixed, default: {} })
  metadata!: Record<string, unknown>;
}
export type ParcelStateEventDocument = HydratedDocument<ParcelStateEvent>;
export const ParcelStateEventSchema = SchemaFactory.createForClass(ParcelStateEvent);
ParcelStateEventSchema.index({ parcelId: 1, sequenceNumber: 1 }, { unique: true });

@Schema({ collection: 'parcel_claims', timestamps: true })
export class ParcelClaim {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'ParcelOrder', required: true, index: true })
  parcelId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: String, enum: ['damage', 'loss', 'delay', 'overcharge'], required: true })
  claimType!: 'damage' | 'loss' | 'delay' | 'overcharge';

  @Prop({ type: String, required: true })
  description!: string;

  @Prop({ type: [String], default: [] })
  evidencePhotoKeys!: string[];

  @Prop({ type: Number, default: 0, min: 0 })
  claimedAmountMinor!: number;

  @Prop({ type: Number, default: 0, min: 0 })
  approvedAmountMinor!: number;

  @Prop({ type: String, default: 'BTN' })
  currencyCode!: string;

  @Prop({ type: String, enum: ['submitted', 'under_review', 'approved', 'rejected', 'paid'], default: 'submitted', index: true })
  status!: 'submitted' | 'under_review' | 'approved' | 'rejected' | 'paid';

  @Prop({ type: String, default: null })
  resolutionNotes?: string | null;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'AdminUser', default: null })
  reviewedByAdminId?: Types.ObjectId | null;

  @Prop({ type: Date, default: null })
  resolvedAt?: Date | null;
}
export type ParcelClaimDocument = HydratedDocument<ParcelClaim>;
export const ParcelClaimSchema = SchemaFactory.createForClass(ParcelClaim);
