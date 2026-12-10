import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';
import { UserRole } from '../../contracts/enums';
import { PointLocationSubdoc } from './auth-user.schemas';

@Schema({ collection: 'chat_messages', timestamps: true })
export class ChatMessage {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Ride', required: true, index: true })
  rideId!: Types.ObjectId;

  @Prop({ type: String, enum: ['user', 'driver'], required: true })
  senderRole!: 'user' | 'driver';

  @Prop({ type: SchemaTypes.ObjectId, required: true })
  senderId!: Types.ObjectId;

  @Prop({ type: String, enum: ['text', 'quick_reply', 'location'], default: 'text' })
  messageType!: 'text' | 'quick_reply' | 'location';

  @Prop({ type: String, required: true, maxlength: 2000 })
  body!: string;

  @Prop({ type: String, required: true })
  clientMsgId!: string;

  @Prop({ type: Date, default: null })
  readAt?: Date | null;
}
export type ChatMessageDocument = HydratedDocument<ChatMessage>;
export const ChatMessageSchema = SchemaFactory.createForClass(ChatMessage);
ChatMessageSchema.index({ rideId: 1, createdAt: 1 });
ChatMessageSchema.index({ rideId: 1, clientMsgId: 1 }, { unique: true });

@Schema({ collection: 'notifications', timestamps: true })
export class NotificationRecord {
  @Prop({ type: String, enum: ['user', 'driver'], required: true })
  recipientRole!: 'user' | 'driver';

  @Prop({ type: SchemaTypes.ObjectId, required: true, index: true })
  recipientId!: Types.ObjectId;

  @Prop({ type: String, enum: ['ride', 'parcel', 'promo', 'wallet', 'system', 'safety'], required: true })
  category!: string;

  @Prop({ type: String, required: true })
  title!: string;

  @Prop({ type: String, required: true })
  body!: string;

  @Prop({ type: SchemaTypes.Mixed, default: {} })
  data!: Record<string, unknown>;

  @Prop({ type: Date, default: null })
  readAt?: Date | null;

  @Prop({ type: String, enum: ['pending', 'accepted', 'skipped', 'failed'], default: 'pending' })
  pushStatus!: 'pending' | 'accepted' | 'skipped' | 'failed';

  @Prop({ type: String, default: null })
  pushMessageId?: string | null;

  @Prop({ type: String, default: null, index: true })
  campaignId?: string | null;
}
export type NotificationRecordDocument = HydratedDocument<NotificationRecord>;
export const NotificationRecordSchema = SchemaFactory.createForClass(NotificationRecord);
NotificationRecordSchema.index({ recipientRole: 1, recipientId: 1, createdAt: -1 });

@Schema({ collection: 'notification_preferences', timestamps: true })
export class NotificationPreference {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, unique: true })
  userId!: Types.ObjectId;

  @Prop({ type: Boolean, default: true })
  rideUpdates!: boolean;

  @Prop({ type: Boolean, default: true })
  deliveryUpdates!: boolean;

  @Prop({ type: Boolean, default: true })
  safetyAlerts!: boolean;

  @Prop({ type: Boolean, default: true })
  offers!: boolean;
}
export type NotificationPreferenceDocument = HydratedDocument<NotificationPreference>;
export const NotificationPreferenceSchema = SchemaFactory.createForClass(NotificationPreference);

@Schema({ collection: 'support_reasons', timestamps: true })
export class SupportReason {
  @Prop({ type: Number, required: true, index: true })
  reasonType!: number;

  @Prop({ type: String, required: true })
  code!: string;

  @Prop({ type: Map, of: String, required: true })
  labelsI18n!: Map<string, string>;

  @Prop({ type: Boolean, default: false })
  requiresComment!: boolean;

  @Prop({ type: Number, default: 10 })
  sortOrder!: number;

  @Prop({ type: String, default: '' })
  description!: string;

  @Prop({ type: Boolean, default: true })
  isActive!: boolean;

  @Prop({ type: Date, default: null })
  archivedAt?: Date | null;
}
export type SupportReasonDocument = HydratedDocument<SupportReason>;
export const SupportReasonSchema = SchemaFactory.createForClass(SupportReason);
SupportReasonSchema.index({ reasonType: 1, code: 1 }, { unique: true });

@Schema({ collection: 'support_tickets', timestamps: true })
export class SupportTicket {
  @Prop({ type: String, required: true, unique: true })
  ticketNumber!: string;

  @Prop({ type: String, enum: ['user', 'driver'], required: true })
  reporterRole!: 'user' | 'driver';

