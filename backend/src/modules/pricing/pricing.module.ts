import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Injectable,
  Module,
  Post,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsEnum, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
import { Model, Types } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { AuthenticatedPrincipal, CurrentUser, Roles } from '../../common/decorators/auth.decorators';
import { DomainException } from '../../common/filters/http-exception.filter';
import { signPayloadToken } from '../../common/utils/crypto.util';
import { RideTypeCode, UserRole } from '../../contracts/enums';
import { toGeoJsonPoint } from '../../contracts/geo.types';
import { IdempotencyService, MongoTransactionService } from '../../database/database.module';
import { ServiceCategory, VehicleCategory, VehicleCategoryDocument, ServiceCategoryDocument } from '../../database/schemas/fleet-geo.schemas';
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
  RidePassPlan,
  RidePassPlanDocument,
} from '../../database/schemas/pricing-promo-rewards.schemas';
import { GeoModule, GeoService } from '../geo/geo.module';
import { WalletLedgerService, WalletModule } from '../wallet/wallet.module';

export class RequestRideQuoteDto {
  @ApiProperty({ example: 27.4712 }) @IsNumber() @Min(-90) @Max(90) pickupLatitude!: number;
  @ApiProperty({ example: 89.6339 }) @IsNumber() @Min(-180) @Max(180) pickupLongitude!: number;
  @ApiProperty() @IsString() pickupAddress!: string;

  @ApiProperty({ example: 27.4032 }) @IsNumber() @Min(-90) @Max(90) destinationLatitude!: number;
  @ApiProperty({ example: 89.4246 }) @IsNumber() @Min(-180) @Max(180) destinationLongitude!: number;
  @ApiProperty() @IsString() destinationAddress!: string;

  @ApiProperty({ enum: [RideTypeCode.DAILY, RideTypeCode.RENTAL, RideTypeCode.OUTSTATION, RideTypeCode.POOL], default: RideTypeCode.DAILY })
  @IsNumber()
  rideType!: number;

  @ApiPropertyOptional() @IsOptional() @IsString() vehicleCategorySlug?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() promoCode?: string;
}

export class ValidatePromoDto {
  @ApiProperty({ example: 'WELCOME25' }) @IsString() code!: string;
  @ApiProperty({ example: 15000 }) @IsNumber() @Min(0) quotedFareMinor!: number;
  @ApiPropertyOptional() @IsOptional() @IsString() vehicleCategorySlug?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() regionSlug?: string;
}

export class SubscribeRidePassDto {
  @ApiProperty({ example: 'THIMPHU_COMMUTER_30' }) @IsString() planCode!: string;
}

@Injectable()
export class PricingService {
  constructor(
    @InjectModel(PricingRule.name) private readonly pricingModel: Model<PricingRuleDocument>,
    @InjectModel(FareQuote.name) private readonly quoteModel: Model<FareQuoteDocument>,
    @InjectModel(PromoCode.name) private readonly promoModel: Model<PromoCodeDocument>,
    @InjectModel(PromoRedemption.name) private readonly redemptionModel: Model<PromoRedemptionDocument>,
    @InjectModel(RidePassPlan.name) private readonly passPlanModel: Model<RidePassPlanDocument>,
    @InjectModel(RidePass.name) private readonly ridePassModel: Model<RidePassDocument>,
    @InjectModel(VehicleCategory.name) private readonly vehicleCatModel: Model<VehicleCategoryDocument>,
    @InjectModel(ServiceCategory.name) private readonly serviceCatModel: Model<ServiceCategoryDocument>,
    private readonly geo: GeoService,
    private readonly walletLedger: WalletLedgerService,
    private readonly txService: MongoTransactionService,
    private readonly idempotency: IdempotencyService,
  ) {}

