import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Injectable,
  Module,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsEmail, IsEnum, IsInt, IsNumber, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';
import { Model, Types } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { latLngToCell } from 'h3-js';
import { AuthenticatedPrincipal, CurrentUser, Roles } from '../../common/decorators/auth.decorators';
import { DomainException } from '../../common/filters/http-exception.filter';
import { hmacSha256Hex, sha256Hex, timingSafeEqualHex } from '../../common/utils/crypto.util';
import { loadEnv } from '../../config/env.config';
import {
  ACTIVE_RIDE_STATUS_CODES,
  DriverOnlineStatus,
  KycStatus,
  PaymentStatus,
  RideStatusCode,
  RideStatusName,
  UserRole,
} from '../../contracts/enums';
import {
  decodePolyline,
  fromGeoJsonPoint,
  haversineDistanceKm,
  isValidLatLng,
  pointToPolylineDistanceMeters,
  toGeoJsonPoint,
} from '../../contracts/geo.types';
import { MongoTransactionService, OutboxService } from '../../database/database.module';
import {
  Driver,
  DriverDocument,
  DriverLocation,
  DriverLocationDocument,
  DriverLocationHistory,
  DriverLocationHistoryDocument,
  DriverVerificationDoc,
  DriverVerificationDocDocument,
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
import { DriverPayout, DriverPayoutDocument } from '../../database/schemas/financials.schemas';
import { ParcelDispatchOffer, ParcelDispatchOfferDocument, ParcelOrder, ParcelOrderDocument } from '../../database/schemas/parcel-logistics.schemas';
import { AppConfigRecord, AppConfigRecordDocument } from '../../database/schemas/comms-support-admin-reliability.schemas';
import { User, UserDocument } from '../../database/schemas/auth-user.schemas';
import { DispatchModule, DispatchService } from '../dispatch/dispatch.module';
import { GeoModule, GeoService } from '../geo/geo.module';
import { RealtimeGateway } from '../realtime/realtime.module';
import { WalletLedgerService, WalletModule } from '../wallet/wallet.module';
import { StorageProviderService } from '../../integrations/storage/storage.service';
import { RedisService } from '../../redis/redis.module';

export class DriverProfileOnboardingDto {
  @ApiProperty() @IsString() @Length(1, 80) firstName!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() lastName?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() address?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(60) experienceYears?: number;
  @ApiPropertyOptional() @IsOptional() @IsArray() languages?: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() serviceRegionSlug?: string;
}

export class UpdateDriverProfileDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 80) firstName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() lastName?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() avatarUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() address?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(60) experienceYears?: number;
  @ApiPropertyOptional() @IsOptional() @IsArray() languages?: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() serviceRegionSlug?: string;
  @ApiPropertyOptional() @IsOptional() @IsArray() emergencyContacts?: Array<{ name: string; phoneE164: string; relationship?: string }>;
  @ApiPropertyOptional() @IsOptional() bankAccount?: {
    bankName?: string;
    accountHolderName?: string;
    accountNumberMasked?: string;
    branchCode?: string;
  };
}

export class RegisterDriverDocDto {
  @ApiProperty({
    enum: [
      'license',
      'national_id',
      'driver_photo',
      'police_clearance',
      'vehicle_rc',
      'insurance',
      'vehicle_inspection',
      'commercial_permit',
      'bank_passbook',
    ],
  })
  @IsString()
  docType!: string;

  @ApiProperty() @IsString() documentNumber!: string;
  @ApiProperty() @IsString() fileKey!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() expiryDate?: string;
}

export class RegisterVehicleDto {
  @ApiProperty({ example: 'laso-sedan' }) @IsString() categorySlug!: string;
  @ApiProperty({ example: 'BP-1-A1234' }) @IsString() plateNumber!: string;
  @ApiProperty({ example: 'Hyundai Aura' }) @IsString() makeModel!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() color?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() year?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() countryCode?: string;
  @ApiPropertyOptional({ enum: ['owned', 'leased', 'fleet'] }) @IsOptional() @IsString() ownershipType?: 'owned' | 'leased' | 'fleet';
  @ApiPropertyOptional() @IsOptional() @IsString() insuranceExpiry?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() registrationExpiry?: string;
  @ApiPropertyOptional() @IsOptional() @IsArray() eligibleRegionSlugs?: string[];
}

export class ToggleOnlineDto {
  @ApiProperty({ enum: [DriverOnlineStatus.ONLINE, DriverOnlineStatus.OFFLINE] })
  @IsEnum([DriverOnlineStatus.ONLINE, DriverOnlineStatus.OFFLINE])
  onlineStatus!: DriverOnlineStatus;

  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(-90) @Max(90) latitude?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(-180) @Max(180) longitude?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() vehicleId?: string;
}

export class DriverLocationPingDto {
  @ApiProperty() @IsNumber() @Min(-90) @Max(90) latitude!: number;
  @ApiProperty() @IsNumber() @Min(-180) @Max(180) longitude!: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(360) heading?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(80) speedMps?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() recordedAt?: string;
}

export class VerifyRideOtpDto {
  @ApiProperty({ example: '4826' }) @IsString() @Matches(/^\d{4}$/) otp!: string;
}

export class CompleteRideDto {
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) actualDistanceMeters?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) actualDurationSeconds?: number;
}

export class RequestPayoutDto {
  @ApiProperty({ example: 50000 }) @IsInt() @Min(100) amountMinor!: number;
  @ApiPropertyOptional() @IsOptional() @IsString() currencyCode?: string = 'BTN';
  @ApiPropertyOptional() @IsOptional() @IsString() bankAccountLast4?: string;
}

@Injectable()
export class DriversService {
  constructor(
    @InjectModel(Driver.name) private readonly driverModel: Model<DriverDocument>,
    @InjectModel(DriverVerificationDoc.name) private readonly docModel: Model<DriverVerificationDocDocument>,
    @InjectModel(Vehicle.name) private readonly vehicleModel: Model<VehicleDocument>,
    @InjectModel(VehicleCategory.name) private readonly vehicleCatModel: Model<VehicleCategoryDocument>,
    @InjectModel(DriverLocation.name) private readonly driverLocModel: Model<DriverLocationDocument>,
    @InjectModel(DriverLocationHistory.name) private readonly locHistoryModel: Model<DriverLocationHistoryDocument>,
    @InjectModel(Ride.name) private readonly rideModel: Model<RideDocument>,
    @InjectModel(RideDispatchOffer.name) private readonly offerModel: Model<RideDispatchOfferDocument>,
    @InjectModel(RideStateEvent.name) private readonly eventModel: Model<RideStateEventDocument>,
    @InjectModel(RideReview.name) private readonly reviewModel: Model<RideReviewDocument>,
    @InjectModel(DriverPayout.name) private readonly payoutModel: Model<DriverPayoutDocument>,
    @InjectModel(ParcelOrder.name) private readonly parcelModel: Model<ParcelOrderDocument>,
    @InjectModel(ParcelDispatchOffer.name) private readonly parcelOfferModel: Model<ParcelDispatchOfferDocument>,
    @InjectModel(AppConfigRecord.name) private readonly configModel: Model<AppConfigRecordDocument>,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    private readonly geo: GeoService,
    private readonly dispatchService: DispatchService,
    private readonly walletLedger: WalletLedgerService,
    private readonly txService: MongoTransactionService,
    private readonly outbox: OutboxService,
    private readonly realtime: RealtimeGateway,
    private readonly storage: StorageProviderService,
    private readonly redis: RedisService,
  ) {}

  async submitOnboardingProfile(driverId: string, dto: DriverProfileOnboardingDto) {
    const fullName = [dto.firstName.trim(), dto.lastName?.trim()].filter(Boolean).join(' ');
    const updated = await this.driverModel.findByIdAndUpdate(
      driverId,
      {
        $set: {
          firstName: dto.firstName.trim(),
          lastName: (dto.lastName || '').trim(),
          fullName,
          ...(dto.email ? { email: dto.email.trim().toLowerCase() } : {}),
          ...(dto.address ? { address: dto.address.trim() } : {}),
          ...(dto.experienceYears !== undefined ? { experienceYears: dto.experienceYears } : {}),
          ...(dto.languages ? { languages: dto.languages } : {}),
          ...(dto.serviceRegionSlug ? { serviceRegionSlug: dto.serviceRegionSlug.toLowerCase() } : {}),
        },
      },
      { new: true },
    );
    if (!updated) throw new DomainException('DRIVER_NOT_FOUND', 'Driver not found.', HttpStatus.NOT_FOUND);
    this.realtime.emitAdminEvent('admin:driver_update', {
      driverId,
      fullName: updated.fullName,
      action: 'profile_updated',
    });
    return updated;
  }

