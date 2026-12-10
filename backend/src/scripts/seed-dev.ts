import 'dotenv/config';
import mongoose from 'mongoose';
import { loadEnv } from '../config/env.config';
import {
  Country,
  CountrySchema,
  ServiceCategory,
  ServiceCategorySchema,
  ServiceRegion,
  ServiceRegionSchema,
  VehicleCategory,
  VehicleCategorySchema,
} from '../database/schemas/fleet-geo.schemas';
import {
  PricingRule,
  PricingRuleSchema,
  PromoCode,
  PromoCodeSchema,
  RidePassPlan,
  RidePassPlanSchema,
} from '../database/schemas/pricing-promo-rewards.schemas';
import {
  AppConfigRecord,
  AppConfigRecordSchema,
  SchemaMigration,
  SchemaMigrationSchema,
  SupportReason,
  SupportReasonSchema,
} from '../database/schemas/comms-support-admin-reliability.schemas';
import {
  DriverSubscriptionPlan,
  DriverSubscriptionPlanSchema,
  EmailTemplate,
  EmailTemplateSchema,
  GeoSubdivision,
  GeoSubdivisionSchema,
  RequiredActionDef,
  RequiredActionDefSchema,
  SiteContent,
  SiteContentSchema,
  VehicleGroup,
  VehicleGroupSchema,
  VehicleModelCatalog,
  VehicleModelCatalogSchema,
} from '../database/schemas/admin-ops-extended.schemas';
import { ParcelSize, ParcelVehicleType, RideTypeCode, SupportReasonType } from '../contracts/enums';

