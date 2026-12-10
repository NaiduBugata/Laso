import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Injectable,
  Module,
  Post,
  Query,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsNumber, IsOptional, IsString, Max, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { Model } from 'mongoose';
import { DomainException } from '../../common/filters/http-exception.filter';
import { AuthenticatedPrincipal, CurrentUser, Public, Roles } from '../../common/decorators/auth.decorators';
import { ADMIN_ROLES, DriverOnlineStatus, KycStatus, UserRole } from '../../contracts/enums';
import { fromGeoJsonPoint, isValidLatLng, toGeoJsonPoint } from '../../contracts/geo.types';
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
import { MapsProviderService } from '../../integrations/maps/maps-provider.service';

export class WaypointDto {
  @ApiProperty({ example: 27.4682 }) @IsNumber() @Min(-90) @Max(90) latitude!: number;
  @ApiProperty({ example: 89.6391 }) @IsNumber() @Min(-180) @Max(180) longitude!: number;
}

export class RouteEstimateDto {
  @ApiProperty({ example: 27.4712 }) @IsNumber() @Min(-90) @Max(90) pickupLatitude!: number;
  @ApiProperty({ example: 89.6339 }) @IsNumber() @Min(-180) @Max(180) pickupLongitude!: number;
  @ApiProperty({ example: 27.4032 }) @IsNumber() @Min(-90) @Max(90) destinationLatitude!: number;
  @ApiProperty({ example: 89.4246 }) @IsNumber() @Min(-180) @Max(180) destinationLongitude!: number;
  @ApiPropertyOptional({ example: 'laso-sedan' }) @IsOptional() @IsString() vehicleCategorySlug?: string;
  @ApiPropertyOptional({ type: [WaypointDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WaypointDto)
  intermediates?: WaypointDto[];
  @ApiPropertyOptional({ default: false }) @IsOptional() @IsBoolean() includeAlternatives?: boolean;
}

export class AutocompleteQueryDto {
  @ApiProperty() @IsString() query!: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() latitude?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() longitude?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() sessionToken?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() regionCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() language?: string;
}

export class ForwardGeocodeQueryDto {
  @ApiProperty() @IsString() address!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() regionCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() language?: string;
}

@Injectable()
export class GeoService {
  constructor(
    @InjectModel(Country.name) private readonly countryModel: Model<CountryDocument>,
    @InjectModel(ServiceRegion.name) private readonly regionModel: Model<ServiceRegionDocument>,
    @InjectModel(VehicleCategory.name) private readonly vehicleCatModel: Model<VehicleCategoryDocument>,
    @InjectModel(ServiceCategory.name) private readonly serviceCatModel: Model<ServiceCategoryDocument>,
    @InjectModel(Driver.name) private readonly driverModel: Model<DriverDocument>,
    private readonly maps: MapsProviderService,
  ) {}

  async listRegions() {
    const regions = await this.regionModel.find({ isActive: true }).lean().exec();
    return regions.map((r) => ({
      slug: r.slug,
      name: r.name,
      countryCode: r.countryCode,
      currencyCode: r.currencyCode,
      timezone: r.timezone,
      center: fromGeoJsonPoint(r.center),
      boundary: r.boundary,
      crossBorderAllowed: r.crossBorderAllowed,
      allowedInternationalCountries: r.allowedInternationalCountries,
      enabledRideTypes: r.enabledRideTypes,
      enabledVehicleSlugs: r.enabledVehicleSlugs,
      parcelEnabled: r.parcelEnabled,
      outstationEnabled: r.outstationEnabled,
    }));
  }

  async resolveRegionForPoint(latitude: number, longitude: number): Promise<ServiceRegionDocument | null> {
    if (!isValidLatLng(latitude, longitude)) {
      throw new DomainException('INVALID_COORDINATES', 'Invalid latitude or longitude.', HttpStatus.BAD_REQUEST);
    }
    const point = toGeoJsonPoint({ latitude, longitude });
    return this.regionModel
      .findOne({
        isActive: true,
        boundary: {
          $geoIntersects: {
            $geometry: point,
          },
        },
      })
      .exec();
  }

  async getNearbyDrivers(latitude: number, longitude: number, categorySlug?: string, radiusMeters = 5000) {
    if (!isValidLatLng(latitude, longitude)) {
      throw new DomainException('INVALID_COORDINATES', 'Invalid latitude or longitude.', HttpStatus.BAD_REQUEST);
    }
    const freshnessCutoff = new Date(Date.now() - 5 * 60 * 1000);
    const query: Record<string, unknown> = {
      onlineStatus: DriverOnlineStatus.ONLINE,
      kycStatus: KycStatus.APPROVED,
      isSuspended: false,
      activeRideId: null,
      locationUpdatedAt: { $gte: freshnessCutoff },
      currentLocation: {
        $nearSphere: {
          $geometry: toGeoJsonPoint({ latitude, longitude }),
          $maxDistance: Math.min(Math.max(radiusMeters, 500), 15000),
        },
      },
    };
    if (categorySlug) {
      query.eligibleCategorySlugs = categorySlug.toLowerCase();
    }

    const drivers = await this.driverModel.find(query).limit(25).lean().exec();
    // Privacy: return anonymized pins only (never phone/name/plate until booked)
    return drivers
      .filter((d) => d.currentLocation)
      .map((d) => {
        const coords = fromGeoJsonPoint(d.currentLocation!);
        return {
          driverPinId: d.publicId,
          latitude: Number(coords.latitude.toFixed(4)),
          longitude: Number(coords.longitude.toFixed(4)),
          heading: d.currentHeading || 0,
          categories: d.eligibleCategorySlugs,
        };
      });
  }

  async getCatalogCategories() {
    const [serviceCategories, vehicleCategories, countries] = await Promise.all([
      this.serviceCatModel.find().sort({ sortOrder: 1 }).lean().exec(),
      this.vehicleCatModel.find({ isActive: true }).sort({ sortOrder: 1 }).lean().exec(),
      this.countryModel.find({ serviceEnabled: true }).lean().exec(),
    ]);

    return {
      countries,
      serviceCategories,
      vehicleCategories,
    };
  }

  autocomplete(dto: AutocompleteQueryDto, userId?: string) {
    const bias =
      dto.latitude !== undefined && dto.longitude !== undefined
        ? { latitude: dto.latitude, longitude: dto.longitude }
        : undefined;
    return this.maps.autocompletePlaces(dto.query || '', bias, {
      sessionToken: dto.sessionToken,
      regionCode: dto.regionCode,
      languageCode: dto.language,
      userId,
    });
  }

  async getPlaceDetails(placeId: string, sessionToken?: string, languageCode?: string) {
    if (!placeId?.trim()) {
      throw new DomainException('PLACE_ID_REQUIRED', 'placeId query parameter is required.', HttpStatus.BAD_REQUEST);
    }
    const details = await this.maps.getPlaceDetails(placeId, { sessionToken, languageCode });
    if (!details) throw new DomainException('PLACE_NOT_FOUND', 'Place details unavailable.', HttpStatus.NOT_FOUND);
    return details;
  }

  forwardGeocode(dto: ForwardGeocodeQueryDto, userId?: string) {
    return this.maps.forwardGeocode(dto.address, {
      regionCode: dto.regionCode,
      languageCode: dto.language,
      userId,
    });
  }

  reverseGeocode(latitude: number, longitude: number, languageCode?: string, userId?: string) {
    return this.maps.reverseGeocode(latitude, longitude, { languageCode, userId });
  }

  async estimateRoute(dto: RouteEstimateDto, userId?: string) {
    const [pickupRegion, destinationRegion, route] = await Promise.all([
      this.resolveRegionForPoint(dto.pickupLatitude, dto.pickupLongitude),
      this.resolveRegionForPoint(dto.destinationLatitude, dto.destinationLongitude),
      this.maps.estimateRoute(
        { latitude: dto.pickupLatitude, longitude: dto.pickupLongitude },
        { latitude: dto.destinationLatitude, longitude: dto.destinationLongitude },
        {
          vehicleCategorySlug: dto.vehicleCategorySlug,
          intermediates: dto.intermediates,
          includeAlternatives: dto.includeAlternatives,
          userId,
        },
      ),
    ]);

    const crossBorder = Boolean(
      pickupRegion && destinationRegion && pickupRegion.countryCode !== destinationRegion.countryCode,
    );
    const crossBorderPermitted = Boolean(
      !crossBorder ||
        (pickupRegion?.crossBorderAllowed &&
          destinationRegion &&
          pickupRegion.allowedInternationalCountries.includes(destinationRegion.countryCode)),
    );

    return {
      ...route,
      serviceable: Boolean(pickupRegion && crossBorderPermitted),
      crossBorder,
      crossBorderPermitted,
      region: pickupRegion
        ? {
            slug: pickupRegion.slug,
            name: pickupRegion.name,
            currencyCode: pickupRegion.currencyCode,
            countryCode: pickupRegion.countryCode,
          }
        : null,
      destinationRegion: destinationRegion
        ? {
            slug: destinationRegion.slug,
            name: destinationRegion.name,
            currencyCode: destinationRegion.currencyCode,
            countryCode: destinationRegion.countryCode,
          }
        : null,
    };
  }

  getMapsUsageStats() {
    return this.maps.getUsageStats();
  }
}

@ApiTags('Geo & Maps')
@ApiBearerAuth()
@Controller('api/v1/geo')
export class GeoController {
  constructor(private readonly geo: GeoService) {}

  @Public()
  @Get('regions')
  @ApiOperation({ summary: 'List active service regions with GeoJSON polygons and currencies' })
  listRegions() {
    return this.geo.listRegions();
  }

  @Get('places/autocomplete')
  @ApiOperation({ summary: 'Search places via Google Places API (New) proxy with verified Bhutan POI fallback' })
  autocomplete(@Query() query: AutocompleteQueryDto, @CurrentUser() user: AuthenticatedPrincipal) {
    return this.geo.autocomplete(query, user?.userId);
  }

  @Get('places/details')
  @ApiOperation({ summary: 'Resolve place details via Places API (New) by placeId' })
  placeDetails(
    @Query('placeId') placeId: string,
    @Query('sessionToken') sessionToken?: string,
    @Query('language') language?: string,
  ) {
    return this.geo.getPlaceDetails(placeId, sessionToken, language);
  }

  @Get('geocode/forward')
  @ApiOperation({ summary: 'Forward geocode address, landmark, postal or Plus Code into coordinates' })
  forward(@Query() query: ForwardGeocodeQueryDto, @CurrentUser() user: AuthenticatedPrincipal) {
    return this.geo.forwardGeocode(query, user?.userId);
  }

  @Get('geocode/reverse')
  @ApiOperation({ summary: 'Reverse geocode coordinates with landmark & administrative metadata' })
  reverse(
    @Query('latitude') latitude: string,
    @Query('longitude') longitude: string,
    @Query('language') language?: string,
    @CurrentUser() user?: AuthenticatedPrincipal,
  ) {
    return this.geo.reverseGeocode(Number(latitude), Number(longitude), language, user?.userId);
  }

  @Post('routes/estimate')
  @ApiOperation({ summary: 'Estimate road route distance, traffic-aware duration, polyline and regional serviceability' })
  estimateRoute(@Body() dto: RouteEstimateDto, @CurrentUser() user: AuthenticatedPrincipal) {
    return this.geo.estimateRoute(dto, user?.userId);
  }

  @Get('nearby-drivers')
  @ApiOperation({ summary: 'Fetch anonymized nearby available driver pins via 2dsphere index' })
  nearbyDrivers(
    @Query('latitude') latitude: string,
    @Query('longitude') longitude: string,
    @Query('categorySlug') categorySlug?: string,
  ) {
    return this.geo.getNearbyDrivers(Number(latitude), Number(longitude), categorySlug);
  }

  @Roles(...ADMIN_ROLES)
  @Get('usage-stats')
  @ApiOperation({ summary: 'Inspect Maps API daily quota counters, circuit breaker and provider configuration (Admin only)' })
  usageStats() {
    return this.geo.getMapsUsageStats();
  }
}

@ApiTags('Catalog')
@Controller('api/v1/catalog')
export class CatalogController {
  constructor(private readonly geo: GeoService) {}

  @Public()
  @Get('categories')
  @ApiOperation({ summary: 'Fetch service categories, vehicle categories and active countries' })
  categories() {
    return this.geo.getCatalogCategories();
  }
}

@Module({
  controllers: [GeoController, CatalogController],
  providers: [GeoService],
  exports: [GeoService],
})
export class GeoModule {}
