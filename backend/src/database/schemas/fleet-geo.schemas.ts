import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';
import {
  DriverOnlineStatus,
  KycStatus,
  ParcelSize,
  RideTypeCode,
  SupportedLocale,
} from '../../contracts/enums';
import { PointLocationSubdoc } from './auth-user.schemas';

@Schema({ collection: 'countries', timestamps: true })
export class Country {
  @Prop({ type: String, required: true, unique: true, uppercase: true })
  iso2!: string;

  @Prop({ type: String, required: true })
  name!: string;

  @Prop({ type: String, required: true })
  callingCode!: string;

  @Prop({ type: String, required: true, uppercase: true })
  currencyCode!: string;

  @Prop({ type: Boolean, default: false })
  smsSupported!: boolean;

  @Prop({ type: Boolean, default: false })
  serviceEnabled!: boolean;
}
export type CountryDocument = HydratedDocument<Country>;
export const CountrySchema = SchemaFactory.createForClass(Country);

@Schema({ collection: 'service_regions', timestamps: true })
export class ServiceRegion {
  @Prop({ type: String, required: true, unique: true, lowercase: true })
  slug!: string;

  @Prop({ type: String, required: true })
  name!: string;

  @Prop({ type: String, required: true, uppercase: true, index: true })
  countryCode!: string;

  @Prop({ type: String, required: true, uppercase: true })
  currencyCode!: string;

  @Prop({ type: String, required: true, default: 'Asia/Thimphu' })
  timezone!: string;

  @Prop({
    type: {
      type: String,
      enum: ['Polygon', 'MultiPolygon'],
      required: true,
    },
    coordinates: { type: SchemaTypes.Mixed, required: true },
  })
  boundary!: { type: 'Polygon' | 'MultiPolygon'; coordinates: unknown };

  @Prop({ type: PointLocationSubdoc, required: true })
  center!: PointLocationSubdoc;

  @Prop({ type: Boolean, default: false })
  crossBorderAllowed!: boolean;

  @Prop({ type: [String], default: [] })
  allowedInternationalCountries!: string[];

  @Prop({ type: [Number], default: [RideTypeCode.DAILY] })
  enabledRideTypes!: number[];

  @Prop({ type: [String], default: [] })
  enabledVehicleSlugs!: string[];

  @Prop({ type: Boolean, default: true })
  parcelEnabled!: boolean;

  @Prop({ type: Boolean, default: false })
  outstationEnabled!: boolean;

  @Prop({ type: Boolean, default: true, index: true })
  isActive!: boolean;
}
export type ServiceRegionDocument = HydratedDocument<ServiceRegion>;
export const ServiceRegionSchema = SchemaFactory.createForClass(ServiceRegion);
ServiceRegionSchema.index({ boundary: '2dsphere' });
ServiceRegionSchema.index({ center: '2dsphere' });

@Schema({ collection: 'vehicle_categories', timestamps: true })
export class VehicleCategory {
  @Prop({ type: String, required: true, unique: true, lowercase: true })
  slug!: string;

  @Prop({ type: String, required: true })
  displayName!: string;

  @Prop({ type: Map, of: String, default: {} })
  localizedNames!: Map<string, string>;

  @Prop({ type: String, enum: ['ride', 'parcel', 'both'], required: true })
  serviceLine!: 'ride' | 'parcel' | 'both';

  @Prop({ type: [Number], default: [RideTypeCode.DAILY] })
  supportedRideTypes!: number[];

  @Prop({ type: Number, default: 4, min: 0 })
  passengerCapacity!: number;

  @Prop({ type: Number, default: 20, min: 0 })
  maxWeightKg!: number;

  @Prop({ type: Number, default: 2, min: 1 })
  maxQuantity!: number;

  @Prop({
    type: { length: Number, width: Number, height: Number },
    default: { length: 40, width: 30, height: 30 },
    _id: false,
  })
  maxDimensionsCm!: { length: number; width: number; height: number };

  @Prop({ type: Number, default: 80000, min: 0 })
  maxCargoVolumeCm3!: number;

  @Prop({ type: String, enum: Object.values(ParcelSize), default: ParcelSize.SMALL })
  maxParcelSize!: ParcelSize;

  @Prop({ type: Boolean, default: false })
  internationalEligible!: boolean;

