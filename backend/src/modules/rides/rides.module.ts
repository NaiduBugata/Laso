import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Injectable,
  Module,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { Model, Types } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { AuthenticatedPrincipal, CurrentUser, Roles } from '../../common/decorators/auth.decorators';
import { DomainException } from '../../common/filters/http-exception.filter';
import {
  decryptAesGcm,
  encryptAesGcm,
  generateNumericOtp,
  hmacSha256Hex,
  sha256Hex,
  verifyPayloadToken,
} from '../../common/utils/crypto.util';
import { loadEnv } from '../../config/env.config';
import {
  ACTIVE_RIDE_STATUS_CODES,
  PaymentMethod,
  PaymentStatus,
  RideStatusCode,
  RideStatusName,
  UserRole,
} from '../../contracts/enums';
import { fromGeoJsonPoint, toGeoJsonPoint } from '../../contracts/geo.types';
import { IdempotencyService, MongoTransactionService, OutboxService } from '../../database/database.module';
import { Driver, DriverDocument, Vehicle, VehicleDocument } from '../../database/schemas/fleet-geo.schemas';
import {
  FareQuote,
  FareQuoteDocument,
  PricingRule,
  PricingRuleDocument,
  PromoCode,
  PromoCodeDocument,
  PromoRedemption,
  PromoRedemptionDocument,
  RidePass,
  RidePassDocument,
} from '../../database/schemas/pricing-promo-rewards.schemas';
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
import { DispatchModule, DispatchService } from '../dispatch/dispatch.module';
import { GeoModule, GeoService } from '../geo/geo.module';
import { PricingModule, PricingService } from '../pricing/pricing.module';
import { RealtimeGateway } from '../realtime/realtime.module';
import { WalletLedgerService, WalletModule } from '../wallet/wallet.module';

export class CreateRideDto {
  @ApiProperty() @IsString() fareQuoteToken!: string;
  @ApiProperty({ example: 'laso-sedan' }) @IsString() vehicleCategorySlug!: string;
  @ApiProperty({ example: 10 }) @IsInt() rideType!: number;
  @ApiProperty({ enum: [PaymentMethod.CASH, PaymentMethod.WALLET, PaymentMethod.CARD, PaymentMethod.UPI], default: PaymentMethod.CASH })
  @IsEnum([PaymentMethod.CASH, PaymentMethod.WALLET, PaymentMethod.CARD, PaymentMethod.UPI])
  paymentMethod!: PaymentMethod;

  @ApiPropertyOptional() @IsOptional() @IsString() promoCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() riderIsSelf?: boolean = true;
  @ApiPropertyOptional() @IsOptional() @IsString() riderName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() riderPhoneE164?: string;
}

export class CancelRideDto {
  @ApiPropertyOptional({ example: 'CHANGE_PLANS' }) @IsOptional() @IsString() reasonCode?: string;
}

export class ChangeDestinationDto {
  @ApiProperty() @IsNumber() @Min(-90) @Max(90) latitude!: number;
  @ApiProperty() @IsNumber() @Min(-180) @Max(180) longitude!: number;
  @ApiProperty() @IsString() address!: string;
}

export class SubmitReviewDto {
  @ApiProperty({ minimum: 1, maximum: 5 }) @IsInt() @Min(1) @Max(5) rating!: number;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() tags?: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() comment?: string;
}