  async generateRideQuotes(userId: string, dto: RequestRideQuoteDto) {
    const pickupRegion = await this.geo.resolveRegionForPoint(dto.pickupLatitude, dto.pickupLongitude);
    if (!pickupRegion) {
      throw new DomainException('REGION_UNSERVICEABLE', 'Pickup location is outside serviceable LaSO regions.', HttpStatus.UNPROCESSABLE_ENTITY);
    }

    if (!pickupRegion.enabledRideTypes.includes(dto.rideType)) {
      throw new DomainException('RIDE_TYPE_UNAVAILABLE_IN_REGION', `Ride type ${dto.rideType} is not enabled in ${pickupRegion.name}.`, HttpStatus.UNPROCESSABLE_ENTITY);
    }

    const serviceCat = await this.serviceCatModel.findOne({ rideTypeCode: dto.rideType }).lean().exec();
    if (serviceCat && serviceCat.availabilityState === 'disabled') {
      throw new DomainException('SERVICE_DISABLED', `${serviceCat.displayName} is disabled.`, HttpStatus.UNPROCESSABLE_ENTITY);
    }

    const catFilter: Record<string, unknown> = {
      isActive: true,
      serviceLine: { $in: ['ride', 'both'] },
      supportedRideTypes: dto.rideType,
      slug: { $in: pickupRegion.enabledVehicleSlugs },
    };
    if (dto.vehicleCategorySlug) {
      catFilter.slug = dto.vehicleCategorySlug.toLowerCase();
    }

    const categories = await this.vehicleCatModel.find(catFilter).sort({ sortOrder: 1 }).lean().exec();
    if (categories.length === 0) {
      throw new DomainException('NO_VEHICLE_CATEGORIES', 'No eligible vehicle categories available for this route.', HttpStatus.UNPROCESSABLE_ENTITY);
    }

    const hasBikeCategory = categories.some((c) => c.slug === 'laso-bike' || c.slug === 'bike');
    const hasDriveCategory = categories.some((c) => c.slug !== 'laso-bike' && c.slug !== 'bike');

    const [driveRoute, bikeRoute] = await Promise.all([
      hasDriveCategory
        ? this.geo.estimateRoute({
            pickupLatitude: dto.pickupLatitude,
            pickupLongitude: dto.pickupLongitude,
            destinationLatitude: dto.destinationLatitude,
            destinationLongitude: dto.destinationLongitude,
            vehicleCategorySlug: dto.vehicleCategorySlug || 'laso-sedan',
          }, userId)
        : Promise.resolve(null),
      hasBikeCategory
        ? this.geo.estimateRoute({
            pickupLatitude: dto.pickupLatitude,
            pickupLongitude: dto.pickupLongitude,
            destinationLatitude: dto.destinationLatitude,
            destinationLongitude: dto.destinationLongitude,
            vehicleCategorySlug: 'laso-bike',
          }, userId)
        : Promise.resolve(null),
    ]);

    const route = driveRoute || bikeRoute!;
    const activePass = await this.ridePassModel
      .findOne({
        userId: new Types.ObjectId(userId),
        status: 'active',
        regionSlug: pickupRegion.slug,
        expiresAt: { $gt: new Date() },
        remainingRides: { $gt: 0 },
      })
      .lean()
      .exec();

    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
    const quotes = [];

    for (const cat of categories) {
      const rule = await this.pricingModel
        .findOne({ regionSlug: pickupRegion.slug, vehicleCategorySlug: cat.slug, rideType: dto.rideType, isActive: true })
        .sort({ version: -1 })
        .lean()
        .exec();
      if (!rule) continue;

      const catRoute = (cat.slug === 'laso-bike' || cat.slug === 'bike') && bikeRoute ? bikeRoute : route;
      const distanceKm = catRoute.distanceMeters / 1000;
      const durationMin = Math.ceil(catRoute.durationSeconds / 60);

      const baseFareMinor = rule.baseFareMinor;
      const distanceFareMinor = Math.round(distanceKm * rule.perKmMinor);
      const timeFareMinor = Math.round(durationMin * rule.perMinMinor);
      const tollMinor =
        catRoute.tollEstimate && catRoute.tollEstimate.currencyCode === rule.currencyCode
          ? catRoute.tollEstimate.amountMinor
          : 0;
      let subtotal = Math.max(rule.minimumFareMinor, baseFareMinor + distanceFareMinor + timeFareMinor + tollMinor);

      let discountMinor = 0;
      if (dto.promoCode) {
        const promoRes = await this.evaluatePromo(userId, dto.promoCode, subtotal, cat.slug, pickupRegion.slug);
        if (promoRes.valid) {
          discountMinor = promoRes.discountMinor;
        }
      } else if (activePass) {
        discountMinor = Math.round((subtotal * activePass.discountPct) / 100);
      }

      const finalFareMinor = Math.max(0, subtotal - discountMinor);
      const platformFeeMinor = Math.round((finalFareMinor * rule.platformFeeBps) / 10000);
      const driverCutMinor = Math.max(0, finalFareMinor - platformFeeMinor);

      const quoteId = `qt_${uuidv4().replace(/-/g, '')}`;
      const breakdown = {
        baseFareMinor,
        distanceFareMinor,
        timeFareMinor,
        tollMinor,
        surgeMinor: 0,
        discountMinor,
        taxMinor: 0,
        platformFeeMinor,
        driverCutMinor,
        totalFareMinor: finalFareMinor,
      };
      const quoteToken = signPayloadToken({
        quoteId,
        userId,
        vehicleCategorySlug: cat.slug,
        rideType: dto.rideType,
        finalFareMinor,
        currencyCode: rule.currencyCode,
        exp: expiresAt.getTime(),
      });

      await this.quoteModel.create({
        quoteId,
        userId: new Types.ObjectId(userId),
        regionSlug: pickupRegion.slug,
        vehicleCategorySlug: cat.slug,
        rideType: dto.rideType,
        pickup: {
          address: dto.pickupAddress,
          name: '',
          city: pickupRegion.name,
          countryCode: pickupRegion.countryCode,
          location: toGeoJsonPoint({ latitude: dto.pickupLatitude, longitude: dto.pickupLongitude }),
        },
        destination: {
          address: dto.destinationAddress,
          name: '',
          city: '',
          countryCode: pickupRegion.countryCode,
          location: toGeoJsonPoint({ latitude: dto.destinationLatitude, longitude: dto.destinationLongitude }),
        },
        distanceMeters: catRoute.distanceMeters,
        durationSeconds: catRoute.durationSeconds,
        encodedPolyline: catRoute.encodedPolyline,
        routeProvider: catRoute.provider,
        isRoadRoute: catRoute.isRoadRoute,
        currencyCode: rule.currencyCode,
        breakdown,
        finalFareMinor,
        pricingRuleVersion: rule.version,
        quoteToken,
        expiresAt,
      });

      quotes.push({
        quoteId,
        fareQuoteToken: quoteToken,
        vehicleCategorySlug: cat.slug,
        displayName: cat.displayName,
        passengerCapacity: cat.passengerCapacity,
        iconKey: cat.iconKey,
        rideType: dto.rideType,
        regionSlug: pickupRegion.slug,
        currencyCode: rule.currencyCode,
        distanceMeters: catRoute.distanceMeters,
        durationSeconds: catRoute.durationSeconds,
        isRoadRoute: catRoute.isRoadRoute,
        isApproximate: catRoute.isApproximate,
        routeProvider: catRoute.provider,
        encodedPolyline: catRoute.encodedPolyline,
        breakdown,
        finalFareMinor,
        expiresAt,
      });
    }

    return {
      region: {
        slug: pickupRegion.slug,
        name: pickupRegion.name,
        currencyCode: pickupRegion.currencyCode,
      },
      route,
      quotes,
    };
  }