  @Prop({ type: SchemaTypes.ObjectId, required: true, index: true })
  reporterId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Ride', default: null })
  rideId?: Types.ObjectId | null;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'ParcelOrder', default: null })
  parcelId?: Types.ObjectId | null;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'SupportReason', default: null })
  reasonId?: Types.ObjectId | null;

  @Prop({ type: String, default: 'general' })
  category!: string;

  @Prop({ type: String, required: true })
  subject!: string;

  @Prop({ type: String, required: true })
  description!: string;

  @Prop({ type: [String], default: [] })
  attachmentKeys!: string[];

  @Prop({ type: String, enum: ['open', 'in_progress', 'waiting_user', 'resolved', 'closed'], default: 'open', index: true })
  status!: 'open' | 'in_progress' | 'waiting_user' | 'resolved' | 'closed';

  @Prop({ type: SchemaTypes.ObjectId, ref: 'AdminUser', default: null })
  assignedAdminId?: Types.ObjectId | null;

  @Prop({ type: String, default: null })
  resolutionNotes?: string | null;

  @Prop({ type: Date, default: null })
  resolvedAt?: Date | null;
}
export type SupportTicketDocument = HydratedDocument<SupportTicket>;
export const SupportTicketSchema = SchemaFactory.createForClass(SupportTicket);

@Schema({ collection: 'support_messages', timestamps: true })
export class SupportMessage {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'SupportTicket', required: true, index: true })
  ticketId!: Types.ObjectId;

  @Prop({ type: String, enum: ['user', 'driver', 'admin'], required: true })
  senderRole!: 'user' | 'driver' | 'admin';

  @Prop({ type: SchemaTypes.ObjectId, required: true })
  senderId!: Types.ObjectId;

  @Prop({ type: String, required: true })
  body!: string;

  @Prop({ type: [String], default: [] })
  attachmentKeys!: string[];
}
export type SupportMessageDocument = HydratedDocument<SupportMessage>;
export const SupportMessageSchema = SchemaFactory.createForClass(SupportMessage);

@Schema({ collection: 'sos_incidents', timestamps: true })
export class SosIncident {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Ride', required: true, index: true })
  rideId!: Types.ObjectId;

  @Prop({ type: String, enum: ['user', 'driver'], required: true })
  triggeredByRole!: 'user' | 'driver';

  @Prop({ type: SchemaTypes.ObjectId, required: true })
  triggeredById!: Types.ObjectId;

  @Prop({ type: PointLocationSubdoc, required: true })
  location!: PointLocationSubdoc;

  @Prop({ type: Number, default: 0 })
  contactsNotifiedCount!: number;

  @Prop({ type: String, enum: ['active', 'acknowledged', 'resolved', 'false_alarm'], default: 'active', index: true })
  status!: 'active' | 'acknowledged' | 'resolved' | 'false_alarm';

  @Prop({ type: SchemaTypes.ObjectId, ref: 'AdminUser', default: null })
  acknowledgedByAdminId?: Types.ObjectId | null;

  @Prop({ type: String, default: null })
  resolutionNotes?: string | null;

  @Prop({ type: Date, default: null })
  acknowledgedAt?: Date | null;

  @Prop({ type: Date, default: null })
  resolvedAt?: Date | null;
}
export type SosIncidentDocument = HydratedDocument<SosIncident>;
export const SosIncidentSchema = SchemaFactory.createForClass(SosIncident);
SosIncidentSchema.index({ location: '2dsphere' });

@Schema({ collection: 'trip_share_tokens', timestamps: true })
export class TripShareToken {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Ride', required: true, index: true })
  rideId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true })
  userId!: Types.ObjectId;

  @Prop({ type: String, required: true, unique: true })
  tokenHash!: string;

  @Prop({ type: Date, required: true })
  expiresAt!: Date;

  @Prop({ type: Date, default: null })
  revokedAt?: Date | null;
}
export type TripShareTokenDocument = HydratedDocument<TripShareToken>;
export const TripShareTokenSchema = SchemaFactory.createForClass(TripShareToken);
TripShareTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

@Schema({ collection: 'admin_users', timestamps: true })
export class AdminUser {
  @Prop({ type: String, required: true, unique: true, lowercase: true, trim: true })
  email!: string;

  @Prop({ type: String, required: true })
  passwordHash!: string;

  @Prop({ type: String, default: null })
  mfaSecretEnc?: string | null;

  @Prop({ type: Boolean, default: true })
  mfaEnabled!: boolean;

  @Prop({ type: String, required: true })
  fullName!: string;

  @Prop({
    type: String,
    enum: [
      UserRole.SUPER_ADMIN,
      UserRole.OPS_DISPATCH,
      UserRole.KYC_REVIEWER,
      UserRole.FINANCE,
      UserRole.SUPPORT,
      UserRole.READ_ONLY,
    ],
    required: true,
  })
  role!: UserRole;

  @Prop({ type: [String], default: [] })
  permissions!: string[];