  async updateProfile(driverId: string, dto: UpdateDriverProfileDto): Promise<Record<string, unknown>> {
    const existing = await this.driverModel.findById(driverId).exec();
    if (!existing) throw new DomainException('DRIVER_NOT_FOUND', 'Driver not found.', HttpStatus.NOT_FOUND);
    const nextFirst = dto.firstName !== undefined ? dto.firstName.trim() : existing.firstName;
    const nextLast = dto.lastName !== undefined ? dto.lastName.trim() : existing.lastName;
    const patch: Record<string, unknown> = {
      firstName: nextFirst,
      lastName: nextLast,
      fullName: [nextFirst, nextLast].filter(Boolean).join(' ') || existing.fullName,
    };
    if (dto.email !== undefined) patch.email = dto.email.trim().toLowerCase();
    if (dto.avatarUrl !== undefined) patch.avatarUrl = dto.avatarUrl;
    if (dto.address !== undefined) patch.address = dto.address.trim();
    if (dto.experienceYears !== undefined) patch.experienceYears = dto.experienceYears;
    if (dto.languages !== undefined) patch.languages = dto.languages;
    if (dto.serviceRegionSlug !== undefined) patch.serviceRegionSlug = dto.serviceRegionSlug.toLowerCase();
    if (dto.emergencyContacts !== undefined) patch.emergencyContacts = dto.emergencyContacts.slice(0, 5);
    if (dto.bankAccount !== undefined) {
      const rawNum = String(dto.bankAccount.accountNumberMasked || '');
      const masked = rawNum.length > 4 && !rawNum.includes('*') ? `${'*'.repeat(rawNum.length - 4)}${rawNum.slice(-4)}` : rawNum;
      patch.bankAccount = {
        bankName: dto.bankAccount.bankName || '',
        accountHolderName: dto.bankAccount.accountHolderName || '',
        accountNumberMasked: masked,
        branchCode: dto.bankAccount.branchCode || '',
        verified: false,
      };
    }
    const updated = await this.driverModel.findByIdAndUpdate(driverId, { $set: patch }, { new: true }).lean().exec();
    return { ...updated, id: updated!._id.toString() };
  }

  requestAvatarUploadUrl(driverId: string, mimeType: string, sizeBytes: number) {
    return this.storage.createSignedUpload({ ownerId: driverId, purpose: 'avatar', mimeType, sizeBytes });
  }

  async requestAccountDeletion(driverId: string, reason = 'Driver requested deletion') {
    const drv = await this.driverModel.findById(driverId).exec();
    if (!drv) throw new DomainException('DRIVER_NOT_FOUND', 'Driver not found.', HttpStatus.NOT_FOUND);
    if (drv.activeRideId || drv.activeParcelId) {
      throw new DomainException('DRIVER_ACTIVE_ASSIGNMENT', 'Complete active trips before requesting account deletion.', HttpStatus.CONFLICT);
    }
    await this.driverModel.updateOne(
      { _id: drv._id },
      { $set: { deletionRequestedAt: new Date(), deletionReason: reason, onlineStatus: DriverOnlineStatus.OFFLINE, availabilityState: 'offline' } },
    );
    return { deletionRequested: true, status: 'pending_admin_review' };
  }

  async getKycRequirements(countryCode = 'BT') {
    const cfg = await this.configModel.findOne({ key: 'driver_kyc_requirements' }).lean().exec();
    const map = (cfg?.value || {}) as Record<string, { requiredDocs: string[]; optionalDocs: string[] }>;
    const upper = countryCode.toUpperCase();
    return map[upper] || map.DEFAULT || {
      requiredDocs: ['license', 'national_id', 'driver_photo', 'vehicle_rc', 'insurance'],
      optionalDocs: ['police_clearance', 'commercial_permit', 'vehicle_inspection', 'bank_passbook'],
    };
  }

  async listDriverDocs(driverId: string): Promise<Array<Record<string, unknown>>> {
    const docs = await this.docModel.find({ driverId: new Types.ObjectId(driverId) }).sort({ updatedAt: -1 }).lean().exec();
    const now = Date.now();
    return docs.map((d) => ({
      ...d,
      id: d._id.toString(),
      isExpired: Boolean(d.expiryDate && new Date(d.expiryDate).getTime() <= now),
    }));
  }

  requestDocUploadUrl(driverId: string, mimeType: string, sizeBytes: number) {
    return this.storage.createSignedUpload({ ownerId: driverId, purpose: 'kyc_doc', mimeType, sizeBytes });
  }

  uploadDocumentBase64(driverId: string, mimeType: string, base64Data: string) {
    return this.storage.saveBase64Upload({ ownerId: driverId, purpose: 'kyc_doc', mimeType, base64Data });
  }

  uploadAvatarBase64(driverId: string, mimeType: string, base64Data: string) {
    return this.storage.saveBase64Upload({ ownerId: driverId, purpose: 'avatar', mimeType, base64Data });
  }

  async registerDocument(driverId: string, dto: RegisterDriverDocDto) {
    const masked =
      dto.documentNumber.length > 4
        ? `${'*'.repeat(dto.documentNumber.length - 4)}${dto.documentNumber.slice(-4)}`
        : '****';
    const drvObjId = new Types.ObjectId(driverId);
    const existing = await this.docModel.findOne({ driverId: drvObjId, docType: dto.docType }).exec();
    const doc = existing
      ? await this.docModel.findOneAndUpdate(
          { _id: existing._id },
          {
            $set: {
              documentNumberMasked: masked,
              documentNumberHash: sha256Hex(dto.documentNumber.trim()),
              fileKey: dto.fileKey,
              expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : null,
              verificationStatus: 'pending',
              rejectionReason: null,
            },
            $inc: { resubmissionCount: 1 },
            $push: { reviewHistory: { status: 'resubmitted', rejectionReason: null, reviewedAt: new Date() } },
          },
          { new: true },
        )
      : await this.docModel.create({
          driverId: drvObjId,
          docType: dto.docType,
          documentNumberMasked: masked,
          documentNumberHash: sha256Hex(dto.documentNumber.trim()),
          fileKey: dto.fileKey,
          expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : null,
          verificationStatus: 'pending',
          resubmissionCount: 0,
          reviewHistory: [{ status: 'submitted', rejectionReason: null, reviewedAt: new Date() }],
        });
    await this.driverModel.updateOne(
      { _id: driverId, kycStatus: { $in: [KycStatus.NOT_SUBMITTED, KycStatus.PENDING, KycStatus.REJECTED, KycStatus.EXPIRED] } },
      { $set: { kycStatus: KycStatus.IN_REVIEW, dailyKycStatus: KycStatus.IN_REVIEW } },
    );
    this.realtime.emitAdminEvent('admin:driver_update', {
      driverId,
      docType: dto.docType,
      kycStatus: KycStatus.IN_REVIEW,
      action: 'document_submitted',
    });
    return doc;
  }

  async registerVehicle(driverId: string, dto: RegisterVehicleDto) {
    const category = await this.vehicleCatModel.findOne({ slug: dto.categorySlug.toLowerCase(), isActive: true }).lean().exec();
    if (!category) throw new DomainException('VEHICLE_CATEGORY_NOT_FOUND', 'Invalid vehicle category.', HttpStatus.BAD_REQUEST);

    const driver = await this.driverModel.findById(driverId).lean().exec();
    const vehicle = await this.vehicleModel.create({
      driverId: new Types.ObjectId(driverId),
      categorySlug: category.slug,
      countryCode: (dto.countryCode || 'BT').toUpperCase(),
      plateNumber: dto.plateNumber.trim().toUpperCase(),
      makeModel: dto.makeModel.trim(),
      color: dto.color || 'White',
      year: dto.year || 2023,
      seatCapacity: category.passengerCapacity,
      maxCargoKg: category.maxWeightKg,
      maxCargoVolumeCm3: category.maxCargoVolumeCm3,
      maxDimensionsCm: category.maxDimensionsCm,
      ownershipType: dto.ownershipType || 'owned',
      eligibleRegionSlugs: dto.eligibleRegionSlugs || [driver?.serviceRegionSlug || 'thimphu'],
      insuranceExpiry: dto.insuranceExpiry ? new Date(dto.insuranceExpiry) : null,
      registrationExpiry: dto.registrationExpiry ? new Date(dto.registrationExpiry) : null,
      inspectionStatus: 'pending',
    });

    this.realtime.emitAdminEvent('admin:driver_update', {
      driverId,
      vehicleId: vehicle._id.toString(),
      categorySlug: category.slug,
      action: 'vehicle_submitted',
    });
    return vehicle;
  }

  async listVehicles(driverId: string): Promise<Array<Record<string, unknown>>> {
    const list = await this.vehicleModel.find({ driverId: new Types.ObjectId(driverId) }).sort({ createdAt: -1 }).lean().exec();
    return list.map((v) => ({ ...v, id: v._id.toString() }));
  }

