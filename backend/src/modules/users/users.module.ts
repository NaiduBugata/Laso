import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Injectable,
  Module,
  Param,
  Patch,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsEnum, IsNumber, IsOptional, IsString, Length, Max, Min } from 'class-validator';
import { FastifyRequest } from 'fastify';
import { Model, Types } from 'mongoose';
import { AuthenticatedPrincipal, CurrentUser, Roles } from '../../common/decorators/auth.decorators';
import { DomainException } from '../../common/filters/http-exception.filter';
import { normalizeAndValidatePhone } from '../../common/utils/phone.util';
import {
  ACTIVE_RIDE_STATUS_CODES,
  ParcelStatus,
  SupportedLocale,
  UserRole,
} from '../../contracts/enums';
import { fromGeoJsonPoint, toGeoJsonPoint } from '../../contracts/geo.types';
import { MongoTransactionService } from '../../database/database.module';
import {
  EmergencyContact,
  EmergencyContactDocument,
  RecentDestination,
  RecentDestinationDocument,
  SavedPlace,
  SavedPlaceDocument,
  User,
  UserConsent,
  UserConsentDocument,
  UserDevice,
  UserDeviceDocument,
  UserDocument,
  UserSession,
  UserSessionDocument,
} from '../../database/schemas/auth-user.schemas';
import { Ride, RideDocument } from '../../database/schemas/rides-dispatch.schemas';
import { ParcelOrder, ParcelOrderDocument } from '../../database/schemas/parcel-logistics.schemas';
import { Wallet, WalletDocument } from '../../database/schemas/financials.schemas';
import { RidePass, RidePassDocument } from '../../database/schemas/pricing-promo-rewards.schemas';
import { StorageProviderService } from '../../integrations/storage/storage.service';

export class UpdateProfileDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 80) firstName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(0, 80) lastName?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;
  @ApiPropertyOptional({ enum: Object.values(SupportedLocale) }) @IsOptional() @IsEnum(SupportedLocale) preferredLocale?: SupportedLocale;
  @ApiPropertyOptional() @IsOptional() @IsString() avatarUrl?: string;
}

export class RegisterDeviceDto {
  @ApiProperty() @IsString() deviceUuid!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() platform?: 'android' | 'ios' | 'web';
  @ApiPropertyOptional() @IsOptional() @IsString() osVersion?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() appVersion?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() fcmToken?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() apnsToken?: string;
}

export class RecordConsentDto {
  @ApiProperty({ enum: ['terms', 'privacy', 'data_safety', 'marketing'] })
  @IsString()
  documentType!: 'terms' | 'privacy' | 'data_safety' | 'marketing';

  @ApiProperty() @IsString() documentVersion!: string;
  @ApiProperty() @IsBoolean() accepted!: boolean;
}

export class UpsertSavedPlaceDto {
  @ApiPropertyOptional() @IsOptional() @IsString() id?: string;

  @ApiProperty({ enum: ['home', 'work', 'custom'] })
  @IsString()
  label!: 'home' | 'work' | 'custom';

  @ApiPropertyOptional() @IsOptional() @IsString() customName?: string;
  @ApiProperty() @IsString() addressText!: string;
  @ApiProperty() @IsNumber() @Min(-90) @Max(90) latitude!: number;
  @ApiProperty() @IsNumber() @Min(-180) @Max(180) longitude!: number;
  @ApiPropertyOptional() @IsOptional() @IsString() placeId?: string;
}

export class AddRecentDestinationDto {
  @ApiProperty() @IsString() name!: string;
  @ApiProperty() @IsString() addressText!: string;
  @ApiProperty() @IsNumber() @Min(-90) @Max(90) latitude!: number;
  @ApiProperty() @IsNumber() @Min(-180) @Max(180) longitude!: number;
  @ApiPropertyOptional() @IsOptional() @IsString() placeId?: string;
}

export class AddEmergencyContactDto {
  @ApiProperty() @IsString() @Length(1, 100) name!: string;
  @ApiProperty() @IsString() phone!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() countryCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() relationship?: string;
}

