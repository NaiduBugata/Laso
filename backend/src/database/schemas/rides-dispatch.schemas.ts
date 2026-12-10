import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';
import { PaymentMethod, PaymentStatus, RideStatusCode, RideStatusName, RideTypeCode } from '../../contracts/enums';
import { BoundedPlaceSnapshot } from './pricing-promo-rewards.schemas';
import { PointLocationSubdoc } from './auth-user.schemas';

@Schema({ _id: false })
export class FareBreakdownSubdoc {
  @Prop({ type: Number, default: 0 })
  baseFareMinor!: number;

  @Prop({ type: Number, default: 0 })
  distanceFareMinor!: number;

  @Prop({ type: Number, default: 0 })
  timeFareMinor!: number;

  @Prop({ type: Number, default: 0 })
  surgeMinor!: number;

  @Prop({ type: Number, default: 0 })
  discountMinor!: number;

  @Prop({ type: Number, default: 0 })
  taxMinor!: number;

  @Prop({ type: Number, default: 0 })
  platformFeeMinor!: number;

  @Prop({ type: Number, default: 0 })
  driverCutMinor!: number;

  @Prop({ type: Number, default: 0 })
  totalFareMinor!: number;
}

@Schema({ collection: 'rides', timestamps: true })
export class Ride {
  @Prop({ type: String, required: true, unique: true, index: true })
  publicId!: string;

  @Prop({ type: String, required: true, unique: true })
  rideNumber!: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Driver', default: null, index: true })
  driverId?: Types.ObjectId | null;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Vehicle', default: null })
  vehicleId?: Types.ObjectId | null;

  @Prop({ type: String, required: true })
  vehicleCategorySlug!: string;

  @Prop({ type: String, required: true })
  regionSlug!: string;

  @Prop({ type: Number, enum: [RideTypeCode.DAILY, RideTypeCode.RENTAL, RideTypeCode.OUTSTATION, RideTypeCode.POOL], required: true })
  rideType!: number;

  @Prop({ type: Number, required: true, default: RideStatusCode.REQUESTED, index: true })
  statusCode!: number;

  @Prop({ type: String, enum: Object.values(RideStatusName), required: true, default: RideStatusName.REQUESTED })
  statusName!: RideStatusName;

  @Prop({ type: BoundedPlaceSnapshot, required: true })
  pickup!: BoundedPlaceSnapshot;

  @Prop({ type: BoundedPlaceSnapshot, required: true })
  destination!: BoundedPlaceSnapshot;

  @Prop({ type: String, default: '' })
  encodedPolyline!: string;

  @Prop({ type: String, default: 'unknown' })
  routeProvider!: string;

  @Prop({ type: Boolean, default: false })
  isRoadRoute!: boolean;

  @Prop({ type: Number, required: true, min: 0 })
  estimatedDistanceMeters!: number;

  @Prop({ type: Number, required: true, min: 0 })
  estimatedDurationSeconds!: number;

  @Prop({ type: Number, default: null })
  actualDistanceMeters?: number | null;

  @Prop({ type: Number, default: null })
  actualDurationSeconds?: number | null;

  @Prop({ type: String, required: true, uppercase: true })
  currencyCode!: string;

  @Prop({ type: Number, required: true, min: 0 })
  quotedFareMinor!: number;

  @Prop({ type: Number, default: 0, min: 0 })
  discountMinor!: number;

  @Prop({ type: Number, required: true, min: 0 })
  finalFareMinor!: number;

  @Prop({ type: Number, default: 0, min: 0 })
  platformFeeMinor!: number;

  @Prop({ type: Number, default: 0, min: 0 })
  driverCutMinor!: number;

  @Prop({ type: Number, default: 0, min: 0 })
  cancellationFeeMinor!: number;

  @Prop({ type: FareBreakdownSubdoc, required: true })
  fareBreakdown!: FareBreakdownSubdoc;

  @Prop({ type: Number, required: true, default: 1 })
  pricingRuleVersion!: number;

