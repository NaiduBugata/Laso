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
  Req,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { FastifyRequest } from 'fastify';
import { Model, Types } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { AuthenticatedPrincipal, CurrentUser, Public, Roles } from '../../common/decorators/auth.decorators';
import { DomainException } from '../../common/filters/http-exception.filter';
import { hmacSha256Hex, sha256Hex } from '../../common/utils/crypto.util';
import { loadEnv } from '../../config/env.config';
import { UserRole } from '../../contracts/enums';
import { IdempotencyService, MongoTransactionService } from '../../database/database.module';
import { Payment, PaymentDocument, WebhookEvent, WebhookEventDocument } from '../../database/schemas/financials.schemas';
import { PaymentProviderService } from '../../integrations/payments/payment-provider.service';
import { WalletLedgerService, WalletModule } from '../wallet/wallet.module';

export class TopupIntentDto {
  @ApiProperty({ example: 50000 }) @IsInt() @Min(100) amountMinor!: number;
  @ApiPropertyOptional({ example: 'BTN' }) @IsOptional() @IsString() currencyCode?: string = 'BTN';
  @ApiPropertyOptional({ example: 'sandbox' }) @IsOptional() @IsString() gateway?: string;
}

@Injectable()
export class PaymentsService {
  constructor(
    @InjectModel(Payment.name) private readonly paymentModel: Model<PaymentDocument>,
    @InjectModel(WebhookEvent.name) private readonly webhookModel: Model<WebhookEventDocument>,
    private readonly provider: PaymentProviderService,
    private readonly walletLedger: WalletLedgerService,
    private readonly txService: MongoTransactionService,
    private readonly idempotency: IdempotencyService,
  ) {}

  async createTopupIntent(userId: string, dto: TopupIntentDto, idempotencyKeyHeader?: string) {
    const env = loadEnv();
    const gateway = dto.gateway || env.PAYMENT_PROVIDER;
    if (env.NODE_ENV === 'production' && gateway === 'sandbox') {
      throw new DomainException('SANDBOX_FORBIDDEN', 'Sandbox gateway cannot be used in production.', HttpStatus.FORBIDDEN);
    }

    const idemKey = idempotencyKeyHeader || `topup_${uuidv4()}`;
    return this.idempotency.executeIdempotent(userId, 'wallet_topup_intent', idemKey, sha256Hex(JSON.stringify(dto)), async () => {
      const publicId = `pay_${uuidv4().slice(0, 12)}`;
      const currency = (dto.currencyCode || 'BTN').toUpperCase();
      const intent = await this.provider.createPaymentIntent({
        amountMinor: dto.amountMinor,
        currencyCode: currency,
        referenceId: publicId,
        gateway,
      });

      const payment = await this.paymentModel.create({
        publicId,
        userId: new Types.ObjectId(userId),
        entityType: 'wallet_topup',
        entityId: userId,
        gateway,
        gatewayOrderId: intent.gatewayOrderId,
        amountMinor: dto.amountMinor,
        currencyCode: currency,
        status: 'initiated',
        idempotencyKey: idemKey,
      });

      return {
        paymentId: payment._id.toString(),
        publicId: payment.publicId,
        gateway,
        gatewayOrderId: intent.gatewayOrderId,
        checkoutUrl: intent.checkoutUrl,
        isSandbox: intent.isSandbox,
        amountMinor: dto.amountMinor,
        currencyCode: currency,
      };
    });
  }