  async activateVehicle(driverId: string, vehicleId: string) {
    if (!Types.ObjectId.isValid(vehicleId)) {
      throw new DomainException('INVALID_VEHICLE_ID', 'Invalid vehicle identifier.', HttpStatus.BAD_REQUEST);
    }
    const driver = await this.driverModel.findById(driverId).exec();
    if (!driver) throw new DomainException('DRIVER_NOT_FOUND', 'Driver not found.', HttpStatus.NOT_FOUND);
    if (driver.activeRideId || driver.activeParcelId) {
      throw new DomainException('DRIVER_ACTIVE_ASSIGNMENT', 'Cannot switch active vehicle during an active assignment.', HttpStatus.CONFLICT);
    }
    const veh = await this.vehicleModel.findOne({ _id: new Types.ObjectId(vehicleId), driverId: driver._id, isActive: true }).exec();
    if (!veh) throw new DomainException('VEHICLE_NOT_FOUND', 'Vehicle not found.', HttpStatus.NOT_FOUND);
    if (veh.inspectionStatus !== 'approved') {
      throw new DomainException('VEHICLE_NOT_APPROVED', 'Vehicle inspection must be approved before activation.', HttpStatus.FORBIDDEN);
    }
    const now = Date.now();
    if ((veh.insuranceExpiry && veh.insuranceExpiry.getTime() <= now) || (veh.registrationExpiry && veh.registrationExpiry.getTime() <= now)) {
      throw new DomainException('VEHICLE_DOCUMENT_EXPIRED', 'Vehicle insurance or registration is expired.', HttpStatus.BAD_REQUEST);
    }
    await this.driverModel.updateOne(
      { _id: driver._id },
      { $set: { activeVehicleId: veh._id }, $addToSet: { eligibleCategorySlugs: veh.categorySlug } },
    );
    return { activeVehicleId: veh._id.toString(), categorySlug: veh.categorySlug };
  }

  async getMe(driverId: string): Promise<Record<string, unknown>> {
    const driver = await this.driverModel.findById(driverId).lean().exec();
    if (!driver) throw new DomainException('DRIVER_NOT_FOUND', 'Driver not found.', HttpStatus.NOT_FOUND);
    const [vehicles, documents] = await Promise.all([
      this.vehicleModel.find({ driverId: driver._id }).lean().exec(),
      this.docModel.find({ driverId: driver._id }).lean().exec(),
    ]);
    return { ...driver, id: driver._id.toString(), vehicles, documents };
  }

  async toggleOnlineStatus(driverId: string, dto: ToggleOnlineDto): Promise<Record<string, unknown>> {
    const driver = await this.driverModel.findById(driverId).exec();
    if (!driver) throw new DomainException('DRIVER_NOT_FOUND', 'Driver not found.', HttpStatus.NOT_FOUND);

    if (dto.onlineStatus === DriverOnlineStatus.ONLINE || dto.onlineStatus === DriverOnlineStatus.AVAILABLE) {
      if (driver.isSuspended || driver.kycStatus !== KycStatus.APPROVED) {
        throw new DomainException('DRIVER_NOT_APPROVED', 'Approved KYC required to go online.', HttpStatus.FORBIDDEN);
      }
      const now = new Date();
      const expiredDocs = await this.docModel.find({ driverId: driver._id, expiryDate: { $ne: null, $lte: now } }).lean().exec();
      if (expiredDocs.length > 0) {
        await this.docModel.updateMany({ _id: { $in: expiredDocs.map((d) => d._id) } }, { $set: { verificationStatus: 'expired' } });
        await this.driverModel.updateOne({ _id: driver._id }, { $set: { kycStatus: KycStatus.EXPIRED, onlineStatus: DriverOnlineStatus.OFFLINE, availabilityState: 'offline' } });
        throw new DomainException('DRIVER_DOCUMENTS_EXPIRED', 'One or more KYC documents have expired. Please resubmit.', HttpStatus.FORBIDDEN);
      }
      const vehId = dto.vehicleId ? new Types.ObjectId(dto.vehicleId) : driver.activeVehicleId;
      let veh = vehId ? await this.vehicleModel.findOne({ _id: vehId, driverId: driver._id, isActive: true }).lean().exec() : null;
      if (!veh && !dto.vehicleId) {
        veh = await this.vehicleModel.findOne({ driverId: driver._id, inspectionStatus: 'approved', isActive: true }).sort({ createdAt: -1 }).lean().exec();
      }
      if (!veh || veh.inspectionStatus !== 'approved') {
        throw new DomainException('DRIVER_NO_VALID_VEHICLE', 'Active approved vehicle required to go online.', HttpStatus.BAD_REQUEST);
      }
      if ((veh.insuranceExpiry && veh.insuranceExpiry.getTime() <= now.getTime()) || (veh.registrationExpiry && veh.registrationExpiry.getTime() <= now.getTime())) {
        throw new DomainException('VEHICLE_DOCUMENT_EXPIRED', 'Active vehicle insurance or registration is expired.', HttpStatus.BAD_REQUEST);
      }
      if (dto.latitude === undefined || dto.longitude === undefined) {
        throw new DomainException('LOCATION_REQUIRED', 'GPS coordinates are required to go online.', HttpStatus.BAD_REQUEST);
      }
      const region = await this.geo.resolveRegionForPoint(dto.latitude, dto.longitude);
      if (!region) {
        throw new DomainException('REGION_UNSERVICEABLE', 'Current location is outside serviceable LaSO regions.', HttpStatus.UNPROCESSABLE_ENTITY);
      }

      const point = toGeoJsonPoint({ latitude: dto.latitude, longitude: dto.longitude });
      await this.driverModel.updateOne(
        { _id: driver._id },
        {
          $set: {
            onlineStatus: DriverOnlineStatus.ONLINE,
            availabilityState: 'available',
            currentLocation: point,
            locationUpdatedAt: new Date(),
            serviceRegionSlug: region.slug,
            activeVehicleId: veh._id,
          },
        },
      );
      await this.redis.updateDriverGeo(`geo:drivers:${region.slug}`, driver._id.toString(), dto.longitude, dto.latitude);
      this.realtime.emitAdminEvent('admin:driver_update', { driverId: driver._id.toString(), onlineStatus: 'online', availabilityState: 'available', regionSlug: region.slug });
    } else {
      if (driver.activeRideId || driver.activeParcelId) {
        throw new DomainException('DRIVER_ACTIVE_RIDE', 'Cannot go offline while assigned to an active ride or parcel.', HttpStatus.CONFLICT);
      }
      await this.driverModel.updateOne(
        { _id: driver._id },
        { $set: { onlineStatus: DriverOnlineStatus.OFFLINE, availabilityState: 'offline' } },
      );
      await this.redis.removeDriverGeo(`geo:drivers:${driver.serviceRegionSlug}`, driver._id.toString());
      this.realtime.emitAdminEvent('admin:driver_update', { driverId: driver._id.toString(), onlineStatus: 'offline', availabilityState: 'offline', regionSlug: driver.serviceRegionSlug });
    }
    return this.getMe(driverId);
  }