  @Prop({ type: String, default: 'standard', lowercase: true })
  groupSlug!: string;

  @Prop({ type: String, default: 'Standard' })
  groupName!: string;

  @Prop({ type: Boolean, default: false })
  subscriptionEnabled!: boolean;

  @Prop({ type: String, default: '' })
  imageUrl!: string;

  @Prop({ type: String, default: 'laso-mini' })
  iconKey!: string;

  @Prop({ type: Number, default: 10 })
  sortOrder!: number;

  @Prop({ type: Boolean, default: true, index: true })
  isActive!: boolean;
}
export type VehicleCategoryDocument = HydratedDocument<VehicleCategory>;
export const VehicleCategorySchema = SchemaFactory.createForClass(VehicleCategory);

@Schema({ collection: 'service_categories', timestamps: true })
export class ServiceCategory {
  @Prop({ type: String, required: true, unique: true, lowercase: true })
  slug!: string;

  @Prop({ type: Number, default: null })
  rideTypeCode?: number | null;

  @Prop({ type: String, required: true })
  displayName!: string;

  @Prop({ type: String, default: '' })
  description!: string;

  @Prop({ type: String, enum: ['active', 'coming_soon', 'disabled'], default: 'active' })
  availabilityState!: 'active' | 'coming_soon' | 'disabled';

  @Prop({ type: Boolean, default: true })
  commercialRulesApproved!: boolean;

  @Prop({ type: Number, default: 10 })
  sortOrder!: number;
}
export type ServiceCategoryDocument = HydratedDocument<ServiceCategory>;
export const ServiceCategorySchema = SchemaFactory.createForClass(ServiceCategory);

@Schema({ collection: 'drivers', timestamps: true })
export class Driver {
  @Prop({ type: String, required: true, unique: true, index: true })
  publicId!: string;

  @Prop({ type: String, required: true, unique: true, index: true })
  phoneE164!: string;

  @Prop({ type: String, default: 'BT', uppercase: true })
  countryCode!: string;

  @Prop({ type: String, default: '+975' })
  callingCode!: string;

  @Prop({ type: Boolean, default: false })
  phoneVerified!: boolean;

  @Prop({ type: String, default: null, select: false })
  passwordHash?: string | null;

  @Prop({ type: String, default: '' })
  firstName!: string;

  @Prop({ type: String, default: '' })
  lastName!: string;

  @Prop({ type: String, default: 'LASO Driver' })
  fullName!: string;

  @Prop({ type: String, default: null })
  email?: string | null;

  @Prop({ type: String, default: null })
  avatarUrl?: string | null;

  @Prop({ type: [String], default: [SupportedLocale.EN] })
  languages!: string[];

  @Prop({ type: String, default: '' })
  address!: string;

  @Prop({ type: Number, default: 0, min: 0 })
  experienceYears!: number;

  @Prop({
    type: [{ name: String, phoneE164: String, relationship: String }],
    default: [],
    _id: false,
  })
  emergencyContacts!: Array<{ name: string; phoneE164: string; relationship?: string }>;

  @Prop({
    type: {
      bankName: String,
      accountHolderName: String,
      accountNumberMasked: String,
      branchCode: String,
      verified: { type: Boolean, default: false },
    },
    default: null,
    _id: false,
  })
  bankAccount?: {
    bankName?: string;
    accountHolderName?: string;
    accountNumberMasked?: string;
    branchCode?: string;
    verified?: boolean;
  } | null;

  @Prop({ type: String, enum: Object.values(KycStatus), default: KycStatus.PENDING, index: true })
  kycStatus!: KycStatus;

  @Prop({ type: String, enum: Object.values(KycStatus), default: KycStatus.PENDING, index: true })
  dailyKycStatus!: KycStatus;