@Injectable()
export class RidesService {
  constructor(
    @InjectModel(Ride.name) private readonly rideModel: Model<RideDocument>,
    @InjectModel(FareQuote.name) private readonly quoteModel: Model<FareQuoteDocument>,
    @InjectModel(RideStateEvent.name) private readonly eventModel: Model<RideStateEventDocument>,
    @InjectModel(RideDispatchOffer.name) private readonly offerModel: Model<RideDispatchOfferDocument>,
    @InjectModel(RideReview.name) private readonly reviewModel: Model<RideReviewDocument>,
    @InjectModel(Driver.name) private readonly driverModel: Model<DriverDocument>,
    @InjectModel(Vehicle.name) private readonly vehicleModel: Model<VehicleDocument>,
    @InjectModel(PricingRule.name) private readonly pricingModel: Model<PricingRuleDocument>,
    @InjectModel(PromoCode.name) private readonly promoModel: Model<PromoCodeDocument>,
    @InjectModel(PromoRedemption.name) private readonly redemptionModel: Model<PromoRedemptionDocument>,
    @InjectModel(RidePass.name) private readonly ridePassModel: Model<RidePassDocument>,
    private readonly geo: GeoService,
    private readonly pricing: PricingService,
    private readonly walletLedger: WalletLedgerService,
    private readonly dispatch: DispatchService,
    private readonly txService: MongoTransactionService,
    private readonly outbox: OutboxService,
    private readonly idempotency: IdempotencyService,
    private readonly realtime: RealtimeGateway,
  ) {}