  async updateLocation(driverId: string, dto: DriverLocationPingDto) {
    if (!isValidLatLng(dto.latitude, dto.longitude)) {
      throw new DomainException('INVALID_GPS_COORDINATES', 'Invalid driver GPS coordinates.', HttpStatus.BAD_REQUEST);
    }

    const now = new Date();
    let pingTime = now;
    let stale = false;
    if (dto.recordedAt) {
      const parsed = new Date(dto.recordedAt);
      if (Number.isNaN(parsed.getTime())) {
        throw new DomainException('INVALID_GPS_TIMESTAMP', 'Invalid recordedAt timestamp.', HttpStatus.BAD_REQUEST);
      }
      if (parsed.getTime() > now.getTime() + 120_000) {
        throw new DomainException('FUTURE_GPS_TIMESTAMP', 'GPS timestamp cannot be significantly in the future.', HttpStatus.BAD_REQUEST);
      }
      if (now.getTime() - parsed.getTime() > 5 * 60 * 1000) {
        stale = true;
      }
      pingTime = parsed;
    }

    const point = toGeoJsonPoint({ latitude: dto.latitude, longitude: dto.longitude });
    const h3Index = latLngToCell(dto.latitude, dto.longitude, 8);

    const driver = await this.driverModel.findByIdAndUpdate(
      driverId,
      { $set: { currentLocation: point, currentHeading: dto.heading || 0, locationUpdatedAt: pingTime } },
      { new: true },
    );
    if (!driver) throw new DomainException('DRIVER_NOT_FOUND', 'Driver not found.', HttpStatus.NOT_FOUND);

    await this.driverLocModel.updateOne(
      { driverId: driver._id },
      { $set: { location: point, heading: dto.heading || 0, speedMps: dto.speedMps || 0, h3Index, recordedAt: pingTime } },
      { upsert: true },
    );

    if (driver.serviceRegionSlug) {
      if (driver.onlineStatus === DriverOnlineStatus.ONLINE || driver.onlineStatus === DriverOnlineStatus.ON_TRIP) {
        await this.redis.updateDriverGeo(`geo:drivers:${driver.serviceRegionSlug}`, driver._id.toString(), dto.longitude, dto.latitude);
      } else {
        await this.redis.removeDriverGeo(`geo:drivers:${driver.serviceRegionSlug}`, driver._id.toString());
      }
    }

    let distanceRemainingMeters: number | undefined;
    let etaSeconds: number | undefined;
    let routeDeviated = false;
    let recalculatedPolyline: string | undefined;
    let isRoadEta = false;

    if (driver.activeRideId) {
      await this.locHistoryModel.create({
        driverId: driver._id,
        rideId: driver.activeRideId,
        location: point,
        heading: dto.heading || 0,
        speedMps: dto.speedMps || 0,
        h3Index,
        recordedAt: pingTime,
      });

      const activeRide = await this.rideModel.findById(driver.activeRideId).lean().exec();
      if (activeRide) {
        const headingToPickup =
          activeRide.statusCode === RideStatusCode.ACCEPTED || activeRide.statusCode === RideStatusCode.DRIVER_ARRIVED;
        const target = headingToPickup
          ? fromGeoJsonPoint(activeRide.pickup.location)
          : fromGeoJsonPoint(activeRide.destination.location);

        // Route deviation check only applies once heading from pickup -> destination and an encoded polyline exists
        if (!headingToPickup && activeRide.encodedPolyline) {
          const decoded = decodePolyline(activeRide.encodedPolyline);
          const offRouteMeters = pointToPolylineDistanceMeters({ latitude: dto.latitude, longitude: dto.longitude }, decoded);
          if (offRouteMeters >= 250) {
            routeDeviated = true;
          }
        }

        const throttleKey = `maps:eta:last:${activeRide._id.toString()}:${headingToPickup ? 'p' : 'd'}`;
        const shouldRefreshRoute = routeDeviated || (await this.redis.setNxPx(throttleKey, '1', 30_000));

        if (shouldRefreshRoute && !stale) {
          const liveRoute = await this.geo
            .estimateRoute(
              {
                pickupLatitude: dto.latitude,
                pickupLongitude: dto.longitude,
                destinationLatitude: target.latitude,
                destinationLongitude: target.longitude,
                vehicleCategorySlug: activeRide.vehicleCategorySlug,
              },
              undefined,
            )
            .catch(() => null);

          if (liveRoute) {
            distanceRemainingMeters = liveRoute.distanceMeters;
            etaSeconds = liveRoute.durationSeconds;
            isRoadEta = liveRoute.isRoadRoute;
            if (routeDeviated && liveRoute.encodedPolyline) {
              recalculatedPolyline = liveRoute.encodedPolyline;
              await this.rideModel.updateOne(
                { _id: activeRide._id },
                {
                  $set: {
                    encodedPolyline: liveRoute.encodedPolyline,
                    routeProvider: liveRoute.provider,
                    isRoadRoute: liveRoute.isRoadRoute,
                  },
                },
              );
            }
          }
        }

        if (distanceRemainingMeters === undefined) {
          const estKm = haversineDistanceKm({ latitude: dto.latitude, longitude: dto.longitude }, target) * 1.35;
          distanceRemainingMeters = Math.round(estKm * 1000);
          const speedMps = dto.speedMps && dto.speedMps > 2 ? dto.speedMps : 7.8; // ~28 km/h default urban speed
          etaSeconds = Math.max(30, Math.round(distanceRemainingMeters / speedMps));
        }
      }

      this.realtime.emitDriverLocationToRide(driver.activeRideId.toString(), {
        rideId: driver.activeRideId.toString(),
        driverId: driver._id.toString(),
        latitude: dto.latitude,
        longitude: dto.longitude,
        heading: dto.heading || 0,
        speedMps: dto.speedMps || 0,
        recordedAt: pingTime.toISOString(),
        distanceRemainingMeters,
        etaSeconds,
        routeDeviated,
        recalculatedPolyline,
        isRoadEta,
        stale,
      });
    } else if (driver.activeParcelId) {
      this.realtime.server?.to(`parcel:${driver.activeParcelId.toString()}`).emit('driver_location', {
        parcelId: driver.activeParcelId.toString(),
        driverId: driver._id.toString(),
        latitude: dto.latitude,
        longitude: dto.longitude,
        heading: dto.heading || 0,
        speedMps: dto.speedMps || 0,
        recordedAt: pingTime.toISOString(),
        stale,
      });
      this.realtime.emitAdminEvent('admin:driver_location', {
        driverId: driver._id.toString(),
        parcelId: driver.activeParcelId.toString(),
        latitude: dto.latitude,
        longitude: dto.longitude,
        heading: dto.heading || 0,
        speedMps: dto.speedMps || 0,
        recordedAt: pingTime.toISOString(),
      });
    } else if (driver.onlineStatus === DriverOnlineStatus.ONLINE) {
      this.realtime.emitAdminEvent('admin:driver_location', {
        driverId: driver._id.toString(),
        latitude: dto.latitude,
        longitude: dto.longitude,
        heading: dto.heading || 0,
        speedMps: dto.speedMps || 0,
        recordedAt: pingTime.toISOString(),
      });
    }

    return {
      ok: true,
      recordedAt: pingTime.toISOString(),
      h3Index,
      stale,
      distanceRemainingMeters,
      etaSeconds,
      routeDeviated,
      recalculatedPolyline,
    };
  }

  async getActiveRide(driverId: string): Promise<Record<string, unknown> | null> {
    const ride = await this.rideModel
      .findOne({ driverId: new Types.ObjectId(driverId), statusCode: { $in: ACTIVE_RIDE_STATUS_CODES } })
      .lean()
      .exec();
    if (!ride) return null;
    const { startOtpHash: _h, startOtpEnc: _e, ...safe } = ride;
    const rider = await this.userModel.findById(ride.userId).select('fullName phoneE164 avatarUrl').lean().exec();
    return {
      ...safe,
      id: ride._id.toString(),
      rider: rider
        ? { id: ride.userId.toString(), fullName: rider.fullName || 'Rider', phoneE164: rider.phoneE164 || '', avatarUrl: rider.avatarUrl || null }
        : null,
    };
  }

  async acceptRide(driverId: string, rideId: string) {
    if (!Types.ObjectId.isValid(rideId)) {
      throw new DomainException('INVALID_RIDE_ID', 'Invalid ride identifier.', HttpStatus.BAD_REQUEST);
    }

    const lockKey = `lock:ride:accept:${rideId}`;
    const acquired = await this.redis.setNxPx(lockKey, driverId, 5000);
    // Authoritative guard remains MongoDB ACID transaction even if Redis lock is busy or unavailable
    try {
      const updated = await this.txService.runInTransaction(async (session) => {
        const drvObjId = new Types.ObjectId(driverId);
        const rideObjId = new Types.ObjectId(rideId);

        const driver = await this.driverModel.findOneAndUpdate(
          {
            _id: drvObjId,
            onlineStatus: DriverOnlineStatus.ONLINE,
            kycStatus: KycStatus.APPROVED,
            isSuspended: false,
            activeRideId: null,
            activeParcelId: null,
          },
          {
            $set: { activeRideId: rideObjId, onlineStatus: DriverOnlineStatus.ON_TRIP, availabilityState: 'on_trip' },
          },
          { new: true, session },
        );
        if (!driver) {
          throw new DomainException('DRIVER_UNAVAILABLE', 'Driver is unavailable or already on an active ride.', HttpStatus.CONFLICT);
        }

        const existingRide = await this.rideModel.findById(rideObjId).session(session).exec();
        if (!existingRide) {
          throw new DomainException('RIDE_NOT_FOUND', 'Ride not found.', HttpStatus.NOT_FOUND);
        }

        if (!driver.eligibleCategorySlugs.includes(existingRide.vehicleCategorySlug)) {
          throw new DomainException('DRIVER_CATEGORY_MISMATCH', 'Driver vehicle category is ineligible for this ride.', HttpStatus.FORBIDDEN);
        }

        const nextSeq = existingRide.sequenceNumber + 1;
        const acceptedRide = await this.rideModel.findOneAndUpdate(
          {
            _id: rideObjId,
            statusCode: RideStatusCode.REQUESTED,
            driverId: null,
          },
          {
            $set: {
              driverId: driver._id,
              vehicleId: driver.activeVehicleId,
              statusCode: RideStatusCode.ACCEPTED,
              statusName: RideStatusName.ACCEPTED,
              acceptedAt: new Date(),
              sequenceNumber: nextSeq,
            },
          },
          { new: true, session },
        );

        if (!acceptedRide) {
          throw new DomainException('RIDE_ALREADY_ASSIGNED', 'Ride was already accepted by another driver or canceled.', HttpStatus.CONFLICT);
        }

        await this.offerModel.updateOne(
          { rideId: rideObjId, driverId: drvObjId, offerStatus: 'sent' },
          { $set: { offerStatus: 'accepted', respondedAt: new Date() } },
          { session },
        );
        await this.offerModel.updateMany(
          { rideId: rideObjId, driverId: { $ne: drvObjId }, offerStatus: 'sent' },
          { $set: { offerStatus: 'superseded', respondedAt: new Date() } },
          { session },
        );

        await this.eventModel.create(
          [
            {
              rideId: acceptedRide._id,
              fromStatusCode: RideStatusCode.REQUESTED,
              toStatusCode: RideStatusCode.ACCEPTED,
              actorType: 'driver',
              actorId: driverId,
              sequenceNumber: nextSeq,
            },
          ],
          { session },
        );

        await this.outbox.enqueue(session, 'ride', acceptedRide._id.toString(), 'ride.status.changed', {
          rideId: acceptedRide._id.toString(),
          userId: acceptedRide.userId.toString(),
          driverId: driver._id.toString(),
          statusCode: RideStatusCode.ACCEPTED,
          statusName: RideStatusName.ACCEPTED,
          sequenceNumber: nextSeq,
        });

        return acceptedRide;
      });

      await this.outbox.flushPending();
      const { startOtpHash: _h, startOtpEnc: _e, ...driverSafe } = updated.toObject();
      return { ...driverSafe, id: updated._id.toString() };
    } finally {
      if (acquired) {
        await this.redis.releaseLock(lockKey, driverId);
      }
    }
  }