  @Prop({ type: String, enum: Object.values(KycStatus), default: KycStatus.NOT_SUBMITTED, index: true })
  outstationKycStatus!: KycStatus;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'DriverSubscription', default: null })
  activeSubscriptionId?: Types.ObjectId | null;

  @Prop({ type: Date, default: null })
  subscriptionExpiresAt?: Date | null;

  @Prop({ type: Boolean, default: false, index: true })
  isTestSynthetic!: boolean;

  @Prop({ type: String, default: null })
  kycRejectionReason?: string | null;

  @Prop({ type: Date, default: null })
  kycReviewedAt?: Date | null;

  @Prop({ type: String, enum: Object.values(DriverOnlineStatus), default: DriverOnlineStatus.OFFLINE, index: true })
  onlineStatus!: DriverOnlineStatus;

  @Prop({
    type: String,
    enum: ['offline', 'available', 'reserved', 'on_trip', 'suspended'],
    default: 'offline',
    index: true,
  })
  availabilityState!: 'offline' | 'available' | 'reserved' | 'on_trip' | 'suspended';

  @Prop({ type: PointLocationSubdoc, default: null })
  currentLocation?: PointLocationSubdoc | null;

  @Prop({ type: Number, default: 0 })
  currentHeading!: number;

  @Prop({ type: Date, default: null })
  locationUpdatedAt?: Date | null;

  @Prop({ type: Number, default: 5.0, min: 1, max: 5 })
  ratingAvg!: number;

  @Prop({ type: Number, default: 0, min: 0 })
  ratingCount!: number;

  @Prop({ type: Number, default: 0, min: 0 })
  totalTrips!: number;

  @Prop({ type: Number, default: 100, min: 0, max: 100 })
  acceptanceRate!: number;

  @Prop({ type: Number, default: 0, min: 0, max: 100 })
  cancellationRate!: number;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Vehicle', default: null })
  activeVehicleId?: Types.ObjectId | null;

  @Prop({ type: [String], default: [] })
  eligibleCategorySlugs!: string[];

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Ride', default: null })
  activeRideId?: Types.ObjectId | null;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'ParcelOrder', default: null })
  activeParcelId?: Types.ObjectId | null;

  @Prop({ type: Number, default: 0, min: 0 })
  activePoolSeatsUsed!: number;

  @Prop({ type: String, default: 'thimphu', index: true })
  serviceRegionSlug!: string;

  @Prop({ type: Boolean, default: false })
  isSuspended!: boolean;

  @Prop({ type: String, default: null })
  suspendedReason?: string | null;

  @Prop({ type: Date, default: null })
  deletionRequestedAt?: Date | null;

  @Prop({ type: String, default: null })
  deletionReason?: string | null;
}
export type DriverDocument = HydratedDocument<Driver>;
export const DriverSchema = SchemaFactory.createForClass(Driver);
DriverSchema.index({ currentLocation: '2dsphere' });
DriverSchema.index({ onlineStatus: 1, kycStatus: 1, serviceRegionSlug: 1, isSuspended: 1 });

@Schema({ collection: 'driver_documents', timestamps: true })
export class DriverVerificationDoc {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Driver', required: true, index: true })
  driverId!: Types.ObjectId;

  @Prop({
    type: String,
    enum: [
      'license',
      'national_id',
      'driver_photo',
      'police_clearance',
      'vehicle_rc',
      'insurance',
      'vehicle_inspection',
      'commercial_permit',
      'bank_passbook',
    ],
    required: true,
  })
  docType!: string;

  @Prop({ type: String, default: '' })
  documentNumberMasked!: string;

  @Prop({ type: String, required: true })
  documentNumberHash!: string;

  @Prop({ type: String, required: true })
  fileKey!: string;

  @Prop({ type: Date, default: null })
  expiryDate?: Date | null;

  @Prop({
    type: String,
    enum: ['pending', 'approved', 'rejected', 'resubmission_required', 'expired'],
    default: 'pending',
    index: true,
  })
  verificationStatus!: 'pending' | 'approved' | 'rejected' | 'resubmission_required' | 'expired';

  @Prop({ type: String, default: null })
  rejectionReason?: string | null;

  @Prop({ type: Number, default: 0 })
  resubmissionCount!: number;

  @Prop({
    type: [{ status: String, rejectionReason: String, reviewedByAdminId: String, reviewedAt: Date }],
    default: [],
    _id: false,
  })
  reviewHistory!: Array<{ status: string; rejectionReason?: string | null; reviewedByAdminId?: string; reviewedAt: Date }>;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'AdminUser', default: null })
  reviewedByAdminId?: Types.ObjectId | null;

  @Prop({ type: Date, default: null })
  reviewedAt?: Date | null;
}
export type DriverVerificationDocDocument = HydratedDocument<DriverVerificationDoc>;
export const DriverVerificationDocSchema = SchemaFactory.createForClass(DriverVerificationDoc);
DriverVerificationDocSchema.index({ driverId: 1, docType: 1 });

