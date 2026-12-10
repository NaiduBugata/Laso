import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';
import { BoundedPlaceSnapshot } from './pricing-promo-rewards.schemas';

@Schema({ collection: 'vehicle_groups', timestamps: true })
export class VehicleGroup {
  @Prop({ type: String, required: true, unique: true, lowercase: true })
  slug!: string;

  @Prop({ type: String, required: true })
  displayName!: string;

  @Prop({ type: String, default: null, lowercase: true })
  parentSlug?: string | null;

  @Prop({ type: Number, default: 10 })
  sortOrder!: number;

  @Prop({ type: [String], default: [] })
  childCategorySlugs!: string[];

  @Prop({ type: [String], default: ['thimphu', 'paro', 'phuentsholing'] })
  regionSlugs!: string[];

  @Prop({ type: Boolean, default: true, index: true })
  isActive!: boolean;
}
export type VehicleGroupDocument = HydratedDocument<VehicleGroup>;
export const VehicleGroupSchema = SchemaFactory.createForClass(VehicleGroup);

@Schema({ _id: false })
export class OutstationPricingConfigSubdoc {
  @Prop({ type: Number, default: 2500, min: 0 })
  oneWayRateMinor!: number;

  @Prop({ type: Number, default: 2200, min: 0 })
  roundTripRateMinor!: number;

  @Prop({ type: String, enum: ['per_km', 'flat_trip'], default: 'per_km' })
  pricingUnit!: 'per_km' | 'flat_trip';

  @Prop({ type: Number, default: 50, min: 0 })
  minimumDistanceKm!: number;

  @Prop({ type: Number, default: 50000, min: 0 })
  driverAllowanceMinor!: number;

  @Prop({ type: Number, default: 80000, min: 0 })
  overnightAllowanceMinor!: number;

  @Prop({ type: String, default: 'actual_at_cost' })
  tollPolicy!: string;

  @Prop({ type: String, default: 'BTN', uppercase: true })
  currencyCode!: string;
}

@Schema({ collection: 'vehicle_models', timestamps: true })
export class VehicleModelCatalog {
  @Prop({ type: String, required: true, trim: true })
  name!: string;

  @Prop({ type: String, required: true, trim: true })
  manufacturer!: string;

  @Prop({ type: String, required: true, trim: true })
  model!: string;

  @Prop({ type: String, required: true, lowercase: true, index: true })
  segmentSlug!: string;

  @Prop({ type: Number, default: 4, min: 2, max: 18 })
  wheels!: number;

  @Prop({ type: String, enum: ['petrol', 'diesel', 'cng', 'electric', 'hybrid', 'other'], default: 'petrol' })
  fuelType!: 'petrol' | 'diesel' | 'cng' | 'electric' | 'hybrid' | 'other';

  @Prop({ type: Number, default: 4, min: 0 })
  passengerCapacity!: number;

  @Prop({ type: Number, default: 50, min: 0 })
  cargoCapacityKg!: number;

  @Prop({ type: String, default: '' })
  imageUrl!: string;

  @Prop({ type: Boolean, default: false, index: true })
  isOutstationModel!: boolean;

  @Prop({ type: OutstationPricingConfigSubdoc, default: null })
  outstationPricing?: OutstationPricingConfigSubdoc | null;

  @Prop({ type: String, enum: ['active', 'inactive', 'archived'], default: 'active', index: true })
  status!: 'active' | 'inactive' | 'archived';
}
export type VehicleModelCatalogDocument = HydratedDocument<VehicleModelCatalog>;
export const VehicleModelCatalogSchema = SchemaFactory.createForClass(VehicleModelCatalog);
VehicleModelCatalogSchema.index({ manufacturer: 1, model: 1, segmentSlug: 1 }, { unique: true });

@Schema({ collection: 'outstation_requests', timestamps: true })
export class OutstationRequest {
  @Prop({ type: String, required: true, unique: true, index: true })
  publicId!: string;

  @Prop({ type: String, enum: ['user', 'driver'], required: true })
  postedByRole!: 'user' | 'driver';

  @Prop({ type: SchemaTypes.ObjectId, required: true, index: true })
  posterId!: Types.ObjectId;

