import 'dotenv/config';
import { ValidationPipe, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from '@fastify/helmet';
import cors from '@fastify/cors';
import { AppModule } from './app.module';
import { loadEnv } from './config/env.config';

export async function createConfiguredApp(): Promise<NestFastifyApplication> {
  const env = loadEnv();
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ bodyLimit: 16 * 1024 * 1024, logger: false }),
    { rawBody: true },
  );

  await app.register(helmet, {
    contentSecurityPolicy: false,
  });

  await app.register(cors, {
    origin: env.NODE_ENV === 'production' ? env.allowedOriginsList : true,
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('LaSO Platform Production API')
    .setDescription('Unified REST & Socket.IO Backend for LaSO Consumer, Driver & Admin')
    .setVersion('1.0.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  app.enableShutdownHooks();
  return app;
}

async function bootstrap() {
  const env = loadEnv();
  const logger = new Logger('LaSOBootstrap');
  const app = await createConfiguredApp();

  await app.listen(env.PORT, '0.0.0.0');
  logger.log(`LaSO Backend listening on ${env.PUBLIC_API_URL} (Swagger: ${env.PUBLIC_API_URL}/api/docs)`);
}

if (require.main === module) {
  bootstrap().catch((err) => {
    console.error('Fatal bootstrap error:', (err as Error).message);
    process.exit(1);
  });
}
