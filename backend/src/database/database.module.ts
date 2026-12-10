import { Global, Injectable, Logger, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectConnection, MongooseModule } from '@nestjs/mongoose';
import { ClientSession, Connection } from 'mongoose';
import { loadEnv } from '../config/env.config';
import { DomainException } from '../common/filters/http-exception.filter';
import * as AuthUser from './schemas/auth-user.schemas';
import * as FleetGeo from './schemas/fleet-geo.schemas';
import * as PricingPromo from './schemas/pricing-promo-rewards.schemas';
import * as RidesDispatch from './schemas/rides-dispatch.schemas';
import * as ParcelLogistics from './schemas/parcel-logistics.schemas';
import * as Financials from './schemas/financials.schemas';
import * as CommsAdmin from './schemas/comms-support-admin-reliability.schemas';
import * as AdminExtended from './schemas/admin-ops-extended.schemas';
import { OutboxEvent } from './schemas/comms-support-admin-reliability.schemas';

@Injectable()
export class MongoTransactionService implements OnModuleInit {
  private readonly logger = new Logger(MongoTransactionService.name);
  private transactionsSupported = false;

  constructor(@InjectConnection() private readonly connection: Connection) {}

  async onModuleInit(): Promise<void> {
    await this.verifyReplicaSetCapabilities();
  }

  async verifyReplicaSetCapabilities(): Promise<{ connected: boolean; transactionsSupported: boolean; topology: string }> {
    if (this.connection.readyState !== 1) {
      throw new Error('MongoDB connection is not ready.');
    }
    const admin = this.connection.db!.admin();
    const hello = await admin.command({ hello: 1 });
    const isReplicaSet = Boolean(hello.setName || hello.isreplicaset || hello.msg === 'isdbgrid');
    this.transactionsSupported = isReplicaSet;
    const topology = hello.setName ? `replicaSet(${hello.setName})` : hello.msg || 'standalone';

    if (!isReplicaSet) {
      throw new Error(
        `CONFIGURATION BLOCKER: MongoDB topology "${topology}" does not support multi-document ACID transactions. Replica set or sharded cluster required.`,
      );
    }

    this.logger.log(`MongoDB ready (${topology}, ACID transactions verified).`);
    return { connected: true, transactionsSupported: true, topology };
  }

  isTransactionsSupported(): boolean {
    return this.transactionsSupported;
  }

  async runInTransaction<T>(fn: (session: ClientSession) => Promise<T>): Promise<T> {
    if (!this.transactionsSupported) {
      await this.verifyReplicaSetCapabilities();
    }
    const session = await this.connection.startSession();
    try {
      let result!: T;
      await session.withTransaction(
        async () => {
          result = await fn(session);
        },
        {
          readPreference: 'primary',
          readConcern: { level: 'snapshot' },
          writeConcern: { w: 'majority' },
        },
      );
      return result;
    } finally {
      await session.endSession();
    }
  }
}

@Injectable()
export class OutboxService {
  private readonly logger = new Logger(OutboxService.name);
  private readonly listeners = new Map<string, Array<(event: { aggregateId: string; payload: Record<string, unknown> }) => Promise<void> | void>>();

  constructor(@InjectConnection() private readonly connection: Connection) {}

  registerHandler(
    eventType: string,
    handler: (event: { aggregateId: string; payload: Record<string, unknown> }) => Promise<void> | void,
  ): void {
    const existing = this.listeners.get(eventType) || [];
    existing.push(handler);
    this.listeners.set(eventType, existing);
  }

  async enqueue(
    session: ClientSession | null,
    aggregateType: string,
    aggregateId: string,
    eventType: string,
    payload: Record<string, unknown>,
  ): Promise<void> {
    const model = this.connection.model(OutboxEvent.name);
    await model.create(
      [
        {
          aggregateType,
          aggregateId,
          eventType,
          payload,
          status: 'pending',
          attempts: 0,
          nextAttemptAt: new Date(),
        },
      ],
      session ? { session } : undefined,
    );
  }

  async flushPending(limit = 50): Promise<number> {
    const model = this.connection.model(OutboxEvent.name);
    const pending = await model
      .find({ status: 'pending', nextAttemptAt: { $lte: new Date() } })
      .sort({ createdAt: 1 })
      .limit(limit)
      .exec();

    let processed = 0;
    for (const evt of pending) {
      const handlers = this.listeners.get(evt.eventType) || [];
      try {
        for (const handler of handlers) {
          await handler({ aggregateId: evt.aggregateId, payload: evt.payload });
        }
        await model.updateOne(
          { _id: evt._id, status: 'pending' },
          { $set: { status: 'published', processedAt: new Date() } },
        );
        processed += 1;
      } catch (err) {
        const nextAttempts = evt.attempts + 1;
        this.logger.warn(`Outbox event ${evt._id} failed attempt ${nextAttempts}: ${(err as Error).message}`);
        await model.updateOne(
          { _id: evt._id },
          {
            $set: {
              attempts: nextAttempts,
              status: nextAttempts >= 5 ? 'failed' : 'pending',
              nextAttemptAt: new Date(Date.now() + nextAttempts * 5000),
            },
          },
        );
      }
    }
    return processed;
  }
}

