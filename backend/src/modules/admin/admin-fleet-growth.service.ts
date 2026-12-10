import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { AuthenticatedPrincipal } from '../../common/decorators/auth.decorators';
import { DomainException } from '../../common/filters/http-exception.filter';
import { KycStatus } from '../../contracts/enums';
import { MongoTransactionService, OutboxService } from '../../database/database.module';
import {
  Driver,
  DriverDocument,
  ServiceRegion,
  ServiceRegionDocument,
  Vehicle,
  VehicleCategory,
  VehicleCategoryDocument,
  VehicleDocument,
} from '../../database/schemas/fleet-geo.schemas';
import { PricingRule, PricingRuleDocument } from '../../database/schemas/pricing-promo-rewards.schemas';
import { SupportReason, SupportReasonDocument } from '../../database/schemas/comms-support-admin-reliability.schemas';
import {
  DriverSubscription,
  DriverSubscriptionDocument,
  DriverSubscriptionPlan,
  DriverSubscriptionPlanDocument,
  GeoSubdivision,
  GeoSubdivisionDocument,
  OutstationAd,
  OutstationAdDocument,
  RequiredActionCompletion,
  RequiredActionCompletionDocument,
  RequiredActionDef,
  RequiredActionDefDocument,
  VehicleGroup,
  VehicleGroupDocument,
  VehicleModelCatalog,
  VehicleModelCatalogDocument,
} from '../../database/schemas/admin-ops-extended.schemas';
import { RealtimeGateway } from '../realtime/realtime.module';
import { AdminOpsService } from './admin-ops.service';

@Injectable()
export class AdminFleetGrowthService {
  constructor(
    @InjectModel(VehicleCategory.name) private readonly vehicleCatModel: Model<VehicleCategoryDocument>,
    @InjectModel(VehicleGroup.name) private readonly vehicleGroupModel: Model<VehicleGroupDocument>,
    @InjectModel(VehicleModelCatalog.name) private readonly vehicleCatalogModel: Model<VehicleModelCatalogDocument>,
    @InjectModel(PricingRule.name) private readonly pricingModel: Model<PricingRuleDocument>,
    @InjectModel(DriverSubscriptionPlan.name) private readonly subPlanModel: Model<DriverSubscriptionPlanDocument>,
    @InjectModel(DriverSubscription.name) private readonly driverSubModel: Model<DriverSubscriptionDocument>,
    @InjectModel(OutstationAd.name) private readonly adsModel: Model<OutstationAdDocument>,
    @InjectModel(Driver.name) private readonly driverModel: Model<DriverDocument>,
    @InjectModel(Vehicle.name) private readonly vehicleModel: Model<VehicleDocument>,
    @InjectModel(ServiceRegion.name) private readonly regionModel: Model<ServiceRegionDocument>,
    @InjectModel(GeoSubdivision.name) private readonly subdivisionModel: Model<GeoSubdivisionDocument>,
    @InjectModel(SupportReason.name) private readonly reasonModel: Model<SupportReasonDocument>,
    @InjectModel(RequiredActionDef.name) private readonly reqActionModel: Model<RequiredActionDefDocument>,
    @InjectModel(RequiredActionCompletion.name) private readonly reqCompModel: Model<RequiredActionCompletionDocument>,
    private readonly txService: MongoTransactionService,
    private readonly outbox: OutboxService,
    private readonly ops: AdminOpsService,
    private readonly realtime: RealtimeGateway,
  ) {}

  async reorderVehicleCategories(admin: AuthenticatedPrincipal, orderedSlugs: string[]): Promise<Record<string, unknown>> {
    for (let i = 0; i < orderedSlugs.length; i++) {
      await this.vehicleCatModel.updateOne({ slug: orderedSlugs[i].toLowerCase() }, { $set: { sortOrder: i + 1 } });
    }
    await this.ops.logAudit(admin, 'VEHICLE_CATEGORIES_REORDERED', 'vehicle_category', 'batch', { orderedSlugs });
    return { updatedCount: orderedSlugs.length };
  }