  async createRide(userId: string, dto: CreateRideDto, idempotencyKeyHeader?: string) {
    const env = loadEnv();
    const idemKey = idempotencyKeyHeader || `ride_${sha256Hex(dto.fareQuoteToken).slice(0, 24)}`;
    const reqHash = sha256Hex(JSON.stringify(dto));

    return this.idempotency.executeIdempotent(userId, 'create_ride', idemKey, reqHash, async () => {
      const verifiedToken = verifyPayloadToken<{
        quoteId: string;
        userId: string;
        vehicleCategorySlug: string;
        rideType: number;
        finalFareMinor: number;
        currencyCode: string;
        exp: number;
      }>(dto.fareQuoteToken);

      if (!verifiedToken || verifiedToken.userId !== userId) {
        throw new DomainException('QUOTE_INVALID', 'Invalid fare quote token.', HttpStatus.BAD_REQUEST);
      }
      if (verifiedToken.exp <= Date.now()) {
        throw new DomainException('QUOTE_EXPIRED', 'Fare quote has expired. Request a fresh quote.', HttpStatus.BAD_REQUEST);
      }
      if (
        verifiedToken.vehicleCategorySlug !== dto.vehicleCategorySlug.toLowerCase() ||
        verifiedToken.rideType !== dto.rideType
      ) {
        throw new DomainException('QUOTE_MISMATCH', 'Quote parameters do not match booking request.', HttpStatus.BAD_REQUEST);
      }

      const activeExisting = await this.rideModel
        .findOne({ userId: new Types.ObjectId(userId), statusCode: { $in: ACTIVE_RIDE_STATUS_CODES } })
        .lean()
        .exec();
      if (activeExisting) {
        throw new DomainException('ACTIVE_RIDE_EXISTS', 'You already have an active ride in progress.', HttpStatus.CONFLICT);
      }

      const uid = new Types.ObjectId(userId);
      const startOtpPlain = generateNumericOtp(4);
      const startOtpHash = hmacSha256Hex(`ride_otp:${startOtpPlain}`, env.OTP_HMAC_SECRET);
      const startOtpEnc = encryptAesGcm(startOtpPlain, env.OTP_HMAC_SECRET);

      const ride = await this.txService.runInTransaction(async (session) => {
        const quote = await this.quoteModel.findOneAndUpdate(
          { quoteId: verifiedToken.quoteId, userId: uid, consumedAt: null, expiresAt: { $gt: new Date() } },
          { $set: { consumedAt: new Date() } },
          { new: true, session },
        );
        if (!quote) {
          throw new DomainException('QUOTE_ALREADY_USED_OR_EXPIRED', 'Fare quote expired or already used.', HttpStatus.CONFLICT);
        }

        let discountMinor = Number(quote.breakdown.discountMinor || 0);
        let finalFareMinor = quote.finalFareMinor;
        let appliedPromoCode: string | null = null;

        if (dto.promoCode) {
          const baseSubtotal =
            Number(quote.breakdown.baseFareMinor || 0) +
            Number(quote.breakdown.distanceFareMinor || 0) +
            Number(quote.breakdown.timeFareMinor || 0);
          const evalPromo = await this.pricing.evaluatePromo(
            userId,
            dto.promoCode,
            baseSubtotal,
            quote.vehicleCategorySlug,
            quote.regionSlug,
          );
          if (!evalPromo.valid) {
            throw new DomainException(evalPromo.reason || 'PROMO_INVALID', 'Promo code cannot be applied.', HttpStatus.BAD_REQUEST);
          }

          const updatedPromo = await this.promoModel.findOneAndUpdate(
            { _id: new Types.ObjectId(evalPromo.promoId), $expr: { $lt: ['$currentUses', '$globalMaxUses'] } },
            { $inc: { currentUses: 1 } },
            { new: true, session },
          );
          if (!updatedPromo) {
            throw new DomainException('PROMO_GLOBAL_LIMIT_REACHED', 'Promo usage limit reached.', HttpStatus.CONFLICT);
          }
          discountMinor = evalPromo.discountMinor;
          finalFareMinor = Math.max(0, baseSubtotal - discountMinor);
          appliedPromoCode = updatedPromo.code;
        }

        const platformFeeMinor = Math.round((finalFareMinor * 1500) / 10000);
        const driverCutMinor = Math.max(0, finalFareMinor - platformFeeMinor);

        if (dto.paymentMethod === PaymentMethod.WALLET && finalFareMinor > 0) {
          await this.walletLedger.holdFunds(
            uid,
            finalFareMinor,
            quote.currencyCode,
            'ride',
            quote.quoteId,
            `hold:${userId}:${idemKey}`,
            session,
          );
        }

        const [createdRide] = await this.rideModel.create(
          [
            {
              publicId: `rid_${uuidv4().slice(0, 12)}`,
              rideNumber: `LASO-${new Date().getFullYear()}-${generateNumericOtp(6)}`,
              userId: uid,
              vehicleCategorySlug: quote.vehicleCategorySlug,
              regionSlug: quote.regionSlug,
              rideType: quote.rideType,
              statusCode: RideStatusCode.REQUESTED,
              statusName: RideStatusName.REQUESTED,
              pickup: quote.pickup,
              destination: quote.destination,
              encodedPolyline: quote.encodedPolyline || '',
              routeProvider: quote.routeProvider || 'unknown',
              isRoadRoute: Boolean(quote.isRoadRoute),
              estimatedDistanceMeters: quote.distanceMeters,
              estimatedDurationSeconds: quote.durationSeconds,
              currencyCode: quote.currencyCode,
              quotedFareMinor: quote.finalFareMinor,
              discountMinor,
              finalFareMinor,
              platformFeeMinor,
              driverCutMinor,
              fareBreakdown: {
                ...quote.breakdown,
                discountMinor,
                platformFeeMinor,
                driverCutMinor,
                totalFareMinor: finalFareMinor,
              },
              pricingRuleVersion: quote.pricingRuleVersion,
              promoCode: appliedPromoCode,
              paymentMethod: dto.paymentMethod,
              paymentStatus: dto.paymentMethod === PaymentMethod.WALLET ? PaymentStatus.AUTHORIZED : PaymentStatus.PENDING,
              startOtpHash,
              startOtpEnc,
              sequenceNumber: 1,
              riderContact: {
                isSelf: dto.riderIsSelf ?? true,
                name: dto.riderName,
                phoneE164: dto.riderPhoneE164,
              },
              idempotencyKey: idemKey,
              requestedAt: new Date(),
            },
          ],
          { session },
        );

        await this.quoteModel.updateOne({ _id: quote._id }, { $set: { consumedByRideId: createdRide._id } }, { session });

        if (appliedPromoCode) {
          const promoDoc = await this.promoModel.findOne({ code: appliedPromoCode }).session(session).exec();
          if (promoDoc) {
            await this.redemptionModel.create(
              [
                {
                  promoCodeId: promoDoc._id,
                  code: appliedPromoCode,
                  userId: uid,
                  rideId: createdRide._id,
                  discountAppliedMinor: discountMinor,
                  status: 'reserved',
                },
              ],
              { session },
            );
          }
        }

        await this.eventModel.create(
          [
            {
              rideId: createdRide._id,
              fromStatusCode: RideStatusCode.DEFAULT,
              toStatusCode: RideStatusCode.REQUESTED,
              actorType: 'user',
              actorId: userId,
              location: quote.pickup.location,
              sequenceNumber: 1,
            },
          ],
          { session },
        );

        await this.outbox.enqueue(session, 'ride', createdRide._id.toString(), 'ride.status.changed', {
          rideId: createdRide._id.toString(),
          userId,
          statusCode: RideStatusCode.REQUESTED,
          statusName: RideStatusName.REQUESTED,
          sequenceNumber: 1,
        });

        return createdRide;
      });

      // Kick off real dispatch wave 1 synchronously (plus outbox flush)
      await this.outbox.flushPending();
      const waveRes = await this.dispatch.dispatchWave(ride._id.toString(), 1);
      return this.formatRideForConsumer(ride, { dispatchWaveOffersSent: waveRes.offersSent });
    });
  }

