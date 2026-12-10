import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { AuthenticatedPrincipal } from '../../common/decorators/auth.decorators';
import { DomainException } from '../../common/filters/http-exception.filter';
import { RideStatusCode, RideStatusName, RideTypeCode } from '../../contracts/enums';
import { MongoTransactionService } from '../../database/database.module';
import { User, UserDocument } from '../../database/schemas/auth-user.schemas';
import { Driver, DriverDocument, ServiceRegion, ServiceRegionDocument, Vehicle, VehicleDocument } from '../../database/schemas/fleet-geo.schemas';
import { Ride, RideDocument } from '../../database/schemas/rides-dispatch.schemas';
import { ParcelClaim, ParcelClaimDocument, ParcelOrder, ParcelOrderDocument } from '../../database/schemas/parcel-logistics.schemas';
import { DriverPayout, DriverPayoutDocument, LedgerJournal, LedgerJournalDocument, Payment, PaymentDocument, Refund, RefundDocument } from '../../database/schemas/financials.schemas';
import { DriverSubscription, DriverSubscriptionDocument, OutstationAd, OutstationAdDocument, OutstationBid, OutstationBidDocument, OutstationRequest, OutstationRequestDocument } from '../../database/schemas/admin-ops-extended.schemas';
import { AuditLog, AuditLogDocument, SosIncident, SosIncidentDocument, SupportTicket, SupportTicketDocument } from '../../database/schemas/comms-support-admin-reliability.schemas';
import { AdminOpsService } from './admin-ops.service';