  @Prop({ type: String, required: true, default: 'thimphu', index: true })
  regionSlug!: string;

  @Prop({ type: BoundedPlaceSnapshot, required: true })
  pickup!: BoundedPlaceSnapshot;

  @Prop({ type: BoundedPlaceSnapshot, required: true })
  destination!: BoundedPlaceSnapshot;

  @Prop({ type: Number, default: 0, min: 0 })
  distanceMeters!: number;

  @Prop({ type: Number, default: 0, min: 0 })
  durationSeconds!: number;

  @Prop({ type: Date, required: true })
  scheduledAt!: Date;

  @Prop({ type: String, enum: ['one_way', 'round_trip'], default: 'one_way' })
  tripMode!: 'one_way' | 'round_trip';

  @Prop({ type: String, required: true, lowercase: true })
  requestedVehicleSlug!: string;

  @Prop({ type: Number, default: 1, min: 1 })
  passengerCount!: number;

  @Prop({ type: Number, required: true, min: 0 })
  budgetMinor!: number;

  @Prop({ type: String, required: true, uppercase: true, default: 'BTN' })
  currencyCode!: string;

  @Prop({ type: String, enum: ['created', 'on_hold', 'booked', 'completed', 'cancelled'], default: 'created', index: true })
  status!: 'created' | 'on_hold' | 'booked' | 'completed' | 'cancelled';

  @Prop({ type: SchemaTypes.ObjectId, default: null })
  acceptedBidId?: Types.ObjectId | null;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Ride', default: null })
  bookedRideId?: Types.ObjectId | null;

  @Prop({ type: Boolean, default: false, index: true })
  isTestSynthetic!: boolean;
}
export type OutstationRequestDocument = HydratedDocument<OutstationRequest>;
export const OutstationRequestSchema = SchemaFactory.createForClass(OutstationRequest);

@Schema({ collection: 'outstation_bids', timestamps: true })
export class OutstationBid {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'OutstationRequest', required: true, index: true })
  requestId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Driver', required: true, index: true })
  driverId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Vehicle', default: null })
  vehicleId?: Types.ObjectId | null;

  @Prop({ type: Number, required: true, min: 0 })
  amountMinor!: number;

  @Prop({ type: String, required: true, uppercase: true, default: 'BTN' })
  currencyCode!: string;

  @Prop({ type: Date, required: true })
  estimatedPickupAt!: Date;

  @Prop({ type: Date, required: true })
  expiresAt!: Date;

  @Prop({ type: String, enum: ['pending', 'accepted', 'rejected', 'withdrawn', 'expired'], default: 'pending', index: true })
  status!: 'pending' | 'accepted' | 'rejected' | 'withdrawn' | 'expired';
}
export type OutstationBidDocument = HydratedDocument<OutstationBid>;
export const OutstationBidSchema = SchemaFactory.createForClass(OutstationBid);
OutstationBidSchema.index({ requestId: 1, status: 1 });

@Schema({ collection: 'subscription_plans', timestamps: true })
export class DriverSubscriptionPlan {
  @Prop({ type: String, required: true, unique: true, uppercase: true })
  code!: string;

  @Prop({ type: String, required: true })
  name!: string;

  @Prop({ type: String, default: '' })
  subtitle!: string;

  @Prop({ type: String, default: '' })
  description!: string;

  @Prop({ type: [String], default: [] })
  benefits!: string[];

  @Prop({ type: String, enum: ['daily_segment', 'outstation', 'ads'], required: true, index: true })
  planCategory!: 'daily_segment' | 'outstation' | 'ads';

  @Prop({ type: String, default: null, lowercase: true })
  segmentSlug?: string | null;

  @Prop({ type: String, enum: ['home_page', 'services_page', 'all_pages', 'outstation', null], default: null })
  placement?: string | null;

  @Prop({ type: String, default: 'thimphu' })
  regionSlug!: string;

  @Prop({ type: Number, required: true, min: 1 })
  durationDays!: number;

  @Prop({ type: Number, required: true, min: 0 })
  baseAmountMinor!: number;

  @Prop({ type: Number, default: 0, min: 0 })
  taxMinor!: number;

  @Prop({ type: Number, default: 0, min: 0 })
  feeMinor!: number;

