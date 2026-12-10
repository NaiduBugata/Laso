import { Injectable, Logger } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { loadEnv } from '../../config/env.config';
import { hmacSha256Hex, timingSafeEqualHex } from '../../common/utils/crypto.util';

export interface PaymentIntentInput {
  amountMinor: number;
  currencyCode: string;
  referenceId: string;
  gateway: string;
}

export interface PaymentIntentResult {
  gatewayOrderId: string;
  checkoutUrl?: string;
  clientSecret?: string;
  isSandbox: boolean;
}

export interface WebhookVerificationResult {
  verified: boolean;
  eventId: string;
  eventType: string;
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  status: 'captured' | 'failed' | 'refunded' | 'ignored';
}

@Injectable()
export class PaymentProviderService {
  private readonly logger = new Logger(PaymentProviderService.name);

  async createPaymentIntent(input: PaymentIntentInput): Promise<PaymentIntentResult> {
    const env = loadEnv();
    if (env.PAYMENT_PROVIDER === 'sandbox') {
      return {
        gatewayOrderId: `sbx_ord_${uuidv4().slice(0, 12)}`,
        checkoutUrl: `${env.PUBLIC_API_URL}/api/v1/payments/sandbox-checkout/${input.referenceId}`,
        isSandbox: true,
      };
    }

    if (!env.PAYMENT_API_KEY || !env.PAYMENT_API_SECRET) {
      throw new Error(`Payment gateway "${env.PAYMENT_PROVIDER}" lacks merchant credentials.`);
    }

    this.logger.warn(`External gateway adapter "${env.PAYMENT_PROVIDER}" requires merchant endpoints configured.`);
    throw new Error(`Gateway "${env.PAYMENT_PROVIDER}" requires live merchant adapter configuration.`);
  }

  verifyWebhook(
    gateway: string,
    rawBody: string,
    signatureHeader: string | undefined,
    parsedBody: Record<string, unknown>,
  ): WebhookVerificationResult {
    const env = loadEnv();
    if (env.NODE_ENV === 'production' && gateway === 'sandbox') {
      return { verified: false, eventId: '', eventType: 'rejected', status: 'ignored' };
    }

    if (!signatureHeader || !env.PAYMENT_WEBHOOK_SECRET) {
      return { verified: false, eventId: '', eventType: 'missing_signature', status: 'ignored' };
    }

    const expected = hmacSha256Hex(rawBody, env.PAYMENT_WEBHOOK_SECRET);
    const verified = timingSafeEqualHex(signatureHeader.trim().toLowerCase(), expected.toLowerCase());
    if (!verified) {
      return { verified: false, eventId: '', eventType: 'invalid_signature', status: 'ignored' };
    }

    const eventType = String(parsedBody.eventType || 'payment.captured');
    const status =
      eventType === 'payment.failed'
        ? 'failed'
        : eventType === 'payment.refunded'
          ? 'refunded'
          : 'captured';

    return {
      verified: true,
      eventId: String(parsedBody.eventId || uuidv4()),
      eventType,
      gatewayOrderId: parsedBody.gatewayOrderId ? String(parsedBody.gatewayOrderId) : undefined,
      gatewayPaymentId: parsedBody.gatewayPaymentId ? String(parsedBody.gatewayPaymentId) : undefined,
      status,
    };
  }
}
