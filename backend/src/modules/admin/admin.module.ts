import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Injectable,
  Module,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Model, Types } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { AuthenticatedPrincipal, CurrentUser, Roles } from '../../common/decorators/auth.decorators';
import { DomainException } from '../../common/filters/http-exception.filter';
import {
  ACTIVE_RIDE_STATUS_CODES,
  DriverOnlineStatus,
  KycStatus,
  ParcelDistanceScope,
  ParcelSize,
  ParcelStatus,
  ParcelVehicleType,
  PaymentMethod,
  RideStatusCode,
  RideStatusName,
  UserRole,
} from '../../contracts/enums';
import { MongoTransactionService, OutboxService } from '../../database/database.module';
import { User, UserDocument } from '../../database/schemas/auth-user.schemas';
import {
  Driver,
  DriverDocument,
  DriverLocation,
  DriverLocationDocument,
  DriverVerificationDoc,
  DriverVerificationDocDocument,
  ServiceRegion,
  ServiceRegionDocument,
  Vehicle,
  VehicleCategory,
  VehicleCategoryDocument,
  VehicleDocument,
} from '../../database/schemas/fleet-geo.schemas';
import {
  Ride,
  RideDispatchOffer,
  RideDispatchOfferDocument,
  RideDocument,
  RideReview,
  RideReviewDocument,
  RideStateEvent,
  RideStateEventDocument,
} from '../../database/schemas/rides-dispatch.schemas';
import {
  ParcelClaim,
  ParcelClaimDocument,
  ParcelDispatchOffer,
  ParcelDispatchOfferDocument,
  ParcelOrder,
  ParcelOrderDocument,
  ParcelStateEvent,
  ParcelStateEventDocument,
} from '../../database/schemas/parcel-logistics.schemas';
import {
  DriverPayout,
  DriverPayoutDocument,
  LedgerJournal,
  LedgerJournalDocument,
  Payment,
  PaymentDocument,
  Refund,
  RefundDocument,
  Wallet,
  WalletDocument,
  WalletTransaction,
  WalletTransactionDocument,
} from '../../database/schemas/financials.schemas';
import {
  SosIncident,
  SosIncidentDocument,
  SupportTicket,
  SupportTicketDocument,
} from '../../database/schemas/comms-support-admin-reliability.schemas';
import { RealtimeGateway } from '../realtime/realtime.module';
import { StorageProviderService } from '../../integrations/storage/storage.service';
import { WalletLedgerService, WalletModule } from '../wallet/wallet.module';
import { AdminOpsService } from './admin-ops.service';
import { AdminReportsService } from './admin-reports.service';
import { AdminFleetGrowthService } from './admin-fleet-growth.service';
import { AdminSystemService } from './admin-system.service';
import { AdminExtendedController } from './admin-extended.controller';

const ALL_ADMIN = [
  UserRole.SUPER_ADMIN,
  UserRole.OPS_DISPATCH,
  UserRole.KYC_REVIEWER,
  UserRole.FINANCE,
  UserRole.SUPPORT,
  UserRole.READ_ONLY,
];

const PARCEL_SIZE_RANK: Record<ParcelSize, number> = {
  [ParcelSize.SMALL]: 0,
  [ParcelSize.MEDIUM]: 1,
  [ParcelSize.LARGE]: 2,
  [ParcelSize.EXTRA_LARGE]: 3,
};

const PARCEL_VEHICLE_SLUG_MAP: Record<ParcelVehicleType, string> = {
  [ParcelVehicleType.BIKE]: 'laso-bike',
  [ParcelVehicleType.AUTO]: 'laso-auto',
  [ParcelVehicleType.MINI_CAR]: 'laso-mini',
  [ParcelVehicleType.SEDAN]: 'laso-sedan',
  [ParcelVehicleType.SUV]: 'laso-suv',
  [ParcelVehicleType.CARGO_VAN]: 'cargo_van',
  [ParcelVehicleType.MINI_TRUCK]: 'mini_truck',
  [ParcelVehicleType.TRUCK]: 'truck',
};

function maskPhone(phone?: string | null): string {
  if (!phone) return '';
  return phone.length > 4 ? `${phone.slice(0, 4)}****${phone.slice(-3)}` : '****';
}