  @Prop({ type: Number, required: true, min: 0 })
  finalAmountMinor!: number;

  @Prop({ type: String, required: true, uppercase: true, default: 'BTN' })
  currencyCode!: string;

  @Prop({ type: Number, default: 10 })
  displayOrder!: number;

  @Prop({ type: Boolean, default: true, index: true })
  isActive!: boolean;

  @Prop({ type: Boolean, default: true })
  appVisible!: boolean;

  @Prop({ type: Boolean, default: true })
  webVisible!: boolean;

  @Prop({ type: Date, default: null })
  archivedAt?: Date | null;
}
export type DriverSubscriptionPlanDocument = HydratedDocument<DriverSubscriptionPlan>;
export const DriverSubscriptionPlanSchema = SchemaFactory.createForClass(DriverSubscriptionPlan);

@Schema({ collection: 'driver_subscriptions', timestamps: true })
export class DriverSubscription {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Driver', required: true, index: true })
  driverId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'DriverSubscriptionPlan', required: true })
  planId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.Mixed, required: true })
  planSnapshot!: Record<string, unknown>;

  @Prop({ type: String, enum: ['daily_segment', 'outstation', 'ads'], required: true })
  planCategory!: 'daily_segment' | 'outstation' | 'ads';

  @Prop({ type: String, default: null })
  segmentSlug?: string | null;

  @Prop({ type: String, enum: ['active', 'expired', 'cancelled'], default: 'active', index: true })
  status!: 'active' | 'expired' | 'cancelled';

  @Prop({ type: Date, required: true })
  startsAt!: Date;

  @Prop({ type: Date, required: true, index: true })
  expiresAt!: Date;

  @Prop({ type: Number, required: true, min: 0 })
  paidAmountMinor!: number;

  @Prop({ type: String, required: true, uppercase: true, default: 'BTN' })
  currencyCode!: string;

  @Prop({ type: String, enum: ['sandbox', 'cash'], default: 'sandbox' })
  paymentMode!: 'sandbox' | 'cash';

  @Prop({ type: Boolean, default: false })
  isTestSynthetic!: boolean;
}
export type DriverSubscriptionDocument = HydratedDocument<DriverSubscription>;
export const DriverSubscriptionSchema = SchemaFactory.createForClass(DriverSubscription);

@Schema({ collection: 'outstation_ads', timestamps: true })
export class OutstationAd {
  @Prop({ type: String, enum: ['driver', 'agency'], required: true })
  advertiserRole!: 'driver' | 'agency';

  @Prop({ type: String, default: '' })
  advertiserId!: string;

  @Prop({ type: String, required: true })
  agencyName!: string;

  @Prop({ type: String, default: '' })
  contactPhone!: string;

  @Prop({ type: String, default: '' })
  contactEmail!: string;

  @Prop({ type: String, required: true })
  title!: string;

  @Prop({ type: String, default: '' })
  description!: string;

  @Prop({ type: String, default: '' })
  imageUrl!: string;

  @Prop({ type: Number, enum: [1, 2, 3], default: 1 })
  adLevel!: 1 | 2 | 3;

  @Prop({ type: String, enum: ['home_page', 'services_page', 'all_pages', 'outstation'], default: 'outstation' })
  placement!: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'DriverSubscriptionPlan', default: null })
  subscriptionPlanId?: Types.ObjectId | null;

  @Prop({ type: String, default: 'BT', uppercase: true })
  countryCode!: string;

  @Prop({ type: String, default: 'thimphu', lowercase: true })
  regionSlug!: string;

  @Prop({ type: Date, required: true })
  startDate!: Date;

  @Prop({ type: Date, required: true, index: true })
  expiryDate!: Date;

  @Prop({ type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true })
  approvalStatus!: 'pending' | 'approved' | 'rejected';

  @Prop({ type: Boolean, default: false })
  isActive!: boolean;

  @Prop({ type: Boolean, default: false })
  riderPlacementSupported!: boolean;

  @Prop({ type: Date, default: null })
  archivedAt?: Date | null;
}
export type OutstationAdDocument = HydratedDocument<OutstationAd>;
export const OutstationAdSchema = SchemaFactory.createForClass(OutstationAd);