  async getActiveRide(userId: string) {
    const ride = await this.rideModel
      .findOne({ userId: new Types.ObjectId(userId), statusCode: { $in: ACTIVE_RIDE_STATUS_CODES } })
      .sort({ requestedAt: -1 })
      .exec();
    if (!ride) return null;
    return this.formatRideForConsumer(ride);
  }

  async listHistory(userId: string, limit = 20, cursor?: string) {
    const filter: Record<string, unknown> = { userId: new Types.ObjectId(userId) };
    if (cursor && Types.ObjectId.isValid(cursor)) {
      filter._id = { $lt: new Types.ObjectId(cursor) };
    }
    const items = await this.rideModel
      .find(filter)
      .sort({ requestedAt: -1 })
      .limit(Math.min(limit, 50))
      .exec();
    const formatted = await Promise.all(items.map((r) => this.formatRideForConsumer(r)));
    return {
      items: formatted,
      nextCursor: items.length > 0 ? items[items.length - 1]._id.toString() : null,
    };
  }

  async getRideById(userId: string, rideId: string) {
    if (!Types.ObjectId.isValid(rideId)) {
      throw new DomainException('INVALID_RIDE_ID', 'Invalid ride identifier.', HttpStatus.BAD_REQUEST);
    }
    const ride = await this.rideModel.findById(rideId).exec();
    if (!ride || ride.userId.toString() !== userId) {
      throw new DomainException('RIDE_NOT_FOUND', 'Ride not found.', HttpStatus.NOT_FOUND);
    }
    const events = await this.eventModel.find({ rideId: ride._id }).sort({ sequenceNumber: 1 }).lean().exec();
    return this.formatRideForConsumer(ride, { timeline: events });
  }