export class AvatarUploadRequestDto {
  @ApiProperty({ example: 'image/jpeg' }) @IsString() mimeType!: string;
  @ApiProperty({ example: 102400 }) @IsNumber() sizeBytes!: number;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(UserDevice.name) private readonly deviceModel: Model<UserDeviceDocument>,
    @InjectModel(UserSession.name) private readonly sessionModel: Model<UserSessionDocument>,
    @InjectModel(UserConsent.name) private readonly consentModel: Model<UserConsentDocument>,
    @InjectModel(SavedPlace.name) private readonly savedPlaceModel: Model<SavedPlaceDocument>,
    @InjectModel(RecentDestination.name) private readonly recentDestModel: Model<RecentDestinationDocument>,
    @InjectModel(EmergencyContact.name) private readonly emergencyModel: Model<EmergencyContactDocument>,
    @InjectModel(Wallet.name) private readonly walletModel: Model<WalletDocument>,
    @InjectModel(RidePass.name) private readonly ridePassModel: Model<RidePassDocument>,
    @InjectModel(Ride.name) private readonly rideModel: Model<RideDocument>,
    @InjectModel(ParcelOrder.name) private readonly parcelModel: Model<ParcelOrderDocument>,
    private readonly txService: MongoTransactionService,
    private readonly storage: StorageProviderService,
  ) {}

  async getMe(userId: string) {
    const uid = new Types.ObjectId(userId);
    const user = await this.userModel.findOne({ _id: uid, deletedAt: null }).lean().exec();
    if (!user) throw new DomainException('USER_NOT_FOUND', 'User not found.', HttpStatus.NOT_FOUND);

    const [wallet, activePass, totalRides] = await Promise.all([
      this.walletModel.findOne({ ownerType: 'user', ownerId: uid, currencyCode: 'BTN' }).lean().exec(),
      this.ridePassModel
        .findOne({ userId: uid, status: 'active', expiresAt: { $gt: new Date() }, remainingRides: { $gt: 0 } })
        .lean()
        .exec(),
      this.rideModel.countDocuments({ userId: uid }).exec(),
    ]);

    return {
      id: user._id.toString(),
      _id: user._id.toString(),
      publicId: user.publicId,
      phoneE164: user.phoneE164,
      mobile: user.phoneE164,
      countryCode: user.countryCode,
      callingCode: user.callingCode,
      firstName: user.firstName,
      lastName: user.lastName,
      fullName: user.fullName,
      name: user.fullName,
      email: user.email || '',
      avatarUrl: user.avatarUrl || null,
      preferredLocale: user.preferredLocale,
      referralCode: user.referralCode,
      rewardPoints: user.rewardPoints,
      coins: user.coins,
      status: user.status,
      totalRides,
      wallet: wallet
        ? {
            currencyCode: wallet.currencyCode,
            availableBalanceMinor: wallet.availableBalanceMinor,
            heldBalanceMinor: wallet.heldBalanceMinor,
          }
        : { currencyCode: 'BTN', availableBalanceMinor: 0, heldBalanceMinor: 0 },
      ridePass: activePass
        ? {
            id: activePass._id.toString(),
            planCode: activePass.planCode,
            discountPct: activePass.discountPct,
            remainingRides: activePass.remainingRides,
            expiresAt: activePass.expiresAt,
          }
        : null,
    };
  }

  async updateMe(userId: string, dto: UpdateProfileDto) {
    const uid = new Types.ObjectId(userId);
    const current = await this.userModel.findOne({ _id: uid, deletedAt: null }).exec();
    if (!current) throw new DomainException('USER_NOT_FOUND', 'User not found.', HttpStatus.NOT_FOUND);

    const updates: Record<string, unknown> = {};
    if (dto.firstName !== undefined) updates.firstName = dto.firstName.trim();
    if (dto.lastName !== undefined) updates.lastName = dto.lastName.trim();
    if (dto.firstName !== undefined || dto.lastName !== undefined) {
      const f = (updates.firstName as string) ?? current.firstName;
      const l = (updates.lastName as string) ?? current.lastName;
      updates.fullName = [f, l].filter(Boolean).join(' ') || current.fullName;
    }
    if (dto.email !== undefined) updates.email = dto.email.trim().toLowerCase();
    if (dto.preferredLocale !== undefined) updates.preferredLocale = dto.preferredLocale;
    if (dto.avatarUrl !== undefined) updates.avatarUrl = dto.avatarUrl;

    await this.userModel.updateOne({ _id: uid }, { $set: updates });
    return this.getMe(userId);
  }

  async requestDeletion(userId: string) {
    const uid = new Types.ObjectId(userId);
    const [activeRide, activeParcel, wallet] = await Promise.all([
      this.rideModel.findOne({ userId: uid, statusCode: { $in: ACTIVE_RIDE_STATUS_CODES } }).lean().exec(),
      this.parcelModel.findOne({
        userId: uid,
        status: { $in: [ParcelStatus.CREATED, ParcelStatus.SEARCHING, ParcelStatus.MATCHED, ParcelStatus.PICKED_UP, ParcelStatus.IN_TRANSIT] },
      }).lean().exec(),
      this.walletModel.findOne({ ownerType: 'user', ownerId: uid }).lean().exec(),
    ]);

    if (activeRide || activeParcel) {
      throw new DomainException('ACCOUNT_DELETE_BLOCKED_ACTIVE_ORDER', 'Complete or cancel active rides and parcels before deleting your account.', HttpStatus.CONFLICT);
    }
    if (wallet && wallet.heldBalanceMinor > 0) {
      throw new DomainException('ACCOUNT_DELETE_BLOCKED_HELD_FUNDS', 'Account has pending wallet holds.', HttpStatus.CONFLICT);
    }

    await this.txService.runInTransaction(async (session) => {
      await this.userModel.updateOne(
        { _id: uid },
        {
          $set: {
            status: 'deleted',
            deletedAt: new Date(),
            firstName: 'Deleted',
            lastName: 'User',
            fullName: 'Deleted User',
            email: null,
            avatarUrl: null,
          },
        },
        { session },
      );
      await this.sessionModel.updateMany(
        { userId: uid, revokedAt: null },
        { $set: { revokedAt: new Date(), revokeReason: 'account_deleted' } },
        { session },
      );
    });
    return { deleted: true };
  }

  requestAvatarUploadUrl(userId: string, dto: AvatarUploadRequestDto) {
    try {
      return this.storage.createSignedUpload({
        ownerId: userId,
        purpose: 'avatar',
        mimeType: dto.mimeType,
        sizeBytes: dto.sizeBytes,
      });
    } catch (err) {
      throw new DomainException('UPLOAD_VALIDATION_FAILED', (err as Error).message, HttpStatus.BAD_REQUEST);
    }
  }

  async registerDevice(userId: string, role: UserRole, dto: RegisterDeviceDto) {
    const doc = await this.deviceModel.findOneAndUpdate(
      { userId: new Types.ObjectId(userId), role, deviceUuid: dto.deviceUuid },
      {
        $set: {
          platform: dto.platform || 'android',
          osVersion: dto.osVersion || '',
          appVersion: dto.appVersion || '',
          fcmToken: dto.fcmToken ?? null,
          apnsToken: dto.apnsToken ?? null,
          lastSeenAt: new Date(),
          isActive: true,
        },
      },
      { upsert: true, new: true },
    );
    return { deviceId: doc._id.toString(), isActive: doc.isActive };
  }

  async recordConsent(userId: string, dto: RecordConsentDto, ipAddress: string) {
    const doc = await this.consentModel.create({
      userId: new Types.ObjectId(userId),
      documentType: dto.documentType,
      documentVersion: dto.documentVersion,
      accepted: dto.accepted,
      ipAddress,
      acceptedAt: new Date(),
    });
    return { id: doc._id.toString(), acceptedAt: doc.acceptedAt };
  }

  async listSavedPlaces(userId: string) {
    const docs = await this.savedPlaceModel.find({ userId: new Types.ObjectId(userId) }).sort({ updatedAt: -1 }).lean().exec();
    return docs.map((d) => ({
      id: d._id.toString(),
      label: d.label,
      customName: d.customName,
      addressText: d.addressText,
      ...fromGeoJsonPoint(d.location),
      placeId: d.placeId,
    }));
  }

  async upsertSavedPlace(userId: string, dto: UpsertSavedPlaceDto) {
    const uid = new Types.ObjectId(userId);
    const point = toGeoJsonPoint({ latitude: dto.latitude, longitude: dto.longitude });
    const normalizedLabel: 'home' | 'work' | 'custom' =
      dto.label === 'home' || dto.label === 'work' ? dto.label : 'custom';
    const trimmedName = (dto.customName || normalizedLabel).trim() || normalizedLabel;
    const trimmedAddress = dto.addressText.trim();
    if (!trimmedAddress) {
      throw new DomainException('ADDRESS_REQUIRED', 'Address text is required.', HttpStatus.BAD_REQUEST);
    }

    let filter: Record<string, unknown>;
    if (dto.id) {
      if (!Types.ObjectId.isValid(dto.id)) {
        throw new DomainException('PLACE_NOT_FOUND', 'Saved place not found.', HttpStatus.NOT_FOUND);
      }
      filter = { _id: new Types.ObjectId(dto.id), userId: uid };
    } else if (normalizedLabel === 'home' || normalizedLabel === 'work') {
      filter = { userId: uid, label: normalizedLabel };
    } else {
      filter = { _id: new Types.ObjectId(), userId: uid };
    }

    const doc = await this.savedPlaceModel.findOneAndUpdate(
      filter,
      {
        $set: {
          label: normalizedLabel,
          customName: trimmedName,
          addressText: trimmedAddress,
          location: point,
          placeId: dto.placeId || null,
        },
      },
      { upsert: !dto.id, new: true },
    );
    if (!doc) {
      throw new DomainException('PLACE_NOT_FOUND', 'Saved place not found.', HttpStatus.NOT_FOUND);
    }
    return {
      id: doc._id.toString(),
      label: doc.label,
      customName: doc.customName,
      addressText: doc.addressText,
      ...fromGeoJsonPoint(doc.location),
      placeId: doc.placeId,
    };
  }

  async deleteSavedPlace(userId: string, placeId: string) {
    if (!Types.ObjectId.isValid(placeId)) {
      throw new DomainException('PLACE_NOT_FOUND', 'Saved place not found.', HttpStatus.NOT_FOUND);
    }
    const res = await this.savedPlaceModel.deleteOne({
      _id: new Types.ObjectId(placeId),
      userId: new Types.ObjectId(userId),
    });
    if (res.deletedCount === 0) throw new DomainException('PLACE_NOT_FOUND', 'Saved place not found.', HttpStatus.NOT_FOUND);
    return { deleted: true };
  }

  async listRecentDestinations(userId: string) {
    const docs = await this.recentDestModel
      .find({ userId: new Types.ObjectId(userId) })
      .sort({ lastUsedAt: -1 })
      .limit(20)
      .lean()
      .exec();
    return docs.map((d) => ({
      id: d._id.toString(),
      name: d.name,
      addressText: d.addressText,
      ...fromGeoJsonPoint(d.location),
      placeId: d.placeId,
      lastUsedAt: d.lastUsedAt,
    }));
  }

  async addRecentDestination(userId: string, dto: AddRecentDestinationDto) {
    const doc = await this.recentDestModel.findOneAndUpdate(
      { userId: new Types.ObjectId(userId), addressText: dto.addressText },
      {
        $set: {
          name: dto.name,
          location: toGeoJsonPoint({ latitude: dto.latitude, longitude: dto.longitude }),
          placeId: dto.placeId || null,
          lastUsedAt: new Date(),
        },
        $inc: { searchCount: 1 },
      },
      { upsert: true, new: true },
    );
    return { id: doc._id.toString() };
  }

  async listEmergencyContacts(userId: string) {
    const docs = await this.emergencyModel.find({ userId: new Types.ObjectId(userId) }).sort({ createdAt: 1 }).lean().exec();
    return docs.map((d) => ({
      id: d._id.toString(),
      name: d.name,
      phoneE164: d.phoneE164,
      relationship: d.relationship,
      notifyOnSos: d.notifyOnSos,
    }));
  }

  async addEmergencyContact(userId: string, dto: AddEmergencyContactDto) {
    const uid = new Types.ObjectId(userId);
    const count = await this.emergencyModel.countDocuments({ userId: uid });
    if (count >= 5) {
      throw new DomainException('EMERGENCY_CONTACTS_LIMIT', 'Maximum 5 emergency contacts allowed.', HttpStatus.BAD_REQUEST);
    }
    const phone = normalizeAndValidatePhone(dto.phone, dto.countryCode || 'BT');
    if (!phone.valid) {
      throw new DomainException('INVALID_PHONE_NUMBER', 'Invalid emergency contact phone number.', HttpStatus.BAD_REQUEST);
    }
    const doc = await this.emergencyModel.findOneAndUpdate(
      { userId: uid, phoneE164: phone.e164 },
      { $set: { name: dto.name.trim(), relationship: dto.relationship || 'Family', notifyOnSos: true } },
      { upsert: true, new: true },
    );
    return { id: doc._id.toString(), name: doc.name, phoneE164: doc.phoneE164, relationship: doc.relationship };
  }

  async deleteEmergencyContact(userId: string, contactId: string) {
    const res = await this.emergencyModel.deleteOne({
      _id: new Types.ObjectId(contactId),
      userId: new Types.ObjectId(userId),
    });
    if (res.deletedCount === 0) throw new DomainException('CONTACT_NOT_FOUND', 'Emergency contact not found.', HttpStatus.NOT_FOUND);
    return { deleted: true };
  }
}

