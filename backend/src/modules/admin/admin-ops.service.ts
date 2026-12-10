import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { Secret } from 'otpauth';
import { AuthenticatedPrincipal } from '../../common/decorators/auth.decorators';
import { DomainException } from '../../common/filters/http-exception.filter';
import { encryptAesGcm, hashPasswordArgon2id } from '../../common/utils/crypto.util';
import { loadEnv } from '../../config/env.config';
import { ADMIN_ROLES, RideStatusCode, UserRole } from '../../contracts/enums';
import {
  Country,
  CountryDocument,
  Driver,
  DriverDocument,
  ServiceCategory,
  ServiceCategoryDocument,
  ServiceRegion,
  ServiceRegionDocument,
  VehicleCategory,
  VehicleCategoryDocument,
} from '../../database/schemas/fleet-geo.schemas';
import {
  PricingRule,
  PricingRuleDocument,
  PromoCode,
  PromoCodeDocument,
  PromoRedemption,
  PromoRedemptionDocument,
  ReferralRecord,
  ReferralRecordDocument,
  RewardTransaction,
  RewardTransactionDocument,
  RidePass,
  RidePassDocument,
  RidePassPlan,
  RidePassPlanDocument,
} from '../../database/schemas/pricing-promo-rewards.schemas';
import { Ride, RideDocument } from '../../database/schemas/rides-dispatch.schemas';
import { ParcelOrder, ParcelOrderDocument } from '../../database/schemas/parcel-logistics.schemas';
import { Payment, PaymentDocument, Refund, RefundDocument } from '../../database/schemas/financials.schemas';
import { User, UserDocument } from '../../database/schemas/auth-user.schemas';
import {
  AdminUser,
  AdminUserDocument,
  AppConfigRecord,
  AppConfigRecordDocument,
  AuditLog,
  AuditLogDocument,
  NotificationRecord,
  NotificationRecordDocument,
  SosIncident,
  SosIncidentDocument,
  SupportMessage,
  SupportMessageDocument,
  SupportReason,
  SupportReasonDocument,
  SupportTicket,
  SupportTicketDocument,
} from '../../database/schemas/comms-support-admin-reliability.schemas';
import { RealtimeGateway } from '../realtime/realtime.module';

export const ROLE_PERMISSION_MATRIX: Record<string, string[]> = {
  [UserRole.SUPER_ADMIN]: ['*'],
  [UserRole.OPS_DISPATCH]: ['dashboard:read', 'riders:read', 'riders:status', 'drivers:read', 'vehicles:read', 'vehicles.approve', 'rides.read', 'rides.cancel', 'rides:intervene', 'parcels:read', 'parcels:assign', 'regions:write', 'sos:manage', 'system.metrics.read'],
  [UserRole.KYC_REVIEWER]: ['dashboard:read', 'drivers:read', 'drivers.kyc.review', 'vehicles:read', 'vehicles.approve'],
  [UserRole.FINANCE]: ['dashboard:read', 'finance:read', 'finance.refund', 'finance.payout.approve', 'finance:adjustment', 'pricing.publish', 'promotions:write', 'reports.export'],
  [UserRole.SUPPORT]: ['dashboard:read', 'riders:read', 'drivers:read', 'rides.read', 'parcels:read', 'claims:read', 'support:manage', 'notifications.broadcast'],
  [UserRole.READ_ONLY]: ['dashboard:read', 'drivers:read', 'rides.read', 'audit:read'],
};