  async rejectRide(driverId: string, rideId: string) {
    const updatedOffer = await this.offerModel.findOneAndUpdate(
      { rideId: new Types.ObjectId(rideId), driverId: new Types.ObjectId(driverId), offerStatus: 'sent' },
      { $set: { offerStatus: 'rejected', respondedAt: new Date() } },
      { new: true },
    );
    if (updatedOffer) {
      await this.dispatchService.dispatchWave(rideId, (updatedOffer.waveNumber || 1) + 1).catch(() => undefined);
    }
    return { rejected: true };
  }

  async getPendingOffers(driverId: string): Promise<{
    rideOffers: Array<Record<string, unknown>>;
    parcelOffers: Array<Record<string, unknown>>;
  }> {
    const drvObj = new Types.ObjectId(driverId);
    const now = new Date();
    const [rideOffers, parcelOffers] = await Promise.all([
      this.offerModel.find({ driverId: drvObj, offerStatus: 'sent', expiresAt: { $gt: now } }).sort({ createdAt: -1 }).lean().exec(),
      this.parcelOfferModel.find({ driverId: drvObj, offerStatus: 'sent', expiresAt: { $gt: now } }).sort({ createdAt: -1 }).lean().exec(),
    ]);
    const rideIds = rideOffers.map((o) => o.rideId);
    const parcelIds = parcelOffers.map((o) => o.parcelId);
    const [rides, parcels] = await Promise.all([
      rideIds.length ? this.rideModel.find({ _id: { $in: rideIds }, statusCode: RideStatusCode.REQUESTED, driverId: null }).select('-startOtpHash -startOtpEnc').lean().exec() : [],
      parcelIds.length ? this.parcelModel.find({ _id: { $in: parcelIds }, status: { $in: ['created', 'searching'] }, driverId: null }).select('-pickupOtpHash -pickupOtpEnc -deliveryOtpHash -deliveryOtpEnc').lean().exec() : [],
    ]);
    const rideOfferMap = new Map(rideOffers.map((o) => [o.rideId.toString(), o]));
    const parcelOfferMap = new Map(parcelOffers.map((o) => [o.parcelId.toString(), o]));
    return {
      rideOffers: rides.map((r) => {
        const o = rideOfferMap.get(r._id.toString());
        return {
          ...r,
          id: r._id.toString(),
          rideId: r._id.toString(),
          waveNumber: o?.waveNumber || 1,
          distanceToPickupMeters: o?.distanceToPickupMeters,
          estimatedArrivalSeconds: o?.estimatedArrivalSeconds,
          expiresAt: o?.expiresAt,
          pickup: { address: r.pickup.address, ...fromGeoJsonPoint(r.pickup.location) },
          destination: { address: r.destination.address, ...fromGeoJsonPoint(r.destination.location) },
        };
      }),
      parcelOffers: parcels.map((p) => {
        const o = parcelOfferMap.get(p._id.toString());
        return {
          ...p,
          id: p._id.toString(),
          parcelId: p._id.toString(),
          waveNumber: o?.waveNumber || 1,
          expiresAt: o?.expiresAt,
          pickup: { address: p.pickup.address, ...fromGeoJsonPoint(p.pickup.location) },
          destination: { address: p.destination.address, ...fromGeoJsonPoint(p.destination.location) },
        };
      }),
    };
  }

  async listDriverRides(driverId: string, page = 1, limit = 20): Promise<Record<string, unknown>> {
    const safeLimit = Math.min(Math.max(limit, 1), 100);
    const skip = (Math.max(page, 1) - 1) * safeLimit;
    const filter = { driverId: new Types.ObjectId(driverId) };
    const [items, total] = await Promise.all([
      this.rideModel
        .find(filter)
        .sort({ requestedAt: -1 })
        .skip(skip)
        .limit(safeLimit)
        .select('-startOtpHash -startOtpEnc')
        .lean()
        .exec(),
      this.rideModel.countDocuments(filter),
    ]);
    return { items: items.map((r) => ({ ...r, id: r._id.toString() })), total, page, limit: safeLimit };
  }

  async getDriverRideDetail(driverId: string, rideId: string): Promise<Record<string, unknown>> {
    if (!Types.ObjectId.isValid(rideId)) {
      throw new DomainException('INVALID_RIDE_ID', 'Invalid ride identifier.', HttpStatus.BAD_REQUEST);
    }
    const ride = await this.rideModel.findById(rideId).select('-startOtpHash -startOtpEnc').lean().exec();
    if (!ride || ride.driverId?.toString() !== driverId) {
      throw new DomainException('RIDE_NOT_FOUND', 'Assigned ride not found.', HttpStatus.NOT_FOUND);
    }
    const [events, reviews] = await Promise.all([
      this.eventModel.find({ rideId: ride._id }).sort({ sequenceNumber: 1 }).lean().exec(),
      this.reviewModel.find({ rideId: ride._id }).lean().exec(),
    ]);
    return { ...ride, id: ride._id.toString(), events, reviews };
  }

  async markArrived(driverId: string, rideId: string) {
    const updated = await this.txService.runInTransaction(async (session) => {
      const ride = await this.rideModel.findById(rideId).session(session).exec();
      if (!ride || ride.driverId?.toString() !== driverId) {
        throw new DomainException('RIDE_NOT_FOUND', 'Assigned ride not found.', HttpStatus.NOT_FOUND);
      }
      if (ride.statusCode !== RideStatusCode.ACCEPTED) {
        throw new DomainException('INVALID_RIDE_TRANSITION', 'Driver can only mark arrival from ACCEPTED state.', HttpStatus.CONFLICT);
      }

      const driver = await this.driverModel.findById(driverId).session(session).lean().exec();
      if (driver?.currentLocation) {
        const distKm = haversineDistanceKm(fromGeoJsonPoint(driver.currentLocation), fromGeoJsonPoint(ride.pickup.location));
        if (distKm > 1.0) {
          throw new DomainException('TOO_FAR_FROM_PICKUP', 'Move closer to pickup point before marking arrived.', HttpStatus.BAD_REQUEST);
        }
      }

      const nextSeq = ride.sequenceNumber + 1;
      const saved = await this.rideModel.findOneAndUpdate(
        { _id: ride._id, statusCode: RideStatusCode.ACCEPTED },
        { $set: { statusCode: RideStatusCode.DRIVER_ARRIVED, statusName: RideStatusName.DRIVER_ARRIVED, arrivedAt: new Date(), sequenceNumber: nextSeq } },
        { new: true, session },
      );
      if (!saved) throw new DomainException('RIDE_STATE_CONFLICT', 'Concurrent state change.', HttpStatus.CONFLICT);

      await this.eventModel.create(
        [{ rideId: saved._id, fromStatusCode: RideStatusCode.ACCEPTED, toStatusCode: RideStatusCode.DRIVER_ARRIVED, actorType: 'driver', actorId: driverId, sequenceNumber: nextSeq }],
        { session },
      );
      await this.outbox.enqueue(session, 'ride', saved._id.toString(), 'ride.status.changed', {
        rideId: saved._id.toString(),
        userId: saved.userId.toString(),
        driverId,
        statusCode: RideStatusCode.DRIVER_ARRIVED,
        statusName: RideStatusName.DRIVER_ARRIVED,
        sequenceNumber: nextSeq,
      });
      return saved;
    });
    await this.outbox.flushPending();
    return { rideId: updated._id.toString(), statusCode: updated.statusCode };
  }