@ApiTags('Users')
@ApiBearerAuth()
@Roles(UserRole.CONSUMER)
@Controller('api/v1/users/me')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'Get authenticated consumer profile, wallet and active Ride Pass' })
  getMe(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.users.getMe(user.userId);
  }

  @Patch()
  @ApiOperation({ summary: 'Update consumer profile and preferred locale' })
  updateMe(@CurrentUser() user: AuthenticatedPrincipal, @Body() dto: UpdateProfileDto) {
    return this.users.updateMe(user.userId, dto);
  }

  @Delete()
  @ApiOperation({ summary: 'Delete/anonymize consumer account (blocked if active order or held funds exist)' })
  deleteMe(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.users.requestDeletion(user.userId);
  }

  @Post('avatar/upload-url')
  @ApiOperation({ summary: 'Request pre-signed S3 upload URL for profile avatar' })
  avatarUrl(@CurrentUser() user: AuthenticatedPrincipal, @Body() dto: AvatarUploadRequestDto) {
    return this.users.requestAvatarUploadUrl(user.userId, dto);
  }

  @Post('devices')
  @ApiOperation({ summary: 'Register/refresh device FCM or APNs push token' })
  registerDevice(@CurrentUser() user: AuthenticatedPrincipal, @Body() dto: RegisterDeviceDto) {
    return this.users.registerDevice(user.userId, user.role, dto);
  }

  @Post('consents')
  @ApiOperation({ summary: 'Record versioned legal consent acceptance' })
  recordConsent(@CurrentUser() user: AuthenticatedPrincipal, @Body() dto: RecordConsentDto, @Req() req: FastifyRequest) {
    return this.users.recordConsent(user.userId, dto, req.ip);
  }

  @Get('saved-places')
  @ApiOperation({ summary: 'List saved Home/Work/custom places' })
  listSavedPlaces(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.users.listSavedPlaces(user.userId);
  }

  @Put('saved-places')
  @ApiOperation({ summary: 'Upsert saved Home/Work/custom place' })
  upsertSavedPlace(@CurrentUser() user: AuthenticatedPrincipal, @Body() dto: UpsertSavedPlaceDto) {
    return this.users.upsertSavedPlace(user.userId, dto);
  }

  @Patch('saved-places/:placeId')
  @ApiOperation({ summary: 'Update an existing saved place' })
  updateSavedPlace(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('placeId') placeId: string,
    @Body() dto: UpsertSavedPlaceDto,
  ) {
    return this.users.upsertSavedPlace(user.userId, { ...dto, id: placeId });
  }

  @Delete('saved-places/:placeId')
  @ApiOperation({ summary: 'Delete saved place' })
  deleteSavedPlace(@CurrentUser() user: AuthenticatedPrincipal, @Param('placeId') placeId: string) {
    return this.users.deleteSavedPlace(user.userId, placeId);
  }

  @Get('recent-destinations')
  @ApiOperation({ summary: 'List user recent destinations' })
  listRecent(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.users.listRecentDestinations(user.userId);
  }

  @Post('recent-destinations')
  @ApiOperation({ summary: 'Record a recent searched destination' })
  addRecent(@CurrentUser() user: AuthenticatedPrincipal, @Body() dto: AddRecentDestinationDto) {
    return this.users.addRecentDestination(user.userId, dto);
  }

  @Get('emergency-contacts')
  @ApiOperation({ summary: 'List explicitly chosen emergency contacts (max 5)' })
  listEmergency(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.users.listEmergencyContacts(user.userId);
  }

  @Post('emergency-contacts')
  @ApiOperation({ summary: 'Add an explicitly selected emergency contact' })
  addEmergency(@CurrentUser() user: AuthenticatedPrincipal, @Body() dto: AddEmergencyContactDto) {
    return this.users.addEmergencyContact(user.userId, dto);
  }

  @Delete('emergency-contacts/:contactId')
  @ApiOperation({ summary: 'Remove emergency contact' })
  deleteEmergency(@CurrentUser() user: AuthenticatedPrincipal, @Param('contactId') contactId: string) {
    return this.users.deleteEmergencyContact(user.userId, contactId);
  }
}

@Module({
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
