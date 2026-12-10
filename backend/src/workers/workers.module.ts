import { Injectable, Logger, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import { loadEnv } from '../config/env.config';
import { OutboxService } from '../database/database.module';
import { DispatchModule, DispatchService } from '../modules/dispatch/dispatch.module';
import { RedisService } from '../redis/redis.module';

@Injectable()
export class BackgroundWorkersService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BackgroundWorkersService.name);
  private dispatchQueue: Queue | null = null;
  private dispatchWorker: Worker | null = null;
  private outboxTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly redis: RedisService,
    private readonly dispatchService: DispatchService,
    private readonly outbox: OutboxService,
  ) {}

  async onModuleInit(): Promise<void> {
    const env = loadEnv();
    if (!env.ENABLE_WORKERS || env.NODE_ENV === 'test') {
      return;
    }

    const redisClient = this.redis.getClient();
    if (redisClient) {
      try {
        const connection = { url: env.REDIS_URL, maxRetriesPerRequest: null };
        this.dispatchQueue = new Queue('laso-dispatch', { connection });
        this.dispatchWorker = new Worker(
          'laso-dispatch',
          async (job) => {
            if (job.name === 'dispatch-wave') {
              const { rideId, waveNumber } = job.data as { rideId: string; waveNumber: number };
              await this.dispatchService.dispatchWave(rideId, waveNumber);
            } else if (job.name === 'expire-stale') {
              await this.dispatchService.expireTimedOutRides();
            }
          },
          { connection },
        );

        await this.dispatchQueue.add(
          'expire-stale',
          {},
          { repeat: { every: 15000 }, jobId: 'expire-stale-repeat' },
        );
        this.logger.log('BullMQ dispatch worker & repeating expiration job started.');
      } catch (err) {
        this.logger.warn(`BullMQ initialization skipped (${(err as Error).message}).`);
      }
    }

    this.outboxTimer = setInterval(() => {
      this.outbox.flushPending(25).catch(() => undefined);
    }, 3000);
  }

  async onModuleDestroy(): Promise<void> {
    if (this.outboxTimer) clearInterval(this.outboxTimer);
    if (this.dispatchWorker) await this.dispatchWorker.close().catch(() => undefined);
    if (this.dispatchQueue) await this.dispatchQueue.close().catch(() => undefined);
  }
}

@Module({
  imports: [DispatchModule],
  providers: [BackgroundWorkersService],
})
export class WorkersModule {}