  async verifyRideOtp(driverId: string, rideId: string, otp: string) {
    const env = loadEnv();
    const ride = await this.rideModel.findById(rideId).exec();
    if (!ride || ride.driverId?.toString() !== driverId) {
      throw new DomainException('RIDE_NOT_FOUND', 'Assigned ride not found.', HttpStatus.NOT_FOUND);
    }
    if (![RideStatusCode.ACCEPTED, RideStatusCode.DRIVER_ARRIVED].includes(ride.statusCode)) {
      throw new DomainException('INVALID_RIDE_TRANSITION', 'Ride is not awaiting OTP verification.', HttpStatus.CONFLICT);
    }
    if (ride.startOtpAttempts >= 5) {
      throw new DomainException('RIDE_OTP_LOCKED', 'Maximum ride OTP verification attempts exceeded.', HttpStatus.TOO_MANY_REQUESTS);
    }

    const expected = hmacSha256Hex(`ride_otp:${otp.trim()}`, env.OTP_HMAC_SECRET);
    if (!timingSafeEqualHex(ride.startOtpHash, expected)) {
      const bumped = await this.rideModel.findOneAndUpdate(
        { _id: ride._id, startOtpAttempts: { $lt: 5 } },
        { $inc: { startOtpAttempts: 1 } },
        { new: true },
      );
      if (!bumped || bumped.startOtpAttempts >= 5) {
        throw new DomainException('RIDE_OTP_LOCKED', 'Maximum ride OTP verification attempts exceeded.', HttpStatus.TOO_MANY_REQUESTS);
      }
      throw new DomainException('RIDE_OTP_INVALID', 'Incorrect 4-digit ride start OTP.', HttpStatus.UNAUTHORIZED);
    }

    const updated = await this.txService.runInTransaction(async (session) => {
      const nextSeq = ride.sequenceNumber + 1;
      const saved = await this.rideModel.findOneAndUpdate(
        { _id: ride._id, statusCode: { $in: [RideStatusCode.ACCEPTED, RideStatusCode.DRIVER_ARRIVED] } },
        { $set: { statusCode: RideStatusCode.ONGOING, statusName: RideStatusName.ONGOING, startedAt: new Date(), sequenceNumber: nextSeq } },
        { new: true, session },
      );
      if (!saved) throw new DomainException('RIDE_STATE_CONFLICT', 'Concurrent state change.', HttpStatus.CONFLICT);

      await this.eventModel.create(
        [{ rideId: saved._id, fromStatusCode: ride.statusCode, toStatusCode: RideStatusCode.ONGOING, actorType: 'driver', actorId: driverId, sequenceNumber: nextSeq }],
        { session },
      );
      await this.outbox.enqueue(session, 'ride', saved._id.toString(), 'ride.status.changed', {
        rideId: saved._id.toString(),
        userId: saved.userId.toString(),
        driverId,
        statusCode: RideStatusCode.ONGOING,
        statusName: RideStatusName.ONGOING,
        sequenceNumber: nextSeq,
      });
      return saved;
    });

    await this.outbox.flushPending();
    return { rideId: updated._id.toString(), statusCode: updated.statusCode, startedAt: updated.startedAt };
  }

  async completeRide(driverId: string, rideId: string, dto: CompleteRideDto) {
    const updated = await this.txService.runInTransaction(async (session) => {
      const ride = await this.rideModel.findById(rideId).session(session).exec();
      if (!ride || ride.driverId?.toString() !== driverId) {
        throw new DomainException('RIDE_NOT_FOUND', 'Assigned ride not found.', HttpStatus.NOT_FOUND);
      }
      if (ride.statusCode !== RideStatusCode.ONGOING) {
        throw new DomainException('RIDE_NOT_ONGOING', 'Ride must be ONGOING (OTP verified) before completion.', HttpStatus.CONFLICT);
      }

      const actualDistanceMeters = dto.actualDistanceMeters ?? ride.estimatedDistanceMeters;
      const actualDurationSeconds =
        dto.actualDurationSeconds ??
        (ride.startedAt ? Math.max(60, Math.round((Date.now() - ride.startedAt.getTime()) / 1000)) : ride.estimatedDurationSeconds);

      const finalFareMinor = ride.finalFareMinor;
      const platformFeeMinor = ride.platformFeeMinor;
      const driverCutMinor = ride.driverCutMinor;
      const nextSeq = ride.sequenceNumber + 1;

      const saved = await this.rideModel.findOneAndUpdate(
        { _id: ride._id, statusCode: RideStatusCode.ONGOING },
        {
          $set: {
            statusCode: RideStatusCode.COMPLETED,
            statusName: RideStatusName.COMPLETED,
            completedAt: new Date(),
            actualDistanceMeters,
            actualDurationSeconds,
            paymentStatus: PaymentStatus.PAID,
            sequenceNumber: nextSeq,
          },
        },
        { new: true, session },
      );
      if (!saved) throw new DomainException('RIDE_STATE_CONFLICT', 'Concurrent state change.', HttpStatus.CONFLICT);

      await this.walletLedger.settleHeldFareWithCommission(
        saved.userId,
        new Types.ObjectId(driverId),
        saved.quotedFareMinor,
        finalFareMinor,
        platformFeeMinor,
        driverCutMinor,
        saved.currencyCode,
        'ride',
        saved._id.toString(),
        `settle:${saved._id.toString()}`,
        saved.paymentMethod,
        session,
      );

      await this.driverModel.updateOne(
        { _id: driverId },
        { $set: { activeRideId: null, onlineStatus: DriverOnlineStatus.ONLINE, availabilityState: 'available' }, $inc: { totalTrips: 1 } },
        { session },
      );

      await this.userModel.updateOne({ _id: saved.userId }, { $inc: { rewardPoints: 10, coins: 5 } }, { session });

      await this.eventModel.create(
        [
          {
            rideId: saved._id,
            fromStatusCode: RideStatusCode.ONGOING,
            toStatusCode: RideStatusCode.COMPLETED,
            actorType: 'driver',
            actorId: driverId,
            sequenceNumber: nextSeq,
            metadata: { actualDistanceMeters, actualDurationSeconds, finalFareMinor },
          },
        ],
        { session },
      );

      await this.outbox.enqueue(session, 'ride', saved._id.toString(), 'ride.status.changed', {
        rideId: saved._id.toString(),
        userId: saved.userId.toString(),
        driverId,
        statusCode: RideStatusCode.COMPLETED,
        statusName: RideStatusName.COMPLETED,
        finalFareMinor,
        paymentStatus: PaymentStatus.PAID,
        sequenceNumber: nextSeq,
      });

      return saved;
    });

    await this.outbox.flushPending();
    return {
      rideId: updated._id.toString(),
      statusCode: updated.statusCode,
      finalFareMinor: updated.finalFareMinor,
      driverCutMinor: updated.driverCutMinor,
      completedAt: updated.completedAt,
    };
  }

  async cancelRideByDriver(driverId: string, rideId: string, reasonCode = 'DRIVER_UNAVAILABLE') {
    const updated = await this.txService.runInTransaction(async (session) => {
      const ride = await this.rideModel.findById(rideId).session(session).exec();
      if (!ride || ride.driverId?.toString() !== driverId) {
        throw new DomainException('RIDE_NOT_FOUND', 'Assigned ride not found.', HttpStatus.NOT_FOUND);
      }
      if (![RideStatusCode.ACCEPTED, RideStatusCode.DRIVER_ARRIVED].includes(ride.statusCode)) {
        throw new DomainException('CANCEL_NOT_ALLOWED', 'Cannot cancel ride in current state.', HttpStatus.CONFLICT);
      }
      const nextSeq = ride.sequenceNumber + 1;
      const saved = await this.rideModel.findOneAndUpdate(
        { _id: ride._id, statusCode: { $in: [RideStatusCode.ACCEPTED, RideStatusCode.DRIVER_ARRIVED] } },
        {
          $set: {
            statusCode: RideStatusCode.CANCELED_BY_DRIVER,
            statusName: RideStatusName.CANCELED_BY_DRIVER,
            canceledBy: 'driver',
            cancelReasonCode: reasonCode,
            canceledAt: new Date(),
            sequenceNumber: nextSeq,
          },
        },
        { new: true, session },
      );
      if (!saved) throw new DomainException('RIDE_STATE_CONFLICT', 'Concurrent state change.', HttpStatus.CONFLICT);

      if (saved.paymentMethod === 'wallet' && saved.finalFareMinor > 0) {
        await this.walletLedger.releaseHold(
          saved.userId,
          saved.finalFareMinor,
          saved.currencyCode,
          'ride',
          saved._id.toString(),
          `drv_cancel_rel:${saved._id.toString()}`,
          session,
        );
      }

      await this.driverModel.updateOne(
        { _id: driverId },
        { $set: { activeRideId: null, onlineStatus: DriverOnlineStatus.ONLINE, availabilityState: 'available' } },
        { session },
      );

      await this.eventModel.create(
        [{ rideId: saved._id, fromStatusCode: ride.statusCode, toStatusCode: RideStatusCode.CANCELED_BY_DRIVER, actorType: 'driver', actorId: driverId, sequenceNumber: nextSeq, metadata: { reasonCode } }],
        { session },
      );
      await this.outbox.enqueue(session, 'ride', saved._id.toString(), 'ride.status.changed', {
        rideId: saved._id.toString(),
        userId: saved.userId.toString(),
        driverId,
        statusCode: RideStatusCode.CANCELED_BY_DRIVER,
        statusName: RideStatusName.CANCELED_BY_DRIVER,
        canceledBy: 'driver',
        sequenceNumber: nextSeq,
      });
      return saved;
    });

    await this.outbox.flushPending();
    return { rideId: updated._id.toString(), statusCode: updated.statusCode };
  }

