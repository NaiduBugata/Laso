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
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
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
  timingSafeEqualHex,
} from '../../common/utils/crypto.util';
import { normalizeAndValidatePhone } from '../../common/utils/phone.util';
import { loadEnv } from '../../config/env.config';
import {
  DriverOnlineStatus,
  KycStatus,
  ParcelDistanceScope,
  ParcelSize,
  ParcelStatus,
  ParcelVehicleType,
  PaymentMethod,
  PaymentStatus,
  UserRole,
} from '../../contracts/enums';
import { fromGeoJsonPoint, toGeoJsonPoint } from '../../contracts/geo.types';
import { IdempotencyService, MongoTransactionService, OutboxService } from '../../database/database.module';
import {
  Driver,
  DriverDocument,
  Vehicle,
  VehicleDocument,
  VehicleCategory,
  VehicleCategoryDocument,
} from '../../database/schemas/fleet-geo.schemas';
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
import { StorageProviderService } from '../../integrations/storage/storage.service';
import { DispatchModule, DispatchService } from '../dispatch/dispatch.module';
import { GeoModule, GeoService } from '../geo/geo.module';
import { RealtimeGateway } from '../realtime/realtime.module';
import { WalletLedgerService, WalletModule } from '../wallet/wallet.module';

const PARCEL_SIZE_RANK: Record<ParcelSize, number> = {
  [ParcelSize.SMALL]: 0,
  [ParcelSize.MEDIUM]: 1,
  [ParcelSize.LARGE]: 2,
  [ParcelSize.EXTRA_LARGE]: 3,
};