export function escapeCsvCell(val: unknown): string {
  let s = String(val ?? '').replace(/"/g, '""');
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  return `"${s}"`;
}

function maskPhone(phone?: string | null): string {
  if (!phone) return '-';
  if (phone.length <= 6) return '***';
  return `${phone.slice(0, 4)}***${phone.slice(-3)}`;
}

@Injectable()
export class AdminReportsService {
  constructor(
    @InjectModel(Ride.name) private readonly rideModel: Model<RideDocument>,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(Driver.name) private readonly driverModel: Model<DriverDocument>,
    @InjectModel(Vehicle.name) private readonly vehicleModel: Model<VehicleDocument>,
    @InjectModel(ParcelOrder.name) private readonly parcelModel: Model<ParcelOrderDocument>,
    @InjectModel(ParcelClaim.name) private readonly claimModel: Model<ParcelClaimDocument>,
    @InjectModel(Payment.name) private readonly paymentModel: Model<PaymentDocument>,
    @InjectModel(Refund.name) private readonly refundModel: Model<RefundDocument>,
    @InjectModel(DriverPayout.name) private readonly payoutModel: Model<DriverPayoutDocument>,
    @InjectModel(LedgerJournal.name) private readonly journalModel: Model<LedgerJournalDocument>,
    @InjectModel(DriverSubscription.name) private readonly driverSubModel: Model<DriverSubscriptionDocument>,
    @InjectModel(OutstationAd.name) private readonly adsModel: Model<OutstationAdDocument>,
    @InjectModel(OutstationRequest.name) private readonly outReqModel: Model<OutstationRequestDocument>,
    @InjectModel(OutstationBid.name) private readonly outBidModel: Model<OutstationBidDocument>,
    @InjectModel(ServiceRegion.name) private readonly regionModel: Model<ServiceRegionDocument>,
    @InjectModel(SupportTicket.name) private readonly ticketModel: Model<SupportTicketDocument>,
    @InjectModel(SosIncident.name) private readonly sosModel: Model<SosIncidentDocument>,
    @InjectModel(AuditLog.name) private readonly auditModel: Model<AuditLogDocument>,
    private readonly txService: MongoTransactionService,
    private readonly ops: AdminOpsService,
  ) {}

  private resolveDateRange(filters?: { preset?: string; from?: string; to?: string }) {
    const now = new Date();
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);

    let fromDate: Date | undefined;
    let toDate: Date | undefined;
    if (filters?.preset === 'today') fromDate = startOfToday;
    else if (filters?.preset === 'yesterday') {
      fromDate = new Date(startOfToday.getTime() - 86400_000);
      toDate = startOfToday;
    } else if (filters?.preset === '7d') {
      fromDate = new Date(now.getTime() - 7 * 86400_000);
    } else if (filters?.preset === '30d') {
      fromDate = new Date(now.getTime() - 30 * 86400_000);
    } else if (filters?.preset === '90d') {
      fromDate = new Date(now.getTime() - 90 * 86400_000);
    }

    if (filters?.from) {
      const f = new Date(filters.from);
      if (!Number.isNaN(f.getTime())) fromDate = f;
    }
    if (filters?.to) {
      const t = new Date(filters.to);
      if (!Number.isNaN(t.getTime())) toDate = t;
    }
    return { fromDate, toDate, startOfToday, now };
  }

  async getExpandedDashboard(filters: {
    preset?: string;
    from?: string;
    to?: string;
    countryCode?: string;
    regionSlug?: string;
    rideType?: string;
    includeTest?: string;
  }): Promise<Record<string, unknown>> {
    const { fromDate, toDate, startOfToday, now } = this.resolveDateRange(filters);
    const includeTest = filters.includeTest === 'true';

    const rideFilter: Record<string, unknown> = {};
    if (!includeTest) rideFilter.isTestSynthetic = { $ne: true };
    if (fromDate || toDate) {
      rideFilter.requestedAt = {
        ...(fromDate ? { $gte: fromDate } : {}),
        ...(toDate ? { $lte: toDate } : {}),
      };
    }
    if (filters.regionSlug) rideFilter.regionSlug = filters.regionSlug.toLowerCase();
    else if (filters.countryCode) {
      const regs = await this.regionModel.find({ countryCode: filters.countryCode.toUpperCase() }).select('slug').lean().exec();
      rideFilter.regionSlug = { $in: regs.map((r) => r.slug) };
    }
    if (filters.rideType) rideFilter.rideType = Number(filters.rideType);

    const sevenDaysAgo = new Date(now.getTime() - 7 * 86400_000);
    const fourteenDaysAgo = new Date(now.getTime() - 14 * 86400_000);
    const nonSyntheticUserFilter = includeTest ? {} : { isTestSynthetic: { $ne: true } };
    const parcelFilter: Record<string, unknown> = {};
    if (!includeTest) parcelFilter.isTestSynthetic = { $ne: true };
    if (fromDate || toDate) {
      parcelFilter.createdAt = {
        ...(fromDate ? { $gte: fromDate } : {}),
        ...(toDate ? { $lte: toDate } : {}),
      };
    }
    if (rideFilter.regionSlug) parcelFilter.regionSlug = rideFilter.regionSlug;

    const [
      rideAgg,
      totalRiders,
      blockedRiders,
      joinedToday,
      joinedWeek,
      repeatRiderAgg,
      driverAgg,
      pendingVehicles,
      parcelAgg,
      pendingClaims,
      pendingTickets,
      activeSos,
      subRevAgg,
      pendingPaymentsCount,
      refundAgg,
      payoutAgg,
      trendAgg,
    ] = await Promise.all([
      this.rideModel.aggregate([
        { $match: rideFilter },
        {
          $group: {
            _id: '$currencyCode',
            total: { $sum: 1 },
            completed: { $sum: { $cond: [{ $eq: ['$statusCode', RideStatusCode.COMPLETED] }, 1, 0] } },
            ongoing: { $sum: { $cond: [{ $eq: ['$statusCode', RideStatusCode.ONGOING] }, 1, 0] } },
            requested: { $sum: { $cond: [{ $eq: ['$statusCode', RideStatusCode.REQUESTED] }, 1, 0] } },
            accepted: { $sum: { $cond: [{ $in: ['$statusCode', [RideStatusCode.ACCEPTED, RideStatusCode.DRIVER_ARRIVED]] }, 1, 0] } },
            cancelled: { $sum: { $cond: [{ $in: ['$statusCode', [RideStatusCode.CANCELED_BY_USER, RideStatusCode.CANCELED_BY_DRIVER]] }, 1, 0] } },
            noDriver: { $sum: { $cond: [{ $eq: ['$statusCode', RideStatusCode.NO_DRIVER_AVAILABLE] }, 1, 0] } },
            grossMinor: { $sum: { $cond: [{ $eq: ['$statusCode', RideStatusCode.COMPLETED] }, '$finalFareMinor', 0] } },
            commissionMinor: { $sum: { $cond: [{ $eq: ['$statusCode', RideStatusCode.COMPLETED] }, '$platformFeeMinor', 0] } },
            driverCutMinor: { $sum: { $cond: [{ $eq: ['$statusCode', RideStatusCode.COMPLETED] }, '$driverCutMinor', 0] } },
          },
        },
      ]),
      this.userModel.countDocuments({}),
      this.userModel.countDocuments({ status: 'suspended' }),
      this.userModel.countDocuments({ createdAt: { $gte: startOfToday } }),
      this.userModel.countDocuments({ createdAt: { $gte: sevenDaysAgo } }),
      this.rideModel.aggregate([
        { $match: rideFilter },
        { $group: { _id: '$userId', c: { $sum: 1 } } },
        { $match: { c: { $gte: 2 } } },
        { $count: 'repeatCount' },
      ]),
      this.driverModel.aggregate([
        { $match: nonSyntheticUserFilter },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            approved: { $sum: { $cond: [{ $eq: ['$kycStatus', 'approved'] }, 1, 0] } },
            pendingKyc: { $sum: { $cond: [{ $in: ['$kycStatus', ['pending', 'in_review']] }, 1, 0] } },
            rejected: { $sum: { $cond: [{ $eq: ['$kycStatus', 'rejected'] }, 1, 0] } },
            online: { $sum: { $cond: [{ $in: ['$onlineStatus', ['online', 'on_trip']] }, 1, 0] } },
            available: { $sum: { $cond: [{ $and: [{ $eq: ['$onlineStatus', 'online'] }, { $eq: ['$activeRideId', null] }] }, 1, 0] } },
            onTrip: { $sum: { $cond: [{ $ne: ['$activeRideId', null] }, 1, 0] } },
          },
        },
      ]),
      this.vehicleModel.countDocuments({ inspectionStatus: 'pending' }),
      this.parcelModel.aggregate([
        { $match: parcelFilter },
        {
          $group: {
            _id: '$currencyCode',
            total: { $sum: 1 },
            searching: { $sum: { $cond: [{ $in: ['$status', ['created', 'searching']] }, 1, 0] } },
            assigned: { $sum: { $cond: [{ $eq: ['$status', 'matched'] }, 1, 0] } },
            pickedUp: { $sum: { $cond: [{ $eq: ['$status', 'picked_up'] }, 1, 0] } },
            inTransit: { $sum: { $cond: [{ $eq: ['$status', 'in_transit'] }, 1, 0] } },
            delivered: { $sum: { $cond: [{ $eq: ['$status', 'delivered'] }, 1, 0] } },
            cancelled: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
            parcelRevMinor: { $sum: { $cond: [{ $eq: ['$status', 'delivered'] }, '$totalFareMinor', 0] } },
            parcelCommMinor: { $sum: { $cond: [{ $eq: ['$status', 'delivered'] }, '$platformFeeMinor', 0] } },
          },
        },
      ]),
      this.claimModel.countDocuments({ status: { $in: ['submitted', 'under_review'] } }),
      this.ticketModel.countDocuments({ status: { $in: ['open', 'in_progress', 'waiting_user'] } }),
      this.sosModel.countDocuments({ status: { $in: ['active', 'acknowledged'] } }),
      this.driverSubModel.aggregate([
        { $match: includeTest ? {} : { isTestSynthetic: { $ne: true } } },
        { $group: { _id: { cur: '$currencyCode', cat: '$planCategory' }, totalMinor: { $sum: '$paidAmountMinor' } } },
      ]),
      this.paymentModel.countDocuments({ status: 'initiated' }),
      this.refundModel.aggregate([{ $match: { status: 'succeeded' } }, { $group: { _id: '$currencyCode', totalMinor: { $sum: '$amountMinor' } } }]),
      this.payoutModel.aggregate([{ $match: { status: 'queued' } }, { $group: { _id: '$currencyCode', count: { $sum: 1 }, totalMinor: { $sum: '$amountMinor' } } }]),
      this.rideModel.aggregate([
        { $match: { ...rideFilter, requestedAt: { $gte: fourteenDaysAgo } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$requestedAt' } },
            total: { $sum: 1 },
            completed: { $sum: { $cond: [{ $eq: ['$statusCode', RideStatusCode.COMPLETED] }, 1, 0] } },
            cancelled: { $sum: { $cond: [{ $in: ['$statusCode', [RideStatusCode.CANCELED_BY_USER, RideStatusCode.CANCELED_BY_DRIVER]] }, 1, 0] } },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

    const rideTotals = rideAgg.reduce(
      (acc, r) => ({
        total: acc.total + r.total,
        completed: acc.completed + r.completed,
        ongoing: acc.ongoing + r.ongoing,
        requested: acc.requested + r.requested,
        accepted: acc.accepted + r.accepted,
        cancelled: acc.cancelled + r.cancelled,
        noDriver: acc.noDriver + r.noDriver,
      }),
      { total: 0, completed: 0, ongoing: 0, requested: 0, accepted: 0, cancelled: 0, noDriver: 0 },
    );

    const drv = driverAgg[0] || { total: 0, approved: 0, pendingKyc: 0, rejected: 0, online: 0, available: 0, onTrip: 0 };
    const parcelTotals = parcelAgg.reduce(
      (acc, p) => ({
        total: acc.total + p.total,
        searching: acc.searching + p.searching,
        assigned: acc.assigned + p.assigned,
        pickedUp: acc.pickedUp + p.pickedUp,
        inTransit: acc.inTransit + p.inTransit,
        delivered: acc.delivered + p.delivered,
        cancelled: acc.cancelled + p.cancelled,
      }),
      { total: 0, searching: 0, assigned: 0, pickedUp: 0, inTransit: 0, delivered: 0, cancelled: 0 },
    );

    const completionRate = rideTotals.total > 0 ? Number(((rideTotals.completed / rideTotals.total) * 100).toFixed(1)) : 0;
    const cancellationRate = rideTotals.total > 0 ? Number(((rideTotals.cancelled / rideTotals.total) * 100).toFixed(1)) : 0;

    return {
      rides: { ...rideTotals, completionRate, cancellationRate },
      riders: {
        total: totalRiders,
        active: Math.max(0, totalRiders - blockedRiders),
        blocked: blockedRiders,
        joinedToday,
        joinedWeek,
        repeatCustomers: repeatRiderAgg[0]?.repeatCount || 0,
      },
      drivers: { ...drv, pendingVehicles },
      logistics: { ...parcelTotals, pendingClaims },
      operations: { pendingTickets, activeSos, pendingPaymentsCount },
      financialsByCurrency: Array.from(
        new Set([
          ...rideAgg.map((r) => r._id || 'BTN'),
          ...parcelAgg.map((p) => p._id || 'BTN'),
          ...subRevAgg.map((s) => s._id?.cur || 'BTN'),
          ...refundAgg.map((rf) => rf._id || 'BTN'),
          ...payoutAgg.map((py) => py._id || 'BTN'),
        ]),
      ).map((cur) => {
        const r = rideAgg.find((x) => (x._id || 'BTN') === cur);
        const p = parcelAgg.find((x) => (x._id || 'BTN') === cur);
        return {
          currencyCode: cur,
          grossBookingMinor: r?.grossMinor || 0,
          platformCommissionMinor: (r?.commissionMinor || 0) + (p?.parcelCommMinor || 0),
          driverEarningsMinor: r?.driverCutMinor || 0,
          parcelRevenueMinor: p?.parcelRevMinor || 0,
          subscriptionRevenueMinor: subRevAgg.filter((s) => s._id.cur === cur && s._id.cat !== 'ads').reduce((s, x) => s + x.totalMinor, 0),
          advertisementRevenueMinor: subRevAgg.filter((s) => s._id.cur === cur && s._id.cat === 'ads').reduce((s, x) => s + x.totalMinor, 0),
          refundsMinor: refundAgg.find((rf) => rf._id === cur)?.totalMinor || 0,
          pendingPayoutsCount: payoutAgg.find((py) => py._id === cur)?.count || 0,
          pendingPayoutsMinor: payoutAgg.find((py) => py._id === cur)?.totalMinor || 0,
        };
      }),
      dailyTrends: trendAgg.map((t) => ({ date: t._id, total: t.total, completed: t.completed, cancelled: t.cancelled })),
      scopeNote: includeTest ? 'Includes isolated synthetic test records.' : 'Production/real records only (synthetic test rides excluded).',
    };
  }

  private buildRideReportQuery(q: Record<string, string | undefined>) {
    const filter: Record<string, unknown> = {};
    if (q.includeTest !== 'true') filter.isTestSynthetic = { $ne: true };
    if (q.rideId?.trim()) {
      const v = q.rideId.trim();
      filter.$or = [{ publicId: { $regex: v, $options: 'i' } }, { rideNumber: { $regex: v, $options: 'i' } }];
    }
    if (q.regionSlug) filter.regionSlug = q.regionSlug.toLowerCase();
    if (q.rideType) filter.rideType = Number(q.rideType);
    if (q.vehicleCategorySlug) filter.vehicleCategorySlug = q.vehicleCategorySlug.toLowerCase();
    if (q.paymentMethod) filter.paymentMethod = q.paymentMethod;
    if (q.paymentStatus) filter.paymentStatus = q.paymentStatus;
    if (q.statusCode) {
      filter.statusCode = Number(q.statusCode);
    } else if (q.reportCategory) {
      const cat = q.reportCategory;
      if (cat === 'completed') filter.statusCode = RideStatusCode.COMPLETED;
      else if (cat === 'ongoing') filter.statusCode = RideStatusCode.ONGOING;
      else if (cat === 'requested') filter.statusCode = RideStatusCode.REQUESTED;
      else if (cat === 'accepted') filter.statusCode = { $in: [RideStatusCode.ACCEPTED, RideStatusCode.DRIVER_ARRIVED] };
      else if (cat === 'user_cancelled') filter.statusCode = RideStatusCode.CANCELED_BY_USER;
      else if (cat === 'driver_cancelled') filter.statusCode = RideStatusCode.CANCELED_BY_DRIVER;
      else if (cat === 'no_driver') filter.statusCode = RideStatusCode.NO_DRIVER_AVAILABLE;
      else if (cat === 'cancelled') filter.statusCode = { $in: [RideStatusCode.CANCELED_BY_USER, RideStatusCode.CANCELED_BY_DRIVER, RideStatusCode.NO_DRIVER_AVAILABLE] };
    }
    if (q.minFareMinor || q.maxFareMinor) {
      filter.finalFareMinor = {
        ...(q.minFareMinor ? { $gte: Number(q.minFareMinor) } : {}),
        ...(q.maxFareMinor ? { $lte: Number(q.maxFareMinor) } : {}),
      };
    }
    if (q.from || q.to) {
      filter.requestedAt = {
        ...(q.from ? { $gte: new Date(q.from) } : {}),
        ...(q.to ? { $lte: new Date(q.to) } : {}),
      };
    }
    return filter;
  }

  async listDailyRideReports(q: Record<string, string | undefined>): Promise<Record<string, unknown>> {
    const page = Math.max(Number(q.page) || 1, 1);
    const limit = Math.min(Math.max(Number(q.limit) || 20, 1), 100);
    const skip = (page - 1) * limit;

    const filter = this.buildRideReportQuery(q);
    if (q.countryCode) {
      const regs = await this.regionModel.find({ countryCode: q.countryCode.toUpperCase() }).select('slug').lean().exec();
      filter.regionSlug = { $in: regs.map((r) => r.slug) };
    }

    if (q.riderQuery?.trim()) {
      const rx = new RegExp(q.riderQuery.trim(), 'i');
      const matchedUsers = await this.userModel.find({ $or: [{ fullName: rx }, { publicId: rx }, { phoneE164: rx }] }).select('_id').limit(100).lean().exec();
      filter.userId = { $in: matchedUsers.map((u) => u._id) };
    }
    if (q.driverQuery?.trim()) {
      const rx = new RegExp(q.driverQuery.trim(), 'i');
      const matchedDrvs = await this.driverModel.find({ $or: [{ fullName: rx }, { publicId: rx }, { phoneE164: rx }] }).select('_id').limit(100).lean().exec();
      filter.driverId = { $in: matchedDrvs.map((d) => d._id) };
    }

    const baseSummaryFilter = { ...filter };
    delete baseSummaryFilter.statusCode;

    const sortField = q.sortBy === 'finalFareMinor' ? 'finalFareMinor' : 'requestedAt';
    const sortDir = q.sortDir === 'asc' ? 1 : -1;

    const [items, total, summaryAgg] = await Promise.all([
      this.rideModel
        .find(filter)
        .sort({ [sortField]: sortDir })
        .skip(skip)
        .limit(limit)
        .select('-startOtpHash -startOtpEnc')
        .lean()
        .exec(),
      this.rideModel.countDocuments(filter),
      this.rideModel.aggregate([
        { $match: baseSummaryFilter },
        {
          $group: {
            _id: null,
            totalAllStatuses: { $sum: 1 },
            completed: { $sum: { $cond: [{ $eq: ['$statusCode', RideStatusCode.COMPLETED] }, 1, 0] } },
            ongoing: { $sum: { $cond: [{ $eq: ['$statusCode', RideStatusCode.ONGOING] }, 1, 0] } },
            requested: { $sum: { $cond: [{ $eq: ['$statusCode', RideStatusCode.REQUESTED] }, 1, 0] } },
            accepted: { $sum: { $cond: [{ $in: ['$statusCode', [RideStatusCode.ACCEPTED, RideStatusCode.DRIVER_ARRIVED]] }, 1, 0] } },
            userCancelled: { $sum: { $cond: [{ $eq: ['$statusCode', RideStatusCode.CANCELED_BY_USER] }, 1, 0] } },
            driverCancelled: { $sum: { $cond: [{ $eq: ['$statusCode', RideStatusCode.CANCELED_BY_DRIVER] }, 1, 0] } },
            noDriver: { $sum: { $cond: [{ $eq: ['$statusCode', RideStatusCode.NO_DRIVER_AVAILABLE] }, 1, 0] } },
          },
        },
      ]),
    ]);

    const userIds = Array.from(new Set(items.map((r) => r.userId?.toString()).filter(Boolean)));
    const driverIds = Array.from(new Set(items.map((r) => r.driverId?.toString()).filter(Boolean)));
    const vehicleIds = Array.from(new Set(items.map((r) => r.vehicleId?.toString()).filter(Boolean)));

    const [users, drivers, vehicles] = await Promise.all([
      userIds.length ? this.userModel.find({ _id: { $in: userIds } }).select('publicId fullName phoneE164').lean().exec() : [],
      driverIds.length ? this.driverModel.find({ _id: { $in: driverIds } }).select('publicId fullName phoneE164 ratingAvg').lean().exec() : [],
      vehicleIds.length ? this.vehicleModel.find({ _id: { $in: vehicleIds } }).select('makeModel plateNumber color categorySlug').lean().exec() : [],
    ]);

    const userMap = new Map(users.map((u) => [u._id.toString(), u]));
    const driverMap = new Map(drivers.map((d) => [d._id.toString(), d]));
    const vehicleMap = new Map(vehicles.map((v) => [v._id.toString(), v]));

    const enriched = items.map((r) => {
      const u = r.userId ? userMap.get(r.userId.toString()) : undefined;
      const d = r.driverId ? driverMap.get(r.driverId.toString()) : undefined;
      const v = r.vehicleId ? vehicleMap.get(r.vehicleId.toString()) : undefined;
      return {
        id: r._id.toString(),
        publicId: r.publicId,
        rideNumber: r.rideNumber,
        rideType: r.rideType,
        vehicleCategorySlug: r.vehicleCategorySlug,
        regionSlug: r.regionSlug,
        statusCode: r.statusCode,
        statusName: r.statusName,
        pickup: r.pickup,
        destination: r.destination,
        estimatedDistanceMeters: r.estimatedDistanceMeters,
        actualDistanceMeters: r.actualDistanceMeters,
        estimatedDurationSeconds: r.estimatedDurationSeconds,
        actualDurationSeconds: r.actualDurationSeconds,
        encodedPolyline: r.encodedPolyline,
        currencyCode: r.currencyCode,
        quotedFareMinor: r.quotedFareMinor,
        finalFareMinor: r.finalFareMinor,
        driverCutMinor: r.driverCutMinor,
        platformFeeMinor: r.platformFeeMinor,
        discountMinor: r.discountMinor,
        fareBreakdown: r.fareBreakdown,
        paymentMethod: r.paymentMethod,
        paymentStatus: r.paymentStatus,
        canceledBy: r.canceledBy,
        cancelReasonCode: r.cancelReasonCode,
        rider: u ? { id: u._id.toString(), publicId: u.publicId, fullName: u.fullName, phoneMasked: maskPhone(u.phoneE164) } : null,
        driver: d ? { id: d._id.toString(), publicId: d.publicId, fullName: d.fullName, phoneMasked: maskPhone(d.phoneE164), ratingAvg: d.ratingAvg } : null,
        vehicle: v ? { makeModel: v.makeModel, plateNumber: v.plateNumber, color: v.color, categorySlug: v.categorySlug } : null,
        requestedAt: r.requestedAt,
        acceptedAt: r.acceptedAt,
        arrivedAt: r.arrivedAt,
        startedAt: r.startedAt,
        completedAt: r.completedAt,
        canceledAt: r.canceledAt,
      };
    });

    return {
      items: enriched,
      total,
      page,
      limit,
      summaryScope: 'all_statuses_matching_non_status_filters',
      summary: summaryAgg[0] || {
        totalAllStatuses: 0,
        completed: 0,
        ongoing: 0,
        requested: 0,
        accepted: 0,
        userCancelled: 0,
        driverCancelled: 0,
        noDriver: 0,
      },
    };
  }

  async exportDailyRidesCsv(q: Record<string, string | undefined>): Promise<string> {
    const res = await this.listDailyRideReports({ ...q, page: '1', limit: '500' });
    const rows = res.items as Array<Record<string, any>>;
    const header = ['Ride ID', 'Number', 'Status', 'Pickup', 'Destination', 'Distance(km)', 'Rider', 'Driver', 'Plate', 'Fare', 'Currency', 'Payment', 'Requested At'];
    const lines = [header.map(escapeCsvCell).join(',')];
    for (const r of rows) {
      lines.push(
        [
          r.publicId,
          r.rideNumber,
          r.statusName,
          r.pickup?.address || '',
          r.destination?.address || '',
          ((r.actualDistanceMeters || r.estimatedDistanceMeters || 0) / 1000).toFixed(2),
          r.rider ? `${r.rider.fullName} (${r.rider.phoneMasked})` : '-',
          r.driver ? `${r.driver.fullName} (${r.driver.phoneMasked})` : 'Not Assigned',
          r.vehicle?.plateNumber || '-',
          ((r.finalFareMinor || 0) / 100).toFixed(2),
          r.currencyCode,
          `${r.paymentMethod}/${r.paymentStatus}`,
          r.requestedAt ? new Date(r.requestedAt).toISOString() : '',
        ]
          .map(escapeCsvCell)
          .join(','),
      );
    }
    return lines.join('\n');
  }

  async listOutstationRequests(q: Record<string, string | undefined>): Promise<Record<string, unknown>> {
    const page = Math.max(Number(q.page) || 1, 1);
    const limit = Math.min(Math.max(Number(q.limit) || 20, 1), 100);
    const filter: Record<string, unknown> = {};
    if (q.status) filter.status = q.status;
    if (q.regionSlug) filter.regionSlug = q.regionSlug.toLowerCase();

    const [items, total, summaryAgg] = await Promise.all([
      this.outReqModel.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean().exec(),
      this.outReqModel.countDocuments(filter),
      this.outReqModel.aggregate([
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            created: { $sum: { $cond: [{ $eq: ['$status', 'created'] }, 1, 0] } },
            onHold: { $sum: { $cond: [{ $eq: ['$status', 'on_hold'] }, 1, 0] } },
            booked: { $sum: { $cond: [{ $eq: ['$status', 'booked'] }, 1, 0] } },
            completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
            cancelled: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
          },
        },
      ]),
    ]);

    const reqIds = items.map((i) => i._id);
    const bids = reqIds.length ? await this.outBidModel.find({ requestId: { $in: reqIds } }).lean().exec() : [];
    const bidMap = new Map<string, Array<Record<string, unknown>>>();
    for (const b of bids) {
      const k = b.requestId.toString();
      const arr = bidMap.get(k) || [];
      arr.push({ ...b, id: b._id.toString() });
      bidMap.set(k, arr);
    }

    return {
      items: items.map((r) => ({
        ...r,
        id: r._id.toString(),
        bids: bidMap.get(r._id.toString()) || [],
        bidCount: (bidMap.get(r._id.toString()) || []).length,
      })),
      total,
      page,
      limit,
      summary: summaryAgg[0] || { total: 0, created: 0, onHold: 0, booked: 0, completed: 0, cancelled: 0 },
    };
  }

  async createOutstationRequest(admin: AuthenticatedPrincipal, body: Record<string, any>): Promise<Record<string, unknown>> {
    const posterId = Types.ObjectId.isValid(String(body.posterId || '')) ? new Types.ObjectId(String(body.posterId)) : new Types.ObjectId(admin.userId);
    const created = await this.outReqModel.create({
      publicId: `out_${uuidv4().slice(0, 10)}`,
      postedByRole: body.postedByRole === 'driver' ? 'driver' : 'user',
      posterId,
      regionSlug: String(body.regionSlug || 'thimphu').toLowerCase(),
      pickup: {
        address: String(body.pickupAddress || 'Thimphu Clock Tower'),
        name: 'Pickup',
        city: 'Thimphu',
        countryCode: 'BT',
        location: { type: 'Point', coordinates: [Number(body.pickupLongitude ?? 89.6339), Number(body.pickupLatitude ?? 27.4712)] },
      },
      destination: {
        address: String(body.destinationAddress || 'Paro Town'),
        name: 'Destination',
        city: 'Paro',
        countryCode: 'BT',
        location: { type: 'Point', coordinates: [Number(body.destinationLongitude ?? 89.4164), Number(body.destinationLatitude ?? 27.4287)] },
      },
      distanceMeters: Number(body.distanceMeters || 52000),
      durationSeconds: Number(body.durationSeconds || 4500),
      scheduledAt: body.scheduledAt ? new Date(String(body.scheduledAt)) : new Date(Date.now() + 86400_000),
      tripMode: body.tripMode === 'round_trip' ? 'round_trip' : 'one_way',
      requestedVehicleSlug: String(body.requestedVehicleSlug || 'laso-suv').toLowerCase(),
      passengerCount: Number(body.passengerCount || 4),
      budgetMinor: Number(body.budgetMinor || 250000),
      currencyCode: String(body.currencyCode || 'BTN').toUpperCase(),
      status: 'created',
      isTestSynthetic: Boolean(body.isTestSynthetic),
    });
    await this.ops.logAudit(admin, 'OUTSTATION_REQUEST_CREATED', 'outstation_request', created._id.toString(), { publicId: created.publicId });
    return { ...created.toObject(), id: created._id.toString() };
  }

  async createOutstationBid(admin: AuthenticatedPrincipal, requestId: string, body: Record<string, any>): Promise<Record<string, unknown>> {
    const reqDoc = await this.outReqModel.findById(requestId).exec();
    if (!reqDoc || !['created', 'on_hold'].includes(reqDoc.status)) {
      throw new DomainException('OUTSTATION_NOT_OPEN', 'Outstation request is not open for bidding.', HttpStatus.CONFLICT);
    }
    const driver = await this.driverModel.findById(String(body.driverId)).lean().exec();
    if (!driver || driver.outstationKycStatus !== 'approved') {
      throw new DomainException('DRIVER_OUTSTATION_KYC_REQUIRED', 'Driver must have approved Outstation KYC to bid.', HttpStatus.FORBIDDEN);
    }
    const bid = await this.outBidModel.create({
      requestId: reqDoc._id,
      driverId: driver._id,
      vehicleId: driver.activeVehicleId || null,
      amountMinor: Number(body.amountMinor),
      currencyCode: reqDoc.currencyCode,
      estimatedPickupAt: body.estimatedPickupAt ? new Date(String(body.estimatedPickupAt)) : reqDoc.scheduledAt,
      expiresAt: new Date(Date.now() + 24 * 3600_000),
      status: 'pending',
    });
    await this.ops.logAudit(admin, 'OUTSTATION_BID_CREATED', 'outstation_bid', bid._id.toString(), { requestId, driverId: driver._id.toString() });
    return { ...bid.toObject(), id: bid._id.toString() };
  }

  async acceptOutstationBid(admin: AuthenticatedPrincipal, requestId: string, bidId: string): Promise<Record<string, unknown>> {
    const result = await this.txService.runInTransaction(async (session) => {
      const bid = await this.outBidModel.findOneAndUpdate(
        { _id: new Types.ObjectId(bidId), requestId: new Types.ObjectId(requestId), status: 'pending' },
        { $set: { status: 'accepted' } },
        { new: true, session },
      );
      if (!bid) throw new DomainException('BID_UNAVAILABLE', 'Bid already processed or invalid.', HttpStatus.CONFLICT);

      const reqDoc = await this.outReqModel.findOneAndUpdate(
        { _id: new Types.ObjectId(requestId), status: { $in: ['created', 'on_hold'] }, acceptedBidId: null },
        { $set: { status: 'booked', acceptedBidId: bid._id } },
        { new: true, session },
      );
      if (!reqDoc) throw new DomainException('OUTSTATION_ALREADY_BOOKED', 'Request was already booked concurrently.', HttpStatus.CONFLICT);

      await this.outBidModel.updateMany(
        { requestId: reqDoc._id, _id: { $ne: bid._id }, status: 'pending' },
        { $set: { status: 'rejected' } },
        { session },
      );
      return { request: reqDoc.toObject(), bid: bid.toObject() };
    });
    await this.ops.logAudit(admin, 'OUTSTATION_BID_ACCEPTED', 'outstation_request', requestId, { bidId });
    return result;
  }

  async listPoolRideReports(q: Record<string, string | undefined>): Promise<Record<string, unknown>> {
    const filter: Record<string, unknown> = { rideType: RideTypeCode.POOL };
    if (q.includeTest !== 'true') filter.isTestSynthetic = { $ne: true };
    if (q.reportCategory === 'ongoing') filter.statusCode = RideStatusCode.ONGOING;
    else if (q.reportCategory === 'completed') filter.statusCode = RideStatusCode.COMPLETED;
    else if (q.reportCategory === 'cancelled') filter.statusCode = { $in: [RideStatusCode.CANCELED_BY_USER, RideStatusCode.CANCELED_BY_DRIVER] };

    const items = await this.rideModel.find(filter).sort({ requestedAt: -1 }).limit(100).select('-startOtpHash -startOtpEnc').lean().exec();
    const sharedTripTotals = {
      sharedTripsCount: items.length,
      completedTrips: items.filter((r) => r.statusCode === RideStatusCode.COMPLETED).length,
      ongoingTrips: items.filter((r) => r.statusCode === RideStatusCode.ONGOING).length,
      cancelledTrips: items.filter((r) => [RideStatusCode.CANCELED_BY_USER, RideStatusCode.CANCELED_BY_DRIVER].includes(r.statusCode)).length,
    };
    const passengerBookingTotals = {
      totalPassengerBookings: items.reduce((s, r) => s + (r.poolPassengerCount || 1), 0),
      totalBookedSeats: items.reduce((s, r) => s + (r.poolBookedSeats || 1), 0),
      totalAvailableCapacitySeats: items.reduce((s, r) => s + (r.poolTotalSeats || 4), 0),
    };
    return {
      items: items.map((r) => ({ ...r, id: r._id.toString() })),
      sharedTripTotals,
      passengerBookingTotals,
    };
  }

  async getSystemAnalytics(q: { from?: string; to?: string; includeTest?: string }): Promise<Record<string, unknown>> {
    const { fromDate, toDate } = this.resolveDateRange(q);
    const match: Record<string, unknown> = q.includeTest === 'true' ? {} : { isTestSynthetic: { $ne: true } };
    if (fromDate || toDate) {
      match.requestedAt = { ...(fromDate ? { $gte: fromDate } : {}), ...(toDate ? { $lte: toDate } : {}) };
    }

    const [byStatus, bySegment, cancelReasons, parcelRev] = await Promise.all([
      this.rideModel.aggregate([
        { $match: match },
        { $group: { _id: '$statusCode', count: { $sum: 1 }, grossMinor: { $sum: '$finalFareMinor' }, platformMinor: { $sum: '$platformFeeMinor' } } },
      ]),
      this.rideModel.aggregate([
        { $match: { ...match, statusCode: RideStatusCode.COMPLETED } },
        {
          $group: {
            _id: { seg: '$vehicleCategorySlug', cur: '$currencyCode' },
            completed: { $sum: 1 },
            grossMinor: { $sum: '$finalFareMinor' },
            platformMinor: { $sum: '$platformFeeMinor' },
            avgDistanceMeters: { $avg: '$estimatedDistanceMeters' },
            avgDurationSeconds: { $avg: '$estimatedDurationSeconds' },
          },
        },
        { $sort: { completed: -1 } },
      ]),
      this.rideModel.aggregate([
        { $match: { ...match, statusCode: { $in: [RideStatusCode.CANCELED_BY_USER, RideStatusCode.CANCELED_BY_DRIVER, RideStatusCode.NO_DRIVER_AVAILABLE] } } },
        { $group: { _id: { statusCode: '$statusCode', reason: '$cancelReasonCode' }, count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      this.parcelModel.aggregate([
        { $match: { status: 'delivered' } },
        { $group: { _id: '$currencyCode', grossMinor: { $sum: '$totalFareMinor' }, platformMinor: { $sum: '$platformFeeMinor' } } },
      ]),
    ]);

    const totalRequests = byStatus.reduce((s, r) => s + r.count, 0);
    const completedCount = byStatus.find((r) => r._id === RideStatusCode.COMPLETED)?.count || 0;
    const cancelledCount = byStatus
      .filter((r) => [RideStatusCode.CANCELED_BY_USER, RideStatusCode.CANCELED_BY_DRIVER].includes(r._id))
      .reduce((s, r) => s + r.count, 0);

    return {
      rideMetrics: {
        totalRequests,
        completedCount,
        completionPct: totalRequests > 0 ? Number(((completedCount / totalRequests) * 100).toFixed(1)) : 0,
        cancelledCount,
        cancellationPct: totalRequests > 0 ? Number(((cancelledCount / totalRequests) * 100).toFixed(1)) : 0,
        activeCount: byStatus.filter((r) => [14, 15, 16].includes(r._id)).reduce((s, r) => s + r.count, 0),
        searchingCount: byStatus.find((r) => r._id === RideStatusCode.REQUESTED)?.count || 0,
      },
      completedBySegment: bySegment.map((s) => ({
        segmentSlug: s._id.seg,
        currencyCode: s._id.cur,
        completed: s.completed,
        sharePct: completedCount > 0 ? Number(((s.completed / completedCount) * 100).toFixed(1)) : 0,
        grossRevenueMinor: s.grossMinor,
        recognizedPlatformRevenueMinor: s.platformMinor,
        avgFareMinor: s.completed > 0 ? Math.round(s.grossMinor / s.completed) : 0,
        avgDistanceKm: Number(((s.avgDistanceMeters || 0) / 1000).toFixed(2)),
        avgDurationMin: Math.round((s.avgDurationSeconds || 0) / 60),
      })),
      cancellations: cancelReasons.map((c) => ({ statusCode: c._id.statusCode, reasonCode: c._id.reason || 'UNSPECIFIED', count: c.count })),
      parcelRevenueByCurrency: parcelRev,
    };
  }

  async getCustomerRetentionAnalytics(q: { preset?: string; from?: string; to?: string }): Promise<Record<string, unknown>> {
    const { fromDate, toDate } = this.resolveDateRange(q);
    const match: Record<string, unknown> = { isTestSynthetic: { $ne: true } };
    if (fromDate || toDate) {
      match.requestedAt = { ...(fromDate ? { $gte: fromDate } : {}), ...(toDate ? { $lte: toDate } : {}) };
    }

    const [statusBreakdown, customerAgg, topPickups, topDest, hourlyAgg] = await Promise.all([
      this.rideModel.aggregate([{ $match: match }, { $group: { _id: '$statusCode', count: { $sum: 1 } } }]),
      this.rideModel.aggregate([
        { $match: match },
        { $group: { _id: '$userId', bookings: { $sum: 1 }, completedBookings: { $sum: { $cond: [{ $eq: ['$statusCode', RideStatusCode.COMPLETED] }, 1, 0] } } } },
      ]),
      this.rideModel.aggregate([
        { $match: match },
        { $group: { _id: '$regionSlug', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]),
      this.rideModel.aggregate([
        { $match: match },
        { $group: { _id: '$destination.city', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]),
      this.rideModel.aggregate([
        { $match: match },
        { $group: { _id: { $hour: { date: '$requestedAt', timezone: 'Asia/Thimphu' } }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
    ]);

    const totalRides = statusBreakdown.reduce((s, r) => s + r.count, 0);
    const uniqueCustomers = customerAgg.length;
    const repeatCustomers = customerAgg.filter((c) => c.bookings >= 2).length;
    const repeatRatePct = uniqueCustomers >= 1 ? Number(((repeatCustomers / uniqueCustomers) * 100).toFixed(1)) : 0;
    const avgBookingsPerCustomer = uniqueCustomers >= 1 ? Number((totalRides / uniqueCustomers).toFixed(2)) : 0;

    return {
      metricDefinition: 'Qualifying bookings include all non-synthetic ride requests inside selected range. Repeat Rate = (unique customers >= 2 bookings / unique customers >= 1 booking) * 100.',
      sampleSufficient: uniqueCustomers >= 5,
      summary: { totalRides, uniqueCustomers, repeatCustomers, repeatRatePct, avgBookingsPerCustomer },
      statusBreakdown,
      topRegions: topPickups.map((p) => ({ regionSlug: p._id, bookings: p.count })),
      topDestinations: topDest.map((d) => ({ locality: d._id || 'Unspecified', bookings: d.count })),
      hourlyDemand: hourlyAgg.map((h) => ({ hour: h._id, bookings: h.count })),
    };
  }

  async getRevenueAnalytics(q: { includeSandbox?: string }): Promise<Record<string, unknown>> {
    const now = new Date();
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const twelveMonthsAgo = new Date(now.getFullYear() - 1, now.getMonth(), 1);

    const rideMatch: Record<string, unknown> = { statusCode: RideStatusCode.COMPLETED, isTestSynthetic: { $ne: true } };
    if (q.includeSandbox !== 'true') {
      rideMatch.paymentMethod = { $in: ['cash', 'wallet', 'card', 'upi', 'corporate'] };
    }

    const [allAgg, monthlySeries, dailySeries] = await Promise.all([
      this.rideModel.aggregate([
        { $match: rideMatch },
        {
          $group: {
            _id: '$currencyCode',
            todayGrossMinor: { $sum: { $cond: [{ $gte: ['$completedAt', startOfToday] }, '$finalFareMinor', 0] } },
            thisMonthPlatformMinor: { $sum: { $cond: [{ $gte: ['$completedAt', startOfMonth] }, '$platformFeeMinor', 0] } },
            thisMonthCount: { $sum: { $cond: [{ $gte: ['$completedAt', startOfMonth] }, 1, 0] } },
            lastMonthPlatformMinor: {
              $sum: { $cond: [{ $and: [{ $gte: ['$completedAt', startOfLastMonth] }, { $lt: ['$completedAt', startOfMonth] }] }, '$platformFeeMinor', 0] },
            },
            allTimePlatformMinor: { $sum: '$platformFeeMinor' },
            allTimeGrossMinor: { $sum: '$finalFareMinor' },
            allTimeCount: { $sum: 1 },
          },
        },
      ]),
      this.rideModel.aggregate([
        { $match: { ...rideMatch, completedAt: { $gte: twelveMonthsAgo } } },
        {
          $group: {
            _id: { ym: { $dateToString: { format: '%Y-%m', date: '$completedAt' } }, cur: '$currencyCode' },
            grossMinor: { $sum: '$finalFareMinor' },
            platformMinor: { $sum: '$platformFeeMinor' },
            count: { $sum: 1 },
          },
        },
        { $sort: { '_id.ym': 1 } },
      ]),
      this.rideModel.aggregate([
        { $match: { ...rideMatch, completedAt: { $gte: new Date(now.getTime() - 30 * 86400_000) } } },
        {
          $group: {
            _id: { day: { $dateToString: { format: '%Y-%m-%d', date: '$completedAt' } }, cur: '$currencyCode' },
            grossMinor: { $sum: '$finalFareMinor' },
            platformMinor: { $sum: '$platformFeeMinor' },
            count: { $sum: 1 },
          },
        },
        { $sort: { '_id.day': 1 } },
      ]),
    ]);

    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const elapsedDays = Math.max(1, now.getDate());
    const distinctMonths = new Set(monthlySeries.map((m) => m._id.ym)).size;

    return {
      byCurrency: allAgg.map((c) => {
        const projectedMonthEndMinor = Math.round((c.thisMonthPlatformMinor / elapsedDays) * daysInMonth);
        return {
          currencyCode: c._id || 'BTN',
          todayGrossMinor: c.todayGrossMinor,
          thisMonthPlatformMinor: c.thisMonthPlatformMinor,
          thisMonthCount: c.thisMonthCount,
          lastMonthPlatformMinor: c.lastMonthPlatformMinor,
          allTimePlatformMinor: c.allTimePlatformMinor,
          allTimeGrossMinor: c.allTimeGrossMinor,
          allTimeCount: c.allTimeCount,
          projectedMonthEndPlatformMinor: projectedMonthEndMinor,
          nextMonthForecastStatus: distinctMonths >= 2 ? 'estimated' : 'Insufficient Data',
          nextMonthForecastMinor: distinctMonths >= 2 ? projectedMonthEndMinor : null,
        };
      }),
      monthlySeries: monthlySeries.map((m) => ({ month: m._id.ym, currencyCode: m._id.cur, grossMinor: m.grossMinor, platformMinor: m.platformMinor, count: m.count })),
      dailySeries: dailySeries.map((d) => ({ day: d._id.day, currencyCode: d._id.cur, grossMinor: d.grossMinor, platformMinor: d.platformMinor, count: d.count })),
      disclaimer: 'Forecasts are estimates derived from recognized completed platform fees; sandbox payment gateways excluded unless explicitly toggled.',
    };
  }

  async listPaymentLogs(q: Record<string, string | undefined>): Promise<Record<string, unknown>> {
    const page = Math.max(Number(q.page) || 1, 1);
    const limit = Math.min(Math.max(Number(q.limit) || 25, 1), 100);
    const filter: Record<string, unknown> = {};
    if (q.status) filter.status = q.status;
    if (q.gateway) filter.gateway = q.gateway;
    if (q.paymentMode) filter.paymentMode = q.paymentMode;

    const [items, total] = await Promise.all([
      this.paymentModel.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean().exec(),
      this.paymentModel.countDocuments(filter),
    ]);

    return {
      items: items.map((p) => ({
        id: p._id.toString(),
        publicId: p.publicId,
        entityType: p.entityType,
        entityId: p.entityId,
        gateway: p.gateway,
        gatewayOrderId: p.gatewayOrderId || null,
        gatewayPaymentId: p.gatewayPaymentId || null,
        amountMinor: p.amountMinor,
        currencyCode: p.currencyCode,
        status: p.status,
        paymentMode: p.paymentMode || 'sandbox',
        isSandbox: p.gateway === 'sandbox' || p.paymentMode === 'sandbox',
        createdAt: (p as unknown as { createdAt: Date }).createdAt,
      })),
      total,
      page,
      limit,
    };
  }
}