  async reviewConsumer(driverId: string, rideId: string, rating: number, comment = '') {
    const ride = await this.rideModel.findById(rideId).exec();
    if (!ride || ride.driverId?.toString() !== driverId || ride.statusCode !== RideStatusCode.COMPLETED) {
      throw new DomainException('REVIEW_NOT_ALLOWED', 'Only completed assigned rides can be reviewed.', HttpStatus.BAD_REQUEST);
    }
    return this.reviewModel.create({
      rideId: ride._id,
      reviewerRole: 'driver',
      reviewerId: new Types.ObjectId(driverId),
      revieweeId: ride.userId,
      rating,
      comment,
    });
  }

  async getEarnings(driverId: string, period: 'daily' | 'weekly' | 'monthly' | 'all' = 'all') {
    const drvObj = new Types.ObjectId(driverId);
    const now = Date.now();
    let sinceDate: Date | null = null;
    if (period === 'daily') sinceDate = new Date(now - 24 * 3600 * 1000);
    else if (period === 'weekly') sinceDate = new Date(now - 7 * 24 * 3600 * 1000);
    else if (period === 'monthly') sinceDate = new Date(now - 30 * 24 * 3600 * 1000);

    const rideFilter: Record<string, unknown> = { driverId: drvObj, statusCode: RideStatusCode.COMPLETED };
    const parcelFilter: Record<string, unknown> = { driverId: drvObj, status: 'delivered' };
    if (sinceDate) {
      rideFilter.completedAt = { $gte: sinceDate };
      parcelFilter.deliveredAt = { $gte: sinceDate };
    }

    const [wallet, completedRides, completedParcels, rideTotals, parcelTotals] = await Promise.all([
      this.walletLedger.getOrCreateWallet('driver', drvObj, 'BTN'),
      this.rideModel
        .find(rideFilter)
        .sort({ completedAt: -1 })
        .limit(50)
        .select('rideNumber currencyCode finalFareMinor platformFeeMinor driverCutMinor paymentMethod completedAt')
        .lean()
        .exec(),
      this.parcelModel
        .find(parcelFilter)
        .sort({ deliveredAt: -1 })
        .limit(50)
        .select('trackingCode currencyCode totalFareMinor platformFeeMinor driverCutMinor paymentMethod deliveredAt')
        .lean()
        .exec(),
      this.rideModel.aggregate([
        { $match: rideFilter },
        {
          $group: {
            _id: null,
            count: { $sum: 1 },
            earnedMinor: { $sum: '$driverCutMinor' },
            commissionMinor: { $sum: '$platformFeeMinor' },
            cashCollectedMinor: { $sum: { $cond: [{ $eq: ['$paymentMethod', 'cash'] }, '$finalFareMinor', 0] } },
          },
        },
      ]),
      this.parcelModel.aggregate([
        { $match: parcelFilter },
        {
          $group: {
            _id: null,
            count: { $sum: 1 },
            earnedMinor: { $sum: { $ifNull: ['$driverCutMinor', 0] } },
            commissionMinor: { $sum: { $ifNull: ['$platformFeeMinor', 0] } },
            cashCollectedMinor: { $sum: { $cond: [{ $eq: ['$paymentMethod', 'cash'] }, { $ifNull: ['$totalFareMinor', 0] }, 0] } },
          },
        },
      ]),
    ]);

    const rAgg = rideTotals[0] || { count: 0, earnedMinor: 0, commissionMinor: 0, cashCollectedMinor: 0 };
    const pAgg = parcelTotals[0] || { count: 0, earnedMinor: 0, commissionMinor: 0, cashCollectedMinor: 0 };
    const rideEarnedMinor = Number(rAgg.earnedMinor || 0);
    const parcelEarnedMinor = Number(pAgg.earnedMinor || 0);
    const commissionTotalMinor = Number(rAgg.commissionMinor || 0) + Number(pAgg.commissionMinor || 0);
    const cashCollectedMinor = Number(rAgg.cashCollectedMinor || 0) + Number(pAgg.cashCollectedMinor || 0);

    return {
      period,
      currencyCode: wallet.currencyCode,
      availableBalanceMinor: wallet.availableBalanceMinor,
      owedCommissionMinor: wallet.owedCommissionMinor,
      recentTripsCount: Number(rAgg.count || 0),
      recentParcelsCount: Number(pAgg.count || 0),
      rideEarnedMinor,
      parcelEarnedMinor,
      recentEarnedMinor: rideEarnedMinor + parcelEarnedMinor,
      commissionTotalMinor,
      cashCollectedMinor,
      trips: completedRides,
      parcels: completedParcels,
    };
  }

  async getPayoutHistory(driverId: string): Promise<Array<Record<string, unknown>>> {
    const payouts = await this.payoutModel.find({ driverId: new Types.ObjectId(driverId) }).sort({ createdAt: -1 }).limit(50).lean().exec();
    return payouts.map((p) => ({ ...p, id: p._id.toString() }));
  }

  async requestPayout(driverId: string, dto: RequestPayoutDto) {
    return this.txService.runInTransaction(async (session) => {
      const drvObj = new Types.ObjectId(driverId);
      const currency = (dto.currencyCode || 'BTN').toUpperCase();
      const wallet = await this.walletLedger.getOrCreateWallet('driver', drvObj, currency, session);
      const idem = `payout:${driverId}:${uuidv4().slice(0, 12)}`;
      await this.walletLedger.debitWallet(
        'driver',
        drvObj,
        dto.amountMinor,
        currency,
        'payout_request',
        'driver_payout',
        idem,
        idem,
        'Driver bank payout requested',
        { ownerType: 'gateway', ownerId: 'bank_payout', accountKind: 'clearing' },
        session,
      );

      const [payout] = await this.payoutModel.create(
        [
          {
            driverId: drvObj,
            walletId: wallet._id,
            amountMinor: dto.amountMinor,
            currencyCode: currency,
            bankAccountLast4: dto.bankAccountLast4 || '0000',
            status: 'queued',
            idempotencyKey: idem,
          },
        ],
        { session },
      );
      return payout;
    });
  }
}

@ApiTags('Driver App')
@ApiBearerAuth()
@Roles(UserRole.DRIVER)
@Controller('api/v1/driver')
export class DriversController {
  constructor(
    private readonly drivers: DriversService,
    private readonly walletLedger: WalletLedgerService,
  ) {}

  @Post('onboarding/profile')
  @ApiOperation({ summary: 'Submit driver onboarding profile & languages' })
  onboardProfile(@CurrentUser() user: AuthenticatedPrincipal, @Body() dto: DriverProfileOnboardingDto) {
    return this.drivers.submitOnboardingProfile(user.userId, dto);
  }

  @Get('kyc/requirements')
  @ApiOperation({ summary: 'Get configurable country-specific driver KYC document checklist' })
  kycRequirements(@Query('countryCode') countryCode?: string) {
    return this.drivers.getKycRequirements(countryCode || 'BT');
  }

  @Get('onboarding/documents')
  @ApiOperation({ summary: 'List uploaded driver KYC documents, expiry state and review history' })
  listDocs(@CurrentUser() user: AuthenticatedPrincipal): Promise<Array<Record<string, unknown>>> {
    return this.drivers.listDriverDocs(user.userId);
  }

  @Post('onboarding/documents/upload-url')
  @ApiOperation({ summary: 'Request pre-signed S3 upload URL for driver KYC document' })
  uploadUrl(@CurrentUser() user: AuthenticatedPrincipal, @Body() body: { mimeType: string; sizeBytes: number }) {
    return this.drivers.requestDocUploadUrl(user.userId, body.mimeType, body.sizeBytes);
  }