  @Prop({ type: String, default: null })
  promoCode?: string | null;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'RidePass', default: null })
  ridePassId?: Types.ObjectId | null;

  @Prop({ type: String, enum: Object.values(PaymentMethod), default: PaymentMethod.CASH })
  paymentMethod!: PaymentMethod;

  @Prop({ type: String, enum: Object.values(PaymentStatus), default: PaymentStatus.PENDING })
  paymentStatus!: PaymentStatus;

  @Prop({ type: String, required: true })
  startOtpHash!: string;

  @Prop({ type: String, required: true })
  startOtpEnc!: string;

  @Prop({ type: Number, default: 0 })
  startOtpAttempts!: number;

  @Prop({ type: Number, default: 1 })
  sequenceNumber!: number;

  @Prop({ type: String, default: null })
  cancelReasonCode?: string | null;

  @Prop({ type: String, enum: ['user', 'driver', 'system', 'admin', null], default: null })
  canceledBy?: string | null;

  @Prop({
    type: { isSelf: Boolean, name: String, phoneE164: String },
    default: { isSelf: true },
    _id: false,
  })
  riderContact!: { isSelf: boolean; name?: string; phoneE164?: string };

  @Prop({ type: String, required: true })
  idempotencyKey!: string;

  @Prop({ type: Date, default: () => new Date() })
  requestedAt!: Date;

  @Prop({ type: Date, default: null })
  acceptedAt?: Date | null;

  @Prop({ type: Date, default: null })
  arrivedAt?: Date | null;

  @Prop({ type: Date, default: null })
  startedAt?: Date | null;

  @Prop({ type: Date, default: null })
  completedAt?: Date | null;

  @Prop({ type: Date, default: null })
  canceledAt?: Date | null;

  @Prop({ type: Boolean, default: false, index: true })
  isTestSynthetic!: boolean;

  @Prop({ type: String, default: null })
  testRunId?: string | null;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'OutstationRequest', default: null })
  outstationRequestId?: Types.ObjectId | null;

  @Prop({ type: Number, default: 4, min: 1 })
  poolTotalSeats!: number;

  @Prop({ type: Number, default: 1, min: 1 })
  poolBookedSeats!: number;

  @Prop({ type: Number, default: 1, min: 1 })
  poolPassengerCount!: number;

  @Prop({ type: Number, default: 0 })
  version!: number;
}
export type RideDocument = HydratedDocument<Ride>;
export const RideSchema = SchemaFactory.createForClass(Ride);
RideSchema.index({ userId: 1, requestedAt: -1 });
RideSchema.index({ driverId: 1, statusCode: 1 });
RideSchema.index({ userId: 1, idempotencyKey: 1 }, { unique: true });
RideSchema.index({ 'pickup.location': '2dsphere' });
RideSchema.index({ 'destination.location': '2dsphere' });

@Schema({ collection: 'ride_dispatch_offers', timestamps: true })
export class RideDispatchOffer {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Ride', required: true, index: true })
  rideId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Driver', required: true, index: true })
  driverId!: Types.ObjectId;

  @Prop({ type: Number, required: true, min: 1 })
  waveNumber!: number;

  @Prop({ type: Number, required: true, min: 0 })
  distanceToPickupMeters!: number;

  @Prop({ type: Number, default: 0, min: 0 })
  estimatedArrivalSeconds!: number;

  @Prop({
    type: String,
    enum: ['sent', 'accepted', 'rejected', 'expired', 'superseded'],
    default: 'sent',
    index: true,
  })
  offerStatus!: 'sent' | 'accepted' | 'rejected' | 'expired' | 'superseded';

  @Prop({ type: Date, required: true, index: true })
  expiresAt!: Date;

  @Prop({ type: Date, default: null })
  respondedAt?: Date | null;
}
export type RideDispatchOfferDocument = HydratedDocument<RideDispatchOffer>;
export const RideDispatchOfferSchema = SchemaFactory.createForClass(RideDispatchOffer);
RideDispatchOfferSchema.index({ rideId: 1, driverId: 1, waveNumber: 1 }, { unique: true });
RideDispatchOfferSchema.index({ driverId: 1, offerStatus: 1, expiresAt: 1 });

@Schema({ collection: 'ride_state_events', timestamps: true })
export class RideStateEvent {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Ride', required: true, index: true })
  rideId!: Types.ObjectId;

  @Prop({ type: Number, required: true })
  fromStatusCode!: number;

  @Prop({ type: Number, required: true })
  toStatusCode!: number;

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
export type RideStateEventDocument = HydratedDocument<RideStateEvent>;
export const RideStateEventSchema = SchemaFactory.createForClass(RideStateEvent);
RideStateEventSchema.index({ rideId: 1, sequenceNumber: 1 }, { unique: true });

@Schema({ collection: 'ride_reviews', timestamps: true })
export class RideReview {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Ride', required: true, index: true })
  rideId!: Types.ObjectId;

  @Prop({ type: String, enum: ['user', 'driver'], required: true })
  reviewerRole!: 'user' | 'driver';

  @Prop({ type: SchemaTypes.ObjectId, required: true })
  reviewerId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, required: true })
  revieweeId!: Types.ObjectId;

  @Prop({ type: Number, required: true, min: 1, max: 5 })
  rating!: number;

  @Prop({ type: [String], default: [] })
  tags!: string[];

  @Prop({ type: String, default: '' })
  comment!: string;
}
export type RideReviewDocument = HydratedDocument<RideReview>;
export const RideReviewSchema = SchemaFactory.createForClass(RideReview);
RideReviewSchema.index({ rideId: 1, reviewerRole: 1 }, { unique: true });