const PARCEL_RATES_MINOR: Record<ParcelVehicleType, { fixedMinor: number; perKmMinor: number }> = {
  [ParcelVehicleType.BIKE]: { fixedMinor: 0, perKmMinor: 1300 },
  [ParcelVehicleType.AUTO]: { fixedMinor: 1000, perKmMinor: 1500 },
  [ParcelVehicleType.MINI_CAR]: { fixedMinor: 2000, perKmMinor: 1700 },
  [ParcelVehicleType.SEDAN]: { fixedMinor: 3000, perKmMinor: 1900 },
  [ParcelVehicleType.SUV]: { fixedMinor: 4500, perKmMinor: 2200 },
  [ParcelVehicleType.CARGO_VAN]: { fixedMinor: 7000, perKmMinor: 2600 },
  [ParcelVehicleType.MINI_TRUCK]: { fixedMinor: 10000, perKmMinor: 3200 },
  [ParcelVehicleType.TRUCK]: { fixedMinor: 15000, perKmMinor: 4000 },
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

export class ParcelEntryDto {
  @ApiProperty({ example: 'Electronics Box' }) @IsString() label!: string;
  @ApiProperty({ example: 1 }) @IsInt() @Min(1) @Max(500) quantity!: number;
  @ApiProperty({ example: 2.5 }) @IsNumber() @Min(0.01) @Max(5000) weightKg!: number;
  @ApiProperty({ enum: Object.values(ParcelSize) }) @IsEnum(ParcelSize) size!: ParcelSize;
  @ApiProperty({ example: 30 }) @IsNumber() @Min(1) @Max(1000) lengthCm!: number;
  @ApiProperty({ example: 20 }) @IsNumber() @Min(1) @Max(1000) widthCm!: number;
  @ApiProperty({ example: 15 }) @IsNumber() @Min(1) @Max(1000) heightCm!: number;
}

export class ParcelQuoteDto {
  @ApiProperty() @IsNumber() @Min(-90) @Max(90) pickupLatitude!: number;
  @ApiProperty() @IsNumber() @Min(-180) @Max(180) pickupLongitude!: number;
  @ApiProperty() @IsString() pickupAddress!: string;

  @ApiProperty() @IsNumber() @Min(-90) @Max(90) destinationLatitude!: number;
  @ApiProperty() @IsNumber() @Min(-180) @Max(180) destinationLongitude!: number;
  @ApiProperty() @IsString() destinationAddress!: string;

  @ApiProperty({ type: [ParcelEntryDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ParcelEntryDto)
  shipmentEntries!: ParcelEntryDto[];

  @ApiPropertyOptional({ enum: Object.values(ParcelVehicleType) })
  @IsOptional()
  @IsEnum(ParcelVehicleType)
  requestedVehicleType?: ParcelVehicleType;

  @ApiPropertyOptional() @IsOptional() @IsBoolean() isInternational?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() destinationCountryCode?: string;
}

export class CreateParcelDto extends ParcelQuoteDto {
  @ApiProperty() @IsString() senderName!: string;
  @ApiProperty() @IsString() senderPhone!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() senderCountryCode?: string;

  @ApiProperty() @IsString() recipientName!: string;
  @ApiProperty() @IsString() recipientPhone!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() recipientCountryCode?: string;

  @ApiProperty({ enum: Object.values(ParcelVehicleType) })
  @IsEnum(ParcelVehicleType)
  vehicleType!: ParcelVehicleType;

  @ApiProperty({ enum: [PaymentMethod.CASH, PaymentMethod.WALLET], default: PaymentMethod.CASH })
  @IsEnum([PaymentMethod.CASH, PaymentMethod.WALLET])
  paymentMethod!: PaymentMethod;

  @ApiPropertyOptional() @IsOptional() @IsBoolean() isFragile?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() specialHandling?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) declaredValueMinor?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() commodityCategory?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() customsInformation?: string;
}

export class CreateParcelClaimDto {
  @ApiProperty({ enum: ['damage', 'loss', 'delay', 'overcharge'] })
  @IsString()
  claimType!: 'damage' | 'loss' | 'delay' | 'overcharge';

  @ApiProperty() @IsString() description!: string;
  @ApiPropertyOptional() @IsOptional() @IsArray() evidencePhotoKeys?: string[];
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) claimedAmountMinor?: number;
}

export class DriverUpdateParcelStatusDto {
  @ApiProperty({
    enum: [
      ParcelStatus.PICKED_UP,
      ParcelStatus.IN_TRANSIT,
      ParcelStatus.DELIVERED,
      ParcelStatus.FAILED,
      ParcelStatus.RETURN_REQUESTED,
      ParcelStatus.RETURNED,
    ],
  })
  @IsEnum([
    ParcelStatus.PICKED_UP,
    ParcelStatus.IN_TRANSIT,
    ParcelStatus.DELIVERED,
    ParcelStatus.FAILED,
    ParcelStatus.RETURN_REQUESTED,
    ParcelStatus.RETURNED,
  ])
  status!: ParcelStatus;

  @ApiPropertyOptional() @IsOptional() @IsString() otp?: string;
  @ApiPropertyOptional() @IsOptional() @IsArray() photoKeys?: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() reason?: string;
}

export class DriverParcelDamageReportDto {
  @ApiProperty({ enum: ['damage', 'loss', 'delay'] }) @IsString() claimType!: 'damage' | 'loss' | 'delay';
  @ApiProperty() @IsString() description!: string;
  @ApiPropertyOptional() @IsOptional() @IsArray() evidencePhotoKeys?: string[];
}

@Injectable()
export class ParcelsService {
  constructor(
    @InjectModel(ParcelOrder.name) private readonly parcelModel: Model<ParcelOrderDocument>,
    @InjectModel(ParcelDispatchOffer.name) private readonly parcelOfferModel: Model<ParcelDispatchOfferDocument>,
    @InjectModel(ParcelStateEvent.name) private readonly parcelEventModel: Model<ParcelStateEventDocument>,
    @InjectModel(ParcelClaim.name) private readonly claimModel: Model<ParcelClaimDocument>,
    @InjectModel(VehicleCategory.name) private readonly vehicleCatModel: Model<VehicleCategoryDocument>,
    @InjectModel(Vehicle.name) private readonly vehicleModel: Model<VehicleDocument>,
    @InjectModel(Driver.name) private readonly driverModel: Model<DriverDocument>,
    private readonly geo: GeoService,
    private readonly walletLedger: WalletLedgerService,
    private readonly txService: MongoTransactionService,
    private readonly outbox: OutboxService,
    private readonly idempotency: IdempotencyService,
    private readonly realtime: RealtimeGateway,
    private readonly storage: StorageProviderService,
    private readonly dispatch: DispatchService,
  ) {}

  private computeShipmentTotals(entries: ParcelEntryDto[]) {
    let quantity = 0;
    let totalWeightKg = 0;
    let totalVolumeCm3 = 0;
    let maxLengthCm = 0;
    let maxWidthCm = 0;
    let maxHeightCm = 0;
    let maxSizeRank = 0;

    for (const entry of entries) {
      quantity += entry.quantity;
      totalWeightKg += entry.weightKg * entry.quantity;
      totalVolumeCm3 += entry.lengthCm * entry.widthCm * entry.heightCm * entry.quantity;
      maxLengthCm = Math.max(maxLengthCm, entry.lengthCm);
      maxWidthCm = Math.max(maxWidthCm, entry.widthCm);
      maxHeightCm = Math.max(maxHeightCm, entry.heightCm);
      maxSizeRank = Math.max(maxSizeRank, PARCEL_SIZE_RANK[entry.size]);
    }

    const volumetricWeightKg = Number((totalVolumeCm3 / 5000).toFixed(2));
    const chargeableWeightKg = Number(Math.max(totalWeightKg, volumetricWeightKg).toFixed(2));
    return {
      quantity,
      totalWeightKg: Number(totalWeightKg.toFixed(2)),
      totalVolumeCm3,
      volumetricWeightKg,
      chargeableWeightKg,
      maxItemDimensionsCm: { lengthCm: maxLengthCm, widthCm: maxWidthCm, heightCm: maxHeightCm },
      maxSizeRank,
    };
  }

  private fitsDimensions(
    item: { lengthCm: number; widthCm: number; heightCm: number },
    cap: { length: number; width: number; height: number },
  ): boolean {
    // Allow orthogonal rotation when fitting single item
    const a = [item.lengthCm, item.widthCm, item.heightCm].sort((x, y) => x - y);
    const b = [cap.length, cap.width, cap.height].sort((x, y) => x - y);
    return a[0] <= b[0] && a[1] <= b[1] && a[2] <= b[2];
  }

  async quoteParcel(dto: ParcelQuoteDto) {
    const pickupRegion = await this.geo.resolveRegionForPoint(dto.pickupLatitude, dto.pickupLongitude);
    if (!pickupRegion || !pickupRegion.parcelEnabled) {
      throw new DomainException('PARCEL_REGION_UNSERVICEABLE', 'Parcel pickup is outside serviceable zones.', HttpStatus.UNPROCESSABLE_ENTITY);
    }

    const destRegion = await this.geo.resolveRegionForPoint(dto.destinationLatitude, dto.destinationLongitude);
    const isCrossBorder =
      Boolean(dto.isInternational) ||
      (dto.destinationCountryCode && dto.destinationCountryCode.toUpperCase() !== pickupRegion.countryCode) ||
      (destRegion && destRegion.countryCode !== pickupRegion.countryCode);

    if (isCrossBorder) {
      const destCountry = (dto.destinationCountryCode || destRegion?.countryCode || '').toUpperCase();
      if (!pickupRegion.crossBorderAllowed || (destCountry && !pickupRegion.allowedInternationalCountries.includes(destCountry))) {
        throw new DomainException(
          'INTERNATIONAL_CORRIDOR_UNAPPROVED',
          'Cross-border parcel transport is not enabled for this origin/destination corridor.',
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
    }

    const totals = this.computeShipmentTotals(dto.shipmentEntries);
    const vehicleCategorySlug = dto.requestedVehicleType ? PARCEL_VEHICLE_SLUG_MAP[dto.requestedVehicleType] : 'laso-sedan';
    const route = await this.geo.estimateRoute({
      pickupLatitude: dto.pickupLatitude,
      pickupLongitude: dto.pickupLongitude,
      destinationLatitude: dto.destinationLatitude,
      destinationLongitude: dto.destinationLongitude,
      vehicleCategorySlug,
    });
    const distanceKm = Number((route.distanceMeters / 1000).toFixed(2));
    const deliveryScope: ParcelDistanceScope = isCrossBorder
      ? ParcelDistanceScope.INTERNATIONAL
      : distanceKm <= 40
        ? ParcelDistanceScope.LOCAL
        : distanceKm <= 300
          ? ParcelDistanceScope.INTERCITY
          : ParcelDistanceScope.LONG_DISTANCE_DOMESTIC;

    const cats = await this.vehicleCatModel.find({ isActive: true }).sort({ sortOrder: 1 }).lean().exec();
    const catBySlug = new Map(cats.map((c) => [c.slug, c]));

    const orderedTypes: ParcelVehicleType[] = [
      ParcelVehicleType.BIKE,
      ParcelVehicleType.AUTO,
      ParcelVehicleType.MINI_CAR,
      ParcelVehicleType.SEDAN,
      ParcelVehicleType.SUV,
      ParcelVehicleType.CARGO_VAN,
      ParcelVehicleType.MINI_TRUCK,
      ParcelVehicleType.TRUCK,
    ];

    const eligibleOptions = [];
    for (const vType of orderedTypes) {
      const slug = PARCEL_VEHICLE_SLUG_MAP[vType];
      const cap = catBySlug.get(slug);
      if (!cap) continue;

      const fits =
        totals.totalWeightKg <= cap.maxWeightKg &&
        totals.quantity <= cap.maxQuantity &&
        totals.totalVolumeCm3 <= cap.maxCargoVolumeCm3 &&
        totals.maxSizeRank <= PARCEL_SIZE_RANK[cap.maxParcelSize] &&
        this.fitsDimensions(totals.maxItemDimensionsCm, cap.maxDimensionsCm) &&
        (deliveryScope !== ParcelDistanceScope.INTERNATIONAL || cap.internationalEligible);

      if (!fits) continue;

      const rates = PARCEL_RATES_MINOR[vType];
      const baseChargeMinor = 4500;
      const vehicleChargeMinor = rates.fixedMinor;
      const distanceChargeMinor = Math.round(distanceKm * rates.perKmMinor);
      const weightChargeMinor = Math.round(totals.totalWeightKg * 500);
      const additionalItemChargeMinor = Math.max(0, totals.quantity - 1) * 1000;
      const volumeChargeMinor = Math.round((totals.totalVolumeCm3 / 1000) * 50);
      const distanceScopeSurchargeMinor =
        deliveryScope === ParcelDistanceScope.LONG_DISTANCE_DOMESTIC
          ? Math.round(distanceKm * 200)
          : deliveryScope === ParcelDistanceScope.INTERCITY
            ? Math.round(distanceKm * 100)
            : 0;
      const internationalSurchargeMinor =
        deliveryScope === ParcelDistanceScope.INTERNATIONAL ? Math.round(10000 + distanceKm * 1200) : 0;

      const totalMinor =
        baseChargeMinor +
        vehicleChargeMinor +
        distanceChargeMinor +
        weightChargeMinor +
        additionalItemChargeMinor +
        volumeChargeMinor +
        distanceScopeSurchargeMinor +
        internationalSurchargeMinor;

      eligibleOptions.push({
        vehicleType: vType,
        vehicleCategorySlug: slug,
        displayName: cap.displayName,
        maxWeightKg: cap.maxWeightKg,
        maxQuantity: cap.maxQuantity,
        maxDimensionsCm: cap.maxDimensionsCm,
        currencyCode: pickupRegion.currencyCode,
        fareBreakdown: {
          distanceKm,
          baseChargeMinor,
          vehicleChargeMinor,
          distanceChargeMinor,
          weightChargeMinor,
          additionalItemChargeMinor,
          volumeChargeMinor,
          distanceScopeSurchargeMinor,
          internationalSurchargeMinor,
          totalMinor,
        },
      });
    }

    if (eligibleOptions.length === 0) {
      throw new DomainException(
        'NO_SUITABLE_PARCEL_VEHICLE',
        'No vehicle meets the weight, quantity, dimension or international corridor limits for this shipment.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    if (dto.requestedVehicleType) {
      const found = eligibleOptions.find((o) => o.vehicleType === dto.requestedVehicleType);
      if (!found) {
        throw new DomainException(
          'PARCEL_VEHICLE_CAPACITY_EXCEEDED',
          `Selected vehicle "${dto.requestedVehicleType}" cannot accommodate the shipment weight, dimensions, quantity or corridor.`,
          HttpStatus.BAD_REQUEST,
        );
      }
    }

    return {
      regionSlug: pickupRegion.slug,
      currencyCode: pickupRegion.currencyCode,
      deliveryScope,
      totals,
      route: {
        distanceMeters: route.distanceMeters,
        durationSeconds: route.durationSeconds,
        encodedPolyline: route.encodedPolyline,
        isRoadRoute: route.isRoadRoute,
        isApproximate: route.isApproximate,
        provider: route.provider,
        warnings: route.warnings,
      },
      recommendedVehicleType: eligibleOptions[0].vehicleType,
      eligibleVehicles: eligibleOptions,
      quoteExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
    };
  }

  async createParcel(userId: string, dto: CreateParcelDto, idempotencyKeyHeader?: string) {
    const idemKey = idempotencyKeyHeader || `pcl_${sha256Hex(JSON.stringify(dto)).slice(0, 24)}`;
    const reqHash = sha256Hex(JSON.stringify(dto));

    return this.idempotency.executeIdempotent(userId, 'create_parcel', idemKey, reqHash, async () => {
      const senderPhone = normalizeAndValidatePhone(dto.senderPhone, dto.senderCountryCode || 'BT');
      const recipientPhone = normalizeAndValidatePhone(dto.recipientPhone, dto.recipientCountryCode || 'BT');
      if (!senderPhone.valid || !recipientPhone.valid) {
        throw new DomainException('INVALID_PARCEL_PHONE', 'Valid sender and recipient mobile numbers are required.', HttpStatus.BAD_REQUEST);
      }

      const quote = await this.quoteParcel({ ...dto, requestedVehicleType: dto.vehicleType });
      const chosen = quote.eligibleVehicles.find((v) => v.vehicleType === dto.vehicleType);
      if (!chosen) {
        throw new DomainException('PARCEL_VEHICLE_CAPACITY_EXCEEDED', 'Selected vehicle cannot carry this parcel.', HttpStatus.BAD_REQUEST);
      }

      if (quote.deliveryScope === ParcelDistanceScope.INTERNATIONAL && (!dto.customsInformation?.trim() || !dto.declaredValueMinor)) {
        throw new DomainException(
          'CUSTOMS_INFO_REQUIRED',
          'International shipments require declared value and customs description.',
          HttpStatus.BAD_REQUEST,
        );
      }

      const env = loadEnv();
      const pickupOtpPlain = generateNumericOtp(4);
      const deliveryOtpPlain = generateNumericOtp(4);
      const totalFareMinor = chosen.fareBreakdown.totalMinor;
      const platformFeeMinor = Math.round((totalFareMinor * 1500) / 10000);
      const driverCutMinor = Math.max(0, totalFareMinor - platformFeeMinor);
      const uid = new Types.ObjectId(userId);

      const parcel = await this.txService.runInTransaction(async (session) => {
        if (dto.paymentMethod === PaymentMethod.WALLET && totalFareMinor > 0) {
          await this.walletLedger.holdFunds(
            uid,
            totalFareMinor,
            quote.currencyCode,
            'parcel',
            idemKey,
            `hold:parcel:${userId}:${idemKey}`,
            session,
          );
        }

        const [created] = await this.parcelModel.create(
          [
            {
              publicId: `pcl_${uuidv4().slice(0, 12)}`,
              trackingCode: `LASO-P-${generateNumericOtp(6)}`,
              userId: uid,
              vehicleType: dto.vehicleType,
              regionSlug: quote.regionSlug,
              distanceScope: quote.deliveryScope,
              status: ParcelStatus.CREATED,
              pickup: {
                address: dto.pickupAddress,
                name: '',
                city: '',
                countryCode: senderPhone.countryCode,
                location: toGeoJsonPoint({ latitude: dto.pickupLatitude, longitude: dto.pickupLongitude }),
              },
              destination: {
                address: dto.destinationAddress,
                name: '',
                city: '',
                countryCode: dto.destinationCountryCode || recipientPhone.countryCode,
                location: toGeoJsonPoint({ latitude: dto.destinationLatitude, longitude: dto.destinationLongitude }),
              },
              senderName: dto.senderName.trim(),
              senderPhoneE164: senderPhone.e164,
              recipientName: dto.recipientName.trim(),
              recipientPhoneE164: recipientPhone.e164,
              shipmentEntries: dto.shipmentEntries,
              quantity: quote.totals.quantity,
              totalWeightKg: quote.totals.totalWeightKg,
              totalVolumeCm3: quote.totals.totalVolumeCm3,
              chargeableWeightKg: quote.totals.chargeableWeightKg,
              maxItemDimensionsCm: quote.totals.maxItemDimensionsCm,
              isFragile: Boolean(dto.isFragile),
              specialHandling: dto.specialHandling || '',
              declaredValueMinor: dto.declaredValueMinor || 0,
              commodityCategory: dto.commodityCategory || 'general',
              customsInformation: dto.customsInformation || '',
              pickupCountryCode: senderPhone.countryCode,
              destinationCountryCode: dto.destinationCountryCode || recipientPhone.countryCode,
              currencyCode: quote.currencyCode,
              fareBreakdown: chosen.fareBreakdown,
              totalFareMinor,
              platformFeeMinor,
              driverCutMinor,
              paymentMethod: dto.paymentMethod,
              paymentStatus: dto.paymentMethod === PaymentMethod.WALLET ? PaymentStatus.AUTHORIZED : PaymentStatus.PENDING,
              pickupOtpHash: hmacSha256Hex(`pcl_pickup:${pickupOtpPlain}`, env.OTP_HMAC_SECRET),
              pickupOtpEnc: encryptAesGcm(pickupOtpPlain, env.OTP_HMAC_SECRET),
              deliveryOtpHash: hmacSha256Hex(`pcl_deliv:${deliveryOtpPlain}`, env.OTP_HMAC_SECRET),
              deliveryOtpEnc: encryptAesGcm(deliveryOtpPlain, env.OTP_HMAC_SECRET),
              sequenceNumber: 1,
              encodedPolyline: quote.route?.encodedPolyline || '',
              routeProvider: quote.route?.provider || 'unknown',
              isRoadRoute: Boolean(quote.route?.isRoadRoute),
              idempotencyKey: idemKey,
            },
          ],
          { session },
        );

        await this.parcelEventModel.create(
          [
            {
              parcelId: created._id,
              fromStatus: 'none',
              toStatus: ParcelStatus.CREATED,
              actorType: 'user',
              actorId: userId,
              sequenceNumber: 1,
            },
          ],
          { session },
        );

        await this.outbox.enqueue(session, 'parcel', created._id.toString(), 'parcel.status.changed', {
          parcelId: created._id.toString(),
          userId,
          status: ParcelStatus.CREATED,
          trackingCode: created.trackingCode,
        });

        return created;
      });

      await this.outbox.flushPending();
      await this.dispatch.dispatchParcelWave(parcel._id.toString(), 1).catch(() => undefined);
      const refreshed = (await this.parcelModel.findById(parcel._id).exec()) || parcel;
      return this.formatParcelForConsumer(refreshed);
    });
  }

  async listParcels(userId: string) {
    const items = await this.parcelModel.find({ userId: new Types.ObjectId(userId) }).sort({ createdAt: -1 }).limit(30).exec();
    return items.map((p) => this.formatParcelForConsumer(p));
  }

  async getParcel(userId: string, parcelId: string) {
    const p = await this.parcelModel.findById(parcelId).exec();
    if (!p || p.userId.toString() !== userId) {
      throw new DomainException('PARCEL_NOT_FOUND', 'Parcel shipment not found.', HttpStatus.NOT_FOUND);
    }
    const events = await this.parcelEventModel.find({ parcelId: p._id }).sort({ sequenceNumber: 1 }).lean().exec();
    const driver = p.driverId ? await this.driverModel.findById(p.driverId).select('fullName phoneE164 ratingAverage avatarUrl').lean().exec() : null;
    return { ...this.formatParcelForConsumer(p), timeline: events, driver };
  }

  async cancelParcel(userId: string, parcelId: string) {
    const updated = await this.txService.runInTransaction(async (session) => {
      const p = await this.parcelModel.findById(parcelId).session(session).exec();
      if (!p || p.userId.toString() !== userId) {
        throw new DomainException('PARCEL_NOT_FOUND', 'Parcel not found.', HttpStatus.NOT_FOUND);
      }
      if (![ParcelStatus.CREATED, ParcelStatus.SEARCHING, ParcelStatus.MATCHED].includes(p.status)) {
        throw new DomainException('PARCEL_CANCEL_NOT_ALLOWED', 'Cannot cancel parcel after pickup.', HttpStatus.CONFLICT);
      }
      const nextSeq = p.sequenceNumber + 1;
      const saved = await this.parcelModel.findOneAndUpdate(
        { _id: p._id },
        { $set: { status: ParcelStatus.CANCELLED, cancelledAt: new Date(), sequenceNumber: nextSeq } },
        { new: true, session },
      );
      if (!saved) throw new DomainException('PARCEL_NOT_FOUND', 'Parcel not found.', HttpStatus.NOT_FOUND);
      if (saved.driverId) {
        await this.driverModel.updateOne(
          { _id: saved.driverId, activeParcelId: saved._id },
          { $set: { activeParcelId: null, onlineStatus: DriverOnlineStatus.ONLINE } },
          { session },
        );
      }
      if (saved.paymentMethod === PaymentMethod.WALLET && saved.totalFareMinor > 0) {
        await this.walletLedger.releaseHold(
          saved.userId,
          saved.totalFareMinor,
          saved.currencyCode,
          'parcel',
          saved._id.toString(),
          `cancel_pcl:${saved._id.toString()}`,
          session,
        );
      }
      await this.parcelEventModel.create(
        [{ parcelId: saved._id, fromStatus: p.status, toStatus: ParcelStatus.CANCELLED, actorType: 'user', actorId: userId, sequenceNumber: nextSeq }],
        { session },
      );
      return saved;
    });
    return this.formatParcelForConsumer(updated);
  }

  async submitClaim(userId: string, parcelId: string, dto: CreateParcelClaimDto) {
    const p = await this.parcelModel.findById(parcelId).lean().exec();
    if (!p || p.userId.toString() !== userId) {
      throw new DomainException('PARCEL_NOT_FOUND', 'Parcel not found.', HttpStatus.NOT_FOUND);
    }
    return this.claimModel.create({
      parcelId: p._id,
      userId: new Types.ObjectId(userId),
      claimType: dto.claimType,
      description: dto.description,
      evidencePhotoKeys: dto.evidencePhotoKeys || [],
      claimedAmountMinor: dto.claimedAmountMinor || 0,
      currencyCode: p.currencyCode,
    });
  }

  async driverGetActiveParcel(driverId: string): Promise<Record<string, unknown> | null> {
    const p = await this.parcelModel
      .findOne({
        driverId: new Types.ObjectId(driverId),
        status: { $in: [ParcelStatus.MATCHED, ParcelStatus.PICKED_UP, ParcelStatus.IN_TRANSIT, ParcelStatus.RETURN_REQUESTED] },
      })
      .lean()
      .exec();
    if (!p) return null;
    const { pickupOtpHash: _ph, pickupOtpEnc: _pe, deliveryOtpHash: _dh, deliveryOtpEnc: _de, ...safe } = p;
    return { ...safe, id: p._id.toString() };
  }

  async driverListPendingOffers(driverId: string): Promise<Array<Record<string, unknown>>> {
    const now = new Date();
    const offers = await this.parcelOfferModel
      .find({ driverId: new Types.ObjectId(driverId), offerStatus: 'sent', expiresAt: { $gt: now } })
      .sort({ createdAt: -1 })
      .lean()
      .exec();
    if (offers.length === 0) return [];
    const parcelIds = offers.map((o) => o.parcelId);
    const parcels = await this.parcelModel
      .find({ _id: { $in: parcelIds }, status: { $in: [ParcelStatus.CREATED, ParcelStatus.SEARCHING] }, driverId: null })
      .lean()
      .exec();
    const pMap = new Map(parcels.map((p) => [p._id.toString(), p]));
    return offers
      .map((offer) => {
        const p = pMap.get(offer.parcelId.toString());
        if (!p) return null;
        return {
          offerId: offer._id.toString(),
          parcelId: p._id.toString(),
          publicId: p.publicId,
          trackingCode: p.trackingCode,
          waveNumber: offer.waveNumber,
          vehicleType: p.vehicleType,
          distanceScope: p.distanceScope,
          pickup: { address: p.pickup.address, ...fromGeoJsonPoint(p.pickup.location) },
          destination: { address: p.destination.address, ...fromGeoJsonPoint(p.destination.location) },
          quantity: p.quantity,
          totalWeightKg: p.totalWeightKg,
          driverCutMinor: p.driverCutMinor,
          totalFareMinor: p.totalFareMinor,
          currencyCode: p.currencyCode,
          expiresAt: offer.expiresAt,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }

  async driverListParcels(driverId: string): Promise<Array<Record<string, unknown>>> {
    const rows = await this.parcelModel
      .find({ driverId: new Types.ObjectId(driverId) })
      .sort({ createdAt: -1 })
      .limit(50)
      .select('-pickupOtpHash -pickupOtpEnc -deliveryOtpHash -deliveryOtpEnc')
      .lean()
      .exec();
    return rows.map((p) => ({ ...p, id: p._id.toString() }));
  }

  requestPodUploadUrl(driverId: string, parcelId: string, mimeType: string, sizeBytes: number) {
    return this.storage.createSignedUpload({ ownerId: `${driverId}:${parcelId}`, purpose: 'parcel_pod', mimeType, sizeBytes });
  }

  uploadPodBase64(driverId: string, parcelId: string, mimeType: string, base64Data: string) {
    return this.storage.saveBase64Upload({ ownerId: `${driverId}:${parcelId}`, purpose: 'parcel_pod', mimeType, base64Data });
  }

  async driverRejectParcel(driverId: string, parcelId: string) {
    await this.parcelOfferModel.updateMany(
      { parcelId: new Types.ObjectId(parcelId), driverId: new Types.ObjectId(driverId), offerStatus: 'sent' },
      { $set: { offerStatus: 'rejected', respondedAt: new Date() } },
    );
    return { rejected: true };
  }

  async driverCancelParcel(driverId: string, parcelId: string, reason = 'DRIVER_UNAVAILABLE') {
    const updated = await this.txService.runInTransaction(async (session) => {
      const p = await this.parcelModel.findById(parcelId).session(session).exec();
      if (!p || p.driverId?.toString() !== driverId) {
        throw new DomainException('PARCEL_NOT_FOUND', 'Assigned parcel not found.', HttpStatus.NOT_FOUND);
      }
      if (p.status !== ParcelStatus.MATCHED) {
        throw new DomainException('CANCEL_NOT_ALLOWED', 'Driver can only cancel pre-pickup matched parcels.', HttpStatus.CONFLICT);
      }
      const nextSeq = p.sequenceNumber + 1;
      const saved = await this.parcelModel.findOneAndUpdate(
        { _id: p._id, status: ParcelStatus.MATCHED },
        { $set: { status: ParcelStatus.CANCELLED, cancelledAt: new Date(), sequenceNumber: nextSeq } },
        { new: true, session },
      );
      if (!saved) throw new DomainException('PARCEL_CONFLICT', 'Concurrent state change.', HttpStatus.CONFLICT);

      if (saved.paymentMethod === PaymentMethod.WALLET && saved.totalFareMinor > 0) {
        await this.walletLedger.releaseHold(
          saved.userId,
          saved.totalFareMinor,
          saved.currencyCode,
          'parcel',
          saved._id.toString(),
          `drv_cancel_pcl:${saved._id.toString()}`,
          session,
        );
      }
      await this.driverModel.updateOne(
        { _id: driverId, activeParcelId: saved._id },
        { $set: { activeParcelId: null, onlineStatus: DriverOnlineStatus.ONLINE, availabilityState: 'available' } },
        { session },
      );
      await this.parcelEventModel.create(
        [{ parcelId: saved._id, fromStatus: ParcelStatus.MATCHED, toStatus: ParcelStatus.CANCELLED, actorType: 'driver', actorId: driverId, sequenceNumber: nextSeq, metadata: { reason } }],
        { session },
      );
      await this.outbox.enqueue(session, 'parcel', saved._id.toString(), 'parcel.status.changed', {
        parcelId: saved._id.toString(),
        userId: saved.userId.toString(),
        driverId,
        status: ParcelStatus.CANCELLED,
      });
      return saved;
    });
    await this.outbox.flushPending();
    return { parcelId: updated._id.toString(), status: updated.status };
  }

  async driverReportDamage(driverId: string, parcelId: string, dto: DriverParcelDamageReportDto) {
    const p = await this.parcelModel.findById(parcelId).lean().exec();
    if (!p || p.driverId?.toString() !== driverId) {
      throw new DomainException('PARCEL_NOT_FOUND', 'Assigned parcel not found.', HttpStatus.NOT_FOUND);
    }
    return this.claimModel.create({
      parcelId: p._id,
      userId: p.userId,
      claimType: dto.claimType,
      description: `[Driver Report] ${dto.description}`,
      evidencePhotoKeys: dto.evidencePhotoKeys || [],
      claimedAmountMinor: 0,
      currencyCode: p.currencyCode,
    });
  }

  async driverAcceptParcel(driverId: string, parcelId: string) {
    const updated = await this.txService.runInTransaction(async (session) => {
      const drvObj = new Types.ObjectId(driverId);
      const pclObj = new Types.ObjectId(parcelId);

      const drv = await this.driverModel.findOneAndUpdate(
        {
          _id: drvObj,
          onlineStatus: DriverOnlineStatus.ONLINE,
          kycStatus: KycStatus.APPROVED,
          isSuspended: false,
          activeRideId: null,
          activeParcelId: null,
        },
        { $set: { activeParcelId: pclObj, onlineStatus: DriverOnlineStatus.ON_TRIP, availabilityState: 'on_trip' } },
        { new: true, session },
      );
      if (!drv) throw new DomainException('DRIVER_UNAVAILABLE', 'Driver unavailable.', HttpStatus.CONFLICT);

      const pendingParcel = await this.parcelModel.findById(pclObj).session(session).exec();
      if (!pendingParcel || ![ParcelStatus.CREATED, ParcelStatus.SEARCHING].includes(pendingParcel.status) || pendingParcel.driverId) {
        throw new DomainException('PARCEL_ALREADY_MATCHED', 'Parcel already matched or canceled.', HttpStatus.CONFLICT);
      }

      // Enforce actual registered active vehicle capacity & category compatibility
      const activeVeh = drv.activeVehicleId ? await this.vehicleModel.findById(drv.activeVehicleId).session(session).lean().exec() : null;
      const requiredSlug = PARCEL_VEHICLE_SLUG_MAP[pendingParcel.vehicleType];
      if (!activeVeh || activeVeh.inspectionStatus !== 'approved') {
        throw new DomainException('PARCEL_VEHICLE_INELIGIBLE', 'Approved active vehicle required to accept parcel deliveries.', HttpStatus.FORBIDDEN);
      }
      const vehCap = await this.vehicleCatModel.findOne({ slug: activeVeh.categorySlug }).session(session).lean().exec();
      const fitsWeight = (activeVeh.maxCargoKg || vehCap?.maxWeightKg || 0) >= pendingParcel.totalWeightKg;
      const fitsVolume = (activeVeh.maxCargoVolumeCm3 || vehCap?.maxCargoVolumeCm3 || 0) >= pendingParcel.totalVolumeCm3;
      const fitsQty = (vehCap?.maxQuantity || 0) >= pendingParcel.quantity;
      const fitsDim = vehCap
        ? this.fitsDimensions(pendingParcel.maxItemDimensionsCm, vehCap.maxDimensionsCm)
        : true;
      const fitsScope = pendingParcel.distanceScope !== ParcelDistanceScope.INTERNATIONAL || Boolean(vehCap?.internationalEligible);
      const slugMatch = activeVeh.categorySlug === requiredSlug || (fitsWeight && fitsVolume && fitsQty && fitsDim && fitsScope);
      if (!slugMatch || !fitsWeight || !fitsVolume || !fitsQty || !fitsDim || !fitsScope) {
        throw new DomainException(
          'PARCEL_VEHICLE_CAPACITY_MISMATCH',
          'Assigned vehicle does not meet mandatory parcel quantity, weight, dimensions or corridor requirements.',
          HttpStatus.BAD_REQUEST,
        );
      }

      const p = await this.parcelModel.findOneAndUpdate(
        { _id: pclObj, status: { $in: [ParcelStatus.CREATED, ParcelStatus.SEARCHING] }, driverId: null },
        { $set: { driverId: drvObj, vehicleId: drv.activeVehicleId, status: ParcelStatus.MATCHED, matchedAt: new Date() }, $inc: { sequenceNumber: 1 } },
        { new: true, session },
      );
      if (!p) throw new DomainException('PARCEL_ALREADY_MATCHED', 'Parcel already matched or canceled.', HttpStatus.CONFLICT);

      await this.parcelOfferModel.updateOne(
        { parcelId: pclObj, driverId: drvObj, offerStatus: 'sent' },
        { $set: { offerStatus: 'accepted', respondedAt: new Date() } },
        { session },
      );
      await this.parcelEventModel.create(
        [{ parcelId: p._id, fromStatus: ParcelStatus.CREATED, toStatus: ParcelStatus.MATCHED, actorType: 'driver', actorId: driverId, sequenceNumber: p.sequenceNumber }],
        { session },
      );
      await this.outbox.enqueue(session, 'parcel', p._id.toString(), 'parcel.status.changed', {
        parcelId: p._id.toString(),
        userId: p.userId.toString(),
        driverId,
        status: ParcelStatus.MATCHED,
      });
      return p;
    });
    await this.outbox.flushPending();
    return { parcelId: updated._id.toString(), status: updated.status };
  }

  async driverAdvanceParcelStatus(driverId: string, parcelId: string, dto: DriverUpdateParcelStatusDto) {
    const env = loadEnv();
    const updated = await this.txService.runInTransaction(async (session) => {
      const p = await this.parcelModel.findById(parcelId).session(session).exec();
      if (!p || p.driverId?.toString() !== driverId) {
        throw new DomainException('PARCEL_NOT_FOUND', 'Assigned parcel not found.', HttpStatus.NOT_FOUND);
      }

      const nextSeq = p.sequenceNumber + 1;
      if (dto.status === ParcelStatus.PICKED_UP) {
        if (p.status !== ParcelStatus.MATCHED) {
          throw new DomainException('INVALID_PARCEL_TRANSITION', 'Parcel must be matched before pickup.', HttpStatus.CONFLICT);
        }
        if ((p.pickupOtpAttempts || 0) >= 5) {
          throw new DomainException('PARCEL_PICKUP_OTP_LOCKED', 'Maximum pickup OTP verification attempts exceeded.', HttpStatus.TOO_MANY_REQUESTS);
        }
        if (!dto.otp || !timingSafeEqualHex(p.pickupOtpHash, hmacSha256Hex(`pcl_pickup:${dto.otp.trim()}`, env.OTP_HMAC_SECRET))) {
          await this.parcelModel.updateOne({ _id: p._id }, { $inc: { pickupOtpAttempts: 1 } }).exec();
          throw new DomainException('PARCEL_PICKUP_OTP_INVALID', 'Invalid pickup verification OTP.', HttpStatus.UNAUTHORIZED);
        }
        const saved = await this.parcelModel.findOneAndUpdate(
          { _id: p._id, status: ParcelStatus.MATCHED },
          {
            $set: {
              status: ParcelStatus.PICKED_UP,
              pickedUpAt: new Date(),
              proofOfPickupPhotoKeys: dto.photoKeys || [],
              sequenceNumber: nextSeq,
            },
          },
          { new: true, session },
        );
        await this.parcelEventModel.create(
          [{ parcelId: p._id, fromStatus: p.status, toStatus: ParcelStatus.PICKED_UP, actorType: 'driver', actorId: driverId, sequenceNumber: nextSeq }],
          { session },
        );
        return saved!;
      }

      if (dto.status === ParcelStatus.IN_TRANSIT) {
        if (p.status !== ParcelStatus.PICKED_UP) {
          throw new DomainException('INVALID_PARCEL_TRANSITION', 'Parcel must be picked up before in_transit.', HttpStatus.CONFLICT);
        }
        const saved = await this.parcelModel.findOneAndUpdate(
          { _id: p._id, status: ParcelStatus.PICKED_UP },
          { $set: { status: ParcelStatus.IN_TRANSIT, inTransitAt: new Date(), sequenceNumber: nextSeq } },
          { new: true, session },
        );
        await this.parcelEventModel.create(
          [{ parcelId: p._id, fromStatus: p.status, toStatus: ParcelStatus.IN_TRANSIT, actorType: 'driver', actorId: driverId, sequenceNumber: nextSeq }],
          { session },
        );
        return saved!;
      }

      if (dto.status === ParcelStatus.FAILED || dto.status === ParcelStatus.RETURN_REQUESTED || dto.status === ParcelStatus.RETURNED) {
        const updateFields: Record<string, unknown> = { status: dto.status, sequenceNumber: nextSeq };
        if (dto.status === ParcelStatus.FAILED) {
          updateFields.failureReason = dto.reason || 'Delivery failed';
          updateFields.failedAt = new Date();
        } else if (dto.status === ParcelStatus.RETURN_REQUESTED) {
          updateFields.returnReason = dto.reason || 'Return requested';
        } else if (dto.status === ParcelStatus.RETURNED) {
          updateFields.returnedAt = new Date();
          if (dto.reason) updateFields.returnReason = dto.reason;
        }
        const saved = await this.parcelModel.findOneAndUpdate({ _id: p._id }, { $set: updateFields }, { new: true, session });
        if (dto.status === ParcelStatus.FAILED || dto.status === ParcelStatus.RETURNED) {
          if (p.paymentMethod === PaymentMethod.WALLET && p.totalFareMinor > 0 && p.paymentStatus !== PaymentStatus.PAID) {
            await this.walletLedger.releaseHold(p.userId, p.totalFareMinor, p.currencyCode, 'parcel', p._id.toString(), `rel_fail_pcl:${p._id.toString()}`, session);
          }
          await this.driverModel.updateOne(
            { _id: driverId, activeParcelId: p._id },
            { $set: { activeParcelId: null, onlineStatus: DriverOnlineStatus.ONLINE, availabilityState: 'available' } },
            { session },
          );
        }
        await this.parcelEventModel.create(
          [{ parcelId: p._id, fromStatus: p.status, toStatus: dto.status, actorType: 'driver', actorId: driverId, sequenceNumber: nextSeq, metadata: { reason: dto.reason || '' } }],
          { session },
        );
        await this.outbox.enqueue(session, 'parcel', p._id.toString(), 'parcel.status.changed', {
          parcelId: p._id.toString(),
          userId: p.userId.toString(),
          driverId,
          status: dto.status,
        });
        return saved!;
      }

      // DELIVERED
      if (![ParcelStatus.PICKED_UP, ParcelStatus.IN_TRANSIT].includes(p.status)) {
        throw new DomainException('INVALID_PARCEL_TRANSITION', 'Parcel must be picked up or in transit before delivery.', HttpStatus.CONFLICT);
      }
      if ((p.deliveryOtpAttempts || 0) >= 5) {
        throw new DomainException('PARCEL_DELIVERY_OTP_LOCKED', 'Maximum delivery OTP verification attempts exceeded.', HttpStatus.TOO_MANY_REQUESTS);
      }
      if (!dto.otp || !timingSafeEqualHex(p.deliveryOtpHash, hmacSha256Hex(`pcl_deliv:${dto.otp.trim()}`, env.OTP_HMAC_SECRET))) {
        await this.parcelModel.updateOne({ _id: p._id }, { $inc: { deliveryOtpAttempts: 1 } }).exec();
        throw new DomainException('PARCEL_DELIVERY_OTP_INVALID', 'Invalid recipient delivery verification OTP.', HttpStatus.UNAUTHORIZED);
      }

      const saved = await this.parcelModel.findOneAndUpdate(
        { _id: p._id },
        {
          $set: {
            status: ParcelStatus.DELIVERED,
            deliveredAt: new Date(),
            podPhotoKeys: dto.photoKeys || [],
            paymentStatus: PaymentStatus.PAID,
            sequenceNumber: nextSeq,
          },
        },
        { new: true, session },
      );

      await this.walletLedger.settleHeldFareWithCommission(
        p.userId,
        new Types.ObjectId(driverId),
        p.totalFareMinor,
        p.totalFareMinor,
        p.platformFeeMinor,
        p.driverCutMinor,
        p.currencyCode,
        'parcel',
        p._id.toString(),
        `settle_pcl:${p._id.toString()}`,
        p.paymentMethod,
        session,
      );

      await this.driverModel.updateOne(
        { _id: driverId },
        { $set: { activeParcelId: null, onlineStatus: DriverOnlineStatus.ONLINE, availabilityState: 'available' }, $inc: { totalTrips: 1 } },
        { session },
      );

      await this.parcelEventModel.create(
        [{ parcelId: p._id, fromStatus: p.status, toStatus: ParcelStatus.DELIVERED, actorType: 'driver', actorId: driverId, sequenceNumber: nextSeq }],
        { session },
      );

      await this.outbox.enqueue(session, 'parcel', p._id.toString(), 'parcel.status.changed', {
        parcelId: p._id.toString(),
        userId: p.userId.toString(),
        status: ParcelStatus.DELIVERED,
      });
      return saved!;
    });

    await this.outbox.flushPending();
    return { parcelId: updated._id.toString(), status: updated.status };
  }

  private formatParcelForConsumer(p: ParcelOrderDocument) {
    const env = loadEnv();
    return {
      id: p._id.toString(),
      publicId: p.publicId,
      trackingCode: p.trackingCode,
      status: p.status,
      vehicleType: p.vehicleType,
      distanceScope: p.distanceScope,
      pickup: { address: p.pickup.address, ...fromGeoJsonPoint(p.pickup.location) },
      destination: { address: p.destination.address, ...fromGeoJsonPoint(p.destination.location) },
      senderName: p.senderName,
      senderPhoneE164: p.senderPhoneE164,
      recipientName: p.recipientName,
      recipientPhoneE164: p.recipientPhoneE164,
      shipmentEntries: p.shipmentEntries,
      quantity: p.quantity,
      totalWeightKg: p.totalWeightKg,
      totalVolumeCm3: p.totalVolumeCm3,
      chargeableWeightKg: p.chargeableWeightKg,
      currencyCode: p.currencyCode,
      encodedPolyline: p.encodedPolyline || '',
      routeProvider: p.routeProvider || 'unknown',
      isRoadRoute: Boolean(p.isRoadRoute),
      fareBreakdown: p.fareBreakdown,
      totalFareMinor: p.totalFareMinor,
      paymentMethod: p.paymentMethod,
      paymentStatus: p.paymentStatus,
      pickupOtp: decryptAesGcm(p.pickupOtpEnc, env.OTP_HMAC_SECRET),
      deliveryOtp: decryptAesGcm(p.deliveryOtpEnc, env.OTP_HMAC_SECRET),
      podPhotoKeys: p.podPhotoKeys,
      createdAt: (p as unknown as { createdAt: Date }).createdAt,
      deliveredAt: p.deliveredAt,
    };
  }
}

@ApiTags('Parcel & Logistics')
@ApiBearerAuth()
@Roles(UserRole.CONSUMER)
@Controller('api/v1/parcels')
export class ParcelsController {
  constructor(private readonly parcels: ParcelsService) {}

  @Post('quotes')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Validate parcel dimensions/weight/corridor and calculate 8-tier vehicle quotes' })
  quote(@Body() dto: ParcelQuoteDto) {
    return this.parcels.quoteParcel(dto);
  }

  @Post()
  @ApiOperation({ summary: 'Create backend-controlled parcel shipment' })
  create(@CurrentUser() user: AuthenticatedPrincipal, @Body() dto: CreateParcelDto, @Headers('idempotency-key') idemKey?: string) {
    return this.parcels.createParcel(user.userId, dto, idemKey);
  }

  @Get()
  @ApiOperation({ summary: 'List consumer parcel shipments' })
  list(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.parcels.listParcels(user.userId);
  }

  @Get(':parcelId')
  @ApiOperation({ summary: 'Get parcel shipment details & tracking history' })
  getOne(@CurrentUser() user: AuthenticatedPrincipal, @Param('parcelId') parcelId: string) {
    return this.parcels.getParcel(user.userId, parcelId);
  }

  @Post(':parcelId/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel parcel pre-pickup' })
  cancel(@CurrentUser() user: AuthenticatedPrincipal, @Param('parcelId') parcelId: string) {
    return this.parcels.cancelParcel(user.userId, parcelId);
  }

  @Post(':parcelId/claims')
  @ApiOperation({ summary: 'Submit parcel damage, loss, delay or overcharge claim' })
  claim(@CurrentUser() user: AuthenticatedPrincipal, @Param('parcelId') parcelId: string, @Body() dto: CreateParcelClaimDto) {
    return this.parcels.submitClaim(user.userId, parcelId, dto);
  }
}

@ApiTags('Driver Parcels')
@ApiBearerAuth()
@Roles(UserRole.DRIVER)
@Controller('api/v1/driver/parcels')
export class DriverParcelsController {
  constructor(private readonly parcels: ParcelsService) {}

  @Get('active')
  @ApiOperation({ summary: 'Get active assigned parcel shipment for driver' })
  active(@CurrentUser() user: AuthenticatedPrincipal): Promise<Record<string, unknown> | null> {
    return this.parcels.driverGetActiveParcel(user.userId);
  }

  @Get('offers')
  @ApiOperation({ summary: 'List active parcel dispatch offers sent to this driver' })
  offers(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.parcels.driverListPendingOffers(user.userId);
  }

  @Get()
  @ApiOperation({ summary: 'List driver parcel delivery history' })
  history(@CurrentUser() user: AuthenticatedPrincipal): Promise<Array<Record<string, unknown>>> {
    return this.parcels.driverListParcels(user.userId);
  }

  @Post(':parcelId/accept')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Driver accept parcel shipment assignment (with vehicle capacity check)' })
  accept(@CurrentUser() user: AuthenticatedPrincipal, @Param('parcelId') parcelId: string) {
    return this.parcels.driverAcceptParcel(user.userId, parcelId);
  }

  @Post(':parcelId/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reject parcel dispatch offer' })
  reject(@CurrentUser() user: AuthenticatedPrincipal, @Param('parcelId') parcelId: string) {
    return this.parcels.driverRejectParcel(user.userId, parcelId);
  }

  @Post(':parcelId/pod/upload-url')
  @ApiOperation({ summary: 'Request pre-signed upload URL for pickup or delivery POD evidence photo' })
  podUpload(@CurrentUser() user: AuthenticatedPrincipal, @Param('parcelId') parcelId: string, @Body() body: { mimeType: string; sizeBytes: number }) {
    return this.parcels.requestPodUploadUrl(user.userId, parcelId, body.mimeType, body.sizeBytes);
  }

  @Post(':parcelId/pod/upload')
  @ApiOperation({ summary: 'Upload pickup or delivery POD evidence photo (base64)' })
  podUploadDirect(@CurrentUser() user: AuthenticatedPrincipal, @Param('parcelId') parcelId: string, @Body() body: { mimeType: string; base64Data: string }) {
    return this.parcels.uploadPodBase64(user.userId, parcelId, body.mimeType, body.base64Data);
  }

  @Post(':parcelId/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Driver cancel matched parcel pre-pickup' })
  cancel(@CurrentUser() user: AuthenticatedPrincipal, @Param('parcelId') parcelId: string, @Body() body: { reason?: string }) {
    return this.parcels.driverCancelParcel(user.userId, parcelId, body?.reason);
  }

  @Post(':parcelId/damage-report')
  @ApiOperation({ summary: 'Driver submit damage/loss/delay report on parcel' })
  damageReport(@CurrentUser() user: AuthenticatedPrincipal, @Param('parcelId') parcelId: string, @Body() dto: DriverParcelDamageReportDto) {
    return this.parcels.driverReportDamage(user.userId, parcelId, dto);
  }

  @Post(':parcelId/status')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Advance parcel status with pickup/delivery OTP, POD photo keys, or failed/return state' })
  advance(@CurrentUser() user: AuthenticatedPrincipal, @Param('parcelId') parcelId: string, @Body() dto: DriverUpdateParcelStatusDto) {
    return this.parcels.driverAdvanceParcelStatus(user.userId, parcelId, dto);
  }
}

@Module({
  imports: [GeoModule, WalletModule, DispatchModule],
  controllers: [ParcelsController, DriverParcelsController],
  providers: [ParcelsService],
  exports: [ParcelsService],
})
export class ParcelsModule {}