  async listVehicleGroups(): Promise<Array<Record<string, unknown>>> {
    const items = await this.vehicleGroupModel.find().sort({ sortOrder: 1 }).lean().exec();
    return items.map((g) => ({ ...g, id: g._id.toString() }));
  }

  async upsertVehicleGroup(admin: AuthenticatedPrincipal, body: Record<string, any>): Promise<Record<string, unknown>> {
    const slug = String(body.slug || '').trim().toLowerCase();
    const parentSlug = body.parentSlug ? String(body.parentSlug).trim().toLowerCase() : null;
    if (!slug) throw new DomainException('SLUG_REQUIRED', 'Vehicle group slug is required.', HttpStatus.BAD_REQUEST);
    if (parentSlug === slug) {
      throw new DomainException('CIRCULAR_GROUP', 'A vehicle group cannot reference itself as parent.', HttpStatus.BAD_REQUEST);
    }
    if (parentSlug) {
      const parent = await this.vehicleGroupModel.findOne({ slug: parentSlug }).lean().exec();
      if (parent?.parentSlug === slug) {
        throw new DomainException('CIRCULAR_GROUP', 'Circular parent group relationship detected.', HttpStatus.BAD_REQUEST);
      }
    }
    const saved = await this.vehicleGroupModel.findOneAndUpdate(
      { slug },
      {
        $set: {
          displayName: String(body.displayName || slug),
          parentSlug,
          sortOrder: Number(body.sortOrder ?? 10),
          childCategorySlugs: Array.isArray(body.childCategorySlugs) ? body.childCategorySlugs.map((s: string) => s.toLowerCase()) : [],
          regionSlugs: Array.isArray(body.regionSlugs) ? body.regionSlugs : ['thimphu'],
          isActive: body.isActive !== false,
        },
      },
      { upsert: true, new: true },
    );
    await this.ops.logAudit(admin, 'VEHICLE_GROUP_UPSERTED', 'vehicle_group', slug, { slug });
    return { ...saved.toObject(), id: saved._id.toString() };
  }

  async listVehicleModels(isOutstation?: string): Promise<Array<Record<string, unknown>>> {
    const filter: Record<string, unknown> = { status: { $ne: 'archived' } };
    if (isOutstation === 'true') filter.isOutstationModel = true;
    else if (isOutstation === 'false') filter.isOutstationModel = false;
    const items = await this.vehicleCatalogModel.find(filter).sort({ createdAt: -1 }).lean().exec();
    return items.map((v) => ({ ...v, id: v._id.toString() }));
  }

  async createVehicleModel(admin: AuthenticatedPrincipal, body: Record<string, any>): Promise<Record<string, unknown>> {
    const created = await this.vehicleCatalogModel.create({
      name: String(body.name || `${body.manufacturer} ${body.model}`).trim(),
      manufacturer: String(body.manufacturer).trim(),
      model: String(body.model).trim(),
      segmentSlug: String(body.segmentSlug || 'laso-sedan').toLowerCase(),
      wheels: Number(body.wheels || 4),
      fuelType: body.fuelType || 'petrol',
      passengerCapacity: Number(body.passengerCapacity || 4),
      cargoCapacityKg: Number(body.cargoCapacityKg || 50),
      imageUrl: String(body.imageUrl || ''),
      isOutstationModel: Boolean(body.isOutstationModel),
      outstationPricing: body.outstationPricing || null,
      status: body.status || 'active',
    });
    await this.ops.logAudit(admin, 'VEHICLE_MODEL_CREATED', 'vehicle_model', created._id.toString(), { name: created.name });
    return { ...created.toObject(), id: created._id.toString() };
  }

  async updateVehicleModelStatus(admin: AuthenticatedPrincipal, id: string, status: 'active' | 'inactive' | 'archived'): Promise<Record<string, unknown>> {
    const updated = await this.vehicleCatalogModel.findByIdAndUpdate(id, { $set: { status } }, { new: true });
    if (!updated) throw new DomainException('VEHICLE_MODEL_NOT_FOUND', 'Vehicle model not found.', HttpStatus.NOT_FOUND);
    await this.ops.logAudit(admin, 'VEHICLE_MODEL_STATUS_CHANGED', 'vehicle_model', id, { status });
    return { ...updated.toObject(), id: updated._id.toString() };
  }