  async listPromotions() {
    const now = new Date();
    const promos = await this.promoModel
      .find({ isActive: true, validFrom: { $lte: now }, validUntil: { $gte: now } })
      .lean()
      .exec();
    return promos.map((p) => ({
      code: p.code,
      title: p.title,
      description: p.description,
      discountType: p.discountType,
      discountValue: p.discountValue,
      maxDiscountMinor: p.maxDiscountMinor,
      minFareMinor: p.minFareMinor,
      currencyCode: p.currencyCode,
      validUntil: p.validUntil,
    }));
  }

  async evaluatePromo(
    userId: string,
    codeRaw: string,
    quotedFareMinor: number,
    vehicleCategorySlug?: string,
    regionSlug?: string,
  ): Promise<{ valid: boolean; reason?: string; discountMinor: number; promoId?: string; code: string }> {
    const code = codeRaw.trim().toUpperCase();
    const promo = await this.promoModel.findOne({ code, isActive: true }).lean().exec();
    const now = new Date();
    if (!promo || promo.validFrom > now || promo.validUntil < now) {
      return { valid: false, reason: 'PROMO_NOT_FOUND_OR_EXPIRED', discountMinor: 0, code };
    }
    if (promo.currentUses >= promo.globalMaxUses) {
      return { valid: false, reason: 'PROMO_GLOBAL_LIMIT_REACHED', discountMinor: 0, code };
    }
    if (quotedFareMinor < promo.minFareMinor) {
      return { valid: false, reason: 'PROMO_MIN_FARE_NOT_MET', discountMinor: 0, code };
    }
    if (promo.regionSlug && regionSlug && promo.regionSlug !== regionSlug) {
      return { valid: false, reason: 'PROMO_REGION_MISMATCH', discountMinor: 0, code };
    }
    if (promo.eligibleCategories.length > 0 && vehicleCategorySlug && !promo.eligibleCategories.includes(vehicleCategorySlug)) {
      return { valid: false, reason: 'PROMO_CATEGORY_INELIGIBLE', discountMinor: 0, code };
    }

    const userUses = await this.redemptionModel.countDocuments({
      promoCodeId: promo._id,
      userId: new Types.ObjectId(userId),
      status: { $in: ['reserved', 'applied'] },
    });
    if (userUses >= promo.perUserMaxUses) {
      return { valid: false, reason: 'PROMO_USER_LIMIT_REACHED', discountMinor: 0, code };
    }

    const rawDiscount =
      promo.discountType === 'flat'
        ? promo.discountValue
        : Math.round((quotedFareMinor * promo.discountValue) / 100);
    const discountMinor = Math.min(rawDiscount, promo.maxDiscountMinor, quotedFareMinor);

    return {
      valid: true,
      discountMinor,
      promoId: promo._id.toString(),
      code: promo.code,
    };
  }

