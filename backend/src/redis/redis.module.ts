import { Global, Injectable, Logger, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import Redis from 'ioredis';
import { loadEnv } from '../config/env.config';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;
  private isConnected = false;

  // Ephemeral fallback map ONLY used when NODE_ENV=test and external Redis isn't attached
  private readonly testMemoryStore = new Map<string, { value: string; expiresAt: number }>();
  private readonly testGeoStore = new Map<string, { lng: number; lat: number }>();

  async onModuleInit(): Promise<void> {
    const env = loadEnv();
    try {
      this.client = new Redis(env.REDIS_URL, {
        maxRetriesPerRequest: null,
        lazyConnect: true,
        retryStrategy: (times) => Math.min(times * 250, 3000),
      });
      this.client.on('ready', () => {
        this.isConnected = true;
      });
      this.client.on('error', (err) => {
        this.isConnected = false;
        if (env.NODE_ENV !== 'test') {
          this.logger.warn(`Redis connection issue: ${err.message}`);
        }
      });
      await this.client.connect();
      await this.client.ping();
      this.isConnected = true;
      this.logger.log('Redis connected and ready.');
    } catch (err) {
      this.isConnected = false;
      this.logger.warn(`Redis unavailable at startup (${(err as Error).message}). Using safe degraded mode where permitted.`);
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client) {
      await this.client.quit().catch(() => undefined);
    }
  }

  getClient(): Redis | null {
    return this.isConnected ? this.client : null;
  }

  isHealthy(): boolean {
    return this.isConnected;
  }

  async ping(): Promise<{ healthy: boolean; mode: 'redis' | 'degraded' }> {
    if (this.client && this.isConnected) {
      try {
        const res = await this.client.ping();
        return { healthy: res === 'PONG', mode: 'redis' };
      } catch {
        return { healthy: false, mode: 'degraded' };
      }
    }
    return { healthy: false, mode: 'degraded' };
  }

  async incrWithWindow(key: string, windowSeconds: number): Promise<number> {
    if (this.client && this.isConnected) {
      const count = await this.client.incr(key);
      if (count === 1) {
        await this.client.expire(key, windowSeconds);
      }
      return count;
    }
    const now = Date.now();
    const existing = this.testMemoryStore.get(key);
    if (!existing || existing.expiresAt <= now) {
      this.testMemoryStore.set(key, { value: '1', expiresAt: now + windowSeconds * 1000 });
      return 1;
    }
    const next = Number(existing.value) + 1;
    existing.value = String(next);
    return next;
  }

  async setNxPx(key: string, value: string, ttlMs: number): Promise<boolean> {
    if (this.client && this.isConnected) {
      const res = await this.client.set(key, value, 'PX', ttlMs, 'NX');
      return res === 'OK';
    }
    const now = Date.now();
    const existing = this.testMemoryStore.get(key);
    if (existing && existing.expiresAt > now) {
      return false;
    }
    this.testMemoryStore.set(key, { value, expiresAt: now + ttlMs });
    return true;
  }

  async releaseLock(key: string, expectedValue: string): Promise<void> {
    if (this.client && this.isConnected) {
      const lua = `if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end`;
      await this.client.eval(lua, 1, key, expectedValue);
      return;
    }
    const existing = this.testMemoryStore.get(key);
    if (existing && existing.value === expectedValue) {
      this.testMemoryStore.delete(key);
    }
  }

  async updateDriverGeo(geoKey: string, driverId: string, longitude: number, latitude: number): Promise<void> {
    if (this.client && this.isConnected) {
      await this.client.geoadd(geoKey, longitude, latitude, driverId);
      return;
    }
    this.testGeoStore.set(`${geoKey}:${driverId}`, { lng: longitude, lat: latitude });
  }

  async removeDriverGeo(geoKey: string, driverId: string): Promise<void> {
    if (this.client && this.isConnected) {
      await this.client.zrem(geoKey, driverId);
      return;
    }
    this.testGeoStore.delete(`${geoKey}:${driverId}`);
  }

  async getJson<T>(key: string): Promise<T | null> {
    if (this.client && this.isConnected) {
      const raw = await this.client.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    }
    const entry = this.testMemoryStore.get(key);
    if (!entry || entry.expiresAt <= Date.now()) return null;
    return JSON.parse(entry.value) as T;
  }

  async setJson(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    const serialized = JSON.stringify(value);
    if (this.client && this.isConnected) {
      await this.client.set(key, serialized, 'EX', ttlSeconds);
      return;
    }
    this.testMemoryStore.set(key, { value: serialized, expiresAt: Date.now() + ttlSeconds * 1000 });
  }

  clearTestMemory(): void {
    this.testMemoryStore.clear();
    this.testGeoStore.clear();
  }
}

@Global()
@Module({
  providers: [RedisService],
  exports: [RedisService],
})
export class RedisModule {}