  async previewPricingRule(regionSlug: string, vehicleCategorySlug: string, rideType: number): Promise<Record<string, unknown>> {
    const rule = await this.pricingModel
      .findOne({ regionSlug: regionSlug.toLowerCase(), vehicleCategorySlug: vehicleCategorySlug.toLowerCase(), rideType, isActive: true })
      .sort({ version: -1 })
      .lean()
      .exec();
    return {
      hierarchyPrecedence: ['global_default', 'country', 'region', 'city', 'vehicle_segment', 'ride_type', 'scheduled_time'],
      matchedRule: rule ? { ...rule, id: rule._id.toString() } : null,
      currencyCode: rule?.currencyCode || 'BTN',
    };
  }

  async listSubscriptionPlans(category?: string): Promise<Array<Record<string, unknown>>> {
    const filter: Record<string, unknown> = { archivedAt: null };
    if (category) filter.planCategory = category;
    const plans = await this.subPlanModel.find(filter).sort({ displayOrder: 1, createdAt: -1 }).lean().exec();
    return plans.map((p) => ({ ...p, id: p._id.toString() }));
  }

  async upsertSubscriptionPlan(admin: AuthenticatedPrincipal, body: Record<string, any>): Promise<Record<string, unknown>> {
    const code = String(body.code || `PLAN_${uuidv4().slice(0, 6)}`).trim().toUpperCase();
    const base = Number(body.baseAmountMinor || 0);
    const tax = Number(body.taxMinor || 0);
    const fee = Number(body.feeMinor || 0);
    const finalAmountMinor = Math.max(0, base + tax + fee);

    const saved = await this.subPlanModel.findOneAndUpdate(
      { code },
      {
        $set: {
          name: String(body.name || code),
          subtitle: String(body.subtitle || ''),
          description: String(body.description || ''),
          benefits: Array.isArray(body.benefits) ? body.benefits : [],
          planCategory: body.planCategory || 'daily_segment',
          segmentSlug: body.segmentSlug ? String(body.segmentSlug).toLowerCase() : null,
          placement: body.placement || null,
          regionSlug: String(body.regionSlug || 'thimphu').toLowerCase(),
          durationDays: Math.max(1, Number(body.durationDays || 30)),
          baseAmountMinor: base,
          taxMinor: tax,
          feeMinor: fee,
          finalAmountMinor,
          currencyCode: String(body.currencyCode || 'BTN').toUpperCase(),
          displayOrder: Number(body.displayOrder ?? 10),
          isActive: body.isActive !== false,
          appVisible: body.appVisible !== false,
          webVisible: body.webVisible !== false,
          archivedAt: body.archived ? new Date() : null,
        },
      },
      { upsert: true, new: true },
    );
    await this.ops.logAudit(admin, 'SUBSCRIPTION_PLAN_UPSERTED', 'subscription_plan', code, { finalAmountMinor });
    return { ...saved.toObject(), id: saved._id.toString() };
  }

  async sandboxPurchaseSubscription(admin: AuthenticatedPrincipal, driverId: string, planId: string): Promise<Record<string, unknown>> {
    const [drv, plan] = await Promise.all([
      this.driverModel.findById(driverId).exec(),
      this.subPlanModel.findById(planId).lean().exec(),
    ]);
    if (!drv) throw new DomainException('DRIVER_NOT_FOUND', 'Driver not found.', HttpStatus.NOT_FOUND);
    if (!plan) throw new DomainException('PLAN_NOT_FOUND', 'Subscription plan not found.', HttpStatus.NOT_FOUND);

    const startsAt = new Date();
    const expiresAt = new Date(startsAt.getTime() + plan.durationDays * 86400_000);
    const created = await this.txService.runInTransaction(async (session) => {
      const [sub] = await this.driverSubModel.create(
        [
          {
            driverId: drv._id,
            planId: plan._id,
            planSnapshot: { code: plan.code, name: plan.name, durationDays: plan.durationDays, finalAmountMinor: plan.finalAmountMinor },
            planCategory: plan.planCategory,
            segmentSlug: plan.segmentSlug || null,
            status: 'active',
            startsAt,
            expiresAt,
            paidAmountMinor: plan.finalAmountMinor,
            currencyCode: plan.currencyCode,
            paymentMode: 'sandbox',
            isTestSynthetic: drv.isTestSynthetic || false,
          },
        ],
        { session },
      );
      await this.driverModel.updateOne(
        { _id: drv._id },
        { $set: { activeSubscriptionId: sub._id, subscriptionExpiresAt: expiresAt } },
        { session },
      );
      return sub;
    });
    await this.ops.logAudit(admin, 'DRIVER_SANDBOX_SUBSCRIPTION_PURCHASED', 'driver_subscription', created._id.toString(), { driverId, planId });
    return { ...created.toObject(), id: created._id.toString() };
  }