@Injectable()
export class AdminService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(Driver.name) private readonly driverModel: Model<DriverDocument>,
    @InjectModel(DriverVerificationDoc.name) private readonly docModel: Model<DriverVerificationDocDocument>,
    @InjectModel(DriverLocation.name) private readonly driverLocModel: Model<DriverLocationDocument>,
    @InjectModel(Vehicle.name) private readonly vehicleModel: Model<VehicleDocument>,
    @InjectModel(VehicleCategory.name) private readonly vehCatModel: Model<VehicleCategoryDocument>,
    @InjectModel(ServiceRegion.name) private readonly regionModel: Model<ServiceRegionDocument>,
    @InjectModel(Ride.name) private readonly rideModel: Model<RideDocument>,
    @InjectModel(RideStateEvent.name) private readonly rideEventModel: Model<RideStateEventDocument>,
    @InjectModel(RideDispatchOffer.name) private readonly rideOfferModel: Model<RideDispatchOfferDocument>,
    @InjectModel(RideReview.name) private readonly reviewModel: Model<RideReviewDocument>,
    @InjectModel(ParcelOrder.name) private readonly parcelModel: Model<ParcelOrderDocument>,
    @InjectModel(ParcelStateEvent.name) private readonly parcelEventModel: Model<ParcelStateEventDocument>,
    @InjectModel(ParcelDispatchOffer.name) private readonly parcelOfferModel: Model<ParcelDispatchOfferDocument>,
    @InjectModel(ParcelClaim.name) private readonly claimModel: Model<ParcelClaimDocument>,
    @InjectModel(Wallet.name) private readonly walletModel: Model<WalletDocument>,
    @InjectModel(WalletTransaction.name) private readonly walletTxModel: Model<WalletTransactionDocument>,
    @InjectModel(LedgerJournal.name) private readonly journalModel: Model<LedgerJournalDocument>,
    @InjectModel(Payment.name) private readonly paymentModel: Model<PaymentDocument>,
    @InjectModel(Refund.name) private readonly refundModel: Model<RefundDocument>,
    @InjectModel(DriverPayout.name) private readonly payoutModel: Model<DriverPayoutDocument>,
    @InjectModel(SupportTicket.name) private readonly ticketModel: Model<SupportTicketDocument>,
    @InjectModel(SosIncident.name) private readonly sosModel: Model<SosIncidentDocument>,
    private readonly ops: AdminOpsService,
    private readonly walletLedger: WalletLedgerService,
    private readonly txService: MongoTransactionService,
    private readonly outbox: OutboxService,
    private readonly realtime: RealtimeGateway,
    private readonly storage: StorageProviderService,
  ) {}

  private resolveDateRange(preset?: string, from?: string, to?: string): { start?: Date; end?: Date } {
    const now = new Date();
    if (preset === 'today') {
      const start = new Date(now);
      start.setHours(0, 0, 0, 0);
      return { start, end: now };
    }
    if (preset === 'yesterday') {
      const start = new Date(now);
      start.setDate(start.getDate() - 1);
      start.setHours(0, 0, 0, 0);
      const end = new Date(start);
      end.setHours(23, 59, 59, 999);
      return { start, end };
    }
    if (preset === '7d') {
      return { start: new Date(now.getTime() - 7 * 86400 * 1000), end: now };
    }
    if (preset === '30d') {
      return { start: new Date(now.getTime() - 30 * 86400 * 1000), end: now };
    }
    if (from || to) {
      return {
        start: from ? new Date(from) : undefined,
        end: to ? new Date(to) : now,
      };
    }
    return {};
  }

  async getDashboardMetrics(query: {
    preset?: string;
    from?: string;
    to?: string;
    countryCode?: string;
    regionSlug?: string;
    rideType?: string;
  }) {
    const range = this.resolveDateRange(query.preset, query.from, query.to);
    const createdFilter = range.start || range.end ? { ...(range.start ? { $gte: range.start } : {}), ...(range.end ? { $lte: range.end } : {}) } : null;

    let regionSlugs: string[] | null = null;
    if (query.regionSlug) {
      regionSlugs = [query.regionSlug.toLowerCase()];
    } else if (query.countryCode) {
      const regs = await this.regionModel.find({ countryCode: query.countryCode.toUpperCase() }).select('slug').lean().exec();
      regionSlugs = regs.map((r) => r.slug);
    }

    const userFilter: Record<string, unknown> = { deletedAt: null };
    if (query.countryCode) userFilter.countryCode = query.countryCode.toUpperCase();
    if (createdFilter) userFilter.createdAt = createdFilter;

    const drvFilter: Record<string, unknown> = {};
    if (regionSlugs) drvFilter.serviceRegionSlug = { $in: regionSlugs };

    const rideFilter: Record<string, unknown> = {};
    if (regionSlugs) rideFilter.regionSlug = { $in: regionSlugs };
    if (query.rideType) rideFilter.rideType = Number(query.rideType);
    if (createdFilter) rideFilter.requestedAt = createdFilter;

    const parcelFilter: Record<string, unknown> = {};
    if (regionSlugs) parcelFilter.regionSlug = { $in: regionSlugs };
    if (createdFilter) parcelFilter.createdAt = createdFilter;

    const [
      totalUsers,
      totalDrivers,
      approvedDrivers,
      pendingDriverApprovals,
      onlineDrivers,
      availableDrivers,
      activeRides,
      completedRides,
      cancelledRides,
      pendingBookings,
      activeParcels,
      completedParcels,
      pendingClaims,
      pendingPayouts,
      openSupportTickets,
      activeSos,
      rideByCurrency,
      parcelByCurrency,
    ] = await Promise.all([
      this.userModel.countDocuments(userFilter),
      this.driverModel.countDocuments(drvFilter),
      this.driverModel.countDocuments({ ...drvFilter, kycStatus: KycStatus.APPROVED }),
      this.driverModel.countDocuments({ ...drvFilter, kycStatus: { $in: [KycStatus.PENDING, KycStatus.IN_REVIEW] } }),
      this.driverModel.countDocuments({ ...drvFilter, onlineStatus: { $in: [DriverOnlineStatus.ONLINE, DriverOnlineStatus.ON_TRIP] } }),
      this.driverModel.countDocuments({ ...drvFilter, onlineStatus: DriverOnlineStatus.ONLINE, kycStatus: KycStatus.APPROVED, isSuspended: false, activeRideId: null, activeParcelId: null }),
      this.rideModel.countDocuments({ ...rideFilter, statusCode: { $in: ACTIVE_RIDE_STATUS_CODES } }),
      this.rideModel.countDocuments({ ...rideFilter, statusCode: RideStatusCode.COMPLETED }),
      this.rideModel.countDocuments({ ...rideFilter, statusCode: { $in: [RideStatusCode.CANCELED_BY_USER, RideStatusCode.CANCELED_BY_DRIVER, RideStatusCode.NO_DRIVER_AVAILABLE] } }),
      this.rideModel.countDocuments({ ...rideFilter, statusCode: RideStatusCode.REQUESTED }),
      this.parcelModel.countDocuments({ ...parcelFilter, status: { $in: [ParcelStatus.CREATED, ParcelStatus.SEARCHING, ParcelStatus.MATCHED, ParcelStatus.PICKED_UP, ParcelStatus.IN_TRANSIT] } }),
      this.parcelModel.countDocuments({ ...parcelFilter, status: ParcelStatus.DELIVERED }),
      this.claimModel.countDocuments({ status: 'open' }),
      this.payoutModel.countDocuments({ status: 'queued' }),
      this.ticketModel.countDocuments({ status: { $in: ['open', 'in_progress', 'waiting_user'] } }),
      this.sosModel.countDocuments({ status: 'active' }),
      this.rideModel.aggregate([
        { $match: { ...rideFilter, statusCode: RideStatusCode.COMPLETED } },
        { $group: { _id: '$currencyCode', totalRevenueMinor: { $sum: '$finalFareMinor' }, platformCommissionMinor: { $sum: '$platformFeeMinor' }, driverEarningsMinor: { $sum: '$driverCutMinor' } } },
      ]),
      this.parcelModel.aggregate([
        { $match: { ...parcelFilter, status: ParcelStatus.DELIVERED } },
        { $group: { _id: '$currencyCode', totalRevenueMinor: { $sum: '$totalFareMinor' }, platformCommissionMinor: { $sum: '$platformFeeMinor' }, driverEarningsMinor: { $sum: '$driverCutMinor' } } },
      ]),
    ]);

    // Merge currency totals WITHOUT mixing across currencies
    const currencyMap = new Map<string, { currencyCode: string; totalRevenueMinor: number; platformCommissionMinor: number; driverEarningsMinor: number }>();
    for (const row of [...rideByCurrency, ...parcelByCurrency]) {
      const code = String(row._id || 'BTN');
      const existing = currencyMap.get(code) || { currencyCode: code, totalRevenueMinor: 0, platformCommissionMinor: 0, driverEarningsMinor: 0 };
      existing.totalRevenueMinor += Number(row.totalRevenueMinor || 0);
      existing.platformCommissionMinor += Number(row.platformCommissionMinor || 0);
      existing.driverEarningsMinor += Number(row.driverEarningsMinor || 0);
      currencyMap.set(code, existing);
    }

    return {
      totalUsers,
      totalRiders: totalUsers,
      totalDrivers,
      approvedDrivers,
      pendingDriverApprovals,
      onlineDrivers,
      availableDrivers,
      activeRides,
      completedRides,
      cancelledRides,
      pendingBookings,
      activeParcels,
      completedParcels,
      pendingClaims,
      pendingPayouts,
      openSupportTickets,
      activeSos,
      byCurrency: Array.from(currencyMap.values()),
    };
  }

  // Riders
  async listUsers(limit = 30, page = 1, search?: string, countryCode?: string, status?: string, role?: UserRole): Promise<Record<string, unknown>> {
    const filter: Record<string, unknown> = { deletedAt: null };
    if (countryCode) filter.countryCode = countryCode.toUpperCase();
    if (status) filter.status = status;
    if (search?.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ fullName: rx }, { publicId: rx }, { phoneE164: rx }, { email: rx }];
    }
    const safeLimit = Math.min(Math.max(limit, 1), 100);
    const [items, total] = await Promise.all([
      this.userModel.find(filter).sort({ createdAt: -1 }).skip((Math.max(page, 1) - 1) * safeLimit).limit(safeLimit).lean().exec(),
      this.userModel.countDocuments(filter),
    ]);
    const shouldMask = role === UserRole.READ_ONLY || role === UserRole.SUPPORT;
    const mapped = items.map((u) => ({
      ...u,
      id: u._id.toString(),
      phoneE164: shouldMask ? maskPhone(u.phoneE164) : u.phoneE164,
    }));
    return { items: mapped, total, page, limit: safeLimit };
  }

  async getRiderDetail(userId: string, role?: UserRole): Promise<Record<string, unknown>> {
    if (!Types.ObjectId.isValid(userId)) throw new DomainException('INVALID_USER_ID', 'Invalid rider ID.', HttpStatus.BAD_REQUEST);
    const uid = new Types.ObjectId(userId);
    const user = await this.userModel.findById(uid).lean().exec();
    if (!user) throw new DomainException('USER_NOT_FOUND', 'Rider not found.', HttpStatus.NOT_FOUND);
    const [rides, parcels, wallet, tickets, reviews] = await Promise.all([
      this.rideModel.find({ userId: uid }).sort({ requestedAt: -1 }).limit(30).select('-startOtpHash -startOtpEnc').lean().exec(),
      this.parcelModel.find({ userId: uid }).sort({ createdAt: -1 }).limit(30).select('-pickupOtpHash -pickupOtpEnc -deliveryOtpHash -deliveryOtpEnc').lean().exec(),
      this.walletLedger.getConsumerWallet(userId, 'BTN'),
      this.ticketModel.find({ reporterId: uid }).sort({ createdAt: -1 }).limit(20).lean().exec(),
      this.reviewModel.find({ revieweeId: uid }).sort({ createdAt: -1 }).limit(20).lean().exec(),
    ]);
    const shouldMask = role === UserRole.READ_ONLY;
    return {
      rider: { ...user, id: user._id.toString(), phoneE164: shouldMask ? maskPhone(user.phoneE164) : user.phoneE164 },
      rides,
      parcels,
      wallet,
      tickets,
      reviews,
    };
  }

  async updateUserStatus(admin: AuthenticatedPrincipal, userId: string, status: 'active' | 'suspended' | 'deleted') {
    const patch: Record<string, unknown> = { status };
    if (status === 'deleted') patch.deletedAt = new Date();
    const updated = await this.userModel.findByIdAndUpdate(userId, { $set: patch }, { new: true });
    if (!updated) throw new DomainException('USER_NOT_FOUND', 'User not found.', HttpStatus.NOT_FOUND);
    await this.ops.logAudit(admin, 'USER_STATUS_UPDATED', 'user', userId, { status });
    return { id: updated._id.toString(), status: updated.status };
  }

  // Drivers, Docs & Vehicles
  async listDrivers(
    kycStatus?: string,
    search?: string,
    onlineStatus?: string,
    page = 1,
    limit = 50,
    role?: UserRole,
    outstationKycStatus?: string,
  ): Promise<Record<string, unknown>> {
    const filter: Record<string, unknown> = {};
    if (kycStatus) {
      const parts = kycStatus.split(',').map((s) => s.trim()).filter(Boolean);
      filter.kycStatus = parts.length > 1 ? { $in: parts } : parts[0];
    }
    if (outstationKycStatus) {
      const parts = outstationKycStatus.split(',').map((s) => s.trim()).filter(Boolean);
      filter.outstationKycStatus = parts.length > 1 ? { $in: parts } : parts[0];
    }
    if (onlineStatus) filter.onlineStatus = onlineStatus;
    if (search?.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ fullName: rx }, { publicId: rx }, { phoneE164: rx }];
    }
    const safeLimit = Math.min(Math.max(limit, 1), 100);
    const [drivers, total] = await Promise.all([
      this.driverModel.find(filter).sort({ createdAt: -1 }).skip((Math.max(page, 1) - 1) * safeLimit).limit(safeLimit).lean().exec(),
      this.driverModel.countDocuments(filter),
    ]);
    const shouldMask = role === UserRole.READ_ONLY;
    return {
      items: drivers.map((d) => ({
        ...d,
        id: d._id.toString(),
        phoneE164: shouldMask ? maskPhone(d.phoneE164) : d.phoneE164,
      })),
      total,
      page,
      limit: safeLimit,
    };
  }

  async getDriverDetail(driverId: string, role?: UserRole): Promise<Record<string, unknown>> {
    if (!Types.ObjectId.isValid(driverId)) throw new DomainException('INVALID_DRIVER_ID', 'Invalid driver ID.', HttpStatus.BAD_REQUEST);
    const drvId = new Types.ObjectId(driverId);
    const driver = await this.driverModel.findById(drvId).lean().exec();
    if (!driver) throw new DomainException('DRIVER_NOT_FOUND', 'Driver not found.', HttpStatus.NOT_FOUND);

    const [docs, vehicles, rides, parcels, wallet, payouts] = await Promise.all([
      this.docModel.find({ driverId: drvId }).sort({ createdAt: -1 }).lean().exec(),
      this.vehicleModel.find({ driverId: drvId }).sort({ createdAt: -1 }).lean().exec(),
      this.rideModel.find({ driverId: drvId }).sort({ requestedAt: -1 }).limit(30).select('-startOtpHash -startOtpEnc').lean().exec(),
      this.parcelModel.find({ driverId: drvId }).sort({ createdAt: -1 }).limit(30).select('-pickupOtpHash -pickupOtpEnc -deliveryOtpHash -deliveryOtpEnc').lean().exec(),
      this.walletLedger.getWalletSummary('driver', driverId, 'BTN'),
      this.payoutModel.find({ driverId: drvId }).sort({ createdAt: -1 }).limit(20).lean().exec(),
    ]);

    const showSensitiveDocs = [UserRole.SUPER_ADMIN, UserRole.KYC_REVIEWER, UserRole.OPS_DISPATCH].includes(role as UserRole);
    const enrichedDocs = docs.map((d) => {
      let viewUrl: string | null = null;
      if (showSensitiveDocs && d.fileKey) {
        try {
          viewUrl = this.storage.createSignedViewUrl(d.fileKey);
        } catch {
          viewUrl = null;
        }
      }
      return showSensitiveDocs
        ? { ...d, id: d._id.toString(), viewUrl }
        : { id: d._id.toString(), docType: d.docType, verificationStatus: d.verificationStatus, expiryDate: d.expiryDate };
    });
    return {
      driver: { ...driver, id: driver._id.toString() },
      documents: enrichedDocs,
      vehicles,
      rides,
      parcels,
      wallet,
      payouts,
    };
  }

  async reviewDriverDocument(
    admin: AuthenticatedPrincipal,
    driverId: string,
    docId: string,
    decision: 'approved' | 'rejected' | 'resubmission_required',
    rejectionReason?: string,
  ) {
    const doc = await this.docModel.findOneAndUpdate(
      { _id: new Types.ObjectId(docId), driverId: new Types.ObjectId(driverId) },
      {
        $set: {
          verificationStatus: decision,
          rejectionReason: rejectionReason || null,
          reviewedByAdminId: new Types.ObjectId(admin.userId),
          reviewedAt: new Date(),
        },
        $push: {
          reviewHistory: {
            status: decision,
            rejectionReason: rejectionReason || null,
            reviewedByAdminId: admin.userId,
            reviewedAt: new Date(),
          },
        },
      },
      { new: true },
    );
    if (!doc) throw new DomainException('DOC_NOT_FOUND', 'Driver document not found.', HttpStatus.NOT_FOUND);
    await this.ops.logAudit(admin, 'DRIVER_DOCUMENT_REVIEWED', 'driver_document', docId, { driverId, decision, rejectionReason });
    this.realtime.emitAdminEvent('admin:driver_update', { driverId, docId, docType: doc.docType, decision });
    this.realtime.server?.to(`driver:${driverId}`).emit('driver:kyc_updated', {
      docId,
      docType: doc.docType,
      decision,
      rejectionReason: rejectionReason || null,
    });
    return doc;
  }

  async reviewDriverKyc(
    admin: AuthenticatedPrincipal,
    driverId: string,
    decision: 'approved' | 'rejected' | 'resubmission_required' | 'suspended',
    rejectionReason?: string,
  ) {
    const kycStatus =
      decision === 'approved'
        ? KycStatus.APPROVED
        : decision === 'suspended'
          ? KycStatus.SUSPENDED
          : decision === 'resubmission_required'
            ? KycStatus.PENDING
            : KycStatus.REJECTED;
    const isSuspended = decision === 'suspended';
    const drv = await this.driverModel.findByIdAndUpdate(
      driverId,
      {
        $set: {
          kycStatus,
          dailyKycStatus: kycStatus,
          kycRejectionReason: rejectionReason || null,
          kycReviewedAt: new Date(),
          ...(isSuspended ? { isSuspended: true, onlineStatus: DriverOnlineStatus.OFFLINE, availabilityState: 'suspended' } : {}),
        },
      },
      { new: true },
    );
    if (!drv) throw new DomainException('DRIVER_NOT_FOUND', 'Driver not found.', HttpStatus.NOT_FOUND);

    const docStatus = decision === 'approved' ? 'approved' : decision === 'resubmission_required' ? 'resubmission_required' : 'rejected';
    await this.docModel.updateMany(
      { driverId: drv._id, verificationStatus: { $in: ['pending', 'resubmission_required'] } },
      {
        $set: { verificationStatus: docStatus, rejectionReason: rejectionReason || null, reviewedByAdminId: new Types.ObjectId(admin.userId), reviewedAt: new Date() },
        $push: { reviewHistory: { status: docStatus, rejectionReason: rejectionReason || null, reviewedByAdminId: admin.userId, reviewedAt: new Date() } },
      },
    );
    if (decision === 'approved') {
      await this.vehicleModel.updateMany({ driverId: drv._id }, { $set: { inspectionStatus: 'approved', reviewedByAdminId: new Types.ObjectId(admin.userId), reviewedAt: new Date() } });
    }
    await this.ops.logAudit(admin, 'DRIVER_KYC_REVIEWED', 'driver', driverId, { decision, rejectionReason });
    this.realtime.emitAdminEvent('admin:driver_update', { driverId, kycStatus: drv.kycStatus });
    this.realtime.server?.to(`driver:${driverId}`).emit('driver:kyc_updated', { kycStatus: drv.kycStatus, rejectionReason });
    return { driverId, kycStatus: drv.kycStatus };
  }

  async updateDriverSuspension(admin: AuthenticatedPrincipal, driverId: string, isSuspended: boolean, reason = '') {
    const patch: Record<string, unknown> = {
      isSuspended,
      suspendedReason: isSuspended ? reason : null,
    };
    if (isSuspended) {
      patch.onlineStatus = DriverOnlineStatus.OFFLINE;
      patch.availabilityState = 'suspended';
    } else {
      patch.availabilityState = 'offline';
    }
    const drv = await this.driverModel.findByIdAndUpdate(driverId, { $set: patch }, { new: true });
    if (!drv) throw new DomainException('DRIVER_NOT_FOUND', 'Driver not found.', HttpStatus.NOT_FOUND);
    await this.ops.logAudit(admin, isSuspended ? 'DRIVER_SUSPENDED' : 'DRIVER_REACTIVATED', 'driver', driverId, { isSuspended, reason });
    this.realtime.emitAdminEvent('admin:driver_update', { driverId, isSuspended: drv.isSuspended });
    this.realtime.server?.to(`driver:${driverId}`).emit('driver:kyc_updated', { isSuspended: drv.isSuspended, reason });
    return { driverId, isSuspended: drv.isSuspended };
  }

  async listVehicles(status?: string, categorySlug?: string, page = 1, limit = 50): Promise<Record<string, unknown>> {
    const filter: Record<string, unknown> = {};
    if (status) filter.inspectionStatus = status;
    if (categorySlug) filter.categorySlug = categorySlug.toLowerCase();
    const safeLimit = Math.min(limit, 100);
    const [items, total] = await Promise.all([
      this.vehicleModel.find(filter).sort({ createdAt: -1 }).skip((page - 1) * safeLimit).limit(safeLimit).lean().exec(),
      this.vehicleModel.countDocuments(filter),
    ]);
    return { items: items.map((v) => ({ ...v, id: v._id.toString() })), total, page, limit: safeLimit };
  }

  async reviewVehicle(admin: AuthenticatedPrincipal, vehicleId: string, decision: 'approved' | 'rejected', reason?: string) {
    const existing = await this.vehicleModel.findById(vehicleId).lean().exec();
    if (!existing) throw new DomainException('VEHICLE_NOT_FOUND', 'Vehicle not found.', HttpStatus.NOT_FOUND);
    if (decision === 'approved') {
      const now = Date.now();
      if ((existing.insuranceExpiry && new Date(existing.insuranceExpiry).getTime() <= now) || (existing.registrationExpiry && new Date(existing.registrationExpiry).getTime() <= now)) {
        throw new DomainException('VEHICLE_DOCUMENT_EXPIRED', 'Cannot approve vehicle with expired insurance or registration.', HttpStatus.BAD_REQUEST);
      }
    }
    const veh = await this.vehicleModel.findByIdAndUpdate(
      vehicleId,
      {
        $set: {
          inspectionStatus: decision,
          isActive: decision === 'approved',
          rejectionReason: reason || null,
          reviewedByAdminId: new Types.ObjectId(admin.userId),
          reviewedAt: new Date(),
        },
      },
      { new: true },
    );
    if (!veh) throw new DomainException('VEHICLE_NOT_FOUND', 'Vehicle not found.', HttpStatus.NOT_FOUND);
    const drvIdStr = veh.driverId.toString();
    if (decision === 'approved') {
      const drv = await this.driverModel.findById(veh.driverId).lean().exec();
      const drvPatch: Record<string, unknown> = { $addToSet: { eligibleCategorySlugs: veh.categorySlug } };
      if (!drv?.activeVehicleId) {
        drvPatch.$set = { activeVehicleId: veh._id };
      }
      await this.driverModel.updateOne({ _id: veh.driverId }, drvPatch);
    } else {
      const remainingSameCat = await this.vehicleModel.countDocuments({
        driverId: veh.driverId,
        categorySlug: veh.categorySlug,
        inspectionStatus: 'approved',
        isActive: true,
      });
      if (remainingSameCat === 0) {
        await this.driverModel.updateOne({ _id: veh.driverId }, { $pull: { eligibleCategorySlugs: veh.categorySlug } });
      }
      await this.driverModel.updateOne({ _id: veh.driverId, activeVehicleId: veh._id }, { $set: { activeVehicleId: null } });
    }
    await this.ops.logAudit(admin, 'VEHICLE_REVIEWED', 'vehicle', vehicleId, { decision, reason });
    this.realtime.emitAdminEvent('admin:driver_update', { driverId: drvIdStr, vehicleId, decision });
    this.realtime.server?.to(`driver:${drvIdStr}`).emit('driver:vehicle_updated', {
      vehicleId,
      categorySlug: veh.categorySlug,
      inspectionStatus: decision,
      rejectionReason: reason || null,
    });
    return veh;
  }

  // Rides Monitoring & Reassignment
  async listRides(statusCode?: number, regionSlug?: string, page = 1, limit = 50, activeOnly = false): Promise<Record<string, unknown>> {
    const filter: Record<string, unknown> = {};
    if (activeOnly) filter.statusCode = { $in: ACTIVE_RIDE_STATUS_CODES };
    else if (statusCode !== undefined) filter.statusCode = statusCode;
    if (regionSlug) filter.regionSlug = regionSlug.toLowerCase();
    const safeLimit = Math.min(limit, 100);
    const [items, total] = await Promise.all([
      this.rideModel.find(filter).sort({ requestedAt: -1 }).skip((page - 1) * safeLimit).limit(safeLimit).select('-startOtpHash -startOtpEnc').lean().exec(),
      this.rideModel.countDocuments(filter),
    ]);
    const drvIds = Array.from(new Set(items.map((r) => r.driverId?.toString()).filter(Boolean) as string[])).map((id) => new Types.ObjectId(id));
    const drivers = drvIds.length ? await this.driverModel.find({ _id: { $in: drvIds } }).select('fullName phoneE164').lean().exec() : [];
    const drvMap = new Map(drivers.map((d) => [d._id.toString(), d]));
    return {
      items: items.map((r) => ({
        ...r,
        id: r._id.toString(),
        driver: r.driverId ? drvMap.get(r.driverId.toString()) || null : null,
      })),
      total,
      page,
      limit: safeLimit,
    };
  }

  async getRideDetail(rideId: string): Promise<Record<string, unknown>> {
    const ride = await this.rideModel.findById(rideId).select('-startOtpHash -startOtpEnc').lean().exec();
    if (!ride) throw new DomainException('RIDE_NOT_FOUND', 'Ride not found.', HttpStatus.NOT_FOUND);
    const [events, offers, reviews, driverLoc] = await Promise.all([
      this.rideEventModel.find({ rideId: ride._id }).sort({ sequenceNumber: 1 }).lean().exec(),
      this.rideOfferModel.find({ rideId: ride._id }).sort({ createdAt: -1 }).lean().exec(),
      this.reviewModel.find({ rideId: ride._id }).lean().exec(),
      ride.driverId ? this.driverLocModel.findOne({ driverId: ride.driverId }).lean().exec() : null,
    ]);
    return { ...ride, id: ride._id.toString(), events, offers, reviews, driverLocation: driverLoc };
  }

  async reassignRideDriver(admin: AuthenticatedPrincipal, rideId: string, newDriverId: string, reason = 'OPS_REASSIGN') {
    if (!Types.ObjectId.isValid(rideId) || !Types.ObjectId.isValid(newDriverId)) {
      throw new DomainException('INVALID_ID', 'Invalid ride or driver ID.', HttpStatus.BAD_REQUEST);
    }
    const updated = await this.txService.runInTransaction(async (session) => {
      const ride = await this.rideModel.findById(rideId).session(session).exec();
      if (!ride || ![RideStatusCode.REQUESTED, RideStatusCode.ACCEPTED, RideStatusCode.DRIVER_ARRIVED].includes(ride.statusCode)) {
        throw new DomainException('REASSIGN_NOT_ALLOWED', 'Ride cannot be reassigned in its current state.', HttpStatus.CONFLICT);
      }

      const nextDriver = await this.driverModel.findOneAndUpdate(
        {
          _id: new Types.ObjectId(newDriverId),
          kycStatus: KycStatus.APPROVED,
          isSuspended: false,
          onlineStatus: DriverOnlineStatus.ONLINE,
          activeRideId: null,
          activeParcelId: null,
          eligibleCategorySlugs: ride.vehicleCategorySlug,
        },
        { $set: { activeRideId: ride._id, onlineStatus: DriverOnlineStatus.ON_TRIP, availabilityState: 'on_trip' } },
        { new: true, session },
      );
      if (!nextDriver) {
        throw new DomainException('DRIVER_INELIGIBLE', 'Target driver is unavailable, unapproved, or category-ineligible.', HttpStatus.CONFLICT);
      }

      if (ride.driverId) {
        await this.driverModel.updateOne(
          { _id: ride.driverId, activeRideId: ride._id },
          { $set: { activeRideId: null, onlineStatus: DriverOnlineStatus.ONLINE, availabilityState: 'available' } },
          { session },
        );
      }

      const nextSeq = ride.sequenceNumber + 1;
      const saved = await this.rideModel.findOneAndUpdate(
        { _id: ride._id },
        {
          $set: {
            driverId: nextDriver._id,
            vehicleId: nextDriver.activeVehicleId,
            statusCode: RideStatusCode.ACCEPTED,
            statusName: RideStatusName.ACCEPTED,
            acceptedAt: new Date(),
            sequenceNumber: nextSeq,
          },
        },
        { new: true, session },
      );
      await this.rideEventModel.create(
        [{ rideId: ride._id, fromStatusCode: ride.statusCode, toStatusCode: RideStatusCode.ACCEPTED, actorType: 'admin', actorId: admin.userId, sequenceNumber: nextSeq, metadata: { reason, newDriverId } }],
        { session },
      );
      await this.outbox.enqueue(session, 'ride', ride._id.toString(), 'ride.status.changed', {
        rideId: ride._id.toString(),
        userId: ride.userId.toString(),
        driverId: nextDriver._id.toString(),
        statusCode: RideStatusCode.ACCEPTED,
        statusName: RideStatusName.ACCEPTED,
        sequenceNumber: nextSeq,
      });
      return saved!;
    });
    await this.outbox.flushPending();
    await this.ops.logAudit(admin, 'ADMIN_RIDE_REASSIGNED', 'ride', rideId, { newDriverId, reason });
    return { rideId: updated._id.toString(), driverId: updated.driverId?.toString(), statusCode: updated.statusCode };
  }

  async cancelRideByAdmin(admin: AuthenticatedPrincipal, rideId: string, reason: string) {
    const ride = await this.rideModel.findByIdAndUpdate(
      rideId,
      {
        $set: {
          statusCode: RideStatusCode.CANCELED_BY_DRIVER,
          statusName: RideStatusName.CANCELED_BY_DRIVER,
          canceledBy: 'admin',
          cancelReasonCode: reason,
          canceledAt: new Date(),
        },
        $inc: { sequenceNumber: 1 },
      },
      { new: true },
    );
    if (!ride) throw new DomainException('RIDE_NOT_FOUND', 'Ride not found.', HttpStatus.NOT_FOUND);
    if (ride.driverId) {
      await this.driverModel.updateOne(
        { _id: ride.driverId },
        { $set: { activeRideId: null, onlineStatus: DriverOnlineStatus.ONLINE, availabilityState: 'available' } },
      );
    }
    this.realtime.emitRideStatus({
      rideId: ride._id.toString(),
      userId: ride.userId.toString(),
      driverId: ride.driverId?.toString(),
      statusCode: ride.statusCode,
      statusName: ride.statusName,
    });
    await this.ops.logAudit(admin, 'ADMIN_RIDE_CANCELED', 'ride', rideId, { reason });
    return { rideId, statusCode: ride.statusCode };
  }

  // Parcel Orders & Claims
  async listParcels(status?: string, scope?: string, page = 1, limit = 50, role?: UserRole): Promise<Record<string, unknown>> {
    const filter: Record<string, unknown> = {};
    if (status) filter.status = status;
    if (scope) filter.distanceScope = scope;
    const safeLimit = Math.min(limit, 100);
    const [items, total] = await Promise.all([
      this.parcelModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * safeLimit)
        .limit(safeLimit)
        .select('-pickupOtpHash -pickupOtpEnc -deliveryOtpHash -deliveryOtpEnc')
        .lean()
        .exec(),
      this.parcelModel.countDocuments(filter),
    ]);
    const shouldMask = role === UserRole.READ_ONLY || role === UserRole.SUPPORT;
    return {
      items: items.map((p) => ({
        ...p,
        id: p._id.toString(),
        senderPhoneE164: shouldMask ? maskPhone(p.senderPhoneE164) : p.senderPhoneE164,
        recipientPhoneE164: shouldMask ? maskPhone(p.recipientPhoneE164) : p.recipientPhoneE164,
      })),
      total,
      page,
      limit: safeLimit,
    };
  }

  async getParcelDetail(parcelId: string): Promise<Record<string, unknown>> {
    const parcel = await this.parcelModel
      .findById(parcelId)
      .select('-pickupOtpHash -pickupOtpEnc -deliveryOtpHash -deliveryOtpEnc')
      .lean()
      .exec();
    if (!parcel) throw new DomainException('PARCEL_NOT_FOUND', 'Parcel order not found.', HttpStatus.NOT_FOUND);
    const [events, offers, claims] = await Promise.all([
      this.parcelEventModel.find({ parcelId: parcel._id }).sort({ sequenceNumber: 1 }).lean().exec(),
      this.parcelOfferModel.find({ parcelId: parcel._id }).lean().exec(),
      this.claimModel.find({ parcelId: parcel._id }).lean().exec(),
    ]);
    return { ...parcel, id: parcel._id.toString(), events, offers, claims };
  }

  async assignParcelDriver(admin: AuthenticatedPrincipal, parcelId: string, driverId: string) {
    const result = await this.txService.runInTransaction(async (session) => {
      const parcel = await this.parcelModel.findById(parcelId).session(session).exec();
      if (!parcel || ![ParcelStatus.CREATED, ParcelStatus.SEARCHING, ParcelStatus.MATCHED].includes(parcel.status)) {
        throw new DomainException('PARCEL_ASSIGN_NOT_ALLOWED', 'Parcel cannot be assigned in its current state.', HttpStatus.CONFLICT);
      }
      const driver = await this.driverModel
        .findOne({ _id: new Types.ObjectId(driverId), kycStatus: KycStatus.APPROVED, isSuspended: false, activeRideId: null })
        .session(session)
        .exec();
      if (!driver || !driver.activeVehicleId) {
        throw new DomainException('DRIVER_INELIGIBLE', 'Driver is not KYC-approved or has no active vehicle.', HttpStatus.BAD_REQUEST);
      }
      const vehicle = await this.vehicleModel.findById(driver.activeVehicleId).session(session).lean().exec();
      const cat = vehicle ? await this.vehCatModel.findOne({ slug: vehicle.categorySlug }).session(session).lean().exec() : null;
      if (!vehicle || vehicle.inspectionStatus !== 'approved' || !cat) {
        throw new DomainException('VEHICLE_INELIGIBLE', 'Driver active vehicle must be approved.', HttpStatus.BAD_REQUEST);
      }
      const fitsWeight = (vehicle.maxCargoKg || cat.maxWeightKg) >= parcel.totalWeightKg;
      const fitsVol = (vehicle.maxCargoVolumeCm3 || cat.maxCargoVolumeCm3) >= parcel.totalVolumeCm3;
      const fitsQty = cat.maxQuantity >= parcel.quantity;
      const fitsScope = parcel.distanceScope !== ParcelDistanceScope.INTERNATIONAL || cat.internationalEligible;
      const fitsSize = PARCEL_SIZE_RANK[cat.maxParcelSize] >= Math.max(...parcel.shipmentEntries.map((e) => PARCEL_SIZE_RANK[e.size]), 0);
      if (!fitsWeight || !fitsVol || !fitsQty || !fitsScope || !fitsSize) {
        throw new DomainException('PARCEL_VEHICLE_CAPACITY_MISMATCH', 'Assigned vehicle violates mandatory parcel capacity limits.', HttpStatus.BAD_REQUEST);
      }

      if (parcel.driverId && parcel.driverId.toString() !== driver._id.toString()) {
        await this.driverModel.updateOne({ _id: parcel.driverId, activeParcelId: parcel._id }, { $set: { activeParcelId: null, onlineStatus: DriverOnlineStatus.ONLINE, availabilityState: 'available' } }, { session });
      }
      await this.driverModel.updateOne({ _id: driver._id }, { $set: { activeParcelId: parcel._id, onlineStatus: DriverOnlineStatus.ON_TRIP, availabilityState: 'on_trip' } }, { session });

      const nextSeq = parcel.sequenceNumber + 1;
      const saved = await this.parcelModel.findOneAndUpdate(
        { _id: parcel._id },
        { $set: { driverId: driver._id, vehicleId: vehicle._id, status: ParcelStatus.MATCHED, matchedAt: new Date(), sequenceNumber: nextSeq } },
        { new: true, session },
      );
      await this.parcelEventModel.create(
        [{ parcelId: parcel._id, fromStatus: parcel.status, toStatus: ParcelStatus.MATCHED, actorType: 'admin', actorId: admin.userId, sequenceNumber: nextSeq }],
        { session },
      );
      await this.outbox.enqueue(session, 'parcel', parcel._id.toString(), 'parcel.status.changed', {
        parcelId: parcel._id.toString(),
        userId: parcel.userId.toString(),
        driverId: driver._id.toString(),
        status: ParcelStatus.MATCHED,
      });
      return saved!;
    });
    await this.outbox.flushPending();
    await this.ops.logAudit(admin, 'ADMIN_PARCEL_ASSIGNED', 'parcel_order', parcelId, { driverId });
    return { parcelId: result._id.toString(), driverId, status: result.status };
  }

  listParcelClaims() {
    return this.claimModel.find().sort({ createdAt: -1 }).limit(100).lean().exec();
  }

  async resolveParcelClaim(admin: AuthenticatedPrincipal, claimId: string, approvedAmountMinor: number, notes: string) {
    const claim = await this.txService.runInTransaction(async (session) => {
      const updated = await this.claimModel.findByIdAndUpdate(
        claimId,
        {
          $set: {
            status: approvedAmountMinor > 0 ? 'approved' : 'rejected',
            approvedAmountMinor,
            resolutionNotes: notes,
            reviewedByAdminId: new Types.ObjectId(admin.userId),
            resolvedAt: new Date(),
          },
        },
        { new: true, session },
      );
      if (!updated) throw new DomainException('CLAIM_NOT_FOUND', 'Claim not found.', HttpStatus.NOT_FOUND);
      if (approvedAmountMinor > 0) {
        await this.walletLedger.creditWallet(
          'user',
          updated.userId,
          approvedAmountMinor,
          updated.currencyCode || 'BTN',
          'claim_settlement',
          'parcel_claim',
          updated._id.toString(),
          `claim:${updated._id.toString()}`,
          `Parcel claim refund (${notes})`,
          { ownerType: 'platform', ownerId: 'laso', accountKind: 'claims_expense' },
          session,
        );
      }
      return updated;
    });
    await this.ops.logAudit(admin, 'PARCEL_CLAIM_RESOLVED', 'parcel_claim', claimId, { approvedAmountMinor, notes });
    return claim;
  }

  // Financial Management
  async listPayments(page = 1, limit = 50, status?: string) {
    const filter = status ? { status } : {};
    const safeLimit = Math.min(limit, 100);
    const [items, total] = await Promise.all([
      this.paymentModel.find(filter).sort({ createdAt: -1 }).skip((page - 1) * safeLimit).limit(safeLimit).lean().exec(),
      this.paymentModel.countDocuments(filter),
    ]);
    return { items, total, page, limit: safeLimit };
  }

  async listWallets(page = 1, limit = 50) {
    const safeLimit = Math.min(limit, 100);
    const [items, total] = await Promise.all([
      this.walletModel.find().sort({ updatedAt: -1 }).skip((page - 1) * safeLimit).limit(safeLimit).lean().exec(),
      this.walletModel.countDocuments(),
    ]);
    return { items, total, page, limit: safeLimit };
  }

  async listLedgerTransactions(page = 1, limit = 50) {
    const safeLimit = Math.min(limit, 100);
    const [transactions, journals, total] = await Promise.all([
      this.walletTxModel.find().sort({ createdAt: -1 }).skip((page - 1) * safeLimit).limit(safeLimit).lean().exec(),
      this.journalModel.find().sort({ createdAt: -1 }).limit(30).lean().exec(),
      this.walletTxModel.countDocuments(),
    ]);
    return { items: transactions, transactions, journals, total, page, limit: safeLimit };
  }

  listRefunds() {
    return this.refundModel.find().sort({ createdAt: -1 }).limit(100).lean().exec();
  }

  async createRefund(admin: AuthenticatedPrincipal, paymentId: string, amountMinor: number, reason: string, idempotencyKey?: string) {
    if (!Types.ObjectId.isValid(paymentId)) throw new DomainException('INVALID_PAYMENT_ID', 'Invalid payment ID.', HttpStatus.BAD_REQUEST);
    const idem = idempotencyKey || `ref:${paymentId}:${uuidv4().slice(0, 8)}`;
    const refund = await this.txService.runInTransaction(async (session) => {
      const payment = await this.paymentModel.findById(paymentId).session(session).exec();
      if (!payment || payment.status !== 'captured') {
        throw new DomainException('PAYMENT_NOT_REFUNDABLE', 'Only captured payments can be refunded.', HttpStatus.CONFLICT);
      }
      if (amountMinor <= 0 || amountMinor > payment.amountMinor) {
        throw new DomainException('INVALID_REFUND_AMOUNT', 'Refund amount exceeds captured payment.', HttpStatus.BAD_REQUEST);
      }
      const [created] = await this.refundModel.create(
        [
          {
            paymentId: payment._id,
            userId: payment.userId,
            amountMinor,
            currencyCode: payment.currencyCode,
            reason,
            status: 'succeeded',
            gatewayRefundId: `sbx_ref_${uuidv4().slice(0, 10)}`,
            idempotencyKey: idem,
            processedByAdminId: new Types.ObjectId(admin.userId),
          },
        ],
        { session },
      );
      await this.paymentModel.updateOne({ _id: payment._id }, { $set: { status: 'refunded' } }, { session });
      await this.walletLedger.creditWallet(
        'user',
        payment.userId,
        amountMinor,
        payment.currencyCode,
        'refund_credit',
        'refund',
        created._id.toString(),
        `ref_jrn:${idem}`,
        `Refund processed: ${reason}`,
        { ownerType: 'platform', ownerId: 'laso', accountKind: 'refund_clearing' },
        session,
      );
      return created;
    });
    await this.ops.logAudit(admin, 'REFUND_PROCESSED', 'refund', refund._id.toString(), { paymentId, amountMinor, reason });
    return refund;
  }

  listPayouts(status?: string) {
    const filter = status ? { status } : {};
    return this.payoutModel.find(filter).sort({ createdAt: -1 }).limit(100).lean().exec();
  }

  async approveSinglePayout(admin: AuthenticatedPrincipal, payoutId: string) {
    const updated = await this.payoutModel.findOneAndUpdate(
      { _id: new Types.ObjectId(payoutId), status: 'queued' },
      { $set: { status: 'approved', approvedByAdminId: new Types.ObjectId(admin.userId), completedAt: new Date(), transferReference: `SBX-TRF-${uuidv4().slice(0, 8).toUpperCase()}` } },
      { new: true },
    );
    if (!updated) throw new DomainException('PAYOUT_NOT_QUEUED', 'Payout not found or already processed.', HttpStatus.CONFLICT);
    await this.ops.logAudit(admin, 'PAYOUT_APPROVED', 'driver_payout', payoutId, { amountMinor: updated.amountMinor });
    return updated;
  }

  async rejectSinglePayout(admin: AuthenticatedPrincipal, payoutId: string, reason: string) {
    const rejected = await this.txService.runInTransaction(async (session) => {
      const p = await this.payoutModel.findOneAndUpdate(
        { _id: new Types.ObjectId(payoutId), status: 'queued' },
        { $set: { status: 'rejected', rejectionReason: reason, approvedByAdminId: new Types.ObjectId(admin.userId) } },
        { new: true, session },
      );
      if (!p) throw new DomainException('PAYOUT_NOT_QUEUED', 'Payout not found or already processed.', HttpStatus.CONFLICT);
      await this.walletLedger.creditWallet(
        'driver',
        p.driverId,
        p.amountMinor,
        p.currencyCode,
        'payout_reversal',
        'driver_payout',
        p._id.toString(),
        `payout_rev:${p._id.toString()}`,
        `Payout rejected: ${reason}`,
        { ownerType: 'gateway', ownerId: 'bank_payout', accountKind: 'clearing' },
        session,
      );
      return p;
    });
    await this.ops.logAudit(admin, 'PAYOUT_REJECTED', 'driver_payout', payoutId, { reason });
    return rejected;
  }

  async walletAdjustment(
    admin: AuthenticatedPrincipal,
    userId: string,
    amountMinor: number,
    currencyCode: string,
    reason: string,
    direction: 'credit' | 'debit' = 'credit',
    ownerType: 'user' | 'driver' = 'user',
    idempotencyKey?: string,
  ) {
    if (!reason || reason.trim().length < 3) {
      throw new DomainException('ADJUSTMENT_REASON_REQUIRED', 'Audit reason required for wallet adjustments.', HttpStatus.BAD_REQUEST);
    }
    const idem = idempotencyKey || `adj:${direction}:${ownerType}:${userId}:${uuidv4().slice(0, 8)}`;
    const wallet = await this.txService.runInTransaction(async (session) => {
      if (direction === 'debit') {
        return this.walletLedger.debitWallet(
          ownerType,
          new Types.ObjectId(userId),
          amountMinor,
          currencyCode,
          'admin_adjustment_debit',
          'admin',
          admin.userId,
          idem,
          reason,
          { ownerType: 'platform', ownerId: 'laso', accountKind: 'revenue_commission' },
          session,
        );
      }
      return this.walletLedger.creditWallet(
        ownerType,
        new Types.ObjectId(userId),
        amountMinor,
        currencyCode,
        'admin_adjustment',
        'admin',
        admin.userId,
        idem,
        reason,
        { ownerType: 'platform', ownerId: 'laso', accountKind: 'revenue_commission' },
        session,
      );
    });
    await this.ops.logAudit(admin, 'WALLET_ADJUSTMENT', 'wallet', wallet._id.toString(), { userId, ownerType, direction, amountMinor, currencyCode, reason });
    return wallet;
  }

  async processPayoutBatch(admin: AuthenticatedPrincipal) {
    const queued = await this.payoutModel.find({ status: 'queued' }).limit(50).exec();
    for (const p of queued) {
      await this.payoutModel.updateOne(
        { _id: p._id },
        { $set: { status: 'approved', approvedByAdminId: new Types.ObjectId(admin.userId), completedAt: new Date() } },
      );
    }
    await this.ops.logAudit(admin, 'PAYOUT_BATCH_APPROVED', 'driver_payout', 'batch', { count: queued.length });
    return { approvedCount: queued.length };
  }
}