  async cancelRide(userId: string, rideId: string, reasonCode = 'CHANGE_PLANS', idempotencyKey?: string) {
    return this.idempotency.executeIdempotent(userId, `cancel_ride:${rideId}`, idempotencyKey, reasonCode, async () => {
      if (!Types.ObjectId.isValid(rideId)) {
        throw new DomainException('INVALID_RIDE_ID', 'Invalid ride identifier.', HttpStatus.BAD_REQUEST);
      }

      const updated = await this.txService.runInTransaction(async (session) => {
        const ride = await this.rideModel.findById(rideId).session(session).exec();
        if (!ride || ride.userId.toString() !== userId) {
          throw new DomainException('RIDE_NOT_FOUND', 'Ride not found.', HttpStatus.NOT_FOUND);
        }
        if (ride.statusCode === RideStatusCode.ONGOING || ride.statusCode === RideStatusCode.COMPLETED) {
          throw new DomainException('CANCEL_NOT_ALLOWED', 'Cannot cancel a ride that is already ongoing or completed.', HttpStatus.CONFLICT);
        }
        if (ride.statusCode === RideStatusCode.CANCELED_BY_USER) {
          return ride;
        }

        let cancellationFeeMinor = 0;
        const rule = await this.pricingModel
          .findOne({ regionSlug: ride.regionSlug, vehicleCategorySlug: ride.vehicleCategorySlug, rideType: ride.rideType, isActive: true })
          .session(session)
          .lean()
          .exec();
        if (ride.acceptedAt && rule) {
          const elapsedSec = (Date.now() - ride.acceptedAt.getTime()) / 1000;
          if (elapsedSec > rule.freeCancelSeconds) {
            cancellationFeeMinor = rule.cancellationFeeMinor;
          }
        }

        const nextSeq = ride.sequenceNumber + 1;
        const saved = await this.rideModel.findOneAndUpdate(
          { _id: ride._id, statusCode: { $in: [RideStatusCode.REQUESTED, RideStatusCode.ACCEPTED, RideStatusCode.DRIVER_ARRIVED] } },
          {
            $set: {
              statusCode: RideStatusCode.CANCELED_BY_USER,
              statusName: RideStatusName.CANCELED_BY_USER,
              canceledBy: 'user',
              cancelReasonCode: reasonCode,
              cancellationFeeMinor,
              canceledAt: new Date(),
              sequenceNumber: nextSeq,
            },
          },
          { new: true, session },
        );
        if (!saved) {
          throw new DomainException('RIDE_STATE_CONFLICT', 'Ride status changed concurrently.', HttpStatus.CONFLICT);
        }

        await this.offerModel.updateMany(
          { rideId: saved._id, offerStatus: 'sent' },
          { $set: { offerStatus: 'superseded', respondedAt: new Date() } },
          { session },
        );

        if (saved.driverId) {
          await this.driverModel.updateOne(
            { _id: saved.driverId, activeRideId: saved._id },
            { $set: { activeRideId: null, onlineStatus: 'online' } },
            { session },
          );
        }

        if (saved.paymentMethod === PaymentMethod.WALLET && saved.finalFareMinor > 0) {
          await this.walletLedger.releaseHold(
            saved.userId,
            saved.finalFareMinor,
            saved.currencyCode,
            'ride',
            saved._id.toString(),
            `cancel_rel:${saved._id.toString()}`,
            session,
          );
          if (cancellationFeeMinor > 0) {
            await this.walletLedger.debitWallet(
              'user',
              saved.userId,
              cancellationFeeMinor,
              saved.currencyCode,
              'cancel_fee',
              'ride',
              saved._id.toString(),
              `cancel_fee:${saved._id.toString()}`,
              'Late ride cancellation fee',
              { ownerType: 'platform', ownerId: 'laso', accountKind: 'revenue_commission' },
              session,
            ).catch(() => undefined);
          }
        }

        if (saved.promoCode) {
          const red = await this.redemptionModel.findOneAndUpdate(
            { rideId: saved._id, status: 'reserved' },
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
              rideId: saved._id,
              fromStatusCode: ride.statusCode,
              toStatusCode: RideStatusCode.CANCELED_BY_USER,
              actorType: 'user',
              actorId: userId,
              sequenceNumber: nextSeq,
              metadata: { reasonCode, cancellationFeeMinor },
            },
          ],
          { session },
        );

        await this.outbox.enqueue(session, 'ride', saved._id.toString(), 'ride.status.changed', {
          rideId: saved._id.toString(),
          userId,
          driverId: saved.driverId?.toString() || null,
          statusCode: RideStatusCode.CANCELED_BY_USER,
          statusName: RideStatusName.CANCELED_BY_USER,
          canceledBy: 'user',
          cancellationFeeMinor,
          sequenceNumber: nextSeq,
        });

        return saved;
      });

      await this.outbox.flushPending();
      return this.formatRideForConsumer(updated);
    });
  }

  async estimateDestinationChange(userId: string, rideId: string, dto: ChangeDestinationDto) {
    const ride = await this.rideModel.findById(rideId).exec();
    if (!ride || ride.userId.toString() !== userId) {
      throw new DomainException('RIDE_NOT_FOUND', 'Ride not found.', HttpStatus.NOT_FOUND);
    }
    const pickupCoords = fromGeoJsonPoint(ride.pickup.location);
    const route = await this.geo.estimateRoute({
      pickupLatitude: pickupCoords.latitude,
      pickupLongitude: pickupCoords.longitude,
      destinationLatitude: dto.latitude,
      destinationLongitude: dto.longitude,
      vehicleCategorySlug: ride.vehicleCategorySlug,
    }, userId);
    const rule = await this.pricingModel
      .findOne({ regionSlug: ride.regionSlug, vehicleCategorySlug: ride.vehicleCategorySlug, rideType: ride.rideType, isActive: true })
      .lean()
      .exec();
    const distanceKm = route.distanceMeters / 1000;
    const baseFareMinor = rule?.baseFareMinor ?? ride.fareBreakdown.baseFareMinor;
    const distanceFareMinor = Math.round(distanceKm * (rule?.perKmMinor ?? 1500));
    const timeFareMinor = Math.round((route.durationSeconds / 60) * (rule?.perMinMinor ?? 150));
    const newTotal = Math.max(rule?.minimumFareMinor ?? 0, baseFareMinor + distanceFareMinor + timeFareMinor - ride.discountMinor);

    return {
      rideId: ride._id.toString(),
      previousFareMinor: ride.finalFareMinor,
      estimatedFareMinor: newTotal,
      fareDifferenceMinor: newTotal - ride.finalFareMinor,
      distanceMeters: route.distanceMeters,
      durationSeconds: route.durationSeconds,
      encodedPolyline: route.encodedPolyline,
      routeProvider: route.provider,
      isRoadRoute: route.isRoadRoute,
      isApproximate: route.isApproximate,
      currencyCode: ride.currencyCode,
    };
  }

  async commitDestinationChange(userId: string, rideId: string, dto: ChangeDestinationDto) {
    const estimate = await this.estimateDestinationChange(userId, rideId, dto);
    const updated = await this.txService.runInTransaction(async (session) => {
      const ride = await this.rideModel.findById(rideId).session(session).exec();
      if (!ride || ride.userId.toString() !== userId) {
        throw new DomainException('RIDE_NOT_FOUND', 'Ride not found.', HttpStatus.NOT_FOUND);
      }
      if (![RideStatusCode.ACCEPTED, RideStatusCode.DRIVER_ARRIVED, RideStatusCode.ONGOING].includes(ride.statusCode)) {
        throw new DomainException('DESTINATION_CHANGE_NOT_ALLOWED', 'Destination can only change on accepted or active rides.', HttpStatus.CONFLICT);
      }
      const nextSeq = ride.sequenceNumber + 1;
      const platformFeeMinor = Math.round((estimate.estimatedFareMinor * 1500) / 10000);
      const driverCutMinor = Math.max(0, estimate.estimatedFareMinor - platformFeeMinor);

      const saved = await this.rideModel.findOneAndUpdate(
        { _id: ride._id },
        {
          $set: {
            'destination.address': dto.address,
            'destination.location': toGeoJsonPoint({ latitude: dto.latitude, longitude: dto.longitude }),
            encodedPolyline: estimate.encodedPolyline || ride.encodedPolyline || '',
            routeProvider: estimate.routeProvider || ride.routeProvider || 'unknown',
            isRoadRoute: Boolean(estimate.isRoadRoute),
            estimatedDistanceMeters: estimate.distanceMeters,
            estimatedDurationSeconds: estimate.durationSeconds,
            finalFareMinor: estimate.estimatedFareMinor,
            platformFeeMinor,
            driverCutMinor,
            'fareBreakdown.totalFareMinor': estimate.estimatedFareMinor,
            'fareBreakdown.platformFeeMinor': platformFeeMinor,
            'fareBreakdown.driverCutMinor': driverCutMinor,
            sequenceNumber: nextSeq,
          },
        },
        { new: true, session },
      );
      if (!saved) throw new DomainException('RIDE_NOT_FOUND', 'Ride update failed.', HttpStatus.NOT_FOUND);

      await this.eventModel.create(
        [
          {
            rideId: saved._id,
            fromStatusCode: saved.statusCode,
            toStatusCode: saved.statusCode,
            actorType: 'user',
            actorId: userId,
            sequenceNumber: nextSeq,
            metadata: { action: 'DESTINATION_CHANGED', newAddress: dto.address, newFareMinor: estimate.estimatedFareMinor },
          },
        ],
        { session },
      );

      await this.outbox.enqueue(session, 'ride', saved._id.toString(), 'ride.status.changed', {
        rideId: saved._id.toString(),
        userId,
        driverId: saved.driverId?.toString() || null,
        statusCode: saved.statusCode,
        statusName: saved.statusName,
        destination: { address: dto.address, latitude: dto.latitude, longitude: dto.longitude },
        encodedPolyline: saved.encodedPolyline,
        estimatedDistanceMeters: saved.estimatedDistanceMeters,
        estimatedDurationSeconds: saved.estimatedDurationSeconds,
        routeProvider: saved.routeProvider,
        finalFareMinor: estimate.estimatedFareMinor,
        sequenceNumber: nextSeq,
      });

      return saved;
    });

    await this.outbox.flushPending();
    return this.formatRideForConsumer(updated);
  }

  async submitReview(userId: string, rideId: string, dto: SubmitReviewDto) {
    const ride = await this.rideModel.findById(rideId).exec();
    if (!ride || ride.userId.toString() !== userId) {
      throw new DomainException('RIDE_NOT_FOUND', 'Ride not found.', HttpStatus.NOT_FOUND);
    }
    if (ride.statusCode !== RideStatusCode.COMPLETED || !ride.driverId) {
      throw new DomainException('REVIEW_NOT_ALLOWED', 'Only completed rides with an assigned driver can be reviewed.', HttpStatus.BAD_REQUEST);
    }

    return this.txService.runInTransaction(async (session) => {
      const [review] = await this.reviewModel.create(
        [
          {
            rideId: ride._id,
            reviewerRole: 'user',
            reviewerId: new Types.ObjectId(userId),
            revieweeId: ride.driverId!,
            rating: dto.rating,
            tags: dto.tags || [],
            comment: dto.comment || '',
          },
        ],
        { session },
      );

      const drv = await this.driverModel.findById(ride.driverId).session(session).exec();
      if (drv) {
        const total = drv.ratingAvg * drv.ratingCount + dto.rating;
        const count = drv.ratingCount + 1;
        await this.driverModel.updateOne(
          { _id: drv._id },
          { $set: { ratingCount: count, ratingAvg: Number((total / count).toFixed(2)) } },
          { session },
        );
      }
      return review;
    });
  }

  async formatRideForConsumer(ride: RideDocument, extra: Record<string, unknown> = {}) {
    const env = loadEnv();
    const startOtp = decryptAesGcm(ride.startOtpEnc, env.OTP_HMAC_SECRET);

    let driverInfo: Record<string, unknown> | null = null;
    if (ride.driverId) {
      const [drv, veh] = await Promise.all([
        this.driverModel.findById(ride.driverId).lean().exec(),
        ride.vehicleId ? this.vehicleModel.findById(ride.vehicleId).lean().exec() : null,
      ]);
      if (drv) {
        driverInfo = {
          id: drv._id.toString(),
          publicId: drv.publicId,
          name: drv.fullName,
          avatarUrl: drv.avatarUrl,
          rating: drv.ratingAvg,
          totalTrips: drv.totalTrips,
          languages: drv.languages,
          location: drv.currentLocation ? fromGeoJsonPoint(drv.currentLocation) : null,
          vehicle: veh
            ? {
                makeModel: veh.makeModel,
                plateNumber: veh.plateNumber,
                color: veh.color,
                categorySlug: veh.categorySlug,
              }
            : null,
        };
      }
    }

    return {
      id: ride._id.toString(),
      _id: ride._id.toString(),
      publicId: ride.publicId,
      rideNumber: ride.rideNumber,
      statusCode: ride.statusCode,
      statusName: ride.statusName,
      rideType: ride.rideType,
      vehicleCategorySlug: ride.vehicleCategorySlug,
      regionSlug: ride.regionSlug,
      pickup: {
        address: ride.pickup.address,
        ...fromGeoJsonPoint(ride.pickup.location),
      },
      destination: {
        address: ride.destination.address,
        ...fromGeoJsonPoint(ride.destination.location),
      },
      estimatedDistanceMeters: ride.estimatedDistanceMeters,
      estimatedDurationSeconds: ride.estimatedDurationSeconds,
      encodedPolyline: ride.encodedPolyline || '',
      routeProvider: ride.routeProvider || 'unknown',
      isRoadRoute: Boolean(ride.isRoadRoute),
      actualDistanceMeters: ride.actualDistanceMeters,
      actualDurationSeconds: ride.actualDurationSeconds,
      currencyCode: ride.currencyCode,
      quotedFareMinor: ride.quotedFareMinor,
      discountMinor: ride.discountMinor,
      finalFareMinor: ride.finalFareMinor,
      cancellationFeeMinor: ride.cancellationFeeMinor,
      fareBreakdown: ride.fareBreakdown,
      paymentMethod: ride.paymentMethod,
      paymentStatus: ride.paymentStatus,
      startOtp, // Authorized consumer only!
      driver: driverInfo,
      sequenceNumber: ride.sequenceNumber,
      requestedAt: ride.requestedAt,
      acceptedAt: ride.acceptedAt,
      arrivedAt: ride.arrivedAt,
      startedAt: ride.startedAt,
      completedAt: ride.completedAt,
      canceledAt: ride.canceledAt,
      ...extra,
    };
  }
}