export async function seedBaselineDatabase(connection: mongoose.Connection): Promise<void> {
  const CountryModel = connection.model(Country.name, CountrySchema);
  const RegionModel = connection.model(ServiceRegion.name, ServiceRegionSchema);
  const VehicleCatModel = connection.model(VehicleCategory.name, VehicleCategorySchema);
  const ServiceCatModel = connection.model(ServiceCategory.name, ServiceCategorySchema);
  const PricingModel = connection.model(PricingRule.name, PricingRuleSchema);
  const SupportModel = connection.model(SupportReason.name, SupportReasonSchema);
  const PromoModel = connection.model(PromoCode.name, PromoCodeSchema);
  const PassPlanModel = connection.model(RidePassPlan.name, RidePassPlanSchema);
  const AppConfigModel = connection.model(AppConfigRecord.name, AppConfigRecordSchema);
  const MigrationModel = connection.model(SchemaMigration.name, SchemaMigrationSchema);

  const countries = [
    { iso2: 'BT', name: 'Bhutan', callingCode: '+975', currencyCode: 'BTN', smsSupported: true, serviceEnabled: true },
    { iso2: 'IN', name: 'India', callingCode: '+91', currencyCode: 'INR', smsSupported: true, serviceEnabled: false },
    { iso2: 'NP', name: 'Nepal', callingCode: '+977', currencyCode: 'NPR', smsSupported: false, serviceEnabled: false },
    { iso2: 'BD', name: 'Bangladesh', callingCode: '+880', currencyCode: 'BDT', smsSupported: false, serviceEnabled: false },
  ];
  for (const c of countries) {
    await CountryModel.updateOne({ iso2: c.iso2 }, { $set: c }, { upsert: true });
  }

  // Verified Bhutan service region polygons (Thimphu + Paro + Phuentsholing)
  const regions = [
    {
      slug: 'thimphu',
      name: 'Thimphu (Bhutan)',
      countryCode: 'BT',
      currencyCode: 'BTN',
      timezone: 'Asia/Thimphu',
      boundary: {
        type: 'Polygon' as const,
        coordinates: [[[89.55, 27.38], [89.72, 27.38], [89.72, 27.55], [89.55, 27.55], [89.55, 27.38]]],
      },
      center: { type: 'Point' as const, coordinates: [89.6393, 27.4728] as [number, number] },
      crossBorderAllowed: false,
      allowedInternationalCountries: [],
      enabledRideTypes: [RideTypeCode.DAILY, RideTypeCode.RENTAL, RideTypeCode.OUTSTATION, RideTypeCode.POOL],
      enabledVehicleSlugs: ['laso-bike', 'laso-auto', 'laso-mini', 'laso-sedan', 'laso-suv', 'cargo_van', 'mini_truck', 'truck'],
      parcelEnabled: true,
      outstationEnabled: true,
      isActive: true,
    },
    {
      slug: 'paro',
      name: 'Paro (Bhutan)',
      countryCode: 'BT',
      currencyCode: 'BTN',
      timezone: 'Asia/Thimphu',
      boundary: {
        type: 'Polygon' as const,
        coordinates: [[[89.30, 27.35], [89.52, 27.35], [89.52, 27.55], [89.30, 27.55], [89.30, 27.35]]],
      },
      center: { type: 'Point' as const, coordinates: [89.4164, 27.4287] as [number, number] },
      crossBorderAllowed: false,
      allowedInternationalCountries: [],
      enabledRideTypes: [RideTypeCode.DAILY, RideTypeCode.RENTAL, RideTypeCode.OUTSTATION, RideTypeCode.POOL],
      enabledVehicleSlugs: ['laso-bike', 'laso-auto', 'laso-mini', 'laso-sedan', 'laso-suv', 'cargo_van', 'mini_truck', 'truck'],
      parcelEnabled: true,
      outstationEnabled: true,
      isActive: true,
    },
    {
      slug: 'phuentsholing',
      name: 'Phuentsholing (Bhutan)',
      countryCode: 'BT',
      currencyCode: 'BTN',
      timezone: 'Asia/Thimphu',
      boundary: {
        type: 'Polygon' as const,
        coordinates: [[[89.32, 26.82], [89.46, 26.82], [89.46, 26.92], [89.32, 26.92], [89.32, 26.82]]],
      },
      center: { type: 'Point' as const, coordinates: [89.3884, 26.8516] as [number, number] },
      crossBorderAllowed: true,
      allowedInternationalCountries: ['IN'],
      enabledRideTypes: [RideTypeCode.DAILY, RideTypeCode.OUTSTATION],
      enabledVehicleSlugs: ['laso-bike', 'laso-auto', 'laso-mini', 'laso-sedan', 'cargo_van', 'mini_truck', 'truck'],
      parcelEnabled: true,
      outstationEnabled: true,
      isActive: true,
    },
  ];
  for (const r of regions) {
    await RegionModel.updateOne({ slug: r.slug }, { $set: r }, { upsert: true });
  }

  // Unified vehicle catalog matching consumer ride & parcelVehicleConfig.ts capacities
  const vehicleCategories = [
    { slug: 'laso-bike', displayName: 'Bike', serviceLine: 'both', supportedRideTypes: [10, 20], passengerCapacity: 1, maxWeightKg: 5, maxQuantity: 2, maxDimensionsCm: { length: 40, width: 30, height: 30 }, maxCargoVolumeCm3: 80000, maxParcelSize: ParcelSize.SMALL, internationalEligible: false, iconKey: 'laso-bike', sortOrder: 1, isActive: true },
    { slug: 'laso-auto', displayName: 'Auto', serviceLine: 'both', supportedRideTypes: [10, 20], passengerCapacity: 3, maxWeightKg: 30, maxQuantity: 5, maxDimensionsCm: { length: 60, width: 50, height: 50 }, maxCargoVolumeCm3: 400000, maxParcelSize: ParcelSize.MEDIUM, internationalEligible: false, iconKey: 'laso-auto', sortOrder: 2, isActive: true },
    { slug: 'laso-mini', displayName: 'Mini', serviceLine: 'both', supportedRideTypes: [10, 11, 12], passengerCapacity: 4, maxWeightKg: 50, maxQuantity: 8, maxDimensionsCm: { length: 80, width: 50, height: 50 }, maxCargoVolumeCm3: 600000, maxParcelSize: ParcelSize.LARGE, internationalEligible: false, iconKey: 'laso-mini', sortOrder: 3, isActive: true },
    { slug: 'laso-sedan', displayName: 'Sedan', serviceLine: 'both', supportedRideTypes: [10, 11, 12], passengerCapacity: 4, maxWeightKg: 80, maxQuantity: 10, maxDimensionsCm: { length: 100, width: 60, height: 50 }, maxCargoVolumeCm3: 800000, maxParcelSize: ParcelSize.LARGE, internationalEligible: false, iconKey: 'laso-sedan', sortOrder: 4, isActive: true },
    { slug: 'laso-prime-sedan', displayName: 'Prime Sedan', serviceLine: 'ride', supportedRideTypes: [10, 11, 12], passengerCapacity: 4, maxWeightKg: 80, maxQuantity: 5, maxDimensionsCm: { length: 100, width: 60, height: 50 }, maxCargoVolumeCm3: 800000, maxParcelSize: ParcelSize.LARGE, internationalEligible: false, iconKey: 'laso-prime-sedan', sortOrder: 4.5, isActive: true },
    { slug: 'laso-suv', displayName: 'SUV', serviceLine: 'both', supportedRideTypes: [10, 11, 12], passengerCapacity: 6, maxWeightKg: 150, maxQuantity: 15, maxDimensionsCm: { length: 120, width: 80, height: 60 }, maxCargoVolumeCm3: 1800000, maxParcelSize: ParcelSize.LARGE, internationalEligible: false, iconKey: 'laso-suv', sortOrder: 5, isActive: true },
    { slug: 'laso-prime-suv', displayName: 'Prime SUV', serviceLine: 'ride', supportedRideTypes: [10, 11, 12], passengerCapacity: 6, maxWeightKg: 150, maxQuantity: 8, maxDimensionsCm: { length: 120, width: 80, height: 60 }, maxCargoVolumeCm3: 1800000, maxParcelSize: ParcelSize.LARGE, internationalEligible: false, iconKey: 'laso-prime-suv', sortOrder: 5.5, isActive: true },
    { slug: 'laso-tempo', displayName: 'Tempo Traveller', serviceLine: 'ride', supportedRideTypes: [11, 12], passengerCapacity: 12, maxWeightKg: 300, maxQuantity: 10, maxDimensionsCm: { length: 150, width: 100, height: 80 }, maxCargoVolumeCm3: 2400000, maxParcelSize: ParcelSize.EXTRA_LARGE, internationalEligible: false, iconKey: 'laso-tempo', sortOrder: 5.8, isActive: true },
    { slug: ParcelVehicleType.CARGO_VAN, displayName: 'Cargo Van', serviceLine: 'parcel', supportedRideTypes: [], passengerCapacity: 1, maxWeightKg: 500, maxQuantity: 25, maxDimensionsCm: { length: 180, width: 120, height: 120 }, maxCargoVolumeCm3: 6000000, maxParcelSize: ParcelSize.EXTRA_LARGE, internationalEligible: true, iconKey: 'cargo_van', sortOrder: 6, isActive: true },
    { slug: ParcelVehicleType.MINI_TRUCK, displayName: 'Mini Truck', serviceLine: 'parcel', supportedRideTypes: [], passengerCapacity: 1, maxWeightKg: 1000, maxQuantity: 50, maxDimensionsCm: { length: 240, width: 150, height: 150 }, maxCargoVolumeCm3: 12000000, maxParcelSize: ParcelSize.EXTRA_LARGE, internationalEligible: true, iconKey: 'mini_truck', sortOrder: 7, isActive: true },
    { slug: ParcelVehicleType.TRUCK, displayName: 'Truck', serviceLine: 'parcel', supportedRideTypes: [], passengerCapacity: 1, maxWeightKg: 5000, maxQuantity: 100, maxDimensionsCm: { length: 400, width: 200, height: 200 }, maxCargoVolumeCm3: 30000000, maxParcelSize: ParcelSize.EXTRA_LARGE, internationalEligible: true, iconKey: 'truck', sortOrder: 8, isActive: true },
  ];
  for (const vc of vehicleCategories) {
    await VehicleCatModel.updateOne({ slug: vc.slug }, { $set: vc }, { upsert: true });
  }

  const serviceCats = [
    { slug: 'daily', rideTypeCode: 10, displayName: 'Daily Ride', description: 'Everyday point-to-point rides', availabilityState: 'active', commercialRulesApproved: true, sortOrder: 1 },
    { slug: 'parcel', rideTypeCode: null, displayName: 'Parcel & Logistics', description: 'Local, intercity and cargo delivery', availabilityState: 'active', commercialRulesApproved: true, sortOrder: 2 },
    { slug: 'pool', rideTypeCode: 20, displayName: 'Pool Ride', description: 'Shared city rides', availabilityState: 'coming_soon', commercialRulesApproved: false, sortOrder: 3 },
    { slug: 'rental', rideTypeCode: 11, displayName: 'Rental', description: 'Hourly car packages', availabilityState: 'coming_soon', commercialRulesApproved: false, sortOrder: 4 },
    { slug: 'outstation', rideTypeCode: 12, displayName: 'Outstation', description: 'Intercity round-trip & one-way', availabilityState: 'coming_soon', commercialRulesApproved: false, sortOrder: 5 },
    { slug: 'tempo', rideTypeCode: null, displayName: 'Tempo Traveller', description: 'Group charter travel', availabilityState: 'coming_soon', commercialRulesApproved: false, sortOrder: 6 },
    { slug: 'corporate', rideTypeCode: null, displayName: 'Corporate', description: 'Business accounts & billing', availabilityState: 'disabled', commercialRulesApproved: false, sortOrder: 7 },
  ];
  for (const sc of serviceCats) {
    await ServiceCatModel.updateOne({ slug: sc.slug }, { $set: sc }, { upsert: true });
  }

  // Provisional dev pricing rules matching simulation tariffs in minor units (BTN * 100)
  const ridePricing = [
    { vehicleCategorySlug: 'laso-bike', baseFareMinor: 3000, perKmMinor: 800, minimumFareMinor: 3500 },
    { vehicleCategorySlug: 'laso-auto', baseFareMinor: 4500, perKmMinor: 1200, minimumFareMinor: 5000 },
    { vehicleCategorySlug: 'laso-mini', baseFareMinor: 6500, perKmMinor: 1500, minimumFareMinor: 7500 },
    { vehicleCategorySlug: 'laso-sedan', baseFareMinor: 9000, perKmMinor: 1900, minimumFareMinor: 10000 },
    { vehicleCategorySlug: 'laso-prime-sedan', baseFareMinor: 11000, perKmMinor: 2200, minimumFareMinor: 12000 },
    { vehicleCategorySlug: 'laso-suv', baseFareMinor: 13000, perKmMinor: 2500, minimumFareMinor: 15000 },
    { vehicleCategorySlug: 'laso-prime-suv', baseFareMinor: 15500, perKmMinor: 2900, minimumFareMinor: 17500 },
    { vehicleCategorySlug: 'laso-tempo', baseFareMinor: 22000, perKmMinor: 3800, minimumFareMinor: 25000 },
  ];
  for (const region of ['thimphu', 'paro', 'phuentsholing']) {
    for (const rp of ridePricing) {
      for (const rideType of [10, 11, 12, 20]) {
        await PricingModel.updateOne(
          { regionSlug: region, vehicleCategorySlug: rp.vehicleCategorySlug, rideType, version: 1 },
          {
            $set: {
              currencyCode: 'BTN',
              baseFareMinor: rp.baseFareMinor,
              perKmMinor: rp.perKmMinor,
              perMinMinor: 150,
              minimumFareMinor: rp.minimumFareMinor,
              waitingPerMinMinor: 200,
              cancellationFeeMinor: 2000,
              freeCancelSeconds: 180,
              platformFeeBps: 1500,
              surgeMultiplierCap: 2.0,
              isActive: true,
            },
          },
          { upsert: true },
        );
      }
    }
  }

  const supportSeed = [
    { reasonType: SupportReasonType.CANCELLATION_USER, code: 'DRIVER_DELAYED', en: 'Driver is taking too long', sortOrder: 1 },
    { reasonType: SupportReasonType.CANCELLATION_USER, code: 'CHANGE_PLANS', en: 'Plans changed', sortOrder: 2 },
    { reasonType: SupportReasonType.CANCELLATION_USER, code: 'DRIVER_ASKED_CANCEL', en: 'Driver asked me to cancel', sortOrder: 3 },
    { reasonType: SupportReasonType.CANCELLATION_DRIVER, code: 'RIDER_NO_SHOW', en: 'Rider did not arrive at pickup', sortOrder: 1 },
    { reasonType: SupportReasonType.CANCELLATION_DRIVER, code: 'VEHICLE_ISSUE', en: 'Vehicle breakdown or issue', sortOrder: 2 },
    { reasonType: SupportReasonType.SUPPORT_DRIVER, code: 'PAYOUT_DELAY', en: 'Payout or settlement inquiry', sortOrder: 1 },
    { reasonType: SupportReasonType.SUPPORT_TICKET_DRIVER, code: 'RIDER_DISPUTE', en: 'Fare or rider dispute', sortOrder: 1 },
    { reasonType: SupportReasonType.REVIEW_USER, code: 'GREAT_DRIVE', en: 'Smooth & safe driving', sortOrder: 1 },
    { reasonType: SupportReasonType.REVIEW_USER, code: 'CLEAN_CAR', en: 'Clean vehicle', sortOrder: 2 },
    { reasonType: SupportReasonType.SUPPORT_TICKET_USER, code: 'FARE_ISSUE', en: 'Incorrect fare charged', sortOrder: 1 },
    { reasonType: SupportReasonType.SUPPORT_TICKET_USER, code: 'LOST_ITEM', en: 'Lost item in vehicle', sortOrder: 2 },
  ];
  for (const s of supportSeed) {
    await SupportModel.updateOne(
      { reasonType: s.reasonType, code: s.code },
      { $set: { labelsI18n: new Map([['en', s.en]]), sortOrder: s.sortOrder, isActive: true, requiresComment: false } },
      { upsert: true },
    );
  }

  await PromoModel.updateOne(
    { code: 'WELCOME25' },
    {
      $set: {
        title: 'Welcome Discount',
        description: 'BTN 25 off your first ride',
        discountType: 'flat',
        discountValue: 2500,
        maxDiscountMinor: 2500,
        minFareMinor: 5000,
        currencyCode: 'BTN',
        validFrom: new Date('2025-01-01T00:00:00Z'),
        validUntil: new Date('2028-12-31T23:59:59Z'),
        globalMaxUses: 10000,
        perUserMaxUses: 1,
        isActive: true,
      },
    },
    { upsert: true },
  );

  await PassPlanModel.updateOne(
    { planCode: 'THIMPHU_COMMUTER_30' },
    {
      $set: {
        name: 'Thimphu Commuter Pass',
        regionSlug: 'thimphu',
        discountPct: 15,
        maxRides: 20,
        validityDays: 30,
        priceMinor: 19900,
        currencyCode: 'BTN',
        isActive: true,
      },
    },
    { upsert: true },
  );

  await AppConfigModel.updateOne(
    { key: 'bootstrap' },
    {
      $set: {
        value: {
          minSupportedVersions: { android: '15.0.0', ios: '15.0.0' },
          social_media: {
            terms_url: null,
            privacy_url: null,
            data_safety_url: null,
            refund_policy_url: null,
            contact_email: 'support@laso.example',
          },
          legalDocumentsConfigured: false,
          defaultRegion: 'thimphu',
          defaultCurrency: 'BTN',
          defaultCenter: { latitude: 27.4728, longitude: 89.6393, city: 'Thimphu' },
        },
      },
    },
    { upsert: true },
  );

  await AppConfigModel.updateOne(
    { key: 'driver_kyc_requirements' },
    {
      $set: {
        value: {
          BT: {
            requiredDocs: ['license', 'national_id', 'driver_photo', 'vehicle_rc', 'insurance', 'vehicle_inspection'],
            optionalDocs: ['police_clearance', 'commercial_permit', 'bank_passbook'],
          },
          IN: {
            requiredDocs: ['license', 'national_id', 'driver_photo', 'police_clearance', 'vehicle_rc', 'insurance', 'commercial_permit'],
            optionalDocs: ['vehicle_inspection', 'bank_passbook'],
          },
          DEFAULT: {
            requiredDocs: ['license', 'national_id', 'driver_photo', 'vehicle_rc', 'insurance'],
            optionalDocs: ['police_clearance', 'commercial_permit', 'vehicle_inspection', 'bank_passbook'],
          },
        },
      },
    },
    { upsert: true },
  );

  await MigrationModel.updateOne(
    { version: '002' },
    { $set: { name: 'extended_vehicle_categories_and_kyc_checklists', appliedAt: new Date() } },
    { upsert: true },
  );

  const VehicleGroupModel = connection.model(VehicleGroup.name, VehicleGroupSchema);
  const VehicleCatalogModel = connection.model(VehicleModelCatalog.name, VehicleModelCatalogSchema);
  const SubPlanModel = connection.model(DriverSubscriptionPlan.name, DriverSubscriptionPlanSchema);
  const ReqActionModel = connection.model(RequiredActionDef.name, RequiredActionDefSchema);
  const GeoSubModel = connection.model(GeoSubdivision.name, GeoSubdivisionSchema);
  const SiteContentModel = connection.model(SiteContent.name, SiteContentSchema);
  const EmailTemplateModel = connection.model(EmailTemplate.name, EmailTemplateSchema);

  const groups = [
    { slug: 'economy', displayName: 'Economy', parentSlug: null, sortOrder: 1, childCategorySlugs: ['laso-bike', 'laso-auto', 'laso-mini'], regionSlugs: ['thimphu', 'paro', 'phuentsholing'], isActive: true },
    { slug: 'standard', displayName: 'Standard Sedans', parentSlug: null, sortOrder: 2, childCategorySlugs: ['laso-sedan', 'laso-prime-sedan'], regionSlugs: ['thimphu', 'paro', 'phuentsholing'], isActive: true },
    { slug: 'premium_group', displayName: 'SUV & Group Travel', parentSlug: null, sortOrder: 3, childCategorySlugs: ['laso-suv', 'laso-prime-suv', 'laso-tempo'], regionSlugs: ['thimphu', 'paro', 'phuentsholing'], isActive: true },
    { slug: 'commercial_cargo', displayName: 'Commercial Cargo', parentSlug: null, sortOrder: 4, childCategorySlugs: ['cargo_van', 'mini_truck', 'truck'], regionSlugs: ['thimphu', 'paro', 'phuentsholing'], isActive: true },
  ];
  for (const g of groups) {
    await VehicleGroupModel.updateOne({ slug: g.slug }, { $setOnInsert: g }, { upsert: true });
  }

  const vehicleModels = [
    { name: 'Hyundai Aura SX', manufacturer: 'Hyundai', model: 'Aura', segmentSlug: 'laso-sedan', wheels: 4, fuelType: 'petrol', passengerCapacity: 4, cargoCapacityKg: 60, isOutstationModel: true, status: 'active' },
    { name: 'Maruti Suzuki Swift', manufacturer: 'Suzuki', model: 'Swift', segmentSlug: 'laso-mini', wheels: 4, fuelType: 'petrol', passengerCapacity: 4, cargoCapacityKg: 40, isOutstationModel: false, status: 'active' },
    { name: 'Toyota Innova Crysta', manufacturer: 'Toyota', model: 'Innova Crysta', segmentSlug: 'laso-suv', wheels: 4, fuelType: 'diesel', passengerCapacity: 6, cargoCapacityKg: 120, isOutstationModel: true, outstationPricing: { oneWayPerKmMinor: 0, oneWayRateMinor: 2800, roundTripRateMinor: 2400, pricingUnit: 'per_km', minimumDistanceKm: 60, driverAllowanceMinor: 60000, overnightAllowanceMinor: 80000, tollPolicy: 'actual_at_cost', currencyCode: 'BTN' }, status: 'active' },
    { name: 'Force Traveller 12-Seater', manufacturer: 'Force', model: 'Traveller 3350', segmentSlug: 'laso-tempo', wheels: 4, fuelType: 'diesel', passengerCapacity: 12, cargoCapacityKg: 400, isOutstationModel: true, outstationPricing: { oneWayRateMinor: 4200, roundTripRateMinor: 3600, pricingUnit: 'per_km', minimumDistanceKm: 80, driverAllowanceMinor: 80000, overnightAllowanceMinor: 100000, tollPolicy: 'actual_at_cost', currencyCode: 'BTN' }, status: 'active' },
  ];
  for (const vm of vehicleModels) {
    await VehicleCatalogModel.updateOne({ manufacturer: vm.manufacturer, model: vm.model, segmentSlug: vm.segmentSlug }, { $setOnInsert: vm }, { upsert: true });
  }

  const subPlans = [
    { code: 'OUTSTATION_STARTER_7', name: 'Starter Pass', subtitle: '7-day outstation trial', description: 'Development reference plan for 7-day outstation dispatch access', benefits: ['Access outstation bid board', 'Standard commission'], planCategory: 'outstation', regionSlug: 'thimphu', durationDays: 7, baseAmountMinor: 15000, taxMinor: 0, feeMinor: 0, finalAmountMinor: 15000, currencyCode: 'BTN', displayOrder: 1, isActive: false, appVisible: false, webVisible: true },
    { code: 'OUTSTATION_PRO_30', name: 'Pro Driver', subtitle: '30-day outstation access', description: 'Development reference plan for 30-day outstation trips', benefits: ['Priority outstation queue', 'Lower platform fee'], planCategory: 'outstation', regionSlug: 'thimphu', durationDays: 30, baseAmountMinor: 45000, taxMinor: 0, feeMinor: 0, finalAmountMinor: 45000, currencyCode: 'BTN', displayOrder: 2, isActive: false, appVisible: false, webVisible: true },
    { code: 'ADS_OUTSTATION_L1', name: 'Outstation Banner Level 1', subtitle: 'Agency placement plan', description: 'Unpublished placeholder ad plan', planCategory: 'ads', placement: 'outstation', regionSlug: 'thimphu', durationDays: 30, baseAmountMinor: 50000, taxMinor: 0, feeMinor: 0, finalAmountMinor: 50000, currencyCode: 'BTN', displayOrder: 1, isActive: false, appVisible: false, webVisible: true },
  ];
  for (const sp of subPlans) {
    await SubPlanModel.updateOne({ code: sp.code }, { $setOnInsert: sp }, { upsert: true });
  }

  const actions = [
    { actionKey: 'renew_driving_license', title: 'Renew Driving Licence', description: 'Upload renewed government driving licence before expiry.', targetAudience: 'driver', serviceScope: 'all', countryCode: 'BT', regionSlug: 'all', priority: 'high', displayOrder: 1, blocking: true, isActive: true },
    { actionKey: 'upload_expired_insurance', title: 'Update Vehicle Insurance', description: 'Provide current commercial/passenger motor insurance policy.', targetAudience: 'vehicle', serviceScope: 'all', countryCode: 'BT', regionSlug: 'all', priority: 'high', displayOrder: 2, blocking: true, isActive: true },
    { actionKey: 'complete_outstation_kyc', title: 'Complete Outstation KYC', description: 'Submit commercial inter-dzongkhag permit for Outstation eligibility.', targetAudience: 'driver', serviceScope: 'outstation', countryCode: 'BT', regionSlug: 'all', priority: 'medium', displayOrder: 3, blocking: false, isActive: true },
  ];
  for (const act of actions) {
    await ReqActionModel.updateOne({ actionKey: act.actionKey }, { $setOnInsert: act }, { upsert: true });
  }

  const subdivisions = [
    { countryCode: 'BT', level: 'district', parentCode: null, code: 'bt-thimphu-dz', name: 'Thimphu Dzongkhag', latitude: 27.4728, longitude: 89.6393, timezone: 'Asia/Thimphu', serviceEnabled: true, isActive: true },
    { countryCode: 'BT', level: 'city', parentCode: 'bt-thimphu-dz', code: 'bt-thimphu-city', name: 'Thimphu City', latitude: 27.4712, longitude: 89.6339, timezone: 'Asia/Thimphu', serviceEnabled: true, isActive: true },
    { countryCode: 'BT', level: 'district', parentCode: null, code: 'bt-paro-dz', name: 'Paro Dzongkhag', latitude: 27.4287, longitude: 89.4164, timezone: 'Asia/Thimphu', serviceEnabled: true, isActive: true },
    { countryCode: 'BT', level: 'city', parentCode: 'bt-paro-dz', code: 'bt-paro-town', name: 'Paro Town', latitude: 27.4287, longitude: 89.4164, timezone: 'Asia/Thimphu', serviceEnabled: true, isActive: true },
    { countryCode: 'BT', level: 'district', parentCode: null, code: 'bt-chukha-dz', name: 'Chukha Dzongkhag', latitude: 26.8516, longitude: 89.3884, timezone: 'Asia/Thimphu', serviceEnabled: true, isActive: true },
    { countryCode: 'BT', level: 'city', parentCode: 'bt-chukha-dz', code: 'bt-phuentsholing-city', name: 'Phuentsholing', latitude: 26.8516, longitude: 89.3884, timezone: 'Asia/Thimphu', serviceEnabled: true, isActive: true },
  ];
  for (const sub of subdivisions) {
    await GeoSubModel.updateOne({ countryCode: sub.countryCode, level: sub.level, code: sub.code }, { $setOnInsert: sub }, { upsert: true });
  }

  const siteContents = [
    { key: 'about', locale: 'en', title: 'About LaSO', body: 'LaSO Mobility & Logistics Platform for Bhutan and regional operations.', status: 'draft', version: 1 },
    { key: 'terms', locale: 'en', title: 'Terms and Conditions (Development Draft)', body: 'Placeholder terms pending legal review and publication.', status: 'draft', version: 1 },
    { key: 'privacy', locale: 'en', title: 'Privacy Policy (Development Draft)', body: 'Placeholder privacy notice pending legal review and publication.', status: 'draft', version: 1 },
  ];
  for (const sc of siteContents) {
    await SiteContentModel.updateOne({ key: sc.key, locale: sc.locale }, { $setOnInsert: sc }, { upsert: true });
  }

  const templates = [
    { templateKey: 'welcome_laso', name: 'Welcome to LaSO', subject: 'Welcome to {{companyName}}, {{userName}}', locale: 'en', bodyHtml: '<p>Hello {{userName}}, welcome to LaSO.</p>', plainText: 'Hello {{userName}}, welcome to LaSO.', variables: ['userName', 'companyName', 'supportEmail'], status: 'draft', version: 1 },
    { templateKey: 'email_verification', name: 'Email Verification', subject: 'Verify your {{companyName}} email', locale: 'en', bodyHtml: '<p>Hello {{userName}}, your verification code is {{verificationCode}}.</p>', plainText: 'Verification code: {{verificationCode}}', variables: ['userName', 'verificationCode', 'companyName'], status: 'draft', version: 1 },
    { templateKey: 'special_offer', name: 'Special Offer', subject: 'Special ride savings on {{companyName}}', locale: 'en', bodyHtml: '<p>Hi {{userName}}, enjoy a ride offer across Bhutan.</p>', plainText: 'Special ride offer from LaSO.', variables: ['userName', 'companyName'], status: 'draft', version: 1 },
    { templateKey: 'driver_kyc_approved', name: 'Driver KYC Approved', subject: 'Your LaSO Driver KYC is Approved', locale: 'en', bodyHtml: '<p>Congratulations {{driverName}}, your KYC verification is approved.</p>', plainText: 'Driver KYC approved for {{driverName}}.', variables: ['driverName', 'companyName'], status: 'draft', version: 1 },
    { templateKey: 'ride_receipt', name: 'Ride Receipt', subject: 'Your LaSO Ride Receipt ({{rideId}})', locale: 'en', bodyHtml: '<p>Trip {{rideId}} total: {{currency}} {{amount}}.</p>', plainText: 'Trip {{rideId}} total {{currency}} {{amount}}.', variables: ['userName', 'rideId', 'amount', 'currency'], status: 'draft', version: 1 },
    { templateKey: 'parcel_delivery_confirmation', name: 'Parcel Delivery Confirmation', subject: 'Parcel Delivered ({{parcelId}})', locale: 'en', bodyHtml: '<p>Shipment {{parcelId}} has been delivered.</p>', plainText: 'Shipment {{parcelId}} delivered.', variables: ['userName', 'parcelId'], status: 'draft', version: 1 },
  ];
  for (const tpl of templates) {
    await EmailTemplateModel.updateOne({ templateKey: tpl.templateKey, locale: tpl.locale }, { $setOnInsert: tpl }, { upsert: true });
  }
}

async function run() {
  const env = loadEnv();
  await mongoose.connect(env.MONGODB_URI, { dbName: env.MONGODB_DB_NAME });
  await seedBaselineDatabase(mongoose.connection);
  console.log(`Seeded baseline catalogs cleanly in database "${env.MONGODB_DB_NAME}".`);
  await mongoose.disconnect();
}

if (require.main === module) {
  run().catch((err) => {
    console.error('Seed failed:', (err as Error).message);
    process.exit(1);
  });
}
