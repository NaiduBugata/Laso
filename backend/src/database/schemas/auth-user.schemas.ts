import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';
import { GeoJsonPoint } from '../../contracts/geo.types';
import { SupportedLocale, UserRole } from '../../contracts/enums';

@Schema({ _id: false })
export class PointLocationSubdoc implements GeoJsonPoint {
  @Prop({ type: String, enum: ['Point'], required: true, default: 'Point' })
  type: 'Point' = 'Point';

  @Prop({ type: [Number], required: true })
  coordinates!: [number, number]; // [longitude, latitude]
}

@Schema({ collection: 'users', timestamps: true })
export class User {
  @Prop({ type: String, required: true, unique: true, index: true })
  publicId!: string;

  @Prop({ type: String, required: true, unique: true, index: true })
  phoneE164!: string;

  @Prop({ type: Boolean, default: false })
  phoneVerified!: boolean;

  @Prop({ type: String, default: null, select: false })
  passwordHash?: string | null;

  @Prop({ type: String, required: true, uppercase: true, default: 'BT' })
  countryCode!: string;

  @Prop({ type: String, required: true, default: '+975' })
  callingCode!: string;

  @Prop({ type: String, required: true })
  nationalNumber!: string;

  @Prop({ type: String, trim: true, default: '' })
  firstName!: string;

  @Prop({ type: String, trim: true, default: '' })
  lastName!: string;

  @Prop({ type: String, trim: true, default: 'LASO User' })
  fullName!: string;

  @Prop({ type: String, trim: true, lowercase: true })
  email?: string;

  @Prop({ type: Boolean, default: false })
  emailVerified!: boolean;

  @Prop({ type: String, default: null })
  avatarUrl?: string | null;

  @Prop({ type: String, enum: Object.values(SupportedLocale), default: SupportedLocale.EN })
  preferredLocale!: SupportedLocale;

  @Prop({ type: String, required: true, unique: true, index: true })
  referralCode!: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', default: null })
  referredByUserId?: Types.ObjectId | null;

  @Prop({ type: Number, default: 0, min: 0 })
  rewardPoints!: number;

  @Prop({ type: Number, default: 0, min: 0 })
  coins!: number;

  @Prop({
    type: String,
    enum: ['active', 'suspended', 'deletion_pending', 'deleted'],
    default: 'active',
    index: true,
  })
  status!: 'active' | 'suspended' | 'deletion_pending' | 'deleted';

  @Prop({ type: Date, default: null })
  deletedAt?: Date | null;
}

export type UserDocument = HydratedDocument<User>;
export const UserSchema = SchemaFactory.createForClass(User);
UserSchema.index(
  { email: 1 },
  { name: 'uniq_user_active_email', unique: true, partialFilterExpression: { email: { $type: 'string' }, deletedAt: null } },
);

@Schema({ collection: 'user_devices', timestamps: true })
export class UserDevice {
  @Prop({ type: SchemaTypes.ObjectId, required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: String, enum: Object.values(UserRole), required: true, default: UserRole.CONSUMER })
  role!: UserRole;

  @Prop({ type: String, required: true })
  deviceUuid!: string;

  @Prop({ type: String, enum: ['android', 'ios', 'web'], default: 'android' })
  platform!: 'android' | 'ios' | 'web';

  @Prop({ type: String, default: '' })
  osVersion!: string;

  @Prop({ type: String, default: '' })
  appVersion!: string;

  @Prop({ type: String, default: null, index: true })
  fcmToken?: string | null;

  @Prop({ type: String, default: null })
  apnsToken?: string | null;

  @Prop({ type: Date, default: () => new Date() })
  lastSeenAt!: Date;

  @Prop({ type: Boolean, default: true })
  isActive!: boolean;
}

export type UserDeviceDocument = HydratedDocument<UserDevice>;
export const UserDeviceSchema = SchemaFactory.createForClass(UserDevice);
UserDeviceSchema.index({ userId: 1, role: 1, deviceUuid: 1 }, { unique: true });

@Schema({ collection: 'user_sessions', timestamps: true })
export class UserSession {
  @Prop({ type: SchemaTypes.ObjectId, required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: String, enum: Object.values(UserRole), required: true })
  role!: UserRole;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserDevice', default: null })
  deviceId?: Types.ObjectId | null;

  @Prop({ type: String, required: true, unique: true })
  refreshTokenHash!: string;

  @Prop({ type: String, required: true, index: true })
  familyId!: string;

  @Prop({ type: String, default: '' })
  ipAddress!: string;

  @Prop({ type: Date, required: true })
  expiresAt!: Date;

  @Prop({ type: Date, default: null })
  revokedAt?: Date | null;

  @Prop({ type: String, default: null })
  revokeReason?: string | null;
}

