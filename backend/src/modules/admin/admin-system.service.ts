import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import * as fs from 'fs';
import * as os from 'os';
import { Connection, Model, Types } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { AuthenticatedPrincipal } from '../../common/decorators/auth.decorators';
import { DomainException } from '../../common/filters/http-exception.filter';
import { loadEnv } from '../../config/env.config';
import { PaymentMethod, PaymentStatus, RideStatusCode, RideStatusName, RideTypeCode } from '../../contracts/enums';
import { RedisService } from '../../redis/redis.module';
import { RealtimeGateway } from '../realtime/realtime.module';
import {
  EmailTemplate,
  EmailTemplateDocument,
  OperationalLog,
  OperationalLogDocument,
  SiteContent,
  SiteContentDocument,
  TestGenerationRun,
  TestGenerationRunDocument,
} from '../../database/schemas/admin-ops-extended.schemas';
import { Ride, RideDocument } from '../../database/schemas/rides-dispatch.schemas';
import { AdminOpsService } from './admin-ops.service';

const LOG_CATEGORIES = [
  'firebase_push',
  'driver_kyc',
  'driver_orders',
  'ride_dispatch',
  'parcel_dispatch',
  'api_requests',
  'email_services',
  'sms_services',
  'authentication',
  'payment_gateway',
  'background_workers',
  'mongodb',
  'redis',
  'socketio',
  'maps_routing',
  'admin_actions',
  'security_events',
] as const;

const SAFE_CACHE_NAMESPACES: Record<string, { label: string; prefix: string; description: string }> = {
  app_config: { label: 'Application Configuration', prefix: 'app:cfg:*', description: 'Cached public bootstrap config & feature flags' },
  service_catalog: { label: 'Service Catalog', prefix: 'catalog:*', description: 'Cached vehicle segments and service categories' },
  pricing_rules: { label: 'Pricing Rules', prefix: 'pricing:*', description: 'Derived pricing rule lookup cache' },
  service_regions: { label: 'Service Regions', prefix: 'regions:*', description: 'Cached GeoJSON boundaries & country settings' },
  maps_transient: { label: 'Maps & Routing Cache', prefix: 'maps:*', description: 'Short-TTL Google Places, geocoding & route estimates' },
  reports_cache: { label: 'Reporting Cache', prefix: 'reports:*', description: 'Derived analytics aggregation summaries' },
};

function sanitizeEmailHtml(raw: string): string {
  return String(raw || '')
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/\son\w+="[^"]*"/gi, '')
    .replace(/\son\w+='[^']*'/gi, '')
    .replace(/javascript:/gi, '');
}