@Injectable()
export class AdminOpsService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(Driver.name) private readonly driverModel: Model<DriverDocument>,
    @InjectModel(Country.name) private readonly countryModel: Model<CountryDocument>,
    @InjectModel(ServiceRegion.name) private readonly regionModel: Model<ServiceRegionDocument>,
    @InjectModel(VehicleCategory.name) private readonly vehCatModel: Model<VehicleCategoryDocument>,
    @InjectModel(ServiceCategory.name) private readonly svcCatModel: Model<ServiceCategoryDocument>,
    @InjectModel(PricingRule.name) private readonly pricingModel: Model<PricingRuleDocument>,
    @InjectModel(PromoCode.name) private readonly promoModel: Model<PromoCodeDocument>,
    @InjectModel(PromoRedemption.name) private readonly promoRedModel: Model<PromoRedemptionDocument>,
    @InjectModel(RidePassPlan.name) private readonly passPlanModel: Model<RidePassPlanDocument>,
    @InjectModel(RidePass.name) private readonly passModel: Model<RidePassDocument>,
    @InjectModel(ReferralRecord.name) private readonly referralModel: Model<ReferralRecordDocument>,
    @InjectModel(RewardTransaction.name) private readonly rewardTxModel: Model<RewardTransactionDocument>,
    @InjectModel(Ride.name) private readonly rideModel: Model<RideDocument>,
    @InjectModel(ParcelOrder.name) private readonly parcelModel: Model<ParcelOrderDocument>,
    @InjectModel(Payment.name) private readonly paymentModel: Model<PaymentDocument>,
    @InjectModel(Refund.name) private readonly refundModel: Model<RefundDocument>,
    @InjectModel(SupportTicket.name) private readonly ticketModel: Model<SupportTicketDocument>,
    @InjectModel(SupportMessage.name) private readonly ticketMsgModel: Model<SupportMessageDocument>,
    @InjectModel(SupportReason.name) private readonly reasonModel: Model<SupportReasonDocument>,
    @InjectModel(NotificationRecord.name) private readonly notifModel: Model<NotificationRecordDocument>,
    @InjectModel(SosIncident.name) private readonly sosModel: Model<SosIncidentDocument>,
    @InjectModel(AdminUser.name) private readonly adminModel: Model<AdminUserDocument>,
    @InjectModel(AppConfigRecord.name) private readonly configModel: Model<AppConfigRecordDocument>,
    @InjectModel(AuditLog.name) private readonly auditModel: Model<AuditLogDocument>,
    private readonly realtime: RealtimeGateway,
  ) {}

  async logAudit(
    admin: AuthenticatedPrincipal,
    action: string,
    resourceType: string,
    resourceId: string,
    diff: Record<string, unknown>,
  ) {
    await this.auditModel.create({
      actorType: 'admin',
      actorId: admin.userId,
      actorRole: admin.role,
      action,
      resourceType,
      resourceId,
      diff,
    });
  }

  // Countries, Regions, Vehicle & Service Categories
  listCountries() {
    return this.countryModel.find().sort({ name: 1 }).lean().exec();
  }

  async upsertCountry(admin: AuthenticatedPrincipal, iso2: string, body: Record<string, unknown>) {
    const code = iso2.trim().toUpperCase();
    const doc = await this.countryModel.findOneAndUpdate({ iso2: code }, { $set: { ...body, iso2: code } }, { upsert: true, new: true });
    await this.logAudit(admin, 'COUNTRY_UPDATED', 'country', code, body);
    return doc;
  }

  listRegions() {
    return this.regionModel.find().sort({ countryCode: 1, name: 1 }).lean().exec();
  }

  async upsertRegion(admin: AuthenticatedPrincipal, slug: string, body: Record<string, unknown>) {
    const clean = slug.toLowerCase();
    const doc = await this.regionModel.findOneAndUpdate({ slug: clean }, { $set: { ...body, slug: clean } }, { upsert: true, new: true });
    await this.logAudit(admin, 'REGION_UPDATED', 'service_region', clean, body);
    return doc;
  }

  listVehicleCategories() {
    return this.vehCatModel.find().sort({ sortOrder: 1 }).lean().exec();
  }

  async upsertVehicleCategory(admin: AuthenticatedPrincipal, slug: string, body: Record<string, unknown>) {
    const clean = slug.toLowerCase();
    const doc = await this.vehCatModel.findOneAndUpdate({ slug: clean }, { $set: { ...body, slug: clean } }, { upsert: true, new: true });
    await this.logAudit(admin, 'VEHICLE_CATEGORY_UPDATED', 'vehicle_category', clean, body);
    return doc;
  }

  listServiceCategories() {
    return this.svcCatModel.find().sort({ sortOrder: 1 }).lean().exec();
  }

  async upsertServiceCategory(admin: AuthenticatedPrincipal, slug: string, body: Record<string, unknown>) {
    const clean = slug.toLowerCase();
    const doc = await this.svcCatModel.findOneAndUpdate({ slug: clean }, { $set: { ...body, slug: clean } }, { upsert: true, new: true });
    await this.logAudit(admin, 'SERVICE_CATEGORY_UPDATED', 'service_category', clean, body);
    return doc;
  }

  // Pricing Rules (versioned, immutable history)
  listPricingRules(regionSlug?: string) {
    const filter = regionSlug ? { regionSlug: regionSlug.toLowerCase() } : {};
    return this.pricingModel.find(filter).sort({ regionSlug: 1, vehicleCategorySlug: 1, version: -1 }).limit(200).lean().exec();
  }

  async publishPricingRule(admin: AuthenticatedPrincipal, body: Record<string, unknown>) {
    const regionSlug = String(body.regionSlug || 'thimphu').toLowerCase();
    const vehicleCategorySlug = String(body.vehicleCategorySlug || 'laso-mini').toLowerCase();
    const rideType = Number(body.rideType ?? 10);
    const latest = await this.pricingModel
      .findOne({ regionSlug, vehicleCategorySlug, rideType })
      .sort({ version: -1 })
      .lean()
      .exec();
    const nextVersion = (latest?.version || 0) + 1;
    if (body.deactivatePrevious !== false) {
      await this.pricingModel.updateMany({ regionSlug, vehicleCategorySlug, rideType, isActive: true }, { $set: { isActive: false, effectiveTo: new Date() } });
    }
    const rule = await this.pricingModel.create({
      ...body,
      regionSlug,
      vehicleCategorySlug,
      rideType,
      version: nextVersion,
      isActive: body.isActive !== false,
      effectiveFrom: body.effectiveFrom ? new Date(String(body.effectiveFrom)) : new Date(),
    });
    await this.logAudit(admin, 'PRICING_RULE_PUBLISHED', 'pricing_rule', rule._id.toString(), { regionSlug, vehicleCategorySlug, rideType, version: nextVersion });
    return rule;
  }

  async togglePricingRule(admin: AuthenticatedPrincipal, ruleId: string, isActive: boolean) {
    const rule = await this.pricingModel.findByIdAndUpdate(ruleId, { $set: { isActive } }, { new: true });
    if (!rule) throw new DomainException('PRICING_RULE_NOT_FOUND', 'Pricing rule not found.', HttpStatus.NOT_FOUND);
    await this.logAudit(admin, 'PRICING_RULE_TOGGLED', 'pricing_rule', ruleId, { isActive });
    return rule;
  }

  // Promotions, Rewards & Ride Pass
  listPromotions() {
    return this.promoModel.find().sort({ createdAt: -1 }).limit(100).lean().exec();
  }

  async createPromo(admin: AuthenticatedPrincipal, body: Record<string, unknown>) {
    const code = String(body.code || '').trim().toUpperCase();
    const promo = await this.promoModel.create({
      ...body,
      code,
      title: String(body.title || `${code} Promo`),
      maxDiscountMinor: Number(body.maxDiscountMinor ?? 10000),
      currencyCode: String(body.currencyCode || 'BTN').toUpperCase(),
      validFrom: body.validFrom ? new Date(String(body.validFrom)) : new Date(),
      validUntil: body.validUntil ? new Date(String(body.validUntil)) : new Date(Date.now() + 90 * 86400 * 1000),
      globalMaxUses: Number(body.globalMaxUses ?? body.maxUses ?? 1000),
    });
    await this.logAudit(admin, 'PROMO_CREATED', 'promo_code', promo._id.toString(), { code: promo.code });
    return promo;
  }

  async updatePromo(admin: AuthenticatedPrincipal, promoId: string, body: Record<string, unknown>) {
    const promo = await this.promoModel.findByIdAndUpdate(promoId, { $set: body }, { new: true });
    if (!promo) throw new DomainException('PROMO_NOT_FOUND', 'Promo code not found.', HttpStatus.NOT_FOUND);
    await this.logAudit(admin, 'PROMO_UPDATED', 'promo_code', promoId, body);
    return promo;
  }

  async getRewardsAndPassesOverview() {
    const [plans, activePasses, totalSubscriptions, referrals, rewardTxns, redemptions] = await Promise.all([
      this.passPlanModel.find().sort({ createdAt: -1 }).lean().exec(),
      this.passModel.find().sort({ createdAt: -1 }).limit(50).lean().exec(),
      this.passModel.countDocuments({ status: 'active' }),
      this.referralModel.find().sort({ createdAt: -1 }).limit(50).lean().exec(),
      this.rewardTxModel.find().sort({ createdAt: -1 }).limit(50).lean().exec(),
      this.promoRedModel.find().sort({ createdAt: -1 }).limit(50).lean().exec(),
    ]);
    return { plans, activePasses, activeSubscriptionCount: totalSubscriptions, referrals, rewardTransactions: rewardTxns, redemptions };
  }

  async upsertRidePassPlan(admin: AuthenticatedPrincipal, body: Record<string, unknown>) {
    const planCode = String(body.planCode || '').trim().toUpperCase();
    if (!planCode) throw new DomainException('INVALID_PLAN_CODE', 'planCode required.', HttpStatus.BAD_REQUEST);
    const plan = await this.passPlanModel.findOneAndUpdate({ planCode }, { $set: { ...body, planCode } }, { upsert: true, new: true });
    await this.logAudit(admin, 'RIDE_PASS_PLAN_UPSERTED', 'ride_pass_plan', plan._id.toString(), { planCode });
    return plan;
  }

  // Notifications & Configs
  listNotifications(limit = 50) {
    return this.notifModel.find().sort({ createdAt: -1 }).limit(Math.min(limit, 100)).lean().exec();
  }

  async sendTargetedNotification(
    admin: AuthenticatedPrincipal,
    body: { recipientRole: 'user' | 'driver'; recipientId?: string; regionSlug?: string; category?: string; title: string; body: string },
  ) {
    const category = body.category || 'system';
    const created: Array<unknown> = [];
    if (body.recipientId && Types.ObjectId.isValid(body.recipientId)) {
      const n = await this.notifModel.create({
        recipientRole: body.recipientRole,
        recipientId: new Types.ObjectId(body.recipientId),
        category,
        title: body.title,
        body: body.body,
        pushStatus: 'skipped',
      });
      created.push(n);
      this.realtime.server?.to(`${body.recipientRole}:${body.recipientId}`).emit('notification:new', n);
    } else if (body.recipientRole === 'driver') {
      const filter = body.regionSlug ? { serviceRegionSlug: body.regionSlug.toLowerCase(), isSuspended: false } : { isSuspended: false };
      const targets = await this.driverModel.find(filter).limit(50).select('_id').lean().exec();
      if (targets.length) {
        const docs = await this.notifModel.insertMany(
          targets.map((d) => ({ recipientRole: 'driver', recipientId: d._id, category, title: body.title, body: body.body, pushStatus: 'skipped' })),
        );
        created.push(...docs);
      }
    } else {
      const targets = await this.userModel.find({ status: 'active', deletedAt: null }).limit(50).select('_id').lean().exec();
      if (targets.length) {
        const docs = await this.notifModel.insertMany(
          targets.map((u) => ({ recipientRole: 'user', recipientId: u._id, category, title: body.title, body: body.body, pushStatus: 'skipped' })),
        );
        created.push(...docs);
      }
    }
    await this.logAudit(admin, 'ADMIN_NOTIFICATION_SENT', 'notification', uuidv4().slice(0, 8), { recipientRole: body.recipientRole, count: created.length, title: body.title });
    return { sentCount: created.length };
  }

  async listAppConfigs() {
    return this.configModel.find().lean().exec();
  }

  async updateAppConfig(admin: AuthenticatedPrincipal, key: string, value: Record<string, unknown>) {
    const doc = await this.configModel.findOneAndUpdate(
      { key },
      { $set: { value, updatedByAdminId: new Types.ObjectId(admin.userId) } },
      { upsert: true, new: true },
    );
    await this.logAudit(admin, 'APP_CONFIG_UPDATED', 'app_config', key, value);
    return doc;
  }

  // Support Tickets & SOS
  async listSupportTickets(status?: string, reporterRole?: string, page = 1, limit = 30) {
    const filter: Record<string, unknown> = {};
    if (status) filter.status = status;
    if (reporterRole) filter.reporterRole = reporterRole;
    const safeLimit = Math.min(limit, 100);
    const [items, total] = await Promise.all([
      this.ticketModel.find(filter).sort({ createdAt: -1 }).skip((page - 1) * safeLimit).limit(safeLimit).lean().exec(),
      this.ticketModel.countDocuments(filter),
    ]);
    return { items, total, page, limit: safeLimit };
  }

  async getSupportTicket(ticketId: string): Promise<Record<string, unknown>> {
    const ticket = await this.ticketModel.findById(ticketId).lean().exec();
    if (!ticket) throw new DomainException('TICKET_NOT_FOUND', 'Ticket not found.', HttpStatus.NOT_FOUND);
    const messages = await this.ticketMsgModel.find({ ticketId: ticket._id }).sort({ createdAt: 1 }).lean().exec();
    return { ...ticket, messages };
  }

  async updateSupportTicket(
    admin: AuthenticatedPrincipal,
    ticketId: string,
    body: { status?: 'open' | 'in_progress' | 'waiting_user' | 'resolved' | 'closed'; assignedAdminId?: string; resolutionNotes?: string },
  ) {
    const patch: Record<string, unknown> = {};
    if (body.status) patch.status = body.status;
    if (body.assignedAdminId && Types.ObjectId.isValid(body.assignedAdminId)) patch.assignedAdminId = new Types.ObjectId(body.assignedAdminId);
    if (body.resolutionNotes !== undefined) patch.resolutionNotes = body.resolutionNotes;
    if (body.status === 'resolved' || body.status === 'closed') patch.resolvedAt = new Date();
    const doc = await this.ticketModel.findByIdAndUpdate(ticketId, { $set: patch }, { new: true });
    if (!doc) throw new DomainException('TICKET_NOT_FOUND', 'Ticket not found.', HttpStatus.NOT_FOUND);
    await this.logAudit(admin, 'SUPPORT_TICKET_UPDATED', 'support_ticket', ticketId, patch);
    return doc;
  }

  async replySupportTicket(admin: AuthenticatedPrincipal, ticketId: string, message: string) {
    const ticket = await this.ticketModel.findById(ticketId).exec();
    if (!ticket) throw new DomainException('TICKET_NOT_FOUND', 'Ticket not found.', HttpStatus.NOT_FOUND);
    const msg = await this.ticketMsgModel.create({
      ticketId: ticket._id,
      senderRole: 'admin',
      senderId: new Types.ObjectId(admin.userId),
      body: message.trim(),
    });
    if (ticket.status === 'open') {
      await this.ticketModel.updateOne({ _id: ticket._id }, { $set: { status: 'waiting_user' } });
    }
    await this.logAudit(admin, 'SUPPORT_TICKET_REPLIED', 'support_ticket', ticketId, { messageLength: message.length });
    return msg;
  }

  listSupportReasons() {
    return this.reasonModel.find().sort({ reasonType: 1, sortOrder: 1 }).lean().exec();
  }

  listSosIncidents() {
    return this.sosModel.find().sort({ createdAt: -1 }).limit(100).lean().exec();
  }

  async acknowledgeSos(admin: AuthenticatedPrincipal, incidentId: string, notes: string) {
    const doc = await this.sosModel.findByIdAndUpdate(
      incidentId,
      { $set: { status: 'acknowledged', resolutionNotes: notes, acknowledgedByAdminId: new Types.ObjectId(admin.userId), acknowledgedAt: new Date() } },
      { new: true },
    );
    if (!doc) throw new DomainException('SOS_NOT_FOUND', 'SOS incident not found.', HttpStatus.NOT_FOUND);
    await this.logAudit(admin, 'SOS_ACKNOWLEDGED', 'sos_incident', incidentId, { notes });
    this.realtime.emitAdminEvent('admin:sos_update', { incidentId, status: doc.status });
    return doc;
  }

  async resolveSos(admin: AuthenticatedPrincipal, incidentId: string, status: 'resolved' | 'false_alarm', notes: string) {
    const doc = await this.sosModel.findByIdAndUpdate(
      incidentId,
      { $set: { status, resolutionNotes: notes, resolvedAt: new Date() } },
      { new: true },
    );
    if (!doc) throw new DomainException('SOS_NOT_FOUND', 'SOS incident not found.', HttpStatus.NOT_FOUND);
    await this.logAudit(admin, 'SOS_RESOLVED', 'sos_incident', incidentId, { status, notes });
    this.realtime.emitAdminEvent('admin:sos_update', { incidentId, status: doc.status });
    return doc;
  }

  // Admin Users & Roles (SUPER_ADMIN)
  async listAdminUsers(): Promise<Array<Record<string, unknown>>> {
    const admins = await this.adminModel.find().select('-passwordHash -mfaSecretEnc -recoveryTokenHash').sort({ createdAt: -1 }).lean().exec();
    return admins.map((a) => ({ ...a, id: a._id.toString() }));
  }

  async createAdminUser(
    actor: AuthenticatedPrincipal,
    body: { email: string; password: string; fullName: string; role: UserRole; enableMfa?: boolean },
  ) {
    if (!ADMIN_ROLES.has(body.role)) {
      throw new DomainException('INVALID_ADMIN_ROLE', 'Invalid admin role.', HttpStatus.BAD_REQUEST);
    }
    const email = body.email.trim().toLowerCase();
    const dup = await this.adminModel.findOne({ email }).lean().exec();
    if (dup) throw new DomainException('ADMIN_EXISTS', 'Administrator email already exists.', HttpStatus.CONFLICT);
    const env = loadEnv();
    const passwordHash = await hashPasswordArgon2id(body.password);
    const secret = new Secret({ size: 20 });
    const created = await this.adminModel.create({
      email,
      passwordHash,
      mfaSecretEnc: encryptAesGcm(secret.base32, env.OTP_HMAC_SECRET),
      mfaEnabled: body.enableMfa !== false,
      fullName: body.fullName.trim(),
      role: body.role,
      permissions: ROLE_PERMISSION_MATRIX[body.role] || [],
      isActive: true,
    });
    await this.logAudit(actor, 'ADMIN_USER_CREATED', 'admin_user', created._id.toString(), { email, role: body.role });
    return {
      id: created._id.toString(),
      email: created.email,
      fullName: created.fullName,
      role: created.role,
      mfaEnabled: created.mfaEnabled,
      mfaSecretBase32: secret.base32,
    };
  }

  async updateAdminUser(
    actor: AuthenticatedPrincipal,
    targetId: string,
    body: { role?: UserRole; isActive?: boolean; suspendedReason?: string },
  ) {
    if (targetId === actor.userId && body.isActive === false) {
      throw new DomainException('CANNOT_SUSPEND_SELF', 'Cannot suspend your own administrator account.', HttpStatus.BAD_REQUEST);
    }
    const patch: Record<string, unknown> = {};
    if (body.role && ADMIN_ROLES.has(body.role)) {
      patch.role = body.role;
      patch.permissions = ROLE_PERMISSION_MATRIX[body.role] || [];
    }
    if (body.isActive !== undefined) patch.isActive = body.isActive;
    if (body.suspendedReason !== undefined) patch.suspendedReason = body.suspendedReason;
    const updated = await this.adminModel.findByIdAndUpdate(targetId, { $set: patch }, { new: true }).select('-passwordHash -mfaSecretEnc -recoveryTokenHash');
    if (!updated) throw new DomainException('ADMIN_NOT_FOUND', 'Administrator not found.', HttpStatus.NOT_FOUND);
    await this.logAudit(actor, 'ADMIN_USER_UPDATED', 'admin_user', targetId, patch);
    return updated;
  }

  getRolesMatrix() {
    return Object.entries(ROLE_PERMISSION_MATRIX).map(([role, permissions]) => ({ role, permissions }));
  }

  async listAuditLogs(action?: string, resourceType?: string, page = 1, limit = 50) {
    const filter: Record<string, unknown> = {};
    if (action) filter.action = action;
    if (resourceType) filter.resourceType = resourceType;
    const safeLimit = Math.min(limit, 200);
    const [items, total] = await Promise.all([
      this.auditModel.find(filter).sort({ createdAt: -1 }).skip((page - 1) * safeLimit).limit(safeLimit).lean().exec(),
      this.auditModel.countDocuments(filter),
    ]);
    return { items, total, page, limit: safeLimit };
  }

  // Reports & Analytics + CSV/JSON Export (currency-separated)
  async getAnalyticsReport(query: { from?: string; to?: string; regionSlug?: string }) {
    const dateFilter: Record<string, unknown> = {};
    if (query.from || query.to) {
      dateFilter.$gte = query.from ? new Date(query.from) : new Date(0);
      dateFilter.$lte = query.to ? new Date(query.to) : new Date();
    }
    const rideMatch: Record<string, unknown> = {};
    if (query.regionSlug) rideMatch.regionSlug = query.regionSlug.toLowerCase();
    if (Object.keys(dateFilter).length) rideMatch.requestedAt = dateFilter;

    const parcelMatch: Record<string, unknown> = {};
    if (query.regionSlug) parcelMatch.regionSlug = query.regionSlug.toLowerCase();
    if (Object.keys(dateFilter).length) parcelMatch.createdAt = dateFilter;

    const [rideByStatus, rideRevenueByCurrency, parcelByStatus, parcelRevenueByCurrency, kycBreakdown, categoryUsage, topPromos] =
      await Promise.all([
        this.rideModel.aggregate([{ $match: rideMatch }, { $group: { _id: '$statusName', count: { $sum: 1 } } }]),
        this.rideModel.aggregate([
          { $match: { ...rideMatch, statusCode: RideStatusCode.COMPLETED } },
          {
            $group: {
              _id: '$currencyCode',
              grossFareMinor: { $sum: '$finalFareMinor' },
              platformCommissionMinor: { $sum: '$platformFeeMinor' },
              driverEarningsMinor: { $sum: '$driverCutMinor' },
              completedCount: { $sum: 1 },
            },
          },
        ]),
        this.parcelModel.aggregate([{ $match: parcelMatch }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
        this.parcelModel.aggregate([
          { $match: { ...parcelMatch, status: 'delivered' } },
          {
            $group: {
              _id: '$currencyCode',
              grossFareMinor: { $sum: '$totalFareMinor' },
              platformCommissionMinor: { $sum: '$platformFeeMinor' },
              driverEarningsMinor: { $sum: '$driverCutMinor' },
              deliveredCount: { $sum: 1 },
            },
          },
        ]),
        this.driverModel.aggregate([{ $group: { _id: '$kycStatus', count: { $sum: 1 } } }]),
        this.rideModel.aggregate([{ $match: rideMatch }, { $group: { _id: '$vehicleCategorySlug', count: { $sum: 1 } } }]),
        this.promoModel.find().sort({ currentUses: -1 }).limit(10).select('code title currentUses globalMaxUses currencyCode isActive').lean().exec(),
      ]);

    return {
      rideByStatus,
      rideRevenueByCurrency,
      parcelByStatus,
      parcelRevenueByCurrency,
      kycBreakdown,
      categoryUsage,
      topPromos,
    };
  }

  async exportReportCsv(dataset: 'rides' | 'parcels' | 'payments' | 'audit_logs', limit = 200): Promise<string> {
    const safeLimit = Math.min(limit, 500);
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

    if (dataset === 'rides') {
      const rows = await this.rideModel.find().sort({ requestedAt: -1 }).limit(safeLimit).select('rideNumber regionSlug vehicleCategorySlug statusName currencyCode finalFareMinor platformFeeMinor driverCutMinor paymentMethod requestedAt').lean().exec();
      const header = ['rideNumber', 'regionSlug', 'vehicleCategorySlug', 'statusName', 'currencyCode', 'finalFareMinor', 'platformFeeMinor', 'driverCutMinor', 'paymentMethod', 'requestedAt'].join(',');
      return [header, ...rows.map((r) => [r.rideNumber, r.regionSlug, r.vehicleCategorySlug, r.statusName, r.currencyCode, r.finalFareMinor, r.platformFeeMinor, r.driverCutMinor, r.paymentMethod, r.requestedAt?.toISOString()].map(esc).join(','))].join('\n');
    }
    if (dataset === 'parcels') {
      const rows = await this.parcelModel.find().sort({ createdAt: -1 }).limit(safeLimit).select('trackingCode regionSlug vehicleType distanceScope status currencyCode totalFareMinor paymentMethod').lean().exec();
      const header = ['trackingCode', 'regionSlug', 'vehicleType', 'distanceScope', 'status', 'currencyCode', 'totalFareMinor', 'paymentMethod'].join(',');
      return [header, ...rows.map((p) => [p.trackingCode, p.regionSlug, p.vehicleType, p.distanceScope, p.status, p.currencyCode, p.totalFareMinor, p.paymentMethod].map(esc).join(','))].join('\n');
    }
    if (dataset === 'payments') {
      const rows = await this.paymentModel.find().sort({ createdAt: -1 }).limit(safeLimit).lean().exec();
      const header = ['publicId', 'entityType', 'gateway', 'status', 'currencyCode', 'amountMinor'].join(',');
      return [header, ...rows.map((p) => [p.publicId, p.entityType, p.gateway, p.status, p.currencyCode, p.amountMinor].map(esc).join(','))].join('\n');
    }
    const rows = await this.auditModel.find().sort({ createdAt: -1 }).limit(safeLimit).lean().exec();
    const header = ['actorId', 'actorRole', 'action', 'resourceType', 'resourceId'].join(',');
    return [header, ...rows.map((a) => [a.actorId, a.actorRole, a.action, a.resourceType, a.resourceId].map(esc).join(','))].join('\n');
  }
}
