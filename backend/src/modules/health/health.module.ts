import { Controller, Get, HttpStatus, Module, Res } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { FastifyReply } from 'fastify';
import { Connection } from 'mongoose';
import { Public } from '../../common/decorators/auth.decorators';
import { loadEnv } from '../../config/env.config';
import { MongoTransactionService } from '../../database/database.module';
import { RedisService } from '../../redis/redis.module';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    private readonly txService: MongoTransactionService,
    private readonly redis: RedisService,
  ) {}

  @Public()
  @Get('live')
  @ApiOperation({ summary: 'Liveness probe' })
  live() {
    return {
      status: 'alive',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }

  @Public()
  @Get('ready')
  @ApiOperation({ summary: 'Readiness probe verifying MongoDB transactions, Redis and config' })
  async ready(@Res() reply: FastifyReply) {
    const env = loadEnv();
    const mongoReady = this.connection.readyState === 1;
    const txReady = this.txService.isTransactionsSupported();
    const redisStatus = await this.redis.ping();

    const ok = mongoReady && txReady;
    const statusCode = ok ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE;

    return reply.status(statusCode).send({
      success: ok,
      data: {
        status: ok ? 'ready' : 'degraded',
        mongodb: {
          connected: mongoReady,
          transactionsSupported: txReady,
          dbName: env.MONGODB_DB_NAME,
        },
        redis: redisStatus,
        providers: {
          sms: env.SMS_PROVIDER,
          maps: env.MAPS_PROVIDER,
          routes: env.ROUTES_PROVIDER,
          mapsKeyConfigured: Boolean(env.GOOGLE_MAPS_SERVER_API_KEY),
          mapsRegion: env.GOOGLE_MAPS_REGION,
          trafficAware: env.GOOGLE_MAPS_TRAFFIC_AWARE,
          payment: env.PAYMENT_PROVIDER,
          storage: env.STORAGE_PROVIDER,
          calling: env.CALLING_PROVIDER,
        },
      },
      meta: { timestamp: new Date().toISOString() },
    });
  }
}

@Module({
  controllers: [HealthController],
})
export class HealthModule {}