@Schema({ collection: 'required_actions', timestamps: true })
export class RequiredActionDef {
  @Prop({ type: String, required: true, unique: true, lowercase: true })
  actionKey!: string;

  @Prop({ type: String, required: true })
  title!: string;

  @Prop({ type: String, default: '' })
  description!: string;

  @Prop({ type: String, enum: ['driver', 'rider', 'vehicle'], default: 'driver', index: true })
  targetAudience!: 'driver' | 'rider' | 'vehicle';

  @Prop({ type: String, default: 'all' })
  serviceScope!: string;

  @Prop({ type: String, default: 'BT', uppercase: true })
  countryCode!: string;

  @Prop({ type: String, default: 'all', lowercase: true })
  regionSlug!: string;

  @Prop({ type: String, enum: ['low', 'medium', 'high', 'critical'], default: 'medium' })
  priority!: 'low' | 'medium' | 'high' | 'critical';

  @Prop({ type: Number, default: 10 })
  displayOrder!: number;

  @Prop({ type: Boolean, default: false })
  blocking!: boolean;

  @Prop({ type: Boolean, default: true, index: true })
  isActive!: boolean;

  @Prop({ type: Date, default: null })
  dueDate?: Date | null;
}
export type RequiredActionDefDocument = HydratedDocument<RequiredActionDef>;
export const RequiredActionDefSchema = SchemaFactory.createForClass(RequiredActionDef);

@Schema({ collection: 'required_action_completions', timestamps: true })
export class RequiredActionCompletion {
  @Prop({ type: String, required: true, index: true })
  actionKey!: string;

  @Prop({ type: String, enum: ['driver', 'rider', 'vehicle'], required: true })
  actorType!: 'driver' | 'rider' | 'vehicle';

  @Prop({ type: String, required: true, index: true })
  actorId!: string;

  @Prop({ type: String, enum: ['pending', 'completed'], default: 'pending' })
  status!: 'pending' | 'completed';

  @Prop({ type: Date, default: null })
  completedAt?: Date | null;

  @Prop({ type: String, default: null })
  verifiedByAdminId?: string | null;
}
export type RequiredActionCompletionDocument = HydratedDocument<RequiredActionCompletion>;
export const RequiredActionCompletionSchema = SchemaFactory.createForClass(RequiredActionCompletion);
RequiredActionCompletionSchema.index({ actionKey: 1, actorType: 1, actorId: 1 }, { unique: true });

@Schema({ collection: 'geo_subdivisions', timestamps: true })
export class GeoSubdivision {
  @Prop({ type: String, required: true, uppercase: true, index: true })
  countryCode!: string;

  @Prop({ type: String, enum: ['state', 'district', 'city'], required: true, index: true })
  level!: 'state' | 'district' | 'city';

  @Prop({ type: String, default: null, lowercase: true })
  parentCode?: string | null;

  @Prop({ type: String, required: true, lowercase: true })
  code!: string;

  @Prop({ type: String, required: true })
  name!: string;

  @Prop({ type: Number, default: null })
  latitude?: number | null;

  @Prop({ type: Number, default: null })
  longitude?: number | null;

  @Prop({ type: String, default: 'Asia/Thimphu' })
  timezone!: string;

  @Prop({ type: Boolean, default: true })
  serviceEnabled!: boolean;

  @Prop({ type: Boolean, default: true })
  isActive!: boolean;

  @Prop({ type: Date, default: null })
  archivedAt?: Date | null;
}
export type GeoSubdivisionDocument = HydratedDocument<GeoSubdivision>;
export const GeoSubdivisionSchema = SchemaFactory.createForClass(GeoSubdivision);
GeoSubdivisionSchema.index({ countryCode: 1, level: 1, code: 1 }, { unique: true });

@Schema({ collection: 'site_contents', timestamps: true })
export class SiteContent {
  @Prop({ type: String, required: true, lowercase: true })
  key!: string;

  @Prop({ type: String, default: 'en', lowercase: true })
  locale!: string;

  @Prop({ type: String, required: true })
  title!: string;

  @Prop({ type: String, required: true })
  body!: string;

  @Prop({ type: String, enum: ['draft', 'published', 'archived'], default: 'draft', index: true })
  status!: 'draft' | 'published' | 'archived';

