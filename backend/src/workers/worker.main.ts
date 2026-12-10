import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '../app.module';

async function bootstrapWorker() {
  process.env.ENABLE_WORKERS = 'true';
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter());
  app.enableShutdownHooks();
  await app.init();
  console.log('LaSO Background Worker process initialized cleanly.');
}

bootstrapWorker().catch((err) => {
  console.error('Worker startup failed:', err);
  process.exit(1);
});