@Injectable()
export class IdempotencyService {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  async executeIdempotent<T>(
    actorId: string,
    scope: string,
    key: string | undefined,
    requestHash: string,
    fn: () => Promise<T>,
  ): Promise<T> {
    if (!key) {
      return fn();
    }
    const model = this.connection.model<CommsAdmin.IdempotencyRecordDocument>(CommsAdmin.IdempotencyRecord.name);
    const existing = await model.findOne({ actorId, scope, key }).lean().exec();
    if (existing) {
      if (existing.requestHash !== requestHash) {
        throw new DomainException(
          'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD',
          'Idempotency-Key cannot be reused with a different request payload.',
          409,
        );
      }
      if (existing.status === 'completed') {
        return existing.responseBody as T;
      }
      throw new DomainException(
        'IDEMPOTENCY_REQUEST_IN_PROGRESS',
        'A matching request with this Idempotency-Key is already executing.',
        409,
      );
    }

    await model.create({
      actorId,
      scope,
      key,
      requestHash,
      status: 'in_progress',
      expiresAt: new Date(Date.now() + 24 * 3600 * 1000),
    });

    try {
      const result = await fn();
      await model.updateOne(
        { actorId, scope, key },
        { $set: { status: 'completed', responseBody: result, responseStatus: 200 } },
      );
      return result;
    } catch (err) {
      await model.deleteOne({ actorId, scope, key, status: 'in_progress' });
      throw err;
    }
  }
}