export type UserSessionDocument = HydratedDocument<UserSession>;
export const UserSessionSchema = SchemaFactory.createForClass(UserSession);
UserSessionSchema.index({ userId: 1, revokedAt: 1 });
UserSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

@Schema({ collection: 'otp_challenges', timestamps: true })
export class OtpChallenge {
  @Prop({ type: String, required: true, index: true })
  phoneE164!: string;

  @Prop({ type: String, enum: Object.values(UserRole), required: true, default: UserRole.CONSUMER })
  role!: UserRole;

  @Prop({ type: String, enum: ['login', 'register', 'phone_change', 'delete_account'], required: true })
  purpose!: 'login' | 'register' | 'phone_change' | 'delete_account';

  @Prop({ type: String, required: true })
  otpHash!: string;

  @Prop({ type: Number, default: 0 })
  attempts!: number;

  @Prop({ type: Number, default: 5 })
  maxAttempts!: number;

  @Prop({ type: Number, default: 0 })
  resendCount!: number;

  @Prop({ type: Date, required: true })
  expiresAt!: Date;

  @Prop({ type: Date, default: null })
  consumedAt?: Date | null;

  @Prop({ type: String, default: '' })
  ipAddress!: string;
}

export type OtpChallengeDocument = HydratedDocument<OtpChallenge>;
export const OtpChallengeSchema = SchemaFactory.createForClass(OtpChallenge);
OtpChallengeSchema.index({ phoneE164: 1, role: 1, purpose: 1, createdAt: -1 });
OtpChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 86400 });

@Schema({ collection: 'user_consents', timestamps: true })
export class UserConsent {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: String, enum: ['terms', 'privacy', 'data_safety', 'marketing'], required: true })
  documentType!: 'terms' | 'privacy' | 'data_safety' | 'marketing';

  @Prop({ type: String, required: true })
  documentVersion!: string;

  @Prop({ type: Boolean, required: true })
  accepted!: boolean;

  @Prop({ type: String, default: '' })
  ipAddress!: string;

  @Prop({ type: String, default: '' })
  deviceUuid!: string;

  @Prop({ type: Date, required: true, default: () => new Date() })
  acceptedAt!: Date;
}

export type UserConsentDocument = HydratedDocument<UserConsent>;
export const UserConsentSchema = SchemaFactory.createForClass(UserConsent);
UserConsentSchema.index({ userId: 1, documentType: 1, acceptedAt: -1 });

@Schema({ collection: 'saved_places', timestamps: true })
export class SavedPlace {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: String, enum: ['home', 'work', 'custom'], required: true })
  label!: 'home' | 'work' | 'custom';

  @Prop({ type: String, default: '' })
  customName!: string;

  @Prop({ type: String, required: true })
  addressText!: string;

  @Prop({ type: PointLocationSubdoc, required: true })
  location!: PointLocationSubdoc;

  @Prop({ type: String, default: null })
  placeId?: string | null;
}

export type SavedPlaceDocument = HydratedDocument<SavedPlace>;
export const SavedPlaceSchema = SchemaFactory.createForClass(SavedPlace);
SavedPlaceSchema.index(
  { userId: 1, label: 1 },
  { unique: true, partialFilterExpression: { label: { $in: ['home', 'work'] } } },
);
SavedPlaceSchema.index({ location: '2dsphere' });

@Schema({ collection: 'recent_destinations', timestamps: true })
export class RecentDestination {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: String, required: true })
  name!: string;

  @Prop({ type: String, required: true })
  addressText!: string;

  @Prop({ type: PointLocationSubdoc, required: true })
  location!: PointLocationSubdoc;

  @Prop({ type: String, default: null })
  placeId?: string | null;

  @Prop({ type: Number, default: 1 })
  searchCount!: number;

  @Prop({ type: Date, default: () => new Date(), index: true })
  lastUsedAt!: Date;
}

export type RecentDestinationDocument = HydratedDocument<RecentDestination>;
export const RecentDestinationSchema = SchemaFactory.createForClass(RecentDestination);
RecentDestinationSchema.index({ userId: 1, lastUsedAt: -1 });
RecentDestinationSchema.index({ location: '2dsphere' });

@Schema({ collection: 'emergency_contacts', timestamps: true })
export class EmergencyContact {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: String, required: true, trim: true })
  name!: string;

  @Prop({ type: String, required: true })
  phoneE164!: string;

  @Prop({ type: String, default: 'Family' })
  relationship!: string;

  @Prop({ type: Boolean, default: true })
  notifyOnSos!: boolean;
}

export type EmergencyContactDocument = HydratedDocument<EmergencyContact>;
export const EmergencyContactSchema = SchemaFactory.createForClass(EmergencyContact);
EmergencyContactSchema.index({ userId: 1, phoneE164: 1 }, { unique: true });
