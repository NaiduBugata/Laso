import { Body, Controller, Get, Global, HttpStatus, Injectable, Logger, Module, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';
import { FastifyReply } from 'fastify';
import { AuthenticatedPrincipal, CurrentUser, Public, Roles } from '../common/decorators/auth.decorators';
import { DomainException } from '../common/filters/http-exception.filter';
import { ADMIN_ROLES, UserRole } from '../contracts/enums';
import { loadEnv } from '../config/env.config';
import { SmsProviderService } from './sms/sms.service';
import { MapsProviderService } from './maps/maps-provider.service';
import { PaymentProviderService } from './payments/payment-provider.service';
import { StorageProviderService } from './storage/storage.service';

export class StorageUploadDto {
  @ApiProperty({ enum: ['avatar', 'kyc_doc', 'parcel_pod', 'claim_evidence', 'support'] })
  @IsIn(['avatar', 'kyc_doc', 'parcel_pod', 'claim_evidence', 'support'])
  purpose!: 'avatar' | 'kyc_doc' | 'parcel_pod' | 'claim_evidence' | 'support';

  @ApiProperty({ example: 'image/jpeg' })
  @IsString()
  mimeType!: string;

  @ApiProperty({ description: 'Base64 encoded file payload (with or without data URL prefix)' })
  @IsString()
  base64Data!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  fileKey?: string;
}

@ApiTags('Storage')
@Controller('api/v1/storage')
export class StorageController {
  constructor(private readonly storage: StorageProviderService) {}

  @Post('upload')
  @ApiBearerAuth()
  @Roles(UserRole.CONSUMER, UserRole.DRIVER, ...Array.from(ADMIN_ROLES))
  @ApiOperation({ summary: 'Upload image or PDF document to persistent backend storage' })
  upload(@CurrentUser() user: AuthenticatedPrincipal, @Body() dto: StorageUploadDto) {
    return this.storage.saveBase64Upload({
      ownerId: user.userId,
      purpose: dto.purpose,
      mimeType: dto.mimeType,
      base64Data: dto.base64Data,
      fileKey: dto.fileKey,
    });
  }

  @Public()
  @Get('view')
  @ApiOperation({ summary: 'View uploaded file using HMAC-signed view token' })
  async viewSigned(
    @Query('key') key: string,
    @Query('exp') exp: string,
    @Query('sig') sig: string,
    @Res() reply: FastifyReply,
  ) {
    const safeKey = this.storage.verifySignedView(key, exp, sig);
    const file = await this.storage.readFileBuffer(safeKey);
    reply.header('Content-Type', file.mimeType);
    reply.header('Cache-Control', 'private, max-age=300');
    return reply.send(file.buffer);
  }

  @Get('files')
  @ApiBearerAuth()
  @Roles(UserRole.CONSUMER, UserRole.DRIVER, ...Array.from(ADMIN_ROLES))
  @ApiOperation({ summary: 'Authorized file read for owner or admin' })
  async getFile(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Query('key') key: string,
    @Res() reply: FastifyReply,
  ) {
    const isAdmin = ADMIN_ROLES.has(user.role);
    const cleanKey = String(key || '').replace(/\\/g, '/').replace(/^\/+/, '');
    if (!isAdmin && !cleanKey.includes(`/${user.userId}/`) && !cleanKey.includes(`/${user.userId}:`)) {
      throw new DomainException('STORAGE_FORBIDDEN', 'You do not have permission to read this file.', HttpStatus.FORBIDDEN);
    }
    const file = await this.storage.readFileBuffer(cleanKey);
    reply.header('Content-Type', file.mimeType);
    return reply.send(file.buffer);
  }
}

@Injectable()
export class PushNotificationProvider {
  private readonly logger = new Logger(PushNotificationProvider.name);

  async sendPush(params: {
    tokens: string[];
    title: string;
    body: string;
    data?: Record<string, string>;
  }): Promise<{ status: 'accepted' | 'skipped' | 'failed'; messageId?: string }> {
    const env = loadEnv();
    if (!env.FIREBASE_PROJECT_ID || !env.FIREBASE_CREDENTIALS_PATH) {
      return { status: 'skipped' };
    }
    this.logger.debug(`FCM push queued for ${params.tokens.length} devices`);
    return { status: 'skipped' };
  }
}

@Injectable()
export class CallingProviderService {
  getMaskedCallCapability(): { enabled: boolean; reason?: string } {
    const env = loadEnv();
    if (env.CALLING_PROVIDER === 'disabled' || !env.CALLING_API_KEY) {
      return { enabled: false, reason: 'MASKED_CALLING_PROVIDER_NOT_CONFIGURED' };
    }
    return { enabled: true };
  }
}

@Injectable()
export class EmailProviderService {
  private readonly logger = new Logger(EmailProviderService.name);

  async sendTemplatedEmail(to: string, template: string, variables: Record<string, string>): Promise<{ queued: boolean; provider: string }> {
    const env = loadEnv();
    if (!env.SMTP_HOST || !env.SMTP_USER) {
      return { queued: false, provider: 'unconfigured' };
    }
    this.logger.debug(`Email queued (${template}) to ${to} (${Object.keys(variables).length} vars)`);
    return { queued: true, provider: 'smtp' };
  }
}

@Global()
@Module({
  controllers: [StorageController],
  providers: [
    SmsProviderService,
    MapsProviderService,
    PaymentProviderService,
    StorageProviderService,
    PushNotificationProvider,
    CallingProviderService,
    EmailProviderService,
  ],
  exports: [
    SmsProviderService,
    MapsProviderService,
    PaymentProviderService,
    StorageProviderService,
    PushNotificationProvider,
    CallingProviderService,
    EmailProviderService,
  ],
})
export class IntegrationsModule {}