@ApiTags('Consumer Rides')
@ApiBearerAuth()
@Roles(UserRole.CONSUMER)
@Controller('api/v1/rides')
export class RidesController {
  constructor(private readonly rides: RidesService) {}

  @Post()
  @ApiOperation({ summary: 'Book a ride from signed fare quote token (atomic DB + wallet hold + wave dispatch)' })
  create(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body() dto: CreateRideDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.rides.createRide(user.userId, dto, idempotencyKey);
  }

  @Get('active')
  @ApiOperation({ summary: 'Recover active ride & start OTP for authenticated consumer' })
  getActive(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.rides.getActiveRide(user.userId);
  }

  @Get()
  @ApiOperation({ summary: 'Cursor-paginated consumer ride history' })
  history(@CurrentUser() user: AuthenticatedPrincipal, @Query('limit') limit?: string, @Query('cursor') cursor?: string) {
    return this.rides.listHistory(user.userId, Number(limit) || 20, cursor);
  }

  @Get(':rideId')
  @ApiOperation({ summary: 'Get persisted ride details and state timeline' })
  getOne(@CurrentUser() user: AuthenticatedPrincipal, @Param('rideId') rideId: string) {
    return this.rides.getRideById(user.userId, rideId);
  }

  @Post(':rideId/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel ride before trip start with grace-period fee evaluation' })
  cancel(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('rideId') rideId: string,
    @Body() dto: CancelRideDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.rides.cancelRide(user.userId, rideId, dto.reasonCode || 'CHANGE_PLANS', idempotencyKey);
  }

  @Post(':rideId/destination-change/estimate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Estimate updated distance and fare for mid-ride destination change' })
  estimateDest(@CurrentUser() user: AuthenticatedPrincipal, @Param('rideId') rideId: string, @Body() dto: ChangeDestinationDto) {
    return this.rides.estimateDestinationChange(user.userId, rideId, dto);
  }

  @Post(':rideId/destination-change')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Commit mid-ride destination change and notify driver via Socket.IO' })
  commitDest(@CurrentUser() user: AuthenticatedPrincipal, @Param('rideId') rideId: string, @Body() dto: ChangeDestinationDto) {
    return this.rides.commitDestinationChange(user.userId, rideId, dto);
  }

  @Post(':rideId/review')
  @ApiOperation({ summary: 'Submit 1-5 star driver review on completed ride' })
  review(@CurrentUser() user: AuthenticatedPrincipal, @Param('rideId') rideId: string, @Body() dto: SubmitReviewDto) {
    return this.rides.submitReview(user.userId, rideId, dto);
  }
}

@Module({
  imports: [GeoModule, PricingModule, WalletModule, DispatchModule],
  controllers: [RidesController],
  providers: [RidesService],
  exports: [RidesService],
})
export class RidesModule {}
