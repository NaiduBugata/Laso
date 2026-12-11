import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Injectable,
  Module,
  Post,
  Req,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsEnum, IsOptional, IsString, Length, Matches } from 'class-validator';
import { FastifyRequest } from 'fastify';
import { Model, Types } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { Secret, TOTP } from 'otpauth';
import {
  AllowOnboardingToken,
  AuthenticatedPrincipal,
  CurrentUser,
  Public,
  Roles,
} from '../../common/decorators/auth.decorators';
import { DomainException } from '../../common/filters/http-exception.filter';
import {
  decryptAesGcm,
  encryptAesGcm,
  generateNumericOtp,
  generateOpaqueToken,
  hashPasswordArgon2id,
  hmacSha256Hex,
  sha256Hex,
  signJwtToken,
  timingSafeEqualHex,
  verifyPasswordArgon2id,
} from '../../common/utils/crypto.util';
import {
  normalizeAndValidatePhone,
  SMS_SUPPORTED_COUNTRIES,
  validateRiderAuthPhoneRestriction,
} from '../../common/utils/phone.util';
import { loadEnv } from '../../config/env.config';
import { ADMIN_ROLES, KycStatus, SupportedLocale, UserRole } from '../../contracts/enums';
import { MongoTransactionService } from '../../database/database.module';
import {
  OtpChallenge,
  OtpChallengeDocument,
  User,
  UserConsent,
  UserConsentDocument,
  UserDevice,
  UserDeviceDocument,
  UserDocument,
  UserSession,
  UserSessionDocument,
} from '../../database/schemas/auth-user.schemas';
import { Driver, DriverDocument } from '../../database/schemas/fleet-geo.schemas';
import { Wallet, WalletDocument } from '../../database/schemas/financials.schemas';
import {
  AdminUser,
  AdminUserDocument,
  AuditLog,
  AuditLogDocument,
  NotificationPreference,
  NotificationPreferenceDocument,
} from '../../database/schemas/comms-support-admin-reliability.schemas';
import { SmsProviderService } from '../../integrations/sms/sms.service';
import { RedisService } from '../../redis/redis.module';
import { RealtimeGateway } from '../realtime/realtime.module';

export class SendOtpDto {
  @ApiProperty({ example: '+97517112233' })
  @IsString()
  phone!: string;

  @ApiPropertyOptional({ example: 'BT', default: 'BT' })
  @IsOptional()
  @IsString()
  @Length(2, 2)
  countryCode?: string = 'BT';

  @ApiPropertyOptional({ enum: ['login', 'register', 'phone_change', 'delete_account'], default: 'login' })
  @IsOptional()
  @IsString()
  purpose?: 'login' | 'register' | 'phone_change' | 'delete_account' = 'login';
}

export class VerifyOtpDto {
  @ApiProperty({ example: '+97517112233' })
  @IsString()
  phone!: string;

  @ApiPropertyOptional({ example: 'BT', default: 'BT' })
  @IsOptional()
  @IsString()
  countryCode?: string = 'BT';

  @ApiProperty({ example: '123456' })
  @IsString()
  @Matches(/^\d{6}$/, { message: 'OTP must be a 6-digit numeric code.' })
  otp!: string;

  @ApiPropertyOptional({ enum: ['login', 'register', 'phone_change', 'delete_account'], default: 'login' })
  @IsOptional()
  @IsString()
  purpose?: 'login' | 'register' | 'phone_change' | 'delete_account' = 'login';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  deviceUuid?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  platform?: 'android' | 'ios' | 'web';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  appVersion?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  fullName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  serviceRegionSlug?: string;
}

export class CompleteRegistrationDto {
  @ApiProperty({ example: 'Tashi' })
  @IsString()
  @Length(1, 80)
  firstName!: string;

  @ApiPropertyOptional({ example: 'Dorji' })
  @IsOptional()
  @IsString()
  @Length(0, 80)
  lastName?: string;

  @ApiPropertyOptional({ example: 'tashi@example.com' })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ enum: Object.values(SupportedLocale), default: SupportedLocale.EN })
  @IsOptional()
  @IsEnum(SupportedLocale)
  preferredLocale?: SupportedLocale = SupportedLocale.EN;

  @ApiProperty({ example: '2026-01' })
  @IsString()
  acceptedTermsVersion!: string;

  @ApiProperty({ example: '2026-01' })
  @IsString()
  acceptedPrivacyVersion!: string;

  @ApiProperty({ example: true })
  @IsBoolean()
  acceptedTerms!: boolean;

  @ApiProperty({ example: true })
  @IsBoolean()
  acceptedPrivacy!: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  referralCode?: string;
}

export class RefreshTokenDto {
  @ApiProperty()
  @IsString()
  refreshToken!: string;
}

export class PasswordRegisterDto {
  @ApiPropertyOptional({ example: 'Tashi Dorji' })
  @IsOptional()
  @IsString()
  @Length(1, 160)
  fullName?: string;

  @ApiPropertyOptional({ example: 'Tashi' })
  @IsOptional()
  @IsString()
  @Length(1, 80)
  firstName?: string;

  @ApiPropertyOptional({ example: 'Dorji' })
  @IsOptional()
  @IsString()
  @Length(0, 80)
  lastName?: string;

  @ApiProperty({ example: '17112233' })
  @IsString()
  phone!: string;

  @ApiPropertyOptional({ example: 'BT', default: 'BT' })
  @IsOptional()
  @IsString()
  @Length(2, 2)
  countryCode?: string = 'BT';

  @ApiProperty({ minLength: 8, maxLength: 128 })
  @IsString()
  @Length(8, 128)
  password!: string;

  @ApiProperty({ minLength: 8, maxLength: 128 })
  @IsString()
  @Length(8, 128)
  confirmPassword!: string;

  @ApiPropertyOptional({ example: 'tashi@example.com' })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ enum: Object.values(SupportedLocale), default: SupportedLocale.EN })
  @IsOptional()
  @IsEnum(SupportedLocale)
  preferredLocale?: SupportedLocale = SupportedLocale.EN;

  @ApiPropertyOptional({ default: '2026-01' })
  @IsOptional()
  @IsString()
  acceptedTermsVersion?: string;

  @ApiPropertyOptional({ default: '2026-01' })
  @IsOptional()
  @IsString()
  acceptedPrivacyVersion?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  acceptedTerms?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  acceptedPrivacy?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  referralCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  serviceRegionSlug?: string;

  @ApiPropertyOptional() @IsOptional() @IsString() deviceUuid?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() platform?: 'android' | 'ios' | 'web';
  @ApiPropertyOptional() @IsOptional() @IsString() appVersion?: string;
}

export class PasswordLoginDto {
  @ApiProperty({ example: '17112233' })
  @IsString()
  phone!: string;

  @ApiPropertyOptional({ example: 'BT', default: 'BT' })
  @IsOptional()
  @IsString()
  @Length(2, 2)
  countryCode?: string = 'BT';

  @ApiProperty()
  @IsString()
  @Length(1, 128)
  password!: string;

  @ApiPropertyOptional() @IsOptional() @IsString() deviceUuid?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() platform?: 'android' | 'ios' | 'web';
  @ApiPropertyOptional() @IsOptional() @IsString() appVersion?: string;
}

export class EnrollPasswordDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(8, 128) currentPassword?: string;
  @ApiProperty({ minLength: 8, maxLength: 128 }) @IsString() @Length(8, 128) newPassword!: string;
  @ApiProperty({ minLength: 8, maxLength: 128 }) @IsString() @Length(8, 128) confirmPassword!: string;
}

export class AdminLoginDto {
  @ApiProperty({ example: 'admin@laso.bt' })
  @IsEmail()
  email!: string;

  @ApiProperty()
  @IsString()
  @Length(8, 128)
  password!: string;