  @Prop({ type: Boolean, default: true })
  isActive!: boolean;

  @Prop({ type: String, default: null })
  suspendedReason?: string | null;

  @Prop({ type: String, default: null })
  recoveryTokenHash?: string | null;

  @Prop({ type: Date, default: null })
  recoveryExpiresAt?: Date | null;

  @Prop({ type: Date, default: null })
  lastLoginAt?: Date | null;
}
export type AdminUserDocument = HydratedDocument<AdminUser>;
export const AdminUserSchema = SchemaFactory.createForClass(AdminUser);

@Schema({ collection: 'app_configs', timestamps: true })
export class AppConfigRecord {
  @Prop({ type: String, required: true, unique: true })
  key!: string;

  @Prop({ type: SchemaTypes.Mixed, required: true })
  value!: Record<string, unknown>;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'AdminUser', default: null })
  updatedByAdminId?: Types.ObjectId | null;
}
export type AppConfigRecordDocument = HydratedDocument<AppConfigRecord>;
export const AppConfigRecordSchema = SchemaFactory.createForClass(AppConfigRecord);

@Schema({ collection: 'audit_logs', timestamps: true })
export class AuditLog {
  @Prop({ type: String, enum: ['admin', 'system', 'user', 'driver'], required: true })
  actorType!: 'admin' | 'system' | 'user' | 'driver';

  @Prop({ type: String, required: true, index: true })
  actorId!: string;

  @Prop({ type: String, required: true })
  actorRole!: string;

  @Prop({ type: String, required: true, index: true })
  action!: string;

  @Prop({ type: String, required: true })
  resourceType!: string;

  @Prop({ type: String, required: true })
  resourceId!: string;

  @Prop({ type: SchemaTypes.Mixed, default: {} })
  diff!: Record<string, unknown>;

  @Prop({ type: String, default: '' })
  ipAddress!: string;

  @Prop({ type: String, default: '' })
  requestId!: string;
}
export type AuditLogDocument = HydratedDocument<AuditLog>;
export const AuditLogSchema = SchemaFactory.createForClass(AuditLog);
AuditLogSchema.index({ createdAt: -1 });

@Schema({ collection: 'idempotency_keys', timestamps: true })
export class IdempotencyRecord {
  @Prop({ type: String, required: true })
  actorId!: string;

  @Prop({ type: String, required: true })
  scope!: string;

  @Prop({ type: String, required: true })
  key!: string;

  @Prop({ type: String, required: true })
  requestHash!: string;

  @Prop({ type: String, enum: ['in_progress', 'completed'], default: 'in_progress' })
  status!: 'in_progress' | 'completed';

  @Prop({ type: Number, default: 200 })
  responseStatus!: number;

  @Prop({ type: SchemaTypes.Mixed, default: null })
  responseBody?: unknown;

  @Prop({ type: Date, required: true })
  expiresAt!: Date;
}
export type IdempotencyRecordDocument = HydratedDocument<IdempotencyRecord>;
export const IdempotencyRecordSchema = SchemaFactory.createForClass(IdempotencyRecord);
IdempotencyRecordSchema.index({ actorId: 1, scope: 1, key: 1 }, { unique: true });
IdempotencyRecordSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

@Schema({ collection: 'outbox_events', timestamps: true })
export class OutboxEvent {
  @Prop({ type: String, required: true })
  aggregateType!: string;

  @Prop({ type: String, required: true })
  aggregateId!: string;

  @Prop({ type: String, required: true })
  eventType!: string;

  @Prop({ type: SchemaTypes.Mixed, required: true })
  payload!: Record<string, unknown>;

  @Prop({ type: String, enum: ['pending', 'published', 'failed'], default: 'pending', index: true })
  status!: 'pending' | 'published' | 'failed';

  @Prop({ type: Number, default: 0 })
  attempts!: number;

  @Prop({ type: Date, default: () => new Date() })
  nextAttemptAt!: Date;

  @Prop({ type: Date, default: null })
  processedAt?: Date | null;
}
export type OutboxEventDocument = HydratedDocument<OutboxEvent>;
export const OutboxEventSchema = SchemaFactory.createForClass(OutboxEvent);
OutboxEventSchema.index({ status: 1, nextAttemptAt: 1 });

@Schema({ collection: 'schema_migrations', timestamps: false })
export class SchemaMigration {
  @Prop({ type: String, required: true, unique: true })
  version!: string;

  @Prop({ type: String, required: true })
  name!: string;

  @Prop({ type: Date, required: true, default: () => new Date() })
  appliedAt!: Date;
}
export type SchemaMigrationDocument = HydratedDocument<SchemaMigration>;
export const SchemaMigrationSchema = SchemaFactory.createForClass(SchemaMigration);
