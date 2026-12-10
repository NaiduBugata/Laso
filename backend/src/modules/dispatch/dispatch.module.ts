import { Injectable, Logger, Module } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { DriverOnlineStatus, KycStatus, ParcelDistanceScope, ParcelStatus, ParcelVehicleType, PaymentMethod, PaymentStatus, RideStatusCode, RideStatusName } from '../../contracts/enums';
import { fromGeoJsonPoint, haversineDistanceKm } from '../../contracts/geo.types';
import { loadEnv } from '../../config/env.config';
import { MongoTransactionService, OutboxService } from '../../database/database.module';
import { MapsProviderService } from '../../integrations/maps/maps-provider.service';
import { Driver, DriverDocument, Vehicle, VehicleCategory, VehicleCategoryDocument, VehicleDocument } from '../../database/schemas/fleet-geo.schemas';
import {
  ParcelDispatchOffer,
  ParcelDispatchOfferDocument,
  ParcelOrder,
  ParcelOrderDocument,
  ParcelStateEvent,
  ParcelStateEventDocument,
} from '../../database/schemas/parcel-logistics.schemas';
import {
  Ride,
  RideDispatchOffer,
  RideDispatchOfferDocument,
  RideDocument,
  RideStateEvent,
  RideStateEventDocument,
} from '../../database/schemas/rides-dispatch.schemas';
import { PromoCode, PromoCodeDocument, PromoRedemption, PromoRedemptionDocument } from '../../database/schemas/pricing-promo-rewards.schemas';
import { WalletLedgerService, WalletModule } from '../wallet/wallet.module';
import { RealtimeGateway } from '../realtime/realtime.module';

const WAVE_RADII_METERS = [2000, 5000, 10000];
const OFFER_TTL_MS = 15000;
const TOTAL_DISPATCH_TIMEOUT_MS = 90000;
const PARCEL_OFFER_TTL_MS = 20000;
const PARCEL_DISPATCH_TIMEOUT_MS = 120000;

const DISPATCH_PARCEL_VEHICLE_SLUG_MAP: Record<ParcelVehicleType, string> = {
  [ParcelVehicleType.BIKE]: 'laso-bike',
  [ParcelVehicleType.AUTO]: 'laso-auto',
  [ParcelVehicleType.MINI_CAR]: 'laso-mini',
  [ParcelVehicleType.SEDAN]: 'laso-sedan',
  [ParcelVehicleType.SUV]: 'laso-suv',
  [ParcelVehicleType.CARGO_VAN]: 'cargo_van',
  [ParcelVehicleType.MINI_TRUCK]: 'mini_truck',
  [ParcelVehicleType.TRUCK]: 'truck',
};

@Injectable()
export class DispatchService {
  private readonly logger = new Logger(DispatchService.name);

  constructor(
    @InjectModel(Ride.name) private readonly rideModel: Model<RideDocument>,
    @InjectModel(Driver.name) private readonly driverModel: Model<DriverDocument>,
    @InjectModel(Vehicle.name) private readonly vehicleModel: Model<VehicleDocument>,
    @InjectModel(VehicleCategory.name) private readonly vehicleCatModel: Model<VehicleCategoryDocument>,
    @InjectModel(RideDispatchOffer.name) private readonly offerModel: Model<RideDispatchOfferDocument>,
    @InjectModel(RideStateEvent.name) private readonly eventModel: Model<RideStateEventDocument>,
    @InjectModel(ParcelOrder.name) private readonly parcelModel: Model<ParcelOrderDocument>,
    @InjectModel(ParcelDispatchOffer.name) private readonly parcelOfferModel: Model<ParcelDispatchOfferDocument>,
    @InjectModel(ParcelStateEvent.name) private readonly parcelEventModel: Model<ParcelStateEventDocument>,
    @InjectModel(PromoCode.name) private readonly promoModel: Model<PromoCodeDocument>,
    @InjectModel(PromoRedemption.name) private readonly redemptionModel: Model<PromoRedemptionDocument>,
    private readonly walletLedger: WalletLedgerService,
    private readonly txService: MongoTransactionService,
    private readonly outbox: OutboxService,
    private readonly realtime: RealtimeGateway,
    private readonly maps: MapsProviderService,
  ) {}