  async listDriverSubscriptions(): Promise<Array<Record<string, unknown>>> {
    const now = new Date();
    const items = await this.driverSubModel.find().sort({ createdAt: -1 }).limit(100).lean().exec();
    return items.map((s) => ({
      ...s,
      id: s._id.toString(),
      effectiveStatus: s.expiresAt && new Date(s.expiresAt) <= now ? 'expired' : s.status,
    }));
  }

  async listAds(approvalStatus?: string): Promise<Array<Record<string, unknown>>> {
    const filter: Record<string, unknown> = { archivedAt: null };
    if (approvalStatus) filter.approvalStatus = approvalStatus;
    const ads = await this.adsModel.find(filter).sort({ createdAt: -1 }).limit(100).lean().exec();
    return ads.map((a) => ({ ...a, id: a._id.toString() }));
  }

  async createOrUpdateAd(admin: AuthenticatedPrincipal, body: Record<string, any>): Promise<Record<string, unknown>> {
    const ad = await this.adsModel.create({
      advertiserRole: body.advertiserRole === 'driver' ? 'driver' : 'agency',
      advertiserId: String(body.advertiserId || ''),
      agencyName: String(body.agencyName || 'LaSO Partner'),
      contactPhone: String(body.contactPhone || ''),
      contactEmail: String(body.contactEmail || ''),
      title: String(body.title),
      description: String(body.description || ''),
      imageUrl: String(body.imageUrl || ''),
      adLevel: ([1, 2, 3].includes(Number(body.adLevel)) ? Number(body.adLevel) : 1) as 1 | 2 | 3,
      placement: String(body.placement || 'outstation'),
      countryCode: String(body.countryCode || 'BT').toUpperCase(),
      regionSlug: String(body.regionSlug || 'thimphu').toLowerCase(),
      startDate: body.startDate ? new Date(String(body.startDate)) : new Date(),
      expiryDate: body.expiryDate ? new Date(String(body.expiryDate)) : new Date(Date.now() + 30 * 86400_000),
      approvalStatus: 'pending',
      isActive: false,
      riderPlacementSupported: false,
    });
    await this.ops.logAudit(admin, 'OUTSTATION_AD_CREATED', 'outstation_ad', ad._id.toString(), { title: ad.title });
    return { ...ad.toObject(), id: ad._id.toString() };
  }

  async reviewAd(admin: AuthenticatedPrincipal, adId: string, approvalStatus: 'approved' | 'rejected', isActive?: boolean): Promise<Record<string, unknown>> {
    const updated = await this.adsModel.findByIdAndUpdate(
      adId,
      { $set: { approvalStatus, isActive: approvalStatus === 'approved' ? isActive !== false : false } },
      { new: true },
    );
    if (!updated) throw new DomainException('AD_NOT_FOUND', 'Advertisement not found.', HttpStatus.NOT_FOUND);
    await this.ops.logAudit(admin, 'OUTSTATION_AD_REVIEWED', 'outstation_ad', adId, { approvalStatus });
    return { ...updated.toObject(), id: updated._id.toString() };
  }