  async handleWebhook(gateway: string, rawBody: string, signatureHeader: string | undefined, payload: Record<string, unknown>) {
    const verification = this.provider.verifyWebhook(gateway, rawBody, signatureHeader, payload);
    if (!verification.verified) {
      throw new DomainException('INVALID_WEBHOOK_SIGNATURE', 'Payment webhook signature verification failed.', HttpStatus.UNAUTHORIZED);
    }

    // Deduplicate webhook events cleanly
    const existing = await this.webhookModel.findOne({ gateway, eventId: verification.eventId }).lean().exec();
    if (existing && existing.status === 'processed') {
      return { received: true, deduplicated: true };
    }

    await this.webhookModel.findOneAndUpdate(
      { gateway, eventId: verification.eventId },
      { $setOnInsert: { eventType: verification.eventType, signatureVerified: true, payload, status: 'received' } },
      { upsert: true, new: true },
    );

    if (verification.status === 'captured' && verification.gatewayOrderId) {
      await this.txService.runInTransaction(async (session) => {
        const payment = await this.paymentModel.findOneAndUpdate(
          { gatewayOrderId: verification.gatewayOrderId, status: { $in: ['initiated', 'authorized'] } },
          { $set: { status: 'captured', gatewayPaymentId: verification.gatewayPaymentId || `gp_${uuidv4().slice(0, 10)}` } },
          { new: true, session },
        );

        if (payment && payment.entityType === 'wallet_topup') {
          await this.walletLedger.creditWallet(
            'user',
            payment.userId,
            payment.amountMinor,
            payment.currencyCode,
            'topup',
            'payment',
            payment._id.toString(),
            `topup:${payment._id.toString()}`,
            `Wallet top-up (${gateway})`,
            { ownerType: 'gateway', ownerId: gateway, accountKind: 'clearing' },
            session,
          );
        }

        await this.webhookModel.updateOne(
          { gateway, eventId: verification.eventId },
          { $set: { status: 'processed', processedAt: new Date() } },
          { session },
        );
      });
    } else if (verification.status === 'failed' && verification.gatewayOrderId) {
      await this.paymentModel.updateOne({ gatewayOrderId: verification.gatewayOrderId }, { $set: { status: 'failed' } });
      await this.webhookModel.updateOne({ gateway, eventId: verification.eventId }, { $set: { status: 'processed', processedAt: new Date() } });
    }

    return { received: true, eventId: verification.eventId };
  }

  async sandboxConfirm(paymentId: string) {
    const env = loadEnv();
    if (env.NODE_ENV === 'production' || env.PAYMENT_PROVIDER !== 'sandbox') {
      throw new DomainException('SANDBOX_DISABLED', 'Sandbox confirmation disabled outside sandbox mode.', HttpStatus.FORBIDDEN);
    }
    const payment = await this.paymentModel.findById(paymentId).lean().exec();
    if (!payment) throw new DomainException('PAYMENT_NOT_FOUND', 'Payment not found.', HttpStatus.NOT_FOUND);

    const payload = {
      eventId: `sbx_evt_${payment._id.toString()}`,
      eventType: 'payment.captured',
      gatewayOrderId: payment.gatewayOrderId,
      gatewayPaymentId: `sbx_pay_${payment._id.toString()}`,
    };
    const raw = JSON.stringify(payload);
    const sig = hmacSha256Hex(raw, env.PAYMENT_WEBHOOK_SECRET);
    return this.handleWebhook('sandbox', raw, sig, payload);
  }
}

@ApiTags('Payments & Webhooks')
@Controller('api/v1')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post('wallet/topup/intent')
  @ApiBearerAuth()
  @Roles(UserRole.CONSUMER)
  @ApiOperation({ summary: 'Initiate payment intent for consumer wallet top-up' })
  topupIntent(@CurrentUser() user: AuthenticatedPrincipal, @Body() dto: TopupIntentDto, @Headers('idempotency-key') idem?: string) {
    return this.payments.createTopupIntent(user.userId, dto, idem);
  }

  @Post('payments/intents')
  @ApiBearerAuth()
  @Roles(UserRole.CONSUMER)
  @ApiOperation({ summary: 'Initiate generic payment intent' })
  genericIntent(@CurrentUser() user: AuthenticatedPrincipal, @Body() dto: TopupIntentDto, @Headers('idempotency-key') idem?: string) {
    return this.payments.createTopupIntent(user.userId, dto, idem);
  }

  @Public()
  @Post('payments/webhooks/:gateway')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Signed payment gateway webhook receiver with replay deduplication' })
  webhook(
    @Param('gateway') gateway: string,
    @Headers('x-laso-signature') signature: string | undefined,
    @Req() req: FastifyRequest & { rawBody?: Buffer },
    @Body() body: Record<string, unknown>,
  ) {
    const raw = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(body);
    return this.payments.handleWebhook(gateway, raw, signature, body);
  }

  @Post('payments/sandbox/:paymentId/confirm')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Isolated sandbox payment confirmation (disabled in production)' })
  sandboxConfirm(@Param('paymentId') paymentId: string) {
    return this.payments.sandboxConfirm(paymentId);
  }
}

@Module({
  imports: [WalletModule],
  controllers: [PaymentsController],
  providers: [PaymentsService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