  async dispatchWave(rideId: string, waveNumber = 1): Promise<{ offersSent: number; driverIds: string[] }> {
    const env = loadEnv();
    const ride = await this.rideModel.findById(rideId).exec();
    if (!ride || ride.statusCode !== RideStatusCode.REQUESTED || ride.driverId) {
      return { offersSent: 0, driverIds: [] };
    }

    const radiusMeters = WAVE_RADII_METERS[Math.min(waveNumber - 1, WAVE_RADII_METERS.length - 1)];
    const freshnessCutoff = new Date(Date.now() - 10 * 60 * 1000);

    const existingOffers = await this.offerModel.find({ rideId: ride._id }).select('driverId').lean().exec();
    const excludedDriverIds = existingOffers.map((o) => o.driverId);

    const candidates = await this.driverModel
      .find({
        _id: { $nin: excludedDriverIds },
        onlineStatus: DriverOnlineStatus.ONLINE,
        kycStatus: KycStatus.APPROVED,
        isSuspended: false,
        activeRideId: null,
        activeParcelId: null,
        serviceRegionSlug: ride.regionSlug,
        eligibleCategorySlugs: ride.vehicleCategorySlug,
        locationUpdatedAt: { $gte: freshnessCutoff },
        currentLocation: {
          $nearSphere: {
            $geometry: ride.pickup.location,
            $maxDistance: radiusMeters,
          },
        },
      })
      .limit(env.GOOGLE_MAPS_SHORTLIST_LIMIT)
      .exec();

    if (candidates.length === 0) {
      return { offersSent: 0, driverIds: [] };
    }

    const pickupCoords = fromGeoJsonPoint(ride.pickup.location);
    const destCoords = fromGeoJsonPoint(ride.destination.location);
    const candidateOrigins = candidates.map((d) =>
      d.currentLocation ? fromGeoJsonPoint(d.currentLocation) : pickupCoords,
    );
    const matrix = await this.maps.computeRouteMatrix(candidateOrigins, pickupCoords, ride.vehicleCategorySlug);

    const rankedCandidates = candidates
      .map((drv, idx) => {
        const entry = matrix[idx];
        const fallbackMeters = Math.round(haversineDistanceKm(candidateOrigins[idx], pickupCoords) * 1000);
        return {
          drv,
          distanceToPickupMeters: entry ? entry.distanceMeters : fallbackMeters,
          estimatedArrivalSeconds: entry ? entry.durationSeconds : Math.max(60, Math.round((fallbackMeters / 1000 / 28) * 3600)),
          isRoadEta: Boolean(entry?.isRoadRoute),
        };
      })
      .sort((a, b) => a.estimatedArrivalSeconds - b.estimatedArrivalSeconds || a.distanceToPickupMeters - b.distanceToPickupMeters);

    const expiresAt = new Date(Date.now() + OFFER_TTL_MS);
    const sentDriverIds: string[] = [];

    for (const ranked of rankedCandidates) {
      const { drv, distanceToPickupMeters, estimatedArrivalSeconds, isRoadEta } = ranked;
      try {
        await this.offerModel.create({
          rideId: ride._id,
          driverId: drv._id,
          waveNumber,
          distanceToPickupMeters,
          estimatedArrivalSeconds,
          offerStatus: 'sent',
          expiresAt,
        });

        const offerPayload = {
          rideId: ride._id.toString(),
          publicId: ride.publicId,
          driverId: drv._id.toString(),
          waveNumber,
          vehicleCategorySlug: ride.vehicleCategorySlug,
          rideType: ride.rideType,
          pickup: { address: ride.pickup.address, ...pickupCoords },
          destination: { address: ride.destination.address, ...destCoords },
          estimatedDistanceMeters: ride.estimatedDistanceMeters,
          estimatedDurationSeconds: ride.estimatedDurationSeconds,
          distanceToPickupMeters,
          estimatedArrivalSeconds,
          isRoadEta,
          driverCutMinor: ride.driverCutMinor,
          currencyCode: ride.currencyCode,
          expiresAt: expiresAt.toISOString(),
        };

        this.realtime.server?.to(`driver:${drv._id.toString()}`).emit('driver:ride_offer', offerPayload);
        sentDriverIds.push(drv._id.toString());
      } catch (err) {
        this.logger.debug(`Skipped duplicate offer to driver ${drv._id}: ${(err as Error).message}`);
      }
    }

    return { offersSent: sentDriverIds.length, driverIds: sentDriverIds };
  }