export const ALL_SCHEMA_DEFINITIONS = [
  { name: AuthUser.User.name, schema: AuthUser.UserSchema },
  { name: AuthUser.UserDevice.name, schema: AuthUser.UserDeviceSchema },
  { name: AuthUser.UserSession.name, schema: AuthUser.UserSessionSchema },
  { name: AuthUser.OtpChallenge.name, schema: AuthUser.OtpChallengeSchema },
  { name: AuthUser.UserConsent.name, schema: AuthUser.UserConsentSchema },
  { name: AuthUser.SavedPlace.name, schema: AuthUser.SavedPlaceSchema },
  { name: AuthUser.RecentDestination.name, schema: AuthUser.RecentDestinationSchema },
  { name: AuthUser.EmergencyContact.name, schema: AuthUser.EmergencyContactSchema },

  { name: FleetGeo.Country.name, schema: FleetGeo.CountrySchema },
  { name: FleetGeo.ServiceRegion.name, schema: FleetGeo.ServiceRegionSchema },
  { name: FleetGeo.VehicleCategory.name, schema: FleetGeo.VehicleCategorySchema },
  { name: FleetGeo.ServiceCategory.name, schema: FleetGeo.ServiceCategorySchema },
  { name: FleetGeo.Driver.name, schema: FleetGeo.DriverSchema },
  { name: FleetGeo.DriverVerificationDoc.name, schema: FleetGeo.DriverVerificationDocSchema },
  { name: FleetGeo.Vehicle.name, schema: FleetGeo.VehicleSchema },
  { name: FleetGeo.DriverLocation.name, schema: FleetGeo.DriverLocationSchema },
  { name: FleetGeo.DriverLocationHistory.name, schema: FleetGeo.DriverLocationHistorySchema },

  { name: PricingPromo.PricingRule.name, schema: PricingPromo.PricingRuleSchema },
  { name: PricingPromo.FareQuote.name, schema: PricingPromo.FareQuoteSchema },
  { name: PricingPromo.PromoCode.name, schema: PricingPromo.PromoCodeSchema },
  { name: PricingPromo.PromoRedemption.name, schema: PricingPromo.PromoRedemptionSchema },
  { name: PricingPromo.RidePassPlan.name, schema: PricingPromo.RidePassPlanSchema },
  { name: PricingPromo.RidePass.name, schema: PricingPromo.RidePassSchema },
  { name: PricingPromo.ReferralRecord.name, schema: PricingPromo.ReferralRecordSchema },
  { name: PricingPromo.RewardTransaction.name, schema: PricingPromo.RewardTransactionSchema },

  { name: RidesDispatch.Ride.name, schema: RidesDispatch.RideSchema },
  { name: RidesDispatch.RideDispatchOffer.name, schema: RidesDispatch.RideDispatchOfferSchema },
  { name: RidesDispatch.RideStateEvent.name, schema: RidesDispatch.RideStateEventSchema },
  { name: RidesDispatch.RideReview.name, schema: RidesDispatch.RideReviewSchema },

  { name: ParcelLogistics.ParcelOrder.name, schema: ParcelLogistics.ParcelOrderSchema },
  { name: ParcelLogistics.ParcelDispatchOffer.name, schema: ParcelLogistics.ParcelDispatchOfferSchema },
  { name: ParcelLogistics.ParcelStateEvent.name, schema: ParcelLogistics.ParcelStateEventSchema },
  { name: ParcelLogistics.ParcelClaim.name, schema: ParcelLogistics.ParcelClaimSchema },

  { name: Financials.Wallet.name, schema: Financials.WalletSchema },
  { name: Financials.LedgerAccount.name, schema: Financials.LedgerAccountSchema },
  { name: Financials.LedgerJournal.name, schema: Financials.LedgerJournalSchema },
  { name: Financials.WalletTransaction.name, schema: Financials.WalletTransactionSchema },
  { name: Financials.Payment.name, schema: Financials.PaymentSchema },
  { name: Financials.Refund.name, schema: Financials.RefundSchema },
  { name: Financials.DriverPayout.name, schema: Financials.DriverPayoutSchema },
  { name: Financials.WebhookEvent.name, schema: Financials.WebhookEventSchema },

  { name: CommsAdmin.ChatMessage.name, schema: CommsAdmin.ChatMessageSchema },
  { name: CommsAdmin.NotificationRecord.name, schema: CommsAdmin.NotificationRecordSchema },
  { name: CommsAdmin.NotificationPreference.name, schema: CommsAdmin.NotificationPreferenceSchema },
  { name: CommsAdmin.SupportReason.name, schema: CommsAdmin.SupportReasonSchema },
  { name: CommsAdmin.SupportTicket.name, schema: CommsAdmin.SupportTicketSchema },
  { name: CommsAdmin.SupportMessage.name, schema: CommsAdmin.SupportMessageSchema },
  { name: CommsAdmin.SosIncident.name, schema: CommsAdmin.SosIncidentSchema },
  { name: CommsAdmin.TripShareToken.name, schema: CommsAdmin.TripShareTokenSchema },
  { name: CommsAdmin.AdminUser.name, schema: CommsAdmin.AdminUserSchema },
  { name: CommsAdmin.AppConfigRecord.name, schema: CommsAdmin.AppConfigRecordSchema },
  { name: CommsAdmin.AuditLog.name, schema: CommsAdmin.AuditLogSchema },
  { name: CommsAdmin.IdempotencyRecord.name, schema: CommsAdmin.IdempotencyRecordSchema },
  { name: CommsAdmin.OutboxEvent.name, schema: CommsAdmin.OutboxEventSchema },
  { name: CommsAdmin.SchemaMigration.name, schema: CommsAdmin.SchemaMigrationSchema },

  { name: AdminExtended.VehicleGroup.name, schema: AdminExtended.VehicleGroupSchema },
  { name: AdminExtended.VehicleModelCatalog.name, schema: AdminExtended.VehicleModelCatalogSchema },
  { name: AdminExtended.OutstationRequest.name, schema: AdminExtended.OutstationRequestSchema },
  { name: AdminExtended.OutstationBid.name, schema: AdminExtended.OutstationBidSchema },
  { name: AdminExtended.DriverSubscriptionPlan.name, schema: AdminExtended.DriverSubscriptionPlanSchema },
  { name: AdminExtended.DriverSubscription.name, schema: AdminExtended.DriverSubscriptionSchema },
  { name: AdminExtended.OutstationAd.name, schema: AdminExtended.OutstationAdSchema },
  { name: AdminExtended.RequiredActionDef.name, schema: AdminExtended.RequiredActionDefSchema },
  { name: AdminExtended.RequiredActionCompletion.name, schema: AdminExtended.RequiredActionCompletionSchema },
  { name: AdminExtended.GeoSubdivision.name, schema: AdminExtended.GeoSubdivisionSchema },
  { name: AdminExtended.SiteContent.name, schema: AdminExtended.SiteContentSchema },
  { name: AdminExtended.EmailTemplate.name, schema: AdminExtended.EmailTemplateSchema },
  { name: AdminExtended.OperationalLog.name, schema: AdminExtended.OperationalLogSchema },
  { name: AdminExtended.TestGenerationRun.name, schema: AdminExtended.TestGenerationRunSchema },
];

@Global()
@Module({
  imports: [
    MongooseModule.forRootAsync({
      useFactory: () => {
        const env = loadEnv();
        return {
          uri: env.MONGODB_URI,
          dbName: env.MONGODB_DB_NAME,
          maxPoolSize: 20,
          minPoolSize: 2,
          serverSelectionTimeoutMS: 8000,
          socketTimeoutMS: 30000,
          retryWrites: true,
          autoIndex: env.NODE_ENV !== 'production',
        };
      },
    }),
    MongooseModule.forFeature(ALL_SCHEMA_DEFINITIONS),
  ],
  providers: [MongoTransactionService, OutboxService, IdempotencyService],
  exports: [MongooseModule, MongoTransactionService, OutboxService, IdempotencyService],
})
export class DatabaseModule implements OnModuleDestroy {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  async onModuleDestroy(): Promise<void> {
    await this.connection.close();
  }
}