  async listRidePassPlans() {
    return this.passPlanModel.find({ isActive: true }).lean().exec();
  }

  async subscribeRidePass(userId: string, planCode: string, idempotencyKey?: string) {
    return this.idempotency.executeIdempotent(userId, 'ride_pass_subscribe', idempotencyKey, planCode, async () => {
      const plan = await this.passPlanModel.findOne({ planCode: planCode.trim().toUpperCase(), isActive: true }).exec();
      if (!plan) throw new DomainException('RIDE_PASS_PLAN_NOT_FOUND', 'Ride Pass plan not found.', HttpStatus.NOT_FOUND);

      return this.txService.runInTransaction(async (session) => {
        await this.walletLedger.debitWallet(
          'user',
          new Types.ObjectId(userId),
          plan.priceMinor,
          plan.currencyCode,
          'ride_pass_purchase',
          'ride_pass_plan',
          plan._id.toString(),
          `pass:${userId}:${idempotencyKey || uuidv4()}`,
          `Subscribed to ${plan.name}`,
          { ownerType: 'platform', ownerId: 'laso', accountKind: 'revenue_commission' },
          session,
        );

        const startsAt = new Date();
        const expiresAt = new Date(startsAt.getTime() + plan.validityDays * 86400 * 1000);
        const [pass] = await this.ridePassModel.create(
          [
            {
              userId: new Types.ObjectId(userId),
              planCode: plan.planCode,
              regionSlug: plan.regionSlug,
              discountPct: plan.discountPct,
              maxRides: plan.maxRides,
              remainingRides: plan.maxRides,
              pricePaidMinor: plan.priceMinor,
              currencyCode: plan.currencyCode,
              startsAt,
              expiresAt,
              status: 'active',
            },
          ],
          { session },
        );
        return pass;
      });
    });
  }
}

@ApiTags('Pricing & Quotes')
@ApiBearerAuth()
@Controller('api/v1')
export class PricingController {
  constructor(private readonly pricing: PricingService) {}

  @Post('rides/quotes')
  @Roles(UserRole.CONSUMER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Generate signed 5-minute fare quotes for serviceable route & categories' })
  quote(@CurrentUser() user: AuthenticatedPrincipal, @Body() dto: RequestRideQuoteDto) {
    return this.pricing.generateRideQuotes(user.userId, dto);
  }

  @Get('promotions')
  @ApiOperation({ summary: 'List active promotions' })
  promos() {
    return this.pricing.listPromotions();
  }

  @Post('promotions/validate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Validate promo code server-side' })
  validatePromo(@CurrentUser() user: AuthenticatedPrincipal, @Body() dto: ValidatePromoDto) {
    return this.pricing.evaluatePromo(user.userId, dto.code, dto.quotedFareMinor, dto.vehicleCategorySlug, dto.regionSlug);
  }

  @Get('ride-passes/plans')
  @ApiOperation({ summary: 'List purchasable Ride Pass plans' })
  plans() {
    return this.pricing.listRidePassPlans();
  }

  @Post('ride-passes/subscribe')
  @Roles(UserRole.CONSUMER)
  @ApiOperation({ summary: 'Purchase Ride Pass via wallet' })
  subscribe(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body() dto: SubscribeRidePassDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.pricing.subscribeRidePass(user.userId, dto.planCode, idempotencyKey);
  }
}

@Module({
  imports: [GeoModule, WalletModule],
  controllers: [PricingController],
  providers: [PricingService],
  exports: [PricingService],
})
export class PricingModule {}