  async reviewScopedKyc(
    admin: AuthenticatedPrincipal,
    driverId: string,
    body: { kycScope: 'daily' | 'outstation' | 'all'; decision: KycStatus; reason?: string },
  ): Promise<Record<string, unknown>> {
    const driver = await this.driverModel.findById(driverId).exec();
    if (!driver) throw new DomainException('DRIVER_NOT_FOUND', 'Driver not found.', HttpStatus.NOT_FOUND);

    const setFields: Record<string, unknown> = { kycReviewedAt: new Date(), kycRejectionReason: body.reason || null };
    if (body.kycScope === 'daily' || body.kycScope === 'all') {
      setFields.dailyKycStatus = body.decision;
      setFields.kycStatus = body.decision;
      if (body.decision === KycStatus.REJECTED || body.decision === KycStatus.SUSPENDED) {
        setFields.onlineStatus = 'offline';
        setFields.availabilityState = 'offline';
      }
    }
    if (body.kycScope === 'outstation' || body.kycScope === 'all') {
      setFields.outstationKycStatus = body.decision;
    }

    const updated = await this.driverModel.findByIdAndUpdate(driverId, { $set: setFields }, { new: true }).lean().exec();
    await this.ops.logAudit(admin, 'DRIVER_SCOPED_KYC_REVIEWED', 'driver', driverId, body);
    this.realtime.emitAdminEvent('admin:driver_update', {
      driverId,
      kycScope: body.kycScope,
      kycStatus: updated?.kycStatus,
      outstationKycStatus: updated?.outstationKycStatus,
    });
    this.realtime.server?.to(`driver:${driverId}`).emit('driver:kyc_updated', {
      kycScope: body.kycScope,
      kycStatus: updated?.kycStatus,
      dailyKycStatus: updated?.dailyKycStatus,
      outstationKycStatus: updated?.outstationKycStatus,
      rejectionReason: body.reason || null,
    });
    return { ...updated, id: updated!._id.toString() };
  }

  async bulkVehicleReview(
    admin: AuthenticatedPrincipal,
    body: { vehicleIds: string[]; decision: 'approved' | 'rejected'; reason?: string },
  ): Promise<Record<string, unknown>> {
    const succeeded: string[] = [];
    const failed: Array<{ id: string; reason: string }> = [];
    for (const id of (body.vehicleIds || []).slice(0, 50)) {
      const veh = await this.vehicleModel.findById(id).lean().exec();
      if (!veh) {
        failed.push({ id, reason: 'Vehicle not found' });
        continue;
      }
      if (body.decision === 'approved' && veh.insuranceExpiry && new Date(veh.insuranceExpiry) <= new Date()) {
        failed.push({ id, reason: 'Expired insurance blocks approval' });
        continue;
      }
      await this.vehicleModel.updateOne(
        { _id: veh._id },
        {
          $set: {
            inspectionStatus: body.decision,
            isActive: body.decision === 'approved',
            rejectionReason: body.reason || null,
            reviewedByAdminId: new Types.ObjectId(admin.userId),
            reviewedAt: new Date(),
          },
        },
      );
      if (body.decision === 'approved') {
        const drv = await this.driverModel.findById(veh.driverId).lean().exec();
        const drvPatch: Record<string, unknown> = { $addToSet: { eligibleCategorySlugs: veh.categorySlug } };
        if (!drv?.activeVehicleId) drvPatch.$set = { activeVehicleId: veh._id };
        await this.driverModel.updateOne({ _id: veh.driverId }, drvPatch);
      }
      const drvIdStr = veh.driverId.toString();
      this.realtime.emitAdminEvent('admin:driver_update', { driverId: drvIdStr, vehicleId: id, decision: body.decision });
      this.realtime.server?.to(`driver:${drvIdStr}`).emit('driver:vehicle_updated', {
        vehicleId: id,
        categorySlug: veh.categorySlug,
        inspectionStatus: body.decision,
        rejectionReason: body.reason || null,
      });
      succeeded.push(id);
    }
    await this.ops.logAudit(admin, 'VEHICLES_BULK_REVIEW', 'vehicle', 'batch', { succeededCount: succeeded.length, failedCount: failed.length, decision: body.decision, reason: body.reason });
    return { succeeded, failed };
  }

  async listSubdivisions(countryCode?: string): Promise<Array<Record<string, unknown>>> {
    const filter: Record<string, unknown> = { archivedAt: null };
    if (countryCode) filter.countryCode = countryCode.toUpperCase();
    const items = await this.subdivisionModel.find(filter).sort({ countryCode: 1, level: 1, name: 1 }).lean().exec();
    return items.map((s) => ({ ...s, id: s._id.toString() }));
  }