  private fitsParcelDimensions(
    item: { lengthCm: number; widthCm: number; heightCm: number },
    cap: { length: number; width: number; height: number },
  ): boolean {
    const a = [item.lengthCm, item.widthCm, item.heightCm].sort((x, y) => x - y);
    const b = [cap.length, cap.width, cap.height].sort((x, y) => x - y);
    return a[0] <= b[0] && a[1] <= b[1] && a[2] <= b[2];
  }

  async dispatchParcelWave(parcelId: string, waveNumber = 1): Promise<{ offersSent: number; driverIds: string[] }> {
    const env = loadEnv();
    const parcel = await this.parcelModel.findById(parcelId).exec();
    if (!parcel || ![ParcelStatus.CREATED, ParcelStatus.SEARCHING].includes(parcel.status) || parcel.driverId) {
      return { offersSent: 0, driverIds: [] };
    }

    if (parcel.status === ParcelStatus.CREATED) {
      const nextSeq = parcel.sequenceNumber + 1;
      const moved = await this.parcelModel.findOneAndUpdate(
        { _id: parcel._id, status: ParcelStatus.CREATED, driverId: null },
        { $set: { status: ParcelStatus.SEARCHING, sequenceNumber: nextSeq } },
        { new: true },
      );
      if (moved) {
        await this.parcelEventModel
          .create({
            parcelId: parcel._id,
            fromStatus: ParcelStatus.CREATED,
            toStatus: ParcelStatus.SEARCHING,
            actorType: 'system',
            actorId: 'parcel_dispatch',
            sequenceNumber: nextSeq,
          })
          .catch(() => undefined);
        this.realtime.server?.to(`user:${parcel.userId.toString()}`).emit('parcel:status', {
          parcelId: parcel._id.toString(),
          userId: parcel.userId.toString(),
          status: ParcelStatus.SEARCHING,
          trackingCode: parcel.trackingCode,
        });
        this.realtime.emitAdminEvent('admin:parcel_update', {
          parcelId: parcel._id.toString(),
          status: ParcelStatus.SEARCHING,
          trackingCode: parcel.trackingCode,
        });
      }
    }

    const radiusMeters = WAVE_RADII_METERS[Math.min(waveNumber - 1, WAVE_RADII_METERS.length - 1)];
    const freshnessCutoff = new Date(Date.now() - 10 * 60 * 1000);
    const existingOffers = await this.parcelOfferModel.find({ parcelId: parcel._id }).select('driverId').lean().exec();
    const excludedDriverIds = existingOffers.map((o) => o.driverId);

    const candidates = await this.driverModel
      .find({
        _id: { $nin: excludedDriverIds },
        onlineStatus: DriverOnlineStatus.ONLINE,
        kycStatus: KycStatus.APPROVED,
        isSuspended: false,
        activeRideId: null,
        activeParcelId: null,
        activeVehicleId: { $ne: null },
        serviceRegionSlug: parcel.regionSlug,
        locationUpdatedAt: { $gte: freshnessCutoff },
        currentLocation: {
          $nearSphere: {
            $geometry: parcel.pickup.location,
            $maxDistance: radiusMeters,
          },
        },
      })
      .limit(env.GOOGLE_MAPS_SHORTLIST_LIMIT * 2)
      .exec();

    if (candidates.length === 0) {
      return { offersSent: 0, driverIds: [] };
    }

    const requiredSlug = DISPATCH_PARCEL_VEHICLE_SLUG_MAP[parcel.vehicleType];
    const vehicleIds = candidates.map((d) => d.activeVehicleId).filter(Boolean);
    const vehicles = await this.vehicleModel.find({ _id: { $in: vehicleIds }, inspectionStatus: 'approved' }).lean().exec();
    const vehicleMap = new Map(vehicles.map((v) => [v._id.toString(), v]));
    const catSlugs = Array.from(new Set(vehicles.map((v) => v.categorySlug)));
    const cats = await this.vehicleCatModel.find({ slug: { $in: catSlugs } }).lean().exec();
    const catMap = new Map(cats.map((c) => [c.slug, c]));

    const eligibleDrivers = candidates.filter((drv) => {
      const veh = drv.activeVehicleId ? vehicleMap.get(drv.activeVehicleId.toString()) : undefined;
      if (!veh) return false;
      const cap = catMap.get(veh.categorySlug);
      const fitsWeight = (veh.maxCargoKg || cap?.maxWeightKg || 0) >= parcel.totalWeightKg;
      const fitsVolume = (veh.maxCargoVolumeCm3 || cap?.maxCargoVolumeCm3 || 0) >= parcel.totalVolumeCm3;
      const fitsQty = (cap?.maxQuantity || 0) >= parcel.quantity;
      const fitsDim = cap ? this.fitsParcelDimensions(parcel.maxItemDimensionsCm, cap.maxDimensionsCm) : true;
      const fitsScope = parcel.distanceScope !== ParcelDistanceScope.INTERNATIONAL || Boolean(cap?.internationalEligible);
      const slugMatch = veh.categorySlug === requiredSlug || (fitsWeight && fitsVolume && fitsQty && fitsDim && fitsScope);
      return slugMatch && fitsWeight && fitsVolume && fitsQty && fitsDim && fitsScope;
    });

    const shortlist = eligibleDrivers.slice(0, env.GOOGLE_MAPS_SHORTLIST_LIMIT);
    if (shortlist.length === 0) {
      return { offersSent: 0, driverIds: [] };
    }

    const pickupCoords = fromGeoJsonPoint(parcel.pickup.location);
    const destCoords = fromGeoJsonPoint(parcel.destination.location);
    const origins = shortlist.map((d) => (d.currentLocation ? fromGeoJsonPoint(d.currentLocation) : pickupCoords));
    const matrix = await this.maps.computeRouteMatrix(origins, pickupCoords, requiredSlug);

    const rankedCandidates = shortlist
      .map((drv, idx) => {
        const entry = matrix[idx];
        const fallbackMeters = Math.round(haversineDistanceKm(origins[idx], pickupCoords) * 1000);
        return {
          drv,
          distanceToPickupMeters: entry ? entry.distanceMeters : fallbackMeters,
          estimatedArrivalSeconds: entry ? entry.durationSeconds : Math.max(60, Math.round((fallbackMeters / 1000 / 28) * 3600)),
        };
      })
      .sort((a, b) => a.estimatedArrivalSeconds - b.estimatedArrivalSeconds || a.distanceToPickupMeters - b.distanceToPickupMeters);

    const expiresAt = new Date(Date.now() + PARCEL_OFFER_TTL_MS);
    const sentDriverIds: string[] = [];

    for (const ranked of rankedCandidates) {
      const { drv, distanceToPickupMeters, estimatedArrivalSeconds } = ranked;
      try {
        await this.parcelOfferModel.create({
          parcelId: parcel._id,
          driverId: drv._id,
          waveNumber,
          offerStatus: 'sent',
          expiresAt,
        });

        const payload = {
          parcelId: parcel._id.toString(),
          publicId: parcel.publicId,
          trackingCode: parcel.trackingCode,
          driverId: drv._id.toString(),
          waveNumber,
          vehicleType: parcel.vehicleType,
          distanceScope: parcel.distanceScope,
          pickup: { address: parcel.pickup.address, ...pickupCoords },
          destination: { address: parcel.destination.address, ...destCoords },
          quantity: parcel.quantity,
          totalWeightKg: parcel.totalWeightKg,
          driverCutMinor: parcel.driverCutMinor,
          totalFareMinor: parcel.totalFareMinor,
          currencyCode: parcel.currencyCode,
          distanceToPickupMeters,
          estimatedArrivalSeconds,
          expiresAt: expiresAt.toISOString(),
        };

        this.realtime.server?.to(`driver:${drv._id.toString()}`).emit('driver:parcel_offer', payload);
        sentDriverIds.push(drv._id.toString());
      } catch (err) {
        this.logger.debug(`Skipped duplicate parcel offer to driver ${drv._id}: ${(err as Error).message}`);
      }
    }

    return { offersSent: sentDriverIds.length, driverIds: sentDriverIds };
  }