@Injectable()
export class AdminSystemService {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(SiteContent.name) private readonly contentModel: Model<SiteContentDocument>,
    @InjectModel(EmailTemplate.name) private readonly emailModel: Model<EmailTemplateDocument>,
    @InjectModel(OperationalLog.name) private readonly logModel: Model<OperationalLogDocument>,
    @InjectModel(TestGenerationRun.name) private readonly genModel: Model<TestGenerationRunDocument>,
    @InjectModel(Ride.name) private readonly rideModel: Model<RideDocument>,
    private readonly redis: RedisService,
    private readonly realtime: RealtimeGateway,
    private readonly ops: AdminOpsService,
  ) {}

  async listSiteContent(): Promise<Array<Record<string, unknown>>> {
    const items = await this.contentModel.find().sort({ key: 1, locale: 1 }).lean().exec();
    return items.map((c) => ({ ...c, id: c._id.toString() }));
  }

  async upsertSiteContent(admin: AuthenticatedPrincipal, body: Record<string, any>): Promise<Record<string, unknown>> {
    const key = String(body.key || '').trim().toLowerCase();
    const locale = String(body.locale || 'en').trim().toLowerCase();
    if (!key) throw new DomainException('KEY_REQUIRED', 'Site content key is required.', HttpStatus.BAD_REQUEST);
    const saved = await this.contentModel.findOneAndUpdate(
      { key, locale },
      {
        $set: {
          title: String(body.title || key),
          body: String(body.body || ''),
          status: body.status || 'draft',
          effectiveDate: body.effectiveDate ? new Date(String(body.effectiveDate)) : new Date(),
          updatedBy: admin.userId,
        },
        $inc: { version: 1 },
      },
      { upsert: true, new: true },
    );
    await this.ops.logAudit(admin, 'SITE_CONTENT_UPSERTED', 'site_content', `${key}:${locale}`, { status: saved.status });
    return { ...saved.toObject(), id: saved._id.toString() };
  }

  async listEmailTemplates(): Promise<Array<Record<string, unknown>>> {
    const items = await this.emailModel.find().sort({ templateKey: 1, locale: 1 }).lean().exec();
    return items.map((t) => ({ ...t, id: t._id.toString() }));
  }

  async upsertEmailTemplate(admin: AuthenticatedPrincipal, body: Record<string, any>): Promise<Record<string, unknown>> {
    const templateKey = String(body.templateKey || '').trim().toLowerCase();
    const locale = String(body.locale || 'en').trim().toLowerCase();
    if (!templateKey) throw new DomainException('TEMPLATE_KEY_REQUIRED', 'templateKey is required.', HttpStatus.BAD_REQUEST);

    const existing = await this.emailModel.findOne({ templateKey, locale }).lean().exec();
    const history = existing?.versionsHistory ? [...existing.versionsHistory] : [];
    if (existing) {
      history.unshift({ version: existing.version, subject: existing.subject, bodyHtml: existing.bodyHtml, savedAt: new Date() });
    }

    const saved = await this.emailModel.findOneAndUpdate(
      { templateKey, locale },
      {
        $set: {
          name: String(body.name || templateKey),
          subject: String(body.subject || ''),
          headerHtml: sanitizeEmailHtml(body.headerHtml || ''),
          bodyHtml: sanitizeEmailHtml(body.bodyHtml || ''),
          footerHtml: sanitizeEmailHtml(body.footerHtml || ''),
          plainText: String(body.plainText || ''),
          variables: Array.isArray(body.variables) ? body.variables : [],
          status: body.status === 'published' ? 'published' : 'draft',
          version: (existing?.version || 0) + 1,
          versionsHistory: history.slice(0, 10),
          updatedBy: admin.userId,
        },
      },
      { upsert: true, new: true },
    );
    await this.ops.logAudit(admin, 'EMAIL_TEMPLATE_UPSERTED', 'email_template', `${templateKey}:${locale}`, { version: saved.version });
    return { ...saved.toObject(), id: saved._id.toString() };
  }

  async previewEmailTemplate(templateKey: string, locale = 'en'): Promise<Record<string, unknown>> {
    const tpl = await this.emailModel.findOne({ templateKey: templateKey.toLowerCase(), locale: locale.toLowerCase() }).lean().exec();
    if (!tpl) throw new DomainException('TEMPLATE_NOT_FOUND', 'Email template not found.', HttpStatus.NOT_FOUND);

    const syntheticVars: Record<string, string> = {
      userName: 'Tashi Dorji',
      driverName: 'Karma Wangchuk',
      rideId: 'LASO-DEMO-1001',
      parcelId: 'LASO-P-DEMO-1001',
      amount: '240.00',
      currency: 'BTN',
      verificationCode: '[SYNTHETIC-PREVIEW-000000]',
      supportEmail: 'support@laso.example',
      companyName: 'LaSO Mobility',
      companyWebsite: 'https://laso.example',
      privacyPolicyUrl: 'https://laso.example/privacy-draft',
      termsUrl: 'https://laso.example/terms-draft',
      refundPolicyUrl: 'https://laso.example/refund-draft',
    };

    const substitute = (input: string) =>
      sanitizeEmailHtml(input).replace(/\{\{(\w+)\}\}/g, (_, k: string) => syntheticVars[k] ?? `{{${k}}}`);

    const renderedHtml = `<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#F5F8FA;font-family:Roboto,Arial,sans-serif;color:#0B2B57;"><div style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #D8E1E8;border-radius:12px;overflow:hidden;"><div style="background:#0B2B57;color:#FFFFFF;padding:18px 22px;font-weight:700;font-size:16px;">LaSO Mobility</div><div style="padding:20px 22px;">${substitute(tpl.headerHtml)}${substitute(tpl.bodyHtml)}${substitute(tpl.footerHtml)}</div><div style="padding:14px 22px;background:#EDF2F6;font-size:12px;color:#526174;">© ${new Date().getFullYear()} LaSO Mobility · Configured Development Preview</div></div></body></html>`;

    return {
      templateKey: tpl.templateKey,
      locale: tpl.locale,
      subject: substitute(tpl.subject),
      renderedHtml,
      renderedText: substitute(tpl.plainText),
      smtpConfigured: Boolean(loadEnv().SMTP_HOST),
    };
  }

  async getLogsSummary(): Promise<Array<Record<string, unknown>>> {
    const agg = await this.logModel.aggregate([
      {
        $group: {
          _id: '$category',
          total: { $sum: 1 },
          errors: { $sum: { $cond: [{ $eq: ['$level', 'error'] }, 1, 0] } },
          warnings: { $sum: { $cond: [{ $eq: ['$level', 'warn'] }, 1, 0] } },
          lastUpdated: { $max: '$createdAt' },
        },
      },
    ]);
    const map = new Map(agg.map((a) => [a._id, a]));
    return LOG_CATEGORIES.map((cat) => {
      const hit = map.get(cat);
      return {
        category: cat,
        total: hit?.total || 0,
        errorCount: hit?.errors || 0,
        warningCount: hit?.warnings || 0,
        lastUpdated: hit?.lastUpdated || null,
        healthStatus: (hit?.errors || 0) > 5 ? 'degraded' : 'healthy',
      };
    });
  }

  async queryLogs(q: { category?: string; level?: string; search?: string; page?: string; limit?: string }): Promise<Record<string, unknown>> {
    const page = Math.max(Number(q.page) || 1, 1);
    const limit = Math.min(Math.max(Number(q.limit) || 30, 1), 100);
    const filter: Record<string, unknown> = {};
    if (q.category) filter.category = q.category;
    if (q.level) filter.level = q.level;
    if (q.search?.trim()) {
      const rx = new RegExp(q.search.trim(), 'i');
      filter.$or = [{ message: rx }, { event: rx }, { requestId: rx }];
    }
    const [items, total] = await Promise.all([
      this.logModel.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean().exec(),
      this.logModel.countDocuments(filter),
    ]);
    return { items: items.map((l) => ({ ...l, id: l._id.toString() })), total, page, limit };
  }

  async getSystemInfo(): Promise<Record<string, unknown>> {
    const env = loadEnv();
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = Math.max(0, totalMem - freeMem);
    const cpus = os.cpus();
    const procMem = process.memoryUsage();
    const loadAvg = os.loadavg();

    let disk: { totalBytes: number; availableBytes: number; usedBytes: number; usedPct: number } | null = null;
    try {
      const stat = fs.statfsSync(process.cwd());
      const totalBytes = Number(stat.blocks) * Number(stat.bsize);
      const availableBytes = Number(stat.bavail) * Number(stat.bsize);
      const usedBytes = Math.max(0, totalBytes - availableBytes);
      disk = {
        totalBytes,
        availableBytes,
        usedBytes,
        usedPct: totalBytes > 0 ? Number(((usedBytes / totalBytes) * 100).toFixed(1)) : 0,
      };
    } catch {
      disk = null;
    }

    const redisPing = await this.redis.ping();
    const socketClientsCount = this.realtime.server?.engine?.clientsCount ?? 0;

    return {
      runtime: {
        framework: 'NestJS + Fastify',
        nodeVersion: process.version,
        platform: process.platform,
        arch: process.arch,
        environment: env.NODE_ENV,
        uptimeSeconds: Math.round(process.uptime()),
      },
      memory: {
        totalBytes: totalMem,
        usedBytes: usedMem,
        freeBytes: freeMem,
        usagePct: totalMem > 0 ? Number(((usedMem / totalMem) * 100).toFixed(1)) : 0,
        processRssBytes: procMem.rss,
        heapUsedBytes: procMem.heapUsed,
        heapTotalBytes: procMem.heapTotal,
      },
      cpu: {
        logicalThreads: cpus.length,
        model: cpus[0]?.model || 'unknown',
        loadAverage1m: Number((loadAvg[0] || 0).toFixed(2)),
      },
      storage: {
        provider: env.STORAGE_PROVIDER,
        disk,
      },
      services: {
        mongodbConnected: this.connection.readyState === 1,
        mongodbDbName: env.MONGODB_DB_NAME,
        redisHealthy: redisPing.healthy,
        redisMode: redisPing.mode,
        activeSocketConnections: socketClientsCount,
        workersEnabled: env.ENABLE_WORKERS,
      },
    };
  }

  async listCacheNamespaces(): Promise<Array<Record<string, unknown>>> {
    const client = this.redis.getClient();
    const out: Array<Record<string, unknown>> = [];
    for (const [key, info] of Object.entries(SAFE_CACHE_NAMESPACES)) {
      let approxKeys = 0;
      if (client) {
        const keys = await client.keys(info.prefix).catch(() => []);
        approxKeys = keys.length;
      }
      out.push({ namespace: key, label: info.label, description: info.description, prefix: info.prefix, approxKeys });
    }
    return out;
  }

  async invalidateCacheNamespace(admin: AuthenticatedPrincipal, namespace: string, reason: string): Promise<Record<string, unknown>> {
    const def = SAFE_CACHE_NAMESPACES[namespace];
    if (!def) {
      throw new DomainException('UNSAFE_CACHE_NAMESPACE', 'Cache namespace is not permitted for invalidation.', HttpStatus.BAD_REQUEST);
    }
    if (!reason?.trim()) {
      throw new DomainException('REASON_REQUIRED', 'Audit reason is required to invalidate cache.', HttpStatus.BAD_REQUEST);
    }

    let deletedKeys = 0;
    const client = this.redis.getClient();
    if (client) {
      let cursor = '0';
      do {
        const [nextCursor, keys] = await client.scan(cursor, 'MATCH', def.prefix, 'COUNT', 100);
        cursor = nextCursor;
        if (keys.length > 0) {
          deletedKeys += await client.del(...keys);
        }
      } while (cursor !== '0');
    } else {
      this.redis.clearTestMemory();
    }

    await this.ops.logAudit(admin, 'CACHE_NAMESPACE_INVALIDATED', 'cache', namespace, { reason, deletedKeys });
    return { namespace, deletedKeys, invalidatedAt: new Date().toISOString() };
  }

  async listGeneratorRuns(): Promise<Array<Record<string, unknown>>> {
    const runs = await this.genModel.find().sort({ createdAt: -1 }).limit(50).lean().exec();
    return runs.map((r) => ({ ...r, id: r._id.toString() }));
  }

  async generateSyntheticRides(
    admin: AuthenticatedPrincipal,
    body: { count?: number; segmentSlug?: string; rideType?: number; regionSlug?: string; scenario?: string },
  ): Promise<Record<string, unknown>> {
    const env = loadEnv();
    if (env.NODE_ENV === 'production' || env.NODE_ENV === 'staging') {
      throw new DomainException('GENERATOR_FORBIDDEN_ENV', 'Development ride generator is disabled in staging and production.', HttpStatus.FORBIDDEN);
    }

    const count = Math.min(Math.max(Number(body.count) || 3, 1), 25);
    const segmentSlug = String(body.segmentSlug || 'laso-sedan').toLowerCase();
    const rideType = Number(body.rideType || RideTypeCode.DAILY);
    const regionSlug = String(body.regionSlug || 'thimphu').toLowerCase();
    const scenario = String(body.scenario || 'completed');
    const runId = `gen_${uuidv4().slice(0, 10)}`;

    const syntheticUserId = new Types.ObjectId();
    const rideIds: string[] = [];
    const statusTarget =
      scenario === 'requested'
        ? { code: RideStatusCode.REQUESTED, name: RideStatusName.REQUESTED }
        : scenario === 'user_cancelled'
          ? { code: RideStatusCode.CANCELED_BY_USER, name: RideStatusName.CANCELED_BY_USER }
          : scenario === 'no_driver'
            ? { code: RideStatusCode.NO_DRIVER_AVAILABLE, name: RideStatusName.NO_DRIVER_AVAILABLE }
            : { code: RideStatusCode.COMPLETED, name: RideStatusName.COMPLETED };

    for (let i = 0; i < count; i++) {
      const created = await this.rideModel.create({
        publicId: `syn_${runId}_${i}`,
        rideNumber: `LASO-SYN-${Date.now().toString().slice(-5)}-${i}`,
        userId: syntheticUserId,
        vehicleCategorySlug: segmentSlug,
        regionSlug,
        rideType,
        statusCode: statusTarget.code,
        statusName: statusTarget.name,
        pickup: {
          address: `Synthetic Pickup #${i + 1}, Thimphu`,
          name: 'Synthetic Pickup',
          city: 'Thimphu',
          countryCode: 'BT',
          location: { type: 'Point', coordinates: [89.6339, 27.4712] },
        },
        destination: {
          address: `Synthetic Drop #${i + 1}, Thimphu`,
          name: 'Synthetic Drop',
          city: 'Thimphu',
          countryCode: 'BT',
          location: { type: 'Point', coordinates: [89.635, 27.4894] },
        },
        estimatedDistanceMeters: 3200 + i * 150,
        estimatedDurationSeconds: 420 + i * 30,
        currencyCode: 'BTN',
        quotedFareMinor: 12000,
        discountMinor: 0,
        finalFareMinor: 12000,
        platformFeeMinor: 1800,
        driverCutMinor: 10200,
        fareBreakdown: { baseFareMinor: 5000, distanceFareMinor: 5000, timeFareMinor: 2000, totalFareMinor: 12000 },
        pricingRuleVersion: 1,
        paymentMethod: PaymentMethod.CASH,
        paymentStatus: statusTarget.code === RideStatusCode.COMPLETED ? PaymentStatus.PAID : PaymentStatus.PENDING,
        startOtpHash: 'synthetic_non_auth',
        startOtpEnc: 'synthetic_non_auth',
        idempotencyKey: `syn_${runId}_${i}`,
        requestedAt: new Date(),
        completedAt: statusTarget.code === RideStatusCode.COMPLETED ? new Date() : null,
        isTestSynthetic: true,
        testRunId: runId,
      });
      rideIds.push(created._id.toString());
    }

    const run = await this.genModel.create({
      runId,
      scenario,
      segmentSlug,
      rideType,
      regionSlug,
      requestedCount: count,
      generatedCount: rideIds.length,
      status: 'completed',
      rideIds,
      createdByAdminId: admin.userId,
    });
    await this.ops.logAudit(admin, 'DEV_SYNTHETIC_RIDES_GENERATED', 'test_generation_run', runId, { count, scenario });
    return { ...run.toObject(), id: run._id.toString() };
  }

  async cleanupSyntheticRun(admin: AuthenticatedPrincipal, runId: string): Promise<Record<string, unknown>> {
    const env = loadEnv();
    if (env.NODE_ENV === 'production' || env.NODE_ENV === 'staging') {
      throw new DomainException('GENERATOR_FORBIDDEN_ENV', 'Disabled in production/staging.', HttpStatus.FORBIDDEN);
    }
    const delRes = await this.rideModel.deleteMany({ testRunId: runId, isTestSynthetic: true });
    await this.genModel.updateOne({ runId }, { $set: { status: 'cleaned' } });
    await this.ops.logAudit(admin, 'DEV_SYNTHETIC_RUN_CLEANED', 'test_generation_run', runId, { deletedCount: delRes.deletedCount });
    return { runId, deletedCount: delRes.deletedCount };
  }
}