  async upsertSubdivision(admin: AuthenticatedPrincipal, body: Record<string, any>): Promise<Record<string, unknown>> {
    const countryCode = String(body.countryCode || 'BT').toUpperCase();
    const level = (['state', 'district', 'city'].includes(body.level) ? body.level : 'city') as 'state' | 'district' | 'city';
    const code = String(body.code || `${countryCode}-${String(body.name).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`).toLowerCase();
    const saved = await this.subdivisionModel.findOneAndUpdate(
      { countryCode, level, code },
      {
        $set: {
          parentCode: body.parentCode ? String(body.parentCode).toLowerCase() : null,
          name: String(body.name || code),
          latitude: body.latitude !== undefined ? Number(body.latitude) : null,
          longitude: body.longitude !== undefined ? Number(body.longitude) : null,
          timezone: String(body.timezone || 'Asia/Thimphu'),
          serviceEnabled: body.serviceEnabled !== false,
          isActive: body.isActive !== false,
          archivedAt: body.archived ? new Date() : null,
        },
      },
      { upsert: true, new: true },
    );
    await this.ops.logAudit(admin, 'GEO_SUBDIVISION_UPSERTED', 'geo_subdivision', code, { countryCode, level });
    return { ...saved.toObject(), id: saved._id.toString() };
  }

  async upsertSupportReason(admin: AuthenticatedPrincipal, body: Record<string, any>): Promise<Record<string, unknown>> {
    const reasonType = Number(body.reasonType || 1);
    const code = String(body.code || '').trim();
    if (!code) throw new DomainException('CODE_REQUIRED', 'Support reason code is required.', HttpStatus.BAD_REQUEST);
    const saved = await this.reasonModel.findOneAndUpdate(
      { reasonType, code },
      {
        $set: {
          labelsI18n: body.labelsI18n || { en: String(body.label || code) },
          description: String(body.description || ''),
          requiresComment: Boolean(body.requiresComment),
          sortOrder: Number(body.sortOrder ?? 10),
          isActive: body.isActive !== false,
          archivedAt: body.archived ? new Date() : null,
        },
      },
      { upsert: true, new: true },
    );
    await this.ops.logAudit(admin, 'SUPPORT_REASON_UPSERTED', 'support_reason', `${reasonType}:${code}`, { isActive: saved.isActive });
    return { ...saved.toObject(), id: saved._id.toString() };
  }

  async listRequiredActions(): Promise<Array<Record<string, unknown>>> {
    const items = await this.reqActionModel.find().sort({ displayOrder: 1 }).lean().exec();
    return items.map((a) => ({ ...a, id: a._id.toString() }));
  }

  async upsertRequiredAction(admin: AuthenticatedPrincipal, body: Record<string, any>): Promise<Record<string, unknown>> {
    const actionKey = String(body.actionKey || '').trim().toLowerCase();
    if (!actionKey) throw new DomainException('ACTION_KEY_REQUIRED', 'Unique actionKey is required.', HttpStatus.BAD_REQUEST);
    const saved = await this.reqActionModel.findOneAndUpdate(
      { actionKey },
      {
        $set: {
          title: String(body.title || actionKey),
          description: String(body.description || ''),
          targetAudience: body.targetAudience || 'driver',
          serviceScope: String(body.serviceScope || 'all'),
          countryCode: String(body.countryCode || 'BT').toUpperCase(),
          regionSlug: String(body.regionSlug || 'all').toLowerCase(),
          priority: body.priority || 'medium',
          displayOrder: Number(body.displayOrder ?? 10),
          blocking: Boolean(body.blocking),
          isActive: body.isActive !== false,
          dueDate: body.dueDate ? new Date(String(body.dueDate)) : null,
        },
      },
      { upsert: true, new: true },
    );
    await this.ops.logAudit(admin, 'REQUIRED_ACTION_UPSERTED', 'required_action', actionKey, { isActive: saved.isActive });
    return { ...saved.toObject(), id: saved._id.toString() };
  }
}