  async expireTimedOutRides(): Promise<number> {
    const now = new Date();
    await this.offerModel.updateMany(
      { offerStatus: 'sent', expiresAt: { $lte: now } },
      { $set: { offerStatus: 'expired', respondedAt: now } },
    );
    await this.parcelOfferModel.updateMany(
      { offerStatus: 'sent', expiresAt: { $lte: now } },
      { $set: { offerStatus: 'expired', respondedAt: now } },
    );

    const cutoff = new Date(Date.now() - TOTAL_DISPATCH_TIMEOUT_MS);

    // Multi-wave escalation for still-active REQUESTED rides whose current wave finished without acceptance
    const activePendingRides = await this.rideModel
      .find({ statusCode: RideStatusCode.REQUESTED, driverId: null, requestedAt: { $gt: cutoff } })
      .limit(20)
      .exec();
    for (const pending of activePendingRides) {
      const offers = await this.offerModel.find({ rideId: pending._id }).lean().exec();
      const hasSent = offers.some((o) => o.offerStatus === 'sent');
      if (hasSent) continue;
      const maxWave = offers.reduce((acc, o) => Math.max(acc, o.waveNumber), 0);
      const ageMs = Date.now() - new Date(pending.requestedAt).getTime();
      const targetWave = Math.min(WAVE_RADII_METERS.length, Math.max(maxWave + 1, Math.floor(ageMs / OFFER_TTL_MS) + 1));
      if (maxWave < WAVE_RADII_METERS.length && targetWave > maxWave) {
        await this.dispatchWave(pending._id.toString(), targetWave).catch(() => undefined);
      }
    }

    const staleRides = await this.rideModel
      .find({ statusCode: RideStatusCode.REQUESTED, driverId: null, requestedAt: { $lte: cutoff } })
      .limit(20)
      .exec();

    let expiredCount = 0;
    for (const stale of staleRides) {
      await this.txService.runInTransaction(async (session) => {
        const nextSeq = stale.sequenceNumber + 1;
        const updated = await this.rideModel.findOneAndUpdate(
          { _id: stale._id, statusCode: RideStatusCode.REQUESTED, driverId: null },
          {
            $set: {
              statusCode: RideStatusCode.NO_DRIVER_AVAILABLE,
              statusName: RideStatusName.NO_DRIVER_AVAILABLE,
              canceledBy: 'system',
              cancelReasonCode: 'DISPATCH_TIMEOUT',
              canceledAt: now,
              sequenceNumber: nextSeq,
            },
          },
          { new: true, session },
        );
        if (!updated) return;

        if (updated.paymentMethod === 'wallet' && updated.finalFareMinor > 0) {
          await this.walletLedger.releaseHold(
            updated.userId,
            updated.finalFareMinor,
            updated.currencyCode,
            'ride',
            updated._id.toString(),
            `exp:${updated._id.toString()}`,
            session,
          );
        }

        if (updated.promoCode) {
          const red = await this.redemptionModel.findOneAndUpdate(
            { rideId: updated._id, status: 'reserved' },
            { $set: { status: 'released' } },
            { session },
          );
          if (red) {
            await this.promoModel.updateOne({ _id: red.promoCodeId }, { $inc: { currentUses: -1 } }, { session });
          }
        }

        await this.eventModel.create(
          [
            {
              rideId: updated._id,
              fromStatusCode: RideStatusCode.REQUESTED,
              toStatusCode: RideStatusCode.NO_DRIVER_AVAILABLE,
              actorType: 'system',
              actorId: 'dispatch_timeout',
              sequenceNumber: nextSeq,
            },
          ],
          { session },
        );

        await this.outbox.enqueue(session, 'ride', updated._id.toString(), 'ride.status.changed', {
          rideId: updated._id.toString(),
          userId: updated.userId.toString(),
          statusCode: RideStatusCode.NO_DRIVER_AVAILABLE,
          statusName: RideStatusName.NO_DRIVER_AVAILABLE,
          sequenceNumber: nextSeq,
        });
        expiredCount += 1;
      });
    }

    // Parcel multi-wave escalation and timeout expiration
    const parcelCutoff = new Date(Date.now() - PARCEL_DISPATCH_TIMEOUT_MS);
    const activePendingParcels = await this.parcelModel
      .find({ status: ParcelStatus.SEARCHING, driverId: null, createdAt: { $gt: parcelCutoff } })
      .limit(20)
      .exec();
    for (const pcl of activePendingParcels) {
      const offers = await this.parcelOfferModel.find({ parcelId: pcl._id }).lean().exec();
      const hasSent = offers.some((o) => o.offerStatus === 'sent');
      if (hasSent) continue;
      const maxWave = offers.reduce((acc, o) => Math.max(acc, o.waveNumber), 0);
      const createdAt = (pcl as unknown as { createdAt?: Date }).createdAt || now;
      const ageMs = Date.now() - new Date(createdAt).getTime();
      const targetWave = Math.min(WAVE_RADII_METERS.length, Math.max(maxWave + 1, Math.floor(ageMs / PARCEL_OFFER_TTL_MS) + 1));
      if (maxWave < WAVE_RADII_METERS.length && targetWave > maxWave) {
        await this.dispatchParcelWave(pcl._id.toString(), targetWave).catch(() => undefined);
      }
    }

    const staleParcels = await this.parcelModel
      .find({ status: { $in: [ParcelStatus.CREATED, ParcelStatus.SEARCHING] }, driverId: null, createdAt: { $lte: parcelCutoff } })
      .limit(20)
      .exec();
    for (const stalePcl of staleParcels) {
      await this.txService.runInTransaction(async (session) => {
        const nextSeq = stalePcl.sequenceNumber + 1;
        const updated = await this.parcelModel.findOneAndUpdate(
          { _id: stalePcl._id, status: { $in: [ParcelStatus.CREATED, ParcelStatus.SEARCHING] }, driverId: null },
          {
            $set: {
              status: ParcelStatus.CANCELLED,
              cancelledAt: now,
              failureReason: 'NO_DRIVER_AVAILABLE',
              sequenceNumber: nextSeq,
            },
          },
          { new: true, session },
        );
        if (!updated) return;

        if (updated.paymentMethod === PaymentMethod.WALLET && updated.totalFareMinor > 0 && updated.paymentStatus === PaymentStatus.AUTHORIZED) {
          await this.walletLedger.releaseHold(
            updated.userId,
            updated.totalFareMinor,
            updated.currencyCode,
            'parcel',
            updated._id.toString(),
            `exp_pcl:${updated._id.toString()}`,
            session,
          );
        }

        await this.parcelEventModel.create(
          [
            {
              parcelId: updated._id,
              fromStatus: stalePcl.status,
              toStatus: ParcelStatus.CANCELLED,
              actorType: 'system',
              actorId: 'parcel_dispatch_timeout',
              sequenceNumber: nextSeq,
              metadata: { reason: 'NO_DRIVER_AVAILABLE' },
            },
          ],
          { session },
        );

        await this.outbox.enqueue(session, 'parcel', updated._id.toString(), 'parcel.status.changed', {
          parcelId: updated._id.toString(),
          userId: updated.userId.toString(),
          status: ParcelStatus.CANCELLED,
          reason: 'NO_DRIVER_AVAILABLE',
        });
        expiredCount += 1;
      });
    }

    await this.outbox.flushPending();
    return expiredCount;
  }
}

@Module({
  imports: [WalletModule],
  providers: [DispatchService],
  exports: [DispatchService],
})
export class DispatchModule {}