  @Prop({ type: Number, default: 1 })
  version!: number;

  @Prop({ type: Date, default: () => new Date() })
  effectiveDate!: Date;

  @Prop({ type: String, default: 'system' })
  updatedBy!: string;
}
export type SiteContentDocument = HydratedDocument<SiteContent>;
export const SiteContentSchema = SchemaFactory.createForClass(SiteContent);
SiteContentSchema.index({ key: 1, locale: 1 }, { unique: true });

@Schema({ collection: 'email_templates', timestamps: true })
export class EmailTemplate {
  @Prop({ type: String, required: true, lowercase: true })
  templateKey!: string;

  @Prop({ type: String, required: true })
  name!: string;

  @Prop({ type: String, required: true })
  subject!: string;

  @Prop({ type: String, default: 'en', lowercase: true })
  locale!: string;

  @Prop({ type: String, default: '' })
  headerHtml!: string;

  @Prop({ type: String, required: true })
  bodyHtml!: string;

  @Prop({ type: String, default: '' })
  footerHtml!: string;

  @Prop({ type: String, default: '' })
  plainText!: string;

  @Prop({ type: [String], default: [] })
  variables!: string[];

  @Prop({ type: String, enum: ['draft', 'published'], default: 'draft' })
  status!: 'draft' | 'published';

  @Prop({ type: Number, default: 1 })
  version!: number;

  @Prop({ type: [SchemaTypes.Mixed], default: [] })
  versionsHistory!: Array<{ version: number; subject: string; bodyHtml: string; savedAt: Date }>;

  @Prop({ type: String, default: 'system' })
  updatedBy!: string;
}
export type EmailTemplateDocument = HydratedDocument<EmailTemplate>;
export const EmailTemplateSchema = SchemaFactory.createForClass(EmailTemplate);
EmailTemplateSchema.index({ templateKey: 1, locale: 1 }, { unique: true });

@Schema({ collection: 'operational_logs', timestamps: { createdAt: true, updatedAt: false } })
export class OperationalLog {
  @Prop({ type: String, required: true, index: true })
  category!: string;

  @Prop({ type: String, enum: ['info', 'warn', 'error'], default: 'info', index: true })
  level!: 'info' | 'warn' | 'error';

  @Prop({ type: String, required: true })
  service!: string;

  @Prop({ type: String, required: true })
  event!: string;

  @Prop({ type: String, default: '' })
  requestId!: string;

  @Prop({ type: String, default: '' })
  correlationId!: string;

  @Prop({ type: String, required: true })
  message!: string;

  @Prop({ type: SchemaTypes.Mixed, default: {} })
  safeMetadata!: Record<string, unknown>;

  @Prop({ type: Date, default: () => new Date() })
  createdAt!: Date;
}
export type OperationalLogDocument = HydratedDocument<OperationalLog>;
export const OperationalLogSchema = SchemaFactory.createForClass(OperationalLog);
OperationalLogSchema.index({ category: 1, level: 1, createdAt: -1 });
OperationalLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 86400 });

@Schema({ collection: 'test_generation_runs', timestamps: true })
export class TestGenerationRun {
  @Prop({ type: String, required: true, unique: true, index: true })
  runId!: string;

  @Prop({ type: String, required: true })
  scenario!: string;

  @Prop({ type: String, required: true })
  segmentSlug!: string;

  @Prop({ type: Number, default: 10 })
  rideType!: number;

  @Prop({ type: String, default: 'thimphu' })
  regionSlug!: string;

  @Prop({ type: Number, required: true, min: 1, max: 25 })
  requestedCount!: number;

  @Prop({ type: Number, default: 0 })
  generatedCount!: number;

  @Prop({ type: String, enum: ['completed', 'partial', 'cleaned', 'failed'], default: 'completed' })
  status!: 'completed' | 'partial' | 'cleaned' | 'failed';

  @Prop({ type: [String], default: [] })
  rideIds!: string[];

  @Prop({ type: String, required: true })
  createdByAdminId!: string;

  @Prop({ type: String, default: null })
  errorMessage?: string | null;
}
export type TestGenerationRunDocument = HydratedDocument<TestGenerationRun>;
export const TestGenerationRunSchema = SchemaFactory.createForClass(TestGenerationRun);
