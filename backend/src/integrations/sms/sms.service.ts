import { Injectable, Logger } from '@nestjs/common';
import { loadEnv } from '../../config/env.config';

export interface SmsSendResult {
  delivered: boolean;
  provider: string;
  messageId?: string;
  reason?: string;
}

export interface SmsProviderPort {
  sendOtp(phoneE164: string, otpCode: string, countryCode: string): Promise<SmsSendResult>;
}

@Injectable()
export class SmsProviderService implements SmsProviderPort {
  private readonly logger = new Logger(SmsProviderService.name);
  private readonly testOutbox: Array<{ phoneE164: string; otpCode: string; sentAt: Date }> = [];

  async sendOtp(phoneE164: string, otpCode: string, countryCode: string): Promise<SmsSendResult> {
    const env = loadEnv();
    if (env.SMS_PROVIDER === 'test' && env.NODE_ENV !== 'production') {
      // Isolated test outbox ONLY - never logs OTP in production
      this.testOutbox.push({ phoneE164, otpCode, sentAt: new Date() });
      return {
        delivered: true,
        provider: 'test',
        messageId: `test-sms-${Date.now()}`,
      };
    }

    if (env.SMS_PROVIDER === 'disabled' || !env.SMS_API_KEY) {
      this.logger.warn(`SMS delivery blocked: SMS_PROVIDER=${env.SMS_PROVIDER} has no live credentials configured for ${countryCode}.`);
      return {
        delivered: false,
        provider: env.SMS_PROVIDER,
        reason: 'SMS_PROVIDER_NOT_CONFIGURED',
      };
    }

    // Adapter hook for Twilio / MSG91 / Bhutan Telecom HTTP API when credentials are supplied
    return {
      delivered: false,
      provider: env.SMS_PROVIDER,
      reason: 'EXTERNAL_SMS_ADAPTER_PENDING_CREDENTIALS',
    };
  }

  getLastTestOtpForPhone(phoneE164: string): string | undefined {
    const matches = this.testOutbox.filter((item) => item.phoneE164 === phoneE164);
    return matches.length > 0 ? matches[matches.length - 1].otpCode : undefined;
  }

  clearTestOutbox(): void {
    this.testOutbox.length = 0;
  }
}