@Schema({ collection: 'vehicles', timestamps: true })
export class Vehicle {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Driver', required: true, index: true })
  driverId!: Types.ObjectId;

  @Prop({ type: String, required: true, lowercase: true, index: true })
  categorySlug!: string;

  @Prop({ type: String, required: true, uppercase: true, default: 'BT' })
  countryCode!: string;

  @Prop({ type: String, required: true, uppercase: true, unique: true })
  plateNumber!: string;

  @Prop({ type: String, required: true })
  makeModel!: string;

  @Prop({ type: String, default: 'White' })
  color!: string;

  @Prop({ type: Number, default: 2023 })
  year!: number;

  @Prop({ type: Number, default: 4, min: 1 })
  seatCapacity!: number;

  @Prop({ type: Number, default: 50, min: 0 })
  maxCargoKg!: number;

  @Prop({ type: Number, default: 400000, min: 0 })
  maxCargoVolumeCm3!: number;

  @Prop({ type: { length: Number, width: Number, height: Number }, default: { length: 100, width: 60, height: 50 }, _id: false })
  maxDimensionsCm!: { length: number; width: number; height: number };

  @Prop({ type: String, enum: ['owned', 'leased', 'fleet'], default: 'owned' })
  ownershipType!: 'owned' | 'leased' | 'fleet';

  @Prop({ type: [String], default: ['thimphu'] })
  eligibleRegionSlugs!: string[];

  @Prop({ type: Date, default: null })
  insuranceExpiry?: Date | null;

  @Prop({ type: Date, default: null })
  registrationExpiry?: Date | null;

  @Prop({ type: String, enum: ['pending', 'approved', 'expired', 'rejected'], default: 'pending' })
  inspectionStatus!: 'pending' | 'approved' | 'expired' | 'rejected';

  @Prop({ type: String, default: null })
  rejectionReason?: string | null;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'AdminUser', default: null })
  reviewedByAdminId?: Types.ObjectId | null;

  @Prop({ type: Date, default: null })
  reviewedAt?: Date | null;

  @Prop({ type: Boolean, default: true })
  isActive!: boolean;
}
export type VehicleDocument = HydratedDocument<Vehicle>;
export const VehicleSchema = SchemaFactory.createForClass(Vehicle);

@Schema({ collection: 'driver_locations', timestamps: true })
export class DriverLocation {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Driver', required: true, unique: true })
  driverId!: Types.ObjectId;

  @Prop({ type: PointLocationSubdoc, required: true })
  location!: PointLocationSubdoc;

  @Prop({ type: Number, default: 0 })
  heading!: number;

  @Prop({ type: Number, default: 0 })
  speedMps!: number;

  @Prop({ type: String, default: '' })
  h3Index!: string;

  @Prop({ type: Date, default: () => new Date() })
  recordedAt!: Date;
}
export type DriverLocationDocument = HydratedDocument<DriverLocation>;
export const DriverLocationSchema = SchemaFactory.createForClass(DriverLocation);
DriverLocationSchema.index({ location: '2dsphere' });
DriverLocationSchema.index({ recordedAt: 1 }, { expireAfterSeconds: 3600 });

@Schema({ collection: 'driver_location_history', timestamps: false })
export class DriverLocationHistory {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Driver', required: true, index: true })
  driverId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Ride', default: null, index: true })
  rideId?: Types.ObjectId | null;

  @Prop({ type: PointLocationSubdoc, required: true })
  location!: PointLocationSubdoc;

  @Prop({ type: Number, default: 0 })
  heading!: number;

  @Prop({ type: Number, default: 0 })
  speedMps!: number;

  @Prop({ type: String, default: '' })
  h3Index!: string;

  @Prop({ type: Date, required: true, default: () => new Date() })
  recordedAt!: Date;
}
export type DriverLocationHistoryDocument = HydratedDocument<DriverLocationHistory>;
export const DriverLocationHistorySchema = SchemaFactory.createForClass(DriverLocationHistory);
DriverLocationHistorySchema.index({ rideId: 1, recordedAt: 1 });
DriverLocationHistorySchema.index({ recordedAt: 1 }, { expireAfterSeconds: 90 * 86400 });