  @ApiPropertyOptional({ example: '123456' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/)
  totpCode?: string;
}

export class ChangeAdminPasswordDto {
  @ApiProperty() @IsString() @Length(8, 128) currentPassword!: string;
  @ApiProperty() @IsString() @Length(12, 128) newPassword!: string;
}

export class VerifyMfaCodeDto {
  @ApiProperty({ example: '123456' }) @IsString() @Matches(/^\d{6}$/) totpCode!: string;
}

export class RequestAdminRecoveryDto {
  @ApiProperty({ example: 'admin@laso.bt' }) @IsEmail() email!: string;
}

export class ConfirmAdminRecoveryDto {
  @ApiProperty() @IsEmail() email!: string;
  @ApiProperty() @IsString() recoveryToken!: string;
  @ApiProperty() @IsString() @Length(12, 128) newPassword!: string;
}

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(Driver.name) private readonly driverModel: Model<DriverDocument>,
    @InjectModel(UserDevice.name) private readonly deviceModel: Model<UserDeviceDocument>,
    @InjectModel(UserSession.name) private readonly sessionModel: Model<UserSessionDocument>,
    @InjectModel(OtpChallenge.name) private readonly otpModel: Model<OtpChallengeDocument>,
    @InjectModel(UserConsent.name) private readonly consentModel: Model<UserConsentDocument>,
    @InjectModel(Wallet.name) private readonly walletModel: Model<WalletDocument>,
    @InjectModel(NotificationPreference.name) private readonly notifPrefModel: Model<NotificationPreferenceDocument>,
    @InjectModel(AdminUser.name) private readonly adminModel: Model<AdminUserDocument>,
    @InjectModel(AuditLog.name) private readonly auditModel: Model<AuditLogDocument>,
    private readonly txService: MongoTransactionService,
    private readonly redis: RedisService,
    private readonly sms: SmsProviderService,
    private readonly realtime: RealtimeGateway,
  ) {}

  private parseTtlToMs(ttl: string): number {
    const m = /^(\d+)([smhd])$/.exec(ttl.trim());
    if (!m) return 30 * 86400 * 1000;
    const val = Number(m[1]);
    const unit = m[2];
    const mult = unit === 's' ? 1000 : unit === 'm' ? 60000 : unit === 'h' ? 3600000 : 86400000;
    return val * mult;
  }

  async sendOtp(dto: SendOtpDto, role: UserRole, ipAddress: string) {
    const env = loadEnv();
    const phone = normalizeAndValidatePhone(dto.phone, dto.countryCode || 'BT');
    if (!phone.valid || !phone.isMobile) {
      throw new DomainException(
        phone.reason || 'INVALID_MOBILE_NUMBER',
        'Please enter a valid mobile number for the selected country.',
        HttpStatus.BAD_REQUEST,
      );
    }

    if (role === UserRole.CONSUMER || role === UserRole.DRIVER) {
      const restriction = validateRiderAuthPhoneRestriction(phone);
      if (!restriction.allowed) {
        throw new DomainException(restriction.code, restriction.message, HttpStatus.BAD_REQUEST);
      }
    }

    if (!SMS_SUPPORTED_COUNTRIES.has(phone.countryCode) && !env.TEST_OTP_MODE) {
      throw new DomainException(
        'OTP_COUNTRY_UNSUPPORTED',
        `OTP SMS delivery is not yet enabled for ${phone.countryCode}.`,
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    const isDevTestOtp = env.NODE_ENV !== 'production' && env.SMS_PROVIDER === 'test' && env.TEST_OTP_MODE;

    // Rate limiting via Redis (prod: phone 3 / 10min, IP 25 / 1h; dev test-OTP: relaxed for E2E verification)
    const phoneCount = await this.redis.incrWithWindow(`rl:otp:phone:${role}:${phone.e164}`, 600);
    if (phoneCount > (isDevTestOtp ? 20 : 3)) {
      throw new DomainException(
        'OTP_RATE_LIMIT_EXCEEDED',
        'Too many OTP requests for this mobile number. Please wait before retrying.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const ipCount = await this.redis.incrWithWindow(`rl:otp:ip:${ipAddress || 'unknown'}`, 3600);
    if (ipCount > (isDevTestOtp ? 120 : 25)) {
      throw new DomainException('IP_RATE_LIMIT_EXCEEDED', 'Too many OTP requests from this network.', HttpStatus.TOO_MANY_REQUESTS);
    }

    // Cooldown check (30s in production, 2s anti-double-tap guard in dev)
    const latest = await this.otpModel
      .findOne({ phoneE164: phone.e164, role, consumedAt: null })
      .sort({ createdAt: -1 })
      .lean()
      .exec();
    const minCooldownMs = isDevTestOtp ? 2000 : 30000;
    if (
      latest &&
      latest.expiresAt.getTime() > Date.now() &&
      Date.now() - new Date((latest as unknown as { createdAt: Date }).createdAt).getTime() < minCooldownMs
    ) {
      throw new DomainException(
        'OTP_COOLDOWN_ACTIVE',
        'Please wait before requesting another verification code.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const otpPlain =
      isDevTestOtp && env.TEST_OTP_FIXED_CODE
        ? env.TEST_OTP_FIXED_CODE
        : generateNumericOtp(6);

    const otpHash = hmacSha256Hex(`${phone.e164}:${role}:${dto.purpose || 'login'}:${otpPlain}`, env.OTP_HMAC_SECRET);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    await this.otpModel.create({
      phoneE164: phone.e164,
      role,
      purpose: dto.purpose || 'login',
      otpHash,
      attempts: 0,
      maxAttempts: 5,
      resendCount: (latest?.resendCount || 0) + 1,
      expiresAt,
      ipAddress,
    });

    const smsRes = await this.sms.sendOtp(phone.e164, otpPlain, phone.countryCode);
    if (!smsRes.delivered) {
      throw new DomainException(
        smsRes.reason || 'SMS_DELIVERY_FAILED',
        'OTP delivery is unavailable until SMS provider credentials are configured.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    return {
      phoneE164: phone.e164,
      countryCode: phone.countryCode,
      callingCode: phone.callingCode,
      expiresInSeconds: 300,
      resendAfterSeconds: 30,
      deliveryProvider: smsRes.provider,
      ...(isDevTestOtp ? { devOtp: otpPlain } : {}),
    };
  }

  async verifyOtp(dto: VerifyOtpDto, role: UserRole, ipAddress: string) {
    const env = loadEnv();
    const phone = normalizeAndValidatePhone(dto.phone, dto.countryCode || 'BT');
    if (!phone.valid || !phone.isMobile) {
      throw new DomainException('INVALID_MOBILE_NUMBER', 'Invalid mobile number.', HttpStatus.BAD_REQUEST);
    }
    if (role === UserRole.CONSUMER || role === UserRole.DRIVER) {
      const restriction = validateRiderAuthPhoneRestriction(phone);
      if (!restriction.allowed) {
        throw new DomainException(restriction.code, restriction.message, HttpStatus.BAD_REQUEST);
      }
    }

    const purpose = dto.purpose || 'login';
    const challenge = await this.otpModel
      .findOne({ phoneE164: phone.e164, role, purpose, consumedAt: null })
      .sort({ createdAt: -1 })
      .exec();

    if (!challenge) {
      throw new DomainException('OTP_CHALLENGE_NOT_FOUND', 'No active OTP challenge found. Request a new OTP.', HttpStatus.BAD_REQUEST);
    }
    if (challenge.expiresAt.getTime() <= Date.now()) {
      throw new DomainException('OTP_EXPIRED', 'Verification code has expired. Please request a new one.', HttpStatus.BAD_REQUEST);
    }
    if (challenge.attempts >= challenge.maxAttempts) {
      throw new DomainException('OTP_MAX_ATTEMPTS_EXCEEDED', 'Maximum OTP attempts exceeded. Request a new code.', HttpStatus.TOO_MANY_REQUESTS);
    }

    const expectedHash = hmacSha256Hex(`${phone.e164}:${role}:${purpose}:${dto.otp.trim()}`, env.OTP_HMAC_SECRET);
    const matches = timingSafeEqualHex(challenge.otpHash, expectedHash);
    if (!matches) {
      await this.otpModel.updateOne({ _id: challenge._id, consumedAt: null }, { $inc: { attempts: 1 } });
      throw new DomainException('OTP_INVALID', 'Invalid verification code.', HttpStatus.UNAUTHORIZED);
    }

    // Consume atomically + create session or onboarding token inside transaction
    return this.txService.runInTransaction(async (session) => {
      const consumed = await this.otpModel.findOneAndUpdate(
        {
          _id: challenge._id,
          consumedAt: null,
          expiresAt: { $gt: new Date() },
          attempts: { $lt: challenge.maxAttempts },
        },
        { $set: { consumedAt: new Date() } },
        { new: true, session },
      );

      if (!consumed) {
        throw new DomainException('OTP_ALREADY_USED', 'This verification code has already been used or expired.', HttpStatus.CONFLICT);
      }

      if (role === UserRole.DRIVER) {
        let driver = await this.driverModel.findOne({ phoneE164: phone.e164 }).session(session).exec();
        const isNewDriver = !driver;
        if (!driver) {
          const rawFull = (dto.fullName || '').trim();
          const nameParts = rawFull.split(/\s+/).filter(Boolean);
          const firstName = nameParts[0] || '';
          const lastName = nameParts.slice(1).join(' ');
          const [created] = await this.driverModel.create(
            [
              {
                publicId: `drv_${uuidv4().slice(0, 12)}`,
                phoneE164: phone.e164,
                countryCode: phone.countryCode,
                callingCode: phone.callingCode,
                phoneVerified: true,
                firstName,
                lastName,
                fullName: rawFull,
                email: dto.email?.trim().toLowerCase() || null,
                serviceRegionSlug: (dto.serviceRegionSlug || (phone.countryCode === 'IN' ? 'bengaluru' : 'thimphu')).toLowerCase(),
                kycStatus: KycStatus.NOT_SUBMITTED,
              },
            ],
            { session },
          );
          driver = created;
          await this.walletModel.create(
            [{ ownerType: 'driver', ownerId: driver._id, currencyCode: phone.countryCode === 'IN' ? 'INR' : 'BTN', availableBalanceMinor: 0, heldBalanceMinor: 0 }],
            { session },
          );
        } else if (!driver.phoneVerified) {
          driver.phoneVerified = true;
          await driver.save({ session });
        }
        if (driver.isSuspended) {
          throw new DomainException('ACCOUNT_SUSPENDED', 'Driver account is suspended.', HttpStatus.FORBIDDEN);
        }
        const tokens = await this.issueSessionTokens(driver._id, UserRole.DRIVER, ipAddress, dto.deviceUuid, dto.platform, dto.appVersion, session);
        return {
          requiresRegistration: isNewDriver,
          user: {
            id: driver._id.toString(),
            publicId: driver.publicId,
            phoneE164: driver.phoneE164,
            countryCode: driver.countryCode || phone.countryCode,
            fullName: driver.fullName,
            kycStatus: driver.kycStatus,
            role: UserRole.DRIVER,
          },
          ...tokens,
        };
      }

      const existingUser = await this.userModel.findOne({ phoneE164: phone.e164, deletedAt: null }).session(session).exec();
      if (!existingUser) {
        const tempId = new Types.ObjectId();
        // Issue temporary onboarding JWT (sub holds phone+temp id encoded safely in challenge record)
        const onboardingSid = `onb:${phone.e164}:${phone.countryCode}:${phone.callingCode}:${phone.nationalNumber}`;
        const onboardingToken = await signJwtToken(
          { sub: tempId.toString(), role: UserRole.CONSUMER, sid: onboardingSid, type: 'onboarding' },
          '15m',
        );
        return {
          requiresRegistration: true,
          onboardingToken,
          phoneE164: phone.e164,
          countryCode: phone.countryCode,
          callingCode: phone.callingCode,
          accessToken: null,
          refreshToken: null,
          user: null,
        };
      }

      if (existingUser.status === 'suspended' || existingUser.status === 'deleted') {
        throw new DomainException('ACCOUNT_SUSPENDED', 'This account is suspended or closed.', HttpStatus.FORBIDDEN);
      }

      if (!existingUser.phoneVerified) {
        existingUser.phoneVerified = true;
        await existingUser.save({ session });
      }

      const tokens = await this.issueSessionTokens(
        existingUser._id,
        UserRole.CONSUMER,
        ipAddress,
        dto.deviceUuid,
        dto.platform,
        dto.appVersion,
        session,
      );

      return {
        requiresRegistration: false,
        user: this.sanitizeUser(existingUser),
        ...tokens,
      };
    });
  }

  async completeRegistration(principal: AuthenticatedPrincipal, dto: CompleteRegistrationDto, ipAddress: string) {
    if (principal.tokenType !== 'onboarding' || !principal.sessionId.startsWith('onb:')) {
      throw new DomainException('AUTH_INVALID_ONBOARDING_TOKEN', 'Valid onboarding token required.', HttpStatus.FORBIDDEN);
    }
    if (!dto.acceptedTerms || !dto.acceptedPrivacy) {
      throw new DomainException('CONSENT_REQUIRED', 'Terms and Privacy acceptance is required.', HttpStatus.BAD_REQUEST);
    }

    const [, phoneE164, countryCode, callingCode, nationalNumber] = principal.sessionId.split(':');
    const upperCountry = (countryCode || '').toUpperCase();
    if (upperCountry !== 'BT' && upperCountry !== 'IN') {
      throw new DomainException(
        'RIDER_AUTH_COUNTRY_UNSUPPORTED',
        'Only Bhutan (+975) and India (+91) mobile numbers are supported for Rider registration.',
        HttpStatus.BAD_REQUEST,
      );
    }

    return this.txService.runInTransaction(async (session) => {
      const duplicate = await this.userModel.findOne({ phoneE164, deletedAt: null }).session(session).exec();
      if (duplicate) {
        throw new DomainException('ACCOUNT_ALREADY_EXISTS', 'An account already exists for this mobile number.', HttpStatus.CONFLICT);
      }

      let referredByUserId: Types.ObjectId | null = null;
      if (dto.referralCode) {
        const referrer = await this.userModel.findOne({ referralCode: dto.referralCode.trim().toUpperCase(), status: 'active' }).session(session).exec();
        if (referrer) {
          referredByUserId = referrer._id;
        }
      }

      const fullName = [dto.firstName.trim(), dto.lastName?.trim()].filter(Boolean).join(' ');
      const [user] = await this.userModel.create(
        [
          {
            publicId: `usr_${uuidv4().slice(0, 12)}`,
            phoneE164,
            countryCode: countryCode || 'BT',
            callingCode: callingCode || '+975',
            nationalNumber: nationalNumber || phoneE164,
            phoneVerified: true,
            firstName: dto.firstName.trim(),
            lastName: (dto.lastName || '').trim(),
            fullName: fullName || 'LASO User',
            email: dto.email?.trim().toLowerCase(),
            preferredLocale: dto.preferredLocale || SupportedLocale.EN,
            referralCode: `LASO${generateNumericOtp(6)}`,
            referredByUserId,
            status: 'active',
          },
        ],
        { session },
      );

      await this.consentModel.create(
        [
          { userId: user._id, documentType: 'terms', documentVersion: dto.acceptedTermsVersion, accepted: true, ipAddress },
          { userId: user._id, documentType: 'privacy', documentVersion: dto.acceptedPrivacyVersion, accepted: true, ipAddress },
        ],
        { session, ordered: true },
      );

      await this.walletModel.create(
        [{ ownerType: 'user', ownerId: user._id, currencyCode: 'BTN', availableBalanceMinor: 0, heldBalanceMinor: 0 }],
        { session },
      );
      await this.notifPrefModel.create([{ userId: user._id }], { session });

      const tokens = await this.issueSessionTokens(user._id, UserRole.CONSUMER, ipAddress, undefined, undefined, undefined, session);
      return {
        requiresRegistration: false,
        user: this.sanitizeUser(user),
        ...tokens,
      };
    });
  }

  private resolveAccountNames(dto: PasswordRegisterDto): { firstName: string; lastName: string; fullName: string } {
    const rawFull = (dto.fullName || '').trim();
    if (dto.firstName?.trim()) {
      const first = dto.firstName.trim();
      const last = (dto.lastName || '').trim();
      return { firstName: first, lastName: last, fullName: [first, last].filter(Boolean).join(' ') };
    }
    const parts = rawFull.split(/\s+/).filter(Boolean);
    if (parts.length === 0) {
      return { firstName: '', lastName: '', fullName: '' };
    }
    return {
      firstName: parts[0],
      lastName: parts.slice(1).join(' '),
      fullName: rawFull,
    };
  }

  async registerWithPassword(dto: PasswordRegisterDto, role: UserRole.CONSUMER | UserRole.DRIVER, ipAddress: string) {
    if (dto.password !== dto.confirmPassword) {
      throw new DomainException('PASSWORD_MISMATCH', 'Password and confirmation password must match.', HttpStatus.BAD_REQUEST);
    }
    if (role === UserRole.CONSUMER && dto.acceptedTerms === false) {
      throw new DomainException('CONSENT_REQUIRED', 'Terms and Conditions acceptance is required.', HttpStatus.BAD_REQUEST);
    }

    const phone = normalizeAndValidatePhone(dto.phone, dto.countryCode || 'BT');
    if (!phone.valid || !phone.isMobile) {
      throw new DomainException('INVALID_MOBILE_NUMBER', 'Please enter a valid mobile number.', HttpStatus.BAD_REQUEST);
    }
    const restriction = validateRiderAuthPhoneRestriction(phone);
    if (!restriction.allowed) {
      throw new DomainException(restriction.code, restriction.message, HttpStatus.BAD_REQUEST);
    }

    const rlIp = await this.redis.incrWithWindow(`rl:pwreg:ip:${ipAddress || 'unknown'}`, 3600);
    if (rlIp > 30) {
      throw new DomainException('RATE_LIMIT_EXCEEDED', 'Too many registration attempts from this network.', HttpStatus.TOO_MANY_REQUESTS);
    }

    const { firstName, lastName, fullName } = this.resolveAccountNames(dto);
    if (!firstName) {
      throw new DomainException('FULL_NAME_REQUIRED', 'Full name is required.', HttpStatus.BAD_REQUEST);
    }

    const passwordHash = await hashPasswordArgon2id(dto.password);

    if (role === UserRole.DRIVER) {
      const createdResult = await this.txService.runInTransaction(async (session) => {
        const dup = await this.driverModel.findOne({ phoneE164: phone.e164 }).session(session).exec();
        if (dup) {
          throw new DomainException('ACCOUNT_ALREADY_EXISTS', 'A driver account already exists for this mobile number.', HttpStatus.CONFLICT);
        }

        const [driver] = await this.driverModel.create(
          [
            {
              publicId: `drv_${uuidv4().slice(0, 12)}`,
              phoneE164: phone.e164,
              countryCode: phone.countryCode,
              callingCode: phone.callingCode,
              phoneVerified: false,
              passwordHash,
              firstName,
              lastName,
              fullName,
              email: dto.email?.trim().toLowerCase() || null,
              preferredLocale: dto.preferredLocale || SupportedLocale.EN,
              languages: [dto.preferredLocale || SupportedLocale.EN],
              serviceRegionSlug: (dto.serviceRegionSlug || 'thimphu').toLowerCase(),
              kycStatus: KycStatus.NOT_SUBMITTED,
              dailyKycStatus: KycStatus.NOT_SUBMITTED,
              outstationKycStatus: KycStatus.NOT_SUBMITTED,
            },
          ],
          { session },
        );

        await this.walletModel.create(
          [{ ownerType: 'driver', ownerId: driver._id, currencyCode: 'BTN', availableBalanceMinor: 0, heldBalanceMinor: 0 }],
          { session },
        );
        await this.notifPrefModel.create([{ userId: driver._id }], { session }).catch(() => undefined);

        const tokens = await this.issueSessionTokens(driver._id, UserRole.DRIVER, ipAddress, dto.deviceUuid, dto.platform, dto.appVersion, session);
        return { driver, tokens };
      });

      this.realtime.emitAdminEvent('admin:driver_update', {
        driverId: createdResult.driver._id.toString(),
        publicId: createdResult.driver.publicId,
        fullName: createdResult.driver.fullName,
        kycStatus: createdResult.driver.kycStatus,
        action: 'registered',
      });

      return {
        requiresRegistration: true,
        user: {
          id: createdResult.driver._id.toString(),
          publicId: createdResult.driver.publicId,
          phoneE164: createdResult.driver.phoneE164,
          phoneVerified: false,
          countryCode: createdResult.driver.countryCode,
          callingCode: createdResult.driver.callingCode,
          firstName: createdResult.driver.firstName,
          lastName: createdResult.driver.lastName,
          fullName: createdResult.driver.fullName,
          email: createdResult.driver.email || '',
          kycStatus: createdResult.driver.kycStatus,
          dailyKycStatus: createdResult.driver.dailyKycStatus,
          outstationKycStatus: createdResult.driver.outstationKycStatus,
          role: UserRole.DRIVER,
        },
        ...createdResult.tokens,
      };
    }

    return this.txService.runInTransaction(async (session) => {
      const duplicate = await this.userModel.findOne({ phoneE164: phone.e164, deletedAt: null }).session(session).exec();
      if (duplicate) {
        throw new DomainException('ACCOUNT_ALREADY_EXISTS', 'An account already exists for this mobile number.', HttpStatus.CONFLICT);
      }

      let referredByUserId: Types.ObjectId | null = null;
      if (dto.referralCode) {
        const referrer = await this.userModel.findOne({ referralCode: dto.referralCode.trim().toUpperCase(), status: 'active' }).session(session).exec();
        if (referrer) referredByUserId = referrer._id;
      }

      const [user] = await this.userModel.create(
        [
          {
            publicId: `usr_${uuidv4().slice(0, 12)}`,
            phoneE164: phone.e164,
            phoneVerified: false,
            passwordHash,
            countryCode: phone.countryCode,
            callingCode: phone.callingCode,
            nationalNumber: phone.nationalNumber,
            firstName,
            lastName,
            fullName,
            email: dto.email?.trim().toLowerCase(),
            preferredLocale: dto.preferredLocale || SupportedLocale.EN,
            referralCode: `LASO${generateNumericOtp(6)}`,
            referredByUserId,
            status: 'active',
          },
        ],
        { session },
      );

      await this.consentModel.create(
        [
          { userId: user._id, documentType: 'terms', documentVersion: dto.acceptedTermsVersion || '2026-01', accepted: true, ipAddress },
          { userId: user._id, documentType: 'privacy', documentVersion: dto.acceptedPrivacyVersion || '2026-01', accepted: dto.acceptedPrivacy !== false, ipAddress },
        ],
        { session, ordered: true },
      );

      await this.walletModel.create(
        [{ ownerType: 'user', ownerId: user._id, currencyCode: 'BTN', availableBalanceMinor: 0, heldBalanceMinor: 0 }],
        { session },
      );
      await this.notifPrefModel.create([{ userId: user._id }], { session });

      const tokens = await this.issueSessionTokens(user._id, UserRole.CONSUMER, ipAddress, dto.deviceUuid, dto.platform, dto.appVersion, session);
      return {
        requiresRegistration: false,
        user: this.sanitizeUser(user),
        ...tokens,
      };
    });
  }

  async loginWithPassword(dto: PasswordLoginDto, role: UserRole.CONSUMER | UserRole.DRIVER, ipAddress: string) {
    const phone = normalizeAndValidatePhone(dto.phone, dto.countryCode || 'BT');
    if (!phone.valid || !phone.isMobile) {
      throw new DomainException('INVALID_MOBILE_NUMBER', 'Please enter a valid mobile number.', HttpStatus.BAD_REQUEST);
    }
    const restriction = validateRiderAuthPhoneRestriction(phone);
    if (!restriction.allowed) {
      throw new DomainException(restriction.code, restriction.message, HttpStatus.BAD_REQUEST);
    }

    const phoneRate = await this.redis.incrWithWindow(`rl:pwlogin:phone:${role}:${phone.e164}`, 600);
    if (phoneRate > 12) {
      throw new DomainException('AUTH_RATE_LIMIT_EXCEEDED', 'Too many login attempts. Please wait and try again.', HttpStatus.TOO_MANY_REQUESTS);
    }

    if (role === UserRole.DRIVER) {
      const driver = await this.driverModel.findOne({ phoneE164: phone.e164 }).select('+passwordHash').exec();
      if (!driver) {
        throw new DomainException('INVALID_CREDENTIALS', 'Invalid mobile number or password.', HttpStatus.UNAUTHORIZED);
      }
      if (driver.isSuspended) {
        throw new DomainException('ACCOUNT_SUSPENDED', 'Driver account is suspended.', HttpStatus.FORBIDDEN);
      }
      if (!driver.passwordHash) {
        throw new DomainException(
          'PASSWORD_ENROLLMENT_REQUIRED',
          'Password authentication is not configured for this existing account. Sign in via authorized recovery or enrollment first.',
          HttpStatus.FORBIDDEN,
        );
      }
      const valid = await verifyPasswordArgon2id(driver.passwordHash, dto.password);
      if (!valid) {
        throw new DomainException('INVALID_CREDENTIALS', 'Invalid mobile number or password.', HttpStatus.UNAUTHORIZED);
      }
      const tokens = await this.txService.runInTransaction((session) =>
        this.issueSessionTokens(driver._id, UserRole.DRIVER, ipAddress, dto.deviceUuid, dto.platform, dto.appVersion, session),
      );
      return {
        requiresRegistration: false,
        user: {
          id: driver._id.toString(),
          publicId: driver.publicId,
          phoneE164: driver.phoneE164,
          phoneVerified: Boolean(driver.phoneVerified),
          countryCode: driver.countryCode || 'BT',
          callingCode: driver.callingCode || '+975',
          firstName: driver.firstName,
          lastName: driver.lastName,
          fullName: driver.fullName,
          email: driver.email || '',
          kycStatus: driver.kycStatus,
          dailyKycStatus: driver.dailyKycStatus,
          outstationKycStatus: driver.outstationKycStatus,
          role: UserRole.DRIVER,
        },
        ...tokens,
      };
    }

    const user = await this.userModel.findOne({ phoneE164: phone.e164, deletedAt: null }).select('+passwordHash').exec();
    if (!user) {
      throw new DomainException('INVALID_CREDENTIALS', 'Invalid mobile number or password.', HttpStatus.UNAUTHORIZED);
    }
    if (user.status === 'suspended' || user.status === 'deleted') {
      throw new DomainException('ACCOUNT_SUSPENDED', 'This account is suspended or closed.', HttpStatus.FORBIDDEN);
    }
    if (!user.passwordHash) {
      throw new DomainException(
        'PASSWORD_ENROLLMENT_REQUIRED',
        'Password authentication is not configured for this existing account. Enroll a password while authenticated.',
        HttpStatus.FORBIDDEN,
      );
    }
    const valid = await verifyPasswordArgon2id(user.passwordHash, dto.password);
    if (!valid) {
      throw new DomainException('INVALID_CREDENTIALS', 'Invalid mobile number or password.', HttpStatus.UNAUTHORIZED);
    }
    const tokens = await this.txService.runInTransaction((session) =>
      this.issueSessionTokens(user._id, UserRole.CONSUMER, ipAddress, dto.deviceUuid, dto.platform, dto.appVersion, session),
    );
    return {
      requiresRegistration: false,
      user: this.sanitizeUser(user),
      ...tokens,
    };
  }

  async enrollPassword(principal: AuthenticatedPrincipal, dto: EnrollPasswordDto) {
    if (dto.newPassword !== dto.confirmPassword) {
      throw new DomainException('PASSWORD_MISMATCH', 'New password and confirmation password must match.', HttpStatus.BAD_REQUEST);
    }
    const newHash = await hashPasswordArgon2id(dto.newPassword);
    if (principal.role === UserRole.DRIVER) {
      const driver = await this.driverModel.findById(principal.userId).select('+passwordHash').exec();
      if (!driver || driver.isSuspended) {
        throw new DomainException('DRIVER_NOT_FOUND', 'Active driver account not found.', HttpStatus.NOT_FOUND);
      }
      if (driver.passwordHash) {
        if (!dto.currentPassword || !(await verifyPasswordArgon2id(driver.passwordHash, dto.currentPassword))) {
          throw new DomainException('INVALID_CREDENTIALS', 'Current password is required to update credentials.', HttpStatus.UNAUTHORIZED);
        }
      }
      await this.driverModel.updateOne({ _id: driver._id }, { $set: { passwordHash: newHash } });
      return { enrolled: true };
    }

    const user = await this.userModel.findById(principal.userId).select('+passwordHash').exec();
    if (!user || user.status !== 'active') {
      throw new DomainException('USER_NOT_FOUND', 'Active user account not found.', HttpStatus.NOT_FOUND);
    }
    if (user.passwordHash) {
      if (!dto.currentPassword || !(await verifyPasswordArgon2id(user.passwordHash, dto.currentPassword))) {
        throw new DomainException('INVALID_CREDENTIALS', 'Current password is required to update credentials.', HttpStatus.UNAUTHORIZED);
      }
    }
    await this.userModel.updateOne({ _id: user._id }, { $set: { passwordHash: newHash } });
    return { enrolled: true };
  }

  async refreshToken(refreshTokenPlain: string, ipAddress: string) {
    const env = loadEnv();
    const tokenHash = sha256Hex(refreshTokenPlain);

    const existingPreCheck = await this.sessionModel.findOne({ refreshTokenHash: tokenHash }).lean().exec();
    if (!existingPreCheck) {
      throw new DomainException('AUTH_INVALID_REFRESH_TOKEN', 'Refresh token not recognized.', HttpStatus.UNAUTHORIZED);
    }
    if (existingPreCheck.revokedAt) {
      // Persist family revocation OUTSIDE transaction so it is never rolled back when throwing 401
      await this.sessionModel.updateMany(
        { familyId: existingPreCheck.familyId },
        { $set: { revokedAt: new Date(), revokeReason: 'token_reuse_suspected' } },
      );
      throw new DomainException('AUTH_TOKEN_REUSE_DETECTED', 'Session compromised. Please log in again.', HttpStatus.UNAUTHORIZED);
    }

    return this.txService.runInTransaction(async (session) => {
      const existing = await this.sessionModel.findOne({ refreshTokenHash: tokenHash }).session(session).exec();
      if (!existing) {
        throw new DomainException('AUTH_INVALID_REFRESH_TOKEN', 'Refresh token not recognized.', HttpStatus.UNAUTHORIZED);
      }

      if (existing.revokedAt) {
        throw new DomainException('AUTH_TOKEN_REUSE_DETECTED', 'Session compromised. Please log in again.', HttpStatus.UNAUTHORIZED);
      }

      if (existing.expiresAt.getTime() <= Date.now()) {
        throw new DomainException('AUTH_REFRESH_EXPIRED', 'Refresh token expired. Please log in again.', HttpStatus.UNAUTHORIZED);
      }

      // Enforce account active/non-suspended status before rotating
      if (existing.role === UserRole.CONSUMER) {
        const u = await this.userModel.findById(existing.userId).session(session).lean().exec();
        if (!u || u.status !== 'active') {
          throw new DomainException('ACCOUNT_SUSPENDED', 'Account is suspended or closed.', HttpStatus.FORBIDDEN);
        }
      } else if (existing.role === UserRole.DRIVER) {
        const d = await this.driverModel.findById(existing.userId).session(session).lean().exec();
        if (!d || d.isSuspended) {
          throw new DomainException('ACCOUNT_SUSPENDED', 'Driver account is suspended.', HttpStatus.FORBIDDEN);
        }
      } else if (ADMIN_ROLES.has(existing.role)) {
        const a = await this.adminModel.findById(existing.userId).session(session).lean().exec();
        if (!a || !a.isActive) {
          throw new DomainException('ACCOUNT_SUSPENDED', 'Administrator account is suspended.', HttpStatus.FORBIDDEN);
        }
      }

      // Rotate atomically
      await this.sessionModel.updateOne(
        { _id: existing._id },
        { $set: { revokedAt: new Date(), revokeReason: 'rotated' } },
        { session },
      );

      const newRefreshPlain = generateOpaqueToken(48);
      const newRefreshHash = sha256Hex(newRefreshPlain);
      const expiresAt = new Date(Date.now() + this.parseTtlToMs(env.REFRESH_TOKEN_TTL));

      const [nextSession] = await this.sessionModel.create(
        [
          {
            userId: existing.userId,
            role: existing.role,
            deviceId: existing.deviceId,
            refreshTokenHash: newRefreshHash,
            familyId: existing.familyId,
            ipAddress,
            expiresAt,
          },
        ],
        { session },
      );

      const accessToken = await signJwtToken(
        {
          sub: existing.userId.toString(),
          role: existing.role,
          sid: nextSession._id.toString(),
          type: 'access',
        },
        env.ACCESS_TOKEN_TTL,
      );

      return {
        accessToken,
        refreshToken: newRefreshPlain,
        expiresIn: env.ACCESS_TOKEN_TTL,
        tokenType: 'Bearer',
      };
    });
  }

  async logout(principal: AuthenticatedPrincipal) {
    const sid = new Types.ObjectId(principal.sessionId);
    const uid = new Types.ObjectId(principal.userId);
    const current = await this.sessionModel.findById(sid).select('familyId').lean().exec();
    const filter = current?.familyId ? { familyId: current.familyId, userId: uid } : { _id: sid, userId: uid };
    await this.sessionModel.updateMany(filter, { $set: { revokedAt: new Date(), revokeReason: 'user_logout' } });
    return { loggedOut: true };
  }

  async logoutAll(principal: AuthenticatedPrincipal) {
    await this.sessionModel.updateMany(
      { userId: new Types.ObjectId(principal.userId), revokedAt: null },
      { $set: { revokedAt: new Date(), revokeReason: 'user_logout_all' } },
    );
    return { loggedOutAll: true };
  }

  async listSessions(principal: AuthenticatedPrincipal) {
    const sessions = await this.sessionModel
      .find({ userId: new Types.ObjectId(principal.userId), revokedAt: null, expiresAt: { $gt: new Date() } })
      .sort({ createdAt: -1 })
      .lean()
      .exec();

    return sessions.map((s) => ({
      sessionId: s._id.toString(),
      current: s._id.toString() === principal.sessionId,
      ipAddress: s.ipAddress,
      expiresAt: s.expiresAt,
      createdAt: (s as unknown as { createdAt: Date }).createdAt,
    }));
  }

  async adminLogin(dto: AdminLoginDto, ipAddress: string) {
    const env = loadEnv();
    const admin = await this.adminModel.findOne({ email: dto.email.trim().toLowerCase(), isActive: true }).exec();
    if (!admin) {
      throw new DomainException('ADMIN_INVALID_CREDENTIALS', 'Invalid administrator credentials.', HttpStatus.UNAUTHORIZED);
    }

    const passwordOk = await verifyPasswordArgon2id(admin.passwordHash, dto.password);
    if (!passwordOk) {
      throw new DomainException('ADMIN_INVALID_CREDENTIALS', 'Invalid administrator credentials.', HttpStatus.UNAUTHORIZED);
    }

    if (admin.mfaEnabled && admin.mfaSecretEnc) {
      if (!dto.totpCode) {
        throw new DomainException('ADMIN_MFA_INVALID', 'MFA verification code required.', HttpStatus.UNAUTHORIZED);
      }
      const decryptedSecret = admin.mfaSecretEnc.includes('.')
        ? decryptAesGcm(admin.mfaSecretEnc, env.OTP_HMAC_SECRET)
        : admin.mfaSecretEnc;
      const totp = new TOTP({ secret: decryptedSecret, issuer: 'LASO Admin', label: admin.email });
      const delta = totp.validate({ token: dto.totpCode, window: 1 });
      if (delta === null) {
        throw new DomainException('ADMIN_MFA_INVALID', 'Invalid MFA verification code.', HttpStatus.UNAUTHORIZED);
      }
    }

    const tokens = await this.txService.runInTransaction(async (session) => {
      await this.adminModel.updateOne({ _id: admin._id }, { $set: { lastLoginAt: new Date() } }, { session });
      await this.auditModel.create(
        [
          {
            actorType: 'admin',
            actorId: admin._id.toString(),
            actorRole: admin.role,
            action: 'ADMIN_LOGIN',
            resourceType: 'admin_user',
            resourceId: admin._id.toString(),
            ipAddress,
          },
        ],
        { session },
      );
      return this.issueSessionTokens(admin._id, admin.role, ipAddress, undefined, 'web', undefined, session);
    });

    return {
      admin: {
        id: admin._id.toString(),
        email: admin.email,
        fullName: admin.fullName,
        role: admin.role,
        permissions: admin.permissions,
        mfaEnabled: admin.mfaEnabled,
      },
      ...tokens,
      expiresIn: env.ACCESS_TOKEN_TTL,
    };
  }

  async getAdminMe(adminId: string) {
    const admin = await this.adminModel.findById(adminId).lean().exec();
    if (!admin || !admin.isActive) {
      throw new DomainException('ADMIN_NOT_FOUND', 'Administrator account not found or suspended.', HttpStatus.UNAUTHORIZED);
    }
    return {
      id: admin._id.toString(),
      email: admin.email,
      fullName: admin.fullName,
      role: admin.role,
      permissions: admin.permissions,
      mfaEnabled: admin.mfaEnabled,
      lastLoginAt: admin.lastLoginAt,
    };
  }

  async changeAdminPassword(principal: AuthenticatedPrincipal, dto: ChangeAdminPasswordDto, ipAddress: string) {
    const admin = await this.adminModel.findById(principal.userId).exec();
    if (!admin || !admin.isActive) {
      throw new DomainException('ADMIN_NOT_FOUND', 'Administrator not found.', HttpStatus.NOT_FOUND);
    }
    const valid = await verifyPasswordArgon2id(admin.passwordHash, dto.currentPassword);
    if (!valid) {
      throw new DomainException('ADMIN_INVALID_CREDENTIALS', 'Current password is incorrect.', HttpStatus.UNAUTHORIZED);
    }
    const newHash = await hashPasswordArgon2id(dto.newPassword);
    await this.adminModel.updateOne({ _id: admin._id }, { $set: { passwordHash: newHash } });
    await this.sessionModel.updateMany(
      { userId: admin._id, _id: { $ne: new Types.ObjectId(principal.sessionId) }, revokedAt: null },
      { $set: { revokedAt: new Date(), revokeReason: 'password_changed' } },
    );
    await this.auditModel.create({
      actorType: 'admin',
      actorId: admin._id.toString(),
      actorRole: admin.role,
      action: 'ADMIN_PASSWORD_CHANGED',
      resourceType: 'admin_user',
      resourceId: admin._id.toString(),
      ipAddress,
    });
    return { passwordUpdated: true };
  }

  async setupAdminMfa(principal: AuthenticatedPrincipal) {
    const env = loadEnv();
    const admin = await this.adminModel.findById(principal.userId).exec();
    if (!admin) throw new DomainException('ADMIN_NOT_FOUND', 'Administrator not found.', HttpStatus.NOT_FOUND);
    const secret = new Secret({ size: 20 });
    const encrypted = encryptAesGcm(secret.base32, env.OTP_HMAC_SECRET);
    await this.adminModel.updateOne({ _id: admin._id }, { $set: { mfaSecretEnc: encrypted } });
    const totp = new TOTP({ secret: secret.base32, issuer: 'LASO Admin', label: admin.email });
    return { secretBase32: secret.base32, otpauthUri: totp.toString() };
  }

  async verifyAdminMfa(principal: AuthenticatedPrincipal, totpCode: string) {
    const env = loadEnv();
    const admin = await this.adminModel.findById(principal.userId).exec();
    if (!admin || !admin.mfaSecretEnc) {
      throw new DomainException('ADMIN_MFA_NOT_SETUP', 'Initialize MFA setup first.', HttpStatus.BAD_REQUEST);
    }
    const decryptedSecret = admin.mfaSecretEnc.includes('.')
      ? decryptAesGcm(admin.mfaSecretEnc, env.OTP_HMAC_SECRET)
      : admin.mfaSecretEnc;
    const totp = new TOTP({ secret: decryptedSecret, issuer: 'LASO Admin', label: admin.email });
    if (totp.validate({ token: totpCode, window: 1 }) === null) {
      throw new DomainException('ADMIN_MFA_INVALID', 'Invalid TOTP verification code.', HttpStatus.UNAUTHORIZED);
    }
    await this.adminModel.updateOne({ _id: admin._id }, { $set: { mfaEnabled: true } });
    return { mfaEnabled: true };
  }

  async requestAdminRecovery(email: string, ipAddress: string) {
    const env = loadEnv();
    const admin = await this.adminModel.findOne({ email: email.trim().toLowerCase(), isActive: true }).exec();
    if (!admin) {
      return { sent: true };
    }
    const token = generateOpaqueToken(24);
    await this.adminModel.updateOne(
      { _id: admin._id },
      { $set: { recoveryTokenHash: sha256Hex(token), recoveryExpiresAt: new Date(Date.now() + 15 * 60 * 1000) } },
    );
    await this.auditModel.create({
      actorType: 'admin',
      actorId: admin._id.toString(),
      actorRole: admin.role,
      action: 'ADMIN_RECOVERY_REQUESTED',
      resourceType: 'admin_user',
      resourceId: admin._id.toString(),
      ipAddress,
    });
    return {
      sent: true,
      ...(env.NODE_ENV !== 'production' && env.TEST_OTP_MODE ? { devRecoveryToken: token } : {}),
    };
  }

  async confirmAdminRecovery(dto: ConfirmAdminRecoveryDto, ipAddress: string) {
    const admin = await this.adminModel.findOne({ email: dto.email.trim().toLowerCase(), isActive: true }).exec();
    if (
      !admin ||
      !admin.recoveryTokenHash ||
      !admin.recoveryExpiresAt ||
      admin.recoveryExpiresAt.getTime() <= Date.now() ||
      !timingSafeEqualHex(admin.recoveryTokenHash, sha256Hex(dto.recoveryToken.trim()))
    ) {
      throw new DomainException('ADMIN_RECOVERY_INVALID', 'Invalid or expired recovery token.', HttpStatus.UNAUTHORIZED);
    }
    const passwordHash = await hashPasswordArgon2id(dto.newPassword);
    await this.adminModel.updateOne(
      { _id: admin._id },
      { $set: { passwordHash, recoveryTokenHash: null, recoveryExpiresAt: null } },
    );
    await this.sessionModel.updateMany(
      { userId: admin._id, revokedAt: null },
      { $set: { revokedAt: new Date(), revokeReason: 'account_recovery' } },
    );
    await this.auditModel.create({
      actorType: 'admin',
      actorId: admin._id.toString(),
      actorRole: admin.role,
      action: 'ADMIN_RECOVERY_CONFIRMED',
      resourceType: 'admin_user',
      resourceId: admin._id.toString(),
      ipAddress,
    });
    return { recovered: true };
  }

  private async issueSessionTokens(
    userId: Types.ObjectId,
    role: UserRole,
    ipAddress: string,
    deviceUuid: string | undefined,
    platform: 'android' | 'ios' | 'web' | undefined,
    appVersion: string | undefined,
    session: import('mongoose').ClientSession,
  ) {
    const env = loadEnv();
    let deviceId: Types.ObjectId | null = null;
    if (deviceUuid) {
      const dev = await this.deviceModel.findOneAndUpdate(
        { userId, role, deviceUuid },
        { $set: { platform: platform || 'android', appVersion: appVersion || '', lastSeenAt: new Date(), isActive: true } },
        { upsert: true, new: true, session },
      );
      deviceId = dev._id;
    }

    const refreshPlain = generateOpaqueToken(48);
    const refreshHash = sha256Hex(refreshPlain);
    const familyId = uuidv4();
    const expiresAt = new Date(Date.now() + this.parseTtlToMs(env.REFRESH_TOKEN_TTL));

    const [createdSession] = await this.sessionModel.create(
      [
        {
          userId,
          role,
          deviceId,
          refreshTokenHash: refreshHash,
          familyId,
          ipAddress,
          expiresAt,
        },
      ],
      { session },
    );

    const accessToken = await signJwtToken(
      {
        sub: userId.toString(),
        role,
        sid: createdSession._id.toString(),
        type: 'access',
      },
      env.ACCESS_TOKEN_TTL,
    );

    return {
      accessToken,
      refreshToken: refreshPlain,
      expiresIn: env.ACCESS_TOKEN_TTL,
      tokenType: 'Bearer',
    };
  }

  private sanitizeUser(user: UserDocument) {
    return {
      id: user._id.toString(),
      _id: user._id.toString(),
      publicId: user.publicId,
      phoneE164: user.phoneE164,
      phoneVerified: Boolean(user.phoneVerified),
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
      role: UserRole.CONSUMER,
    };
  }
}

@ApiTags('Authentication')
@Controller('api/v1/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('otp/send')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send 6-digit SMS OTP challenge for Consumer' })
  sendOtp(@Body() dto: SendOtpDto, @Req() req: FastifyRequest) {
    return this.authService.sendOtp(dto, UserRole.CONSUMER, req.ip);
  }

  @Public()
  @Post('otp/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify OTP and issue JWT + rotating refresh token (or onboarding token)' })
  verifyOtp(@Body() dto: VerifyOtpDto, @Req() req: FastifyRequest) {
    return this.authService.verifyOtp(dto, UserRole.CONSUMER, req.ip);
  }

  @AllowOnboardingToken()
  @Post('register')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Complete consumer registration with legal consent' })
  register(@CurrentUser() user: AuthenticatedPrincipal, @Body() dto: CompleteRegistrationDto, @Req() req: FastifyRequest) {
    return this.authService.completeRegistration(user, dto, req.ip);
  }

  @Public()
  @Post('password/register')
  @ApiOperation({ summary: 'Register Consumer account with mobile number + password without SMS OTP' })
  registerWithPassword(@Body() dto: PasswordRegisterDto, @Req() req: FastifyRequest) {
    return this.authService.registerWithPassword(dto, UserRole.CONSUMER, req.ip);
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Consumer login with mobile number + password' })
  login(@Body() dto: PasswordLoginDto, @Req() req: FastifyRequest) {
    return this.authService.loginWithPassword(dto, UserRole.CONSUMER, req.ip);
  }

  @Public()
  @Post('password/login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Consumer login with mobile number + password' })
  loginWithPassword(@Body() dto: PasswordLoginDto, @Req() req: FastifyRequest) {
    return this.authService.loginWithPassword(dto, UserRole.CONSUMER, req.ip);
  }

  @Post('password/enroll')
  @Roles(UserRole.CONSUMER)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Enroll or update password for authenticated existing Consumer account' })
  enrollPassword(@CurrentUser() user: AuthenticatedPrincipal, @Body() dto: EnrollPasswordDto) {
    return this.authService.enrollPassword(user, dto);
  }

  @Public()
  @Post('token/refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate refresh token with reuse detection' })
  refresh(@Body() dto: RefreshTokenDto, @Req() req: FastifyRequest) {
    return this.authService.refreshToken(dto.refreshToken, req.ip);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke current session' })
  logout(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.authService.logout(user);
  }

  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke all sessions for current user' })
  logoutAll(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.authService.logoutAll(user);
  }

  @Get('sessions')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List active sessions for current user' })
  sessions(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.authService.listSessions(user);
  }
}

@ApiTags('Driver Authentication')
@Controller('api/v1/driver/auth')
export class DriverAuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('otp/send')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send SMS OTP for Driver app' })
  sendOtp(@Body() dto: SendOtpDto, @Req() req: FastifyRequest) {
    return this.authService.sendOtp(dto, UserRole.DRIVER, req.ip);
  }

  @Public()
  @Post('otp/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify Driver OTP and issue driver session tokens' })
  verifyOtp(@Body() dto: VerifyOtpDto, @Req() req: FastifyRequest) {
    return this.authService.verifyOtp(dto, UserRole.DRIVER, req.ip);
  }

  @Public()
  @Post('register')
  @ApiOperation({ summary: 'Register Driver account with mobile number + password without SMS OTP' })
  registerWithPassword(@Body() dto: PasswordRegisterDto, @Req() req: FastifyRequest) {
    return this.authService.registerWithPassword(dto, UserRole.DRIVER, req.ip);
  }

  @Public()
  @Post('password/register')
  @ApiOperation({ summary: 'Register Driver account with mobile number + password without SMS OTP' })
  registerWithPasswordAlias(@Body() dto: PasswordRegisterDto, @Req() req: FastifyRequest) {
    return this.authService.registerWithPassword(dto, UserRole.DRIVER, req.ip);
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Driver login with mobile number + password' })
  login(@Body() dto: PasswordLoginDto, @Req() req: FastifyRequest) {
    return this.authService.loginWithPassword(dto, UserRole.DRIVER, req.ip);
  }

  @Public()
  @Post('password/login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Driver login with mobile number + password' })
  loginAlias(@Body() dto: PasswordLoginDto, @Req() req: FastifyRequest) {
    return this.authService.loginWithPassword(dto, UserRole.DRIVER, req.ip);
  }

  @Post('password/enroll')
  @Roles(UserRole.DRIVER)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Enroll or update password for authenticated existing Driver account' })
  enrollPassword(@CurrentUser() user: AuthenticatedPrincipal, @Body() dto: EnrollPasswordDto) {
    return this.authService.enrollPassword(user, dto);
  }

  @Public()
  @Post('token/refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate driver refresh token' })
  refresh(@Body() dto: RefreshTokenDto, @Req() req: FastifyRequest) {
    return this.authService.refreshToken(dto.refreshToken, req.ip);
  }

  @Post('logout')
  @Roles(UserRole.DRIVER)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke current driver session' })
  logout(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.authService.logout(user);
  }

  @Post('logout-all')
  @Roles(UserRole.DRIVER)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke all sessions for current driver' })
  logoutAll(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.authService.logoutAll(user);
  }

  @Get('sessions')
  @Roles(UserRole.DRIVER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List active sessions for current driver' })
  sessions(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.authService.listSessions(user);
  }
}

@ApiTags('Admin Authentication')
@Controller('api/v1/admin/auth')
export class AdminAuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Admin login with Argon2id password + TOTP MFA' })
  login(@Body() dto: AdminLoginDto, @Req() req: FastifyRequest) {
    return this.authService.adminLogin(dto, req.ip);
  }

  @Public()
  @Post('token/refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate admin refresh token' })
  refresh(@Body() dto: RefreshTokenDto, @Req() req: FastifyRequest) {
    return this.authService.refreshToken(dto.refreshToken, req.ip);
  }

  @Public()
  @Post('recovery/request')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request admin account recovery token' })
  requestRecovery(@Body() dto: RequestAdminRecoveryDto, @Req() req: FastifyRequest) {
    return this.authService.requestAdminRecovery(dto.email, req.ip);
  }

  @Public()
  @Post('recovery/confirm')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Confirm admin recovery token and reset Argon2id password' })
  confirmRecovery(@Body() dto: ConfirmAdminRecoveryDto, @Req() req: FastifyRequest) {
    return this.authService.confirmAdminRecovery(dto, req.ip);
  }

  @Get('me')
  @Roles(...Array.from(ADMIN_ROLES))
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get authenticated administrator profile & permissions' })
  me(@CurrentUser() admin: AuthenticatedPrincipal) {
    return this.authService.getAdminMe(admin.userId);
  }

  @Post('change-password')
  @Roles(...Array.from(ADMIN_ROLES))
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Change authenticated administrator password (Argon2id)' })
  changePassword(@CurrentUser() admin: AuthenticatedPrincipal, @Body() dto: ChangeAdminPasswordDto, @Req() req: FastifyRequest) {
    return this.authService.changeAdminPassword(admin, dto, req.ip);
  }

  @Post('mfa/setup')
  @Roles(...Array.from(ADMIN_ROLES))
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Generate new TOTP MFA secret and otpauth URI' })
  setupMfa(@CurrentUser() admin: AuthenticatedPrincipal) {
    return this.authService.setupAdminMfa(admin);
  }

  @Post('mfa/verify')
  @Roles(...Array.from(ADMIN_ROLES))
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verify and enable TOTP MFA for administrator' })
  verifyMfa(@CurrentUser() admin: AuthenticatedPrincipal, @Body() dto: VerifyMfaCodeDto) {
    return this.authService.verifyAdminMfa(admin, dto.totpCode);
  }

  @Post('logout')
  @Roles(...Array.from(ADMIN_ROLES))
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke current administrator session' })
  logout(@CurrentUser() admin: AuthenticatedPrincipal) {
    return this.authService.logout(admin);
  }

  @Post('logout-all')
  @Roles(...Array.from(ADMIN_ROLES))
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke all sessions for current administrator' })
  logoutAll(@CurrentUser() admin: AuthenticatedPrincipal) {
    return this.authService.logoutAll(admin);
  }

  @Get('sessions')
  @Roles(...Array.from(ADMIN_ROLES))
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List active sessions for current administrator' })
  sessions(@CurrentUser() admin: AuthenticatedPrincipal) {
    return this.authService.listSessions(admin);
  }
}

@Module({
  controllers: [AuthController, DriverAuthController, AdminAuthController],
  providers: [AuthService],
  exports: [AuthService],
})
export class AuthModule {}