  @Post('onboarding/documents/upload')
  @ApiOperation({ summary: 'Upload driver KYC document binary (base64) to local/S3 storage' })
  uploadDocDirect(@CurrentUser() user: AuthenticatedPrincipal, @Body() body: { mimeType: string; base64Data: string }) {
    return this.drivers.uploadDocumentBase64(user.userId, body.mimeType, body.base64Data);
  }

  @Post('onboarding/documents')
  @ApiOperation({ summary: 'Register or resubmit driver KYC document metadata' })
  registerDoc(@CurrentUser() user: AuthenticatedPrincipal, @Body() dto: RegisterDriverDocDto) {
    return this.drivers.registerDocument(user.userId, dto);
  }

  @Get('vehicles')
  @ApiOperation({ summary: 'List driver registered vehicles' })
  listVehicles(@CurrentUser() user: AuthenticatedPrincipal): Promise<Array<Record<string, unknown>>> {
    return this.drivers.listVehicles(user.userId);
  }

  @Post('onboarding/vehicles')
  @ApiOperation({ summary: 'Register driver vehicle & category eligibility' })
  registerVehicle(@CurrentUser() user: AuthenticatedPrincipal, @Body() dto: RegisterVehicleDto) {
    return this.drivers.registerVehicle(user.userId, dto);
  }

  @Patch('vehicles/:vehicleId/activate')
  @ApiOperation({ summary: 'Select active approved vehicle for receiving dispatches' })
  activateVehicle(@CurrentUser() user: AuthenticatedPrincipal, @Param('vehicleId') vehicleId: string) {
    return this.drivers.activateVehicle(user.userId, vehicleId);
  }

  @Get('me')
  @ApiOperation({ summary: 'Get authenticated driver profile, KYC status and vehicles' })
  getMe(@CurrentUser() user: AuthenticatedPrincipal): Promise<Record<string, unknown>> {
    return this.drivers.getMe(user.userId);
  }

  @Patch('me')
  @ApiOperation({ summary: 'Update driver profile, address, emergency contacts, languages and bank info' })
  updateMe(@CurrentUser() user: AuthenticatedPrincipal, @Body() dto: UpdateDriverProfileDto): Promise<Record<string, unknown>> {
    return this.drivers.updateProfile(user.userId, dto);
  }

  @Post('me/avatar/upload-url')
  @ApiOperation({ summary: 'Request pre-signed upload URL for driver profile avatar' })
  avatarUrl(@CurrentUser() user: AuthenticatedPrincipal, @Body() body: { mimeType: string; sizeBytes: number }) {
    return this.drivers.requestAvatarUploadUrl(user.userId, body.mimeType, body.sizeBytes);
  }

  @Post('me/avatar/upload')
  @ApiOperation({ summary: 'Upload driver profile avatar (base64) to storage' })
  avatarDirect(@CurrentUser() user: AuthenticatedPrincipal, @Body() body: { mimeType: string; base64Data: string }) {
    return this.drivers.uploadAvatarBase64(user.userId, body.mimeType, body.base64Data);
  }

  @Post('me/deletion-request')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request driver account deletion for administrator review' })
  requestDeletion(@CurrentUser() user: AuthenticatedPrincipal, @Body() body: { reason?: string }) {
    return this.drivers.requestAccountDeletion(user.userId, body?.reason);
  }

  @Patch('me/status')
  @ApiOperation({ summary: 'Toggle driver online/offline status (enforcing KYC, expiry, vehicle & region)' })
  toggleStatus(@CurrentUser() user: AuthenticatedPrincipal, @Body() dto: ToggleOnlineDto): Promise<Record<string, unknown>> {
    return this.drivers.toggleOnlineStatus(user.userId, dto);
  }

  @Post('me/location')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Ingest driver GPS ping, update Redis GEO / MongoDB 2dsphere & broadcast to active ride' })
  pingLocation(@CurrentUser() user: AuthenticatedPrincipal, @Body() dto: DriverLocationPingDto) {
    return this.drivers.updateLocation(user.userId, dto);
  }

  @Get('offers')
  @ApiOperation({ summary: 'Get active pending ride and parcel dispatch offers' })
  offers(@CurrentUser() user: AuthenticatedPrincipal): Promise<{
    rideOffers: Array<Record<string, unknown>>;
    parcelOffers: Array<Record<string, unknown>>;
  }> {
    return this.drivers.getPendingOffers(user.userId);
  }

  @Get('rides/active')
  @ApiOperation({ summary: 'Get driver currently assigned ride' })
  activeRide(@CurrentUser() user: AuthenticatedPrincipal): Promise<Record<string, unknown> | null> {
    return this.drivers.getActiveRide(user.userId);
  }

  @Get('rides')
  @ApiOperation({ summary: 'List driver ride history' })
  rides(@CurrentUser() user: AuthenticatedPrincipal, @Query('page') page?: string, @Query('limit') limit?: string): Promise<Record<string, unknown>> {
    return this.drivers.listDriverRides(user.userId, Number(page) || 1, Number(limit) || 20);
  }

  @Get('rides/:rideId')
  @ApiOperation({ summary: 'Get assigned/completed ride details, receipt and timeline' })
  rideDetail(@CurrentUser() user: AuthenticatedPrincipal, @Param('rideId') rideId: string): Promise<Record<string, unknown>> {
    return this.drivers.getDriverRideDetail(user.userId, rideId);
  }

  @Post('rides/:rideId/accept')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Atomically accept ride offer using MongoDB transaction lock' })
  accept(@CurrentUser() user: AuthenticatedPrincipal, @Param('rideId') rideId: string) {
    return this.drivers.acceptRide(user.userId, rideId);
  }

  @Post('rides/:rideId/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reject ride dispatch offer' })
  reject(@CurrentUser() user: AuthenticatedPrincipal, @Param('rideId') rideId: string) {
    return this.drivers.rejectRide(user.userId, rideId);
  }

  @Post('rides/:rideId/arrived')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark driver arrived at pickup location' })
  arrived(@CurrentUser() user: AuthenticatedPrincipal, @Param('rideId') rideId: string) {
    return this.drivers.markArrived(user.userId, rideId);
  }

  @Post('rides/:rideId/verify-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify rider 4-digit start OTP and transition ride to ONGOING' })
  verifyOtp(@CurrentUser() user: AuthenticatedPrincipal, @Param('rideId') rideId: string, @Body() dto: VerifyRideOtpDto) {
    return this.drivers.verifyRideOtp(user.userId, rideId, dto.otp);
  }

  @Post('rides/:rideId/complete')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Complete trip and atomically settle earnings/wallet ledger' })
  complete(@CurrentUser() user: AuthenticatedPrincipal, @Param('rideId') rideId: string, @Body() dto: CompleteRideDto) {
    return this.drivers.completeRide(user.userId, rideId, dto);
  }

  @Post('rides/:rideId/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Driver cancel assigned pre-trip ride' })
  cancel(@CurrentUser() user: AuthenticatedPrincipal, @Param('rideId') rideId: string, @Body() body: { reasonCode?: string }) {
    return this.drivers.cancelRideByDriver(user.userId, rideId, body?.reasonCode);
  }

  @Post('rides/:rideId/review')
  @ApiOperation({ summary: 'Rate consumer on completed ride' })
  review(@CurrentUser() user: AuthenticatedPrincipal, @Param('rideId') rideId: string, @Body() body: { rating: number; comment?: string }) {
    return this.drivers.reviewConsumer(user.userId, rideId, body.rating, body.comment);
  }

  @Get('earnings')
  @ApiOperation({ summary: 'View driver ride & parcel earnings and commission summary by period' })
  earnings(@CurrentUser() user: AuthenticatedPrincipal, @Query('period') period?: 'daily' | 'weekly' | 'monthly' | 'all') {
    return this.drivers.getEarnings(user.userId, period || 'all');
  }

  @Get('wallet')
  @ApiOperation({ summary: 'View driver wallet ledger balance and transaction history' })
  wallet(@CurrentUser() user: AuthenticatedPrincipal, @Query('currency') currency?: string) {
    return this.walletLedger.getWalletSummary('driver', user.userId, currency || 'BTN');
  }

  @Get('payouts')
  @ApiOperation({ summary: 'View driver payout request history' })
  payouts(@CurrentUser() user: AuthenticatedPrincipal): Promise<Array<Record<string, unknown>>> {
    return this.drivers.getPayoutHistory(user.userId);
  }

  @Post('payouts')
  @ApiOperation({ summary: 'Request driver bank payout' })
  payout(@CurrentUser() user: AuthenticatedPrincipal, @Body() dto: RequestPayoutDto) {
    return this.drivers.requestPayout(user.userId, dto);
  }
}

@Module({
  imports: [GeoModule, WalletModule, DispatchModule],
  controllers: [DriversController],
  providers: [DriversService],
  exports: [DriversService],
})
export class DriversModule {}