@ApiTags('Admin Portal')
@ApiBearerAuth()
@Controller('api/v1/admin')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly ops: AdminOpsService,
  ) {}

  @Get('dashboard/metrics')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'Fetch dynamic live operational dashboard metrics with date & region filters' })
  metrics(
    @Query('preset') preset?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('countryCode') countryCode?: string,
    @Query('regionSlug') regionSlug?: string,
    @Query('rideType') rideType?: string,
  ) {
    return this.admin.getDashboardMetrics({ preset, from, to, countryCode, regionSlug, rideType });
  }

  // Riders
  @Get('users')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH, UserRole.SUPPORT, UserRole.FINANCE, UserRole.READ_ONLY)
  @ApiOperation({ summary: 'Search consumers' })
  users(
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Query('limit') limit?: string,
    @Query('page') page?: string,
    @Query('search') search?: string,
    @Query('countryCode') countryCode?: string,
    @Query('status') status?: string,
  ): Promise<Record<string, unknown>> {
    return this.admin.listUsers(Number(limit) || 30, Number(page) || 1, search, countryCode, status, actor.role);
  }

  @Get('riders')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH, UserRole.SUPPORT, UserRole.FINANCE, UserRole.READ_ONLY)
  @ApiOperation({ summary: 'List riders with pagination, search and country/status filters' })
  riders(
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Query('limit') limit?: string,
    @Query('page') page?: string,
    @Query('search') search?: string,
    @Query('countryCode') countryCode?: string,
    @Query('status') status?: string,
  ): Promise<Record<string, unknown>> {
    return this.admin.listUsers(Number(limit) || 30, Number(page) || 1, search, countryCode, status, actor.role);
  }

  @Get('riders/:userId')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH, UserRole.SUPPORT, UserRole.FINANCE, UserRole.READ_ONLY)
  @ApiOperation({ summary: 'Inspect rider profile, rides, parcels, wallet and tickets' })
  riderDetail(@CurrentUser() actor: AuthenticatedPrincipal, @Param('userId') userId: string): Promise<Record<string, unknown>> {
    return this.admin.getRiderDetail(userId, actor.role);
  }

  @Patch('users/:userId/status')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH)
  @ApiOperation({ summary: 'Suspend or reactivate consumer account' })
  userStatus(@CurrentUser() admin: AuthenticatedPrincipal, @Param('userId') userId: string, @Body() body: { status: 'active' | 'suspended' | 'deleted' }) {
    return this.admin.updateUserStatus(admin, userId, body.status);
  }

  @Patch('riders/:userId/status')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH)
  @ApiOperation({ summary: 'Suspend, reactivate or approve deletion of rider account' })
  riderStatus(@CurrentUser() admin: AuthenticatedPrincipal, @Param('userId') userId: string, @Body() body: { status: 'active' | 'suspended' | 'deleted' }) {
    return this.admin.updateUserStatus(admin, userId, body.status);
  }

  // Drivers, KYC & Vehicles
  @Get('drivers')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'List drivers filtered by KYC status, online status & search' })
  drivers(
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Query('kycStatus') kycStatus?: string,
    @Query('search') search?: string,
    @Query('onlineStatus') onlineStatus?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('outstationKycStatus') outstationKycStatus?: string,
  ): Promise<Record<string, unknown>> {
    return this.admin.listDrivers(kycStatus, search, onlineStatus, Number(page) || 1, Number(limit) || 50, actor.role, outstationKycStatus);
  }

  @Get('drivers/:driverId')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'Inspect driver profile, KYC documents, vehicles, earnings and history' })
  driverDetail(@CurrentUser() actor: AuthenticatedPrincipal, @Param('driverId') driverId: string): Promise<Record<string, unknown>> {
    return this.admin.getDriverDetail(driverId, actor.role);
  }

  @Post('drivers/:driverId/documents/:docId/review')
  @Roles(UserRole.SUPER_ADMIN, UserRole.KYC_REVIEWER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve, reject or request resubmission of individual driver KYC document' })
  reviewDoc(
    @CurrentUser() admin: AuthenticatedPrincipal,
    @Param('driverId') driverId: string,
    @Param('docId') docId: string,
    @Body() body: { decision: 'approved' | 'rejected' | 'resubmission_required'; rejectionReason?: string },
  ) {
    return this.admin.reviewDriverDocument(admin, driverId, docId, body.decision, body.rejectionReason);
  }

  @Post('drivers/:driverId/kyc-review')
  @Roles(UserRole.SUPER_ADMIN, UserRole.KYC_REVIEWER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve, reject, request resubmission or suspend driver KYC' })
  kycReview(
    @CurrentUser() admin: AuthenticatedPrincipal,
    @Param('driverId') driverId: string,
    @Body() body: { decision: 'approved' | 'rejected' | 'resubmission_required' | 'suspended'; rejectionReason?: string },
  ) {
    return this.admin.reviewDriverKyc(admin, driverId, body.decision, body.rejectionReason);
  }

  @Patch('drivers/:driverId/status')
  @Roles(UserRole.SUPER_ADMIN, UserRole.KYC_REVIEWER, UserRole.OPS_DISPATCH)
  @ApiOperation({ summary: 'Suspend or reactivate driver account' })
  driverSuspension(
    @CurrentUser() admin: AuthenticatedPrincipal,
    @Param('driverId') driverId: string,
    @Body() body: { isSuspended: boolean; reason?: string },
  ) {
    return this.admin.updateDriverSuspension(admin, driverId, Boolean(body.isSuspended), body.reason || '');
  }

  @Get('vehicles')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'List registered vehicles with status/category filter' })
  vehicles(@Query('status') status?: string, @Query('categorySlug') categorySlug?: string, @Query('page') page?: string, @Query('limit') limit?: string): Promise<Record<string, unknown>> {
    return this.admin.listVehicles(status, categorySlug, Number(page) || 1, Number(limit) || 50);
  }

  @Post('vehicles/:vehicleId/review')
  @Roles(UserRole.SUPER_ADMIN, UserRole.KYC_REVIEWER, UserRole.OPS_DISPATCH)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve or reject registered vehicle inspection' })
  reviewVehicle(
    @CurrentUser() admin: AuthenticatedPrincipal,
    @Param('vehicleId') vehicleId: string,
    @Body() body: { decision: 'approved' | 'rejected'; reason?: string },
  ) {
    return this.admin.reviewVehicle(admin, vehicleId, body.decision, body.reason);
  }

  // Rides
  @Get('rides')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'Inspect rides with filters (redacting OTPs)' })
  rides(
    @Query('statusCode') statusCode?: string,
    @Query('regionSlug') regionSlug?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('activeOnly') activeOnly?: string,
  ): Promise<Record<string, unknown>> {
    return this.admin.listRides(statusCode !== undefined ? Number(statusCode) : undefined, regionSlug, Number(page) || 1, Number(limit) || 50, activeOnly === 'true');
  }

  @Get('rides/:rideId')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'Inspect ride detail, timeline events, dispatch offers and driver telemetry' })
  rideDetail(@Param('rideId') rideId: string): Promise<Record<string, unknown>> {
    return this.admin.getRideDetail(rideId);
  }

  @Post('rides/:rideId/reassign')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reassign ride atomically to eligible approved online driver' })
  reassignRide(@CurrentUser() admin: AuthenticatedPrincipal, @Param('rideId') rideId: string, @Body() body: { driverId: string; reason?: string }) {
    return this.admin.reassignRideDriver(admin, rideId, body.driverId, body.reason);
  }

  @Post('rides/:rideId/reassign-or-cancel')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Operations intervention to cancel stuck ride' })
  intervene(@CurrentUser() admin: AuthenticatedPrincipal, @Param('rideId') rideId: string, @Body() body: { reason: string }) {
    return this.admin.cancelRideByAdmin(admin, rideId, body.reason || 'OPS_INTERVENTION');
  }

  // Parcels & Claims
  @Get('parcels')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'List parcel shipments across domestic & international scopes' })
  parcels(@CurrentUser() actor: AuthenticatedPrincipal, @Query('status') status?: string, @Query('scope') scope?: string, @Query('page') page?: string, @Query('limit') limit?: string): Promise<Record<string, unknown>> {
    return this.admin.listParcels(status, scope, Number(page) || 1, Number(limit) || 50, actor.role);
  }

  @Get('parcels/claims')
  @Roles(UserRole.SUPER_ADMIN, UserRole.SUPPORT, UserRole.FINANCE, UserRole.OPS_DISPATCH)
  @ApiOperation({ summary: 'List parcel claims queue' })
  claims() {
    return this.admin.listParcelClaims();
  }

  @Get('parcels/:parcelId')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'Inspect parcel order detail, events, offers & claims' })
  parcelDetail(@Param('parcelId') parcelId: string): Promise<Record<string, unknown>> {
    return this.admin.getParcelDetail(parcelId);
  }

  @Post('parcels/:parcelId/assign-driver')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Assign eligible capacity-checked driver to parcel order' })
  assignParcelDriver(@CurrentUser() admin: AuthenticatedPrincipal, @Param('parcelId') parcelId: string, @Body() body: { driverId: string }) {
    return this.admin.assignParcelDriver(admin, parcelId, body.driverId);
  }

  @Post('parcels/claims/:claimId/resolve')
  @Roles(UserRole.SUPER_ADMIN, UserRole.FINANCE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resolve parcel damage/loss claim and settle optional wallet refund' })
  resolveClaim(
    @CurrentUser() admin: AuthenticatedPrincipal,
    @Param('claimId') claimId: string,
    @Body() body: { approvedAmountMinor: number; notes?: string; resolutionNotes?: string },
  ) {
    return this.admin.resolveParcelClaim(admin, claimId, body.approvedAmountMinor || 0, body.notes || body.resolutionNotes || '');
  }

  // Catalog & Regions
  @Get('vehicle-categories')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'List all vehicle categories & capacity specs' })
  vehicleCats() {
    return this.ops.listVehicleCategories();
  }

  @Put('vehicle-categories/:slug')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH)
  @ApiOperation({ summary: 'Update or create vehicle category specs' })
  upsertVehicleCat(@CurrentUser() admin: AuthenticatedPrincipal, @Param('slug') slug: string, @Body() body: Record<string, unknown>) {
    return this.ops.upsertVehicleCategory(admin, slug, body);
  }

  @Get('service-categories')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'List all service categories (Daily, Pool, Rental, Outstation, Tempo, Corporate, Parcel)' })
  serviceCats() {
    return this.ops.listServiceCategories();
  }

  @Put('service-categories/:slug')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH)
  @ApiOperation({ summary: 'Enable/disable or update service category' })
  upsertServiceCat(@CurrentUser() admin: AuthenticatedPrincipal, @Param('slug') slug: string, @Body() body: Record<string, unknown>) {
    return this.ops.upsertServiceCategory(admin, slug, body);
  }

  @Get('countries')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'List country configurations' })
  countries() {
    return this.ops.listCountries();
  }

  @Put('countries/:iso2')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH)
  @ApiOperation({ summary: 'Configure country service availability & currency' })
  upsertCountry(@CurrentUser() admin: AuthenticatedPrincipal, @Param('iso2') iso2: string, @Body() body: Record<string, unknown>) {
    return this.ops.upsertCountry(admin, iso2, body);
  }

  @Get('regions')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'List GeoJSON service regions' })
  regions() {
    return this.ops.listRegions();
  }

  @Put('regions/:regionSlug')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH)
  @ApiOperation({ summary: 'Create or update GeoJSON service region' })
  upsertRegion(@CurrentUser() admin: AuthenticatedPrincipal, @Param('regionSlug') slug: string, @Body() body: Record<string, unknown>) {
    return this.ops.upsertRegion(admin, slug, body);
  }

  // Pricing
  @Get('pricing-rules')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'List versioned pricing rules' })
  pricingRules(@Query('regionSlug') regionSlug?: string) {
    return this.ops.listPricingRules(regionSlug);
  }

  @Put('pricing-rules')
  @Roles(UserRole.SUPER_ADMIN, UserRole.FINANCE)
  @ApiOperation({ summary: 'Publish new versioned pricing rule' })
  publishPricing(@CurrentUser() admin: AuthenticatedPrincipal, @Body() body: Record<string, unknown>) {
    return this.ops.publishPricingRule(admin, body);
  }

  @Patch('pricing-rules/:ruleId/status')
  @Roles(UserRole.SUPER_ADMIN, UserRole.FINANCE)
  @ApiOperation({ summary: 'Activate or deactivate pricing rule version' })
  togglePricing(@CurrentUser() admin: AuthenticatedPrincipal, @Param('ruleId') ruleId: string, @Body() body: { isActive: boolean }) {
    return this.ops.togglePricingRule(admin, ruleId, Boolean(body.isActive));
  }

  // Finance
  @Get('payments')
  @Roles(UserRole.SUPER_ADMIN, UserRole.FINANCE, UserRole.SUPPORT)
  @ApiOperation({ summary: 'List payment records' })
  payments(@Query('page') page?: string, @Query('limit') limit?: string, @Query('status') status?: string) {
    return this.admin.listPayments(Number(page) || 1, Number(limit) || 50, status);
  }

  @Get('wallets')
  @Roles(UserRole.SUPER_ADMIN, UserRole.FINANCE)
  @ApiOperation({ summary: 'List user & driver wallets' })
  wallets(@Query('page') page?: string, @Query('limit') limit?: string) {
    return this.admin.listWallets(Number(page) || 1, Number(limit) || 50);
  }

  @Get('ledger/transactions')
  @Roles(UserRole.SUPER_ADMIN, UserRole.FINANCE)
  @ApiOperation({ summary: 'List immutable wallet transactions & balanced double-entry journals' })
  ledgerTxns(@Query('page') page?: string, @Query('limit') limit?: string) {
    return this.admin.listLedgerTransactions(Number(page) || 1, Number(limit) || 50);
  }

  @Get('refunds')
  @Roles(UserRole.SUPER_ADMIN, UserRole.FINANCE)
  @ApiOperation({ summary: 'List processed refunds' })
  refunds() {
    return this.admin.listRefunds();
  }

  @Post('refunds')
  @Roles(UserRole.SUPER_ADMIN, UserRole.FINANCE)
  @ApiOperation({ summary: 'Process idempotent balanced refund to user wallet' })
  createRefund(
    @CurrentUser() admin: AuthenticatedPrincipal,
    @Body() body: { paymentId: string; amountMinor: number; reason: string; idempotencyKey?: string },
  ) {
    return this.admin.createRefund(admin, body.paymentId, body.amountMinor, body.reason || 'Admin refund', body.idempotencyKey);
  }

  @Post('wallet/adjustments')
  @Roles(UserRole.SUPER_ADMIN, UserRole.FINANCE)
  @ApiOperation({ summary: 'Audited balanced wallet credit or debit adjustment' })
  adjustWallet(
    @CurrentUser() admin: AuthenticatedPrincipal,
    @Body()
    body: {
      userId?: string;
      ownerId?: string;
      amountMinor: number;
      currencyCode?: string;
      reason: string;
      direction?: 'credit' | 'debit';
      ownerType?: 'user' | 'driver';
      idempotencyKey?: string;
    },
  ) {
    const targetOwnerId = (body.ownerId || body.userId || '').trim();
    if (!Types.ObjectId.isValid(targetOwnerId)) {
      throw new DomainException('INVALID_OWNER_ID', 'Valid userId or ownerId is required.', HttpStatus.BAD_REQUEST);
    }
    const rawAmount = Number(body.amountMinor);
    const direction = body.direction || (rawAmount < 0 ? 'debit' : 'credit');
    return this.admin.walletAdjustment(
      admin,
      targetOwnerId,
      Math.abs(rawAmount),
      body.currencyCode || 'BTN',
      body.reason,
      direction,
      body.ownerType || 'user',
      body.idempotencyKey,
    );
  }

  @Get('payouts')
  @Roles(UserRole.SUPER_ADMIN, UserRole.FINANCE)
  @ApiOperation({ summary: 'List driver payout requests' })
  payouts(@Query('status') status?: string) {
    return this.admin.listPayouts(status);
  }

  @Post('payouts/:payoutId/approve')
  @Roles(UserRole.SUPER_ADMIN, UserRole.FINANCE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve queued driver payout' })
  approvePayout(@CurrentUser() admin: AuthenticatedPrincipal, @Param('payoutId') payoutId: string) {
    return this.admin.approveSinglePayout(admin, payoutId);
  }

  @Post('payouts/:payoutId/reject')
  @Roles(UserRole.SUPER_ADMIN, UserRole.FINANCE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reject queued driver payout and reverse wallet debit hold atomically' })
  rejectPayout(@CurrentUser() admin: AuthenticatedPrincipal, @Param('payoutId') payoutId: string, @Body() body: { reason: string }) {
    return this.admin.rejectSinglePayout(admin, payoutId, body.reason || 'Rejected by Finance');
  }

  @Post('payouts/batch')
  @Roles(UserRole.SUPER_ADMIN, UserRole.FINANCE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve queued driver payout batch' })
  payoutBatch(@CurrentUser() admin: AuthenticatedPrincipal) {
    return this.admin.processPayoutBatch(admin);
  }

  // Promotions & Rewards
  @Get('promotions')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'List promo codes' })
  listPromos() {
    return this.ops.listPromotions();
  }

  @Post('promotions')
  @Roles(UserRole.SUPER_ADMIN, UserRole.FINANCE)
  @ApiOperation({ summary: 'Create promo code' })
  createPromo(@CurrentUser() admin: AuthenticatedPrincipal, @Body() body: Record<string, unknown>) {
    return this.ops.createPromo(admin, body);
  }

  @Patch('promotions/:promoId')
  @Roles(UserRole.SUPER_ADMIN, UserRole.FINANCE)
  @ApiOperation({ summary: 'Update or toggle promo code' })
  updatePromo(@CurrentUser() admin: AuthenticatedPrincipal, @Param('promoId') promoId: string, @Body() body: Record<string, unknown>) {
    return this.ops.updatePromo(admin, promoId, body);
  }

  @Get('rewards/overview')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'Inspect Ride Pass plans, active passes, referrals and reward ledger' })
  rewardsOverview() {
    return this.ops.getRewardsAndPassesOverview();
  }

  @Put('ride-passes/plans')
  @Roles(UserRole.SUPER_ADMIN, UserRole.FINANCE)
  @ApiOperation({ summary: 'Create or update Ride Pass subscription plan' })
  upsertPassPlan(@CurrentUser() admin: AuthenticatedPrincipal, @Body() body: Record<string, unknown>) {
    return this.ops.upsertRidePassPlan(admin, body);
  }

  // Notifications, Support, SOS, Config
  @Get('notifications')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'List recent sent system notifications' })
  listNotifications(@Query('limit') limit?: string) {
    return this.ops.listNotifications(Number(limit) || 50);
  }

  @Post('notifications')
  @Roles(UserRole.SUPER_ADMIN, UserRole.SUPPORT, UserRole.OPS_DISPATCH)
  @ApiOperation({ summary: 'Send targeted rider, driver or regional announcement' })
  sendNotification(
    @CurrentUser() admin: AuthenticatedPrincipal,
    @Body() body: { recipientRole: 'user' | 'driver'; recipientId?: string; regionSlug?: string; category?: string; title: string; body: string },
  ) {
    return this.ops.sendTargetedNotification(admin, body);
  }

  @Get('support/tickets')
  @Roles(UserRole.SUPER_ADMIN, UserRole.SUPPORT, UserRole.OPS_DISPATCH, UserRole.FINANCE)
  @ApiOperation({ summary: 'List consumer & driver support tickets' })
  tickets(@Query('status') status?: string, @Query('reporterRole') reporterRole?: string, @Query('page') page?: string, @Query('limit') limit?: string) {
    return this.ops.listSupportTickets(status, reporterRole, Number(page) || 1, Number(limit) || 30);
  }

  @Get('support/tickets/:ticketId')
  @Roles(UserRole.SUPER_ADMIN, UserRole.SUPPORT, UserRole.OPS_DISPATCH, UserRole.FINANCE)
  @ApiOperation({ summary: 'Inspect support ticket thread' })
  ticketDetail(@Param('ticketId') ticketId: string): Promise<Record<string, unknown>> {
    return this.ops.getSupportTicket(ticketId);
  }

  @Patch('support/tickets/:ticketId')
  @Roles(UserRole.SUPER_ADMIN, UserRole.SUPPORT, UserRole.OPS_DISPATCH)
  @ApiOperation({ summary: 'Update support ticket status, assignment or resolution notes' })
  updateTicket(
    @CurrentUser() admin: AuthenticatedPrincipal,
    @Param('ticketId') ticketId: string,
    @Body() body: { status?: 'open' | 'in_progress' | 'waiting_user' | 'resolved' | 'closed'; assignedAdminId?: string; resolutionNotes?: string },
  ) {
    return this.ops.updateSupportTicket(admin, ticketId, body);
  }

  @Post('support/tickets/:ticketId/reply')
  @Roles(UserRole.SUPER_ADMIN, UserRole.SUPPORT, UserRole.OPS_DISPATCH)
  @ApiOperation({ summary: 'Reply to support ticket' })
  replyTicket(@CurrentUser() admin: AuthenticatedPrincipal, @Param('ticketId') ticketId: string, @Body() body: { message: string }) {
    return this.ops.replySupportTicket(admin, ticketId, body.message);
  }

  @Get('support/reasons')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'List configured support & cancellation reasons' })
  reasons() {
    return this.ops.listSupportReasons();
  }

  @Get('sos')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH, UserRole.SUPPORT)
  @ApiOperation({ summary: 'List active and historical SOS safety incidents' })
  sosList() {
    return this.ops.listSosIncidents();
  }

  @Post('sos/:incidentId/acknowledge')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Acknowledge active SOS incident' })
  ackSos(@CurrentUser() admin: AuthenticatedPrincipal, @Param('incidentId') incidentId: string, @Body() body: { notes: string }) {
    return this.ops.acknowledgeSos(admin, incidentId, body.notes || 'Acknowledged by Ops');
  }

  @Post('sos/:incidentId/resolve')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resolve SOS incident' })
  resolveSos(@CurrentUser() admin: AuthenticatedPrincipal, @Param('incidentId') incidentId: string, @Body() body: { status?: 'resolved' | 'false_alarm'; notes: string }) {
    return this.ops.resolveSos(admin, incidentId, body.status || 'resolved', body.notes || 'Resolved');
  }

  @Get('app-configs')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'List platform configuration records' })
  listConfigs() {
    return this.ops.listAppConfigs();
  }

  @Put('app-configs')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Publish app configuration, legal policy URLs & minimum versions' })
  updateConfig(@CurrentUser() admin: AuthenticatedPrincipal, @Body() body: { key: string; value: Record<string, unknown> }) {
    return this.ops.updateAppConfig(admin, body.key || 'bootstrap', body.value || {});
  }

  // Admin Users, Roles, Audit & Reports
  @Get('admin-users')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'List administrator accounts (Super Admin only)' })
  listAdmins(): Promise<Array<Record<string, unknown>>> {
    return this.ops.listAdminUsers();
  }

  @Post('admin-users')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Create new administrator account with Argon2id password & TOTP MFA secret' })
  createAdmin(
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Body() body: { email: string; password: string; fullName: string; role: UserRole; enableMfa?: boolean },
  ) {
    return this.ops.createAdminUser(actor, body);
  }

  @Patch('admin-users/:adminId')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Update administrator role or active status (Super Admin only)' })
  updateAdmin(
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Param('adminId') adminId: string,
    @Body() body: { role?: UserRole; isActive?: boolean; suspendedReason?: string },
  ) {
    return this.ops.updateAdminUser(actor, adminId, body);
  }

  @Get('roles')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'Inspect platform RBAC role-to-permission matrix' })
  roles() {
    return this.ops.getRolesMatrix();
  }

  @Get('audit-logs')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'Query immutable admin audit log trail' })
  auditLogs(@Query('action') action?: string, @Query('resourceType') resourceType?: string, @Query('page') page?: string, @Query('limit') limit?: string) {
    return this.ops.listAuditLogs(action, resourceType, Number(page) || 1, Number(limit) || 50);
  }

  @Get('reports/summary')
  @Roles(UserRole.SUPER_ADMIN, UserRole.FINANCE, UserRole.OPS_DISPATCH, UserRole.READ_ONLY)
  @ApiOperation({ summary: 'Generate currency-separated operational & financial analytics report' })
  reportSummary(@Query('from') from?: string, @Query('to') to?: string, @Query('regionSlug') regionSlug?: string) {
    return this.ops.getAnalyticsReport({ from, to, regionSlug });
  }

  @Get('reports/export')
  @Roles(UserRole.SUPER_ADMIN, UserRole.FINANCE, UserRole.OPS_DISPATCH)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @ApiOperation({ summary: 'Export rides, parcels, payments or audit_logs CSV report (sensitive fields redacted)' })
  exportCsv(@Query('dataset') dataset: 'rides' | 'parcels' | 'payments' | 'audit_logs' = 'rides', @Query('limit') limit?: string) {
    return this.ops.exportReportCsv(dataset, Number(limit) || 200);
  }
}

@Module({
  imports: [WalletModule],
  controllers: [AdminController, AdminExtendedController],
  providers: [AdminService, AdminOpsService, AdminReportsService, AdminFleetGrowthService, AdminSystemService],
  exports: [AdminService, AdminOpsService, AdminReportsService, AdminFleetGrowthService, AdminSystemService],
})
export class AdminModule {}
