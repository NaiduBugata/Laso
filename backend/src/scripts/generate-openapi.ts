import 'dotenv/config';
import * as fs from 'fs';
import * as path from 'path';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from '../app.module';

async function generateOpenApi() {
  process.env.ENABLE_WORKERS = 'false';
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter(),
    { logger: false },
  );

  const config = new DocumentBuilder()
    .setTitle('LaSO Platform Production API')
    .setDescription('Unified REST API for LaSO Consumer, Driver & Admin')
    .setVersion('1.0.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);
  const docsDir = path.resolve(__dirname, '../../docs');
  fs.mkdirSync(docsDir, { recursive: true });
  fs.writeFileSync(path.join(docsDir, 'openapi.json'), JSON.stringify(document, null, 2));

  // Generate minimal Postman v2.1 collection directly from implemented OpenAPI paths
  const items: Array<{ name: string; request: { method: string; header: Array<{ key: string; value: string }>; url: { raw: string; host: string[]; path: string[] } } }> = [];
  for (const [routePath, methods] of Object.entries(document.paths || {})) {
    for (const [method, meta] of Object.entries(methods as Record<string, { summary?: string }>)) {
      const cleanSegs = routePath.replace(/^\//, '').split('/');
      items.push({
        name: meta?.summary || `${method.toUpperCase()} ${routePath}`,
        request: {
          method: method.toUpperCase(),
          header: [
            { key: 'Content-Type', value: 'application/json' },
            { key: 'Authorization', value: 'Bearer {{accessToken}}' },
          ],
          url: {
            raw: `{{baseUrl}}${routePath}`,
            host: ['{{baseUrl}}'],
            path: cleanSegs,
          },
        },
      });
    }
  }

  const postman = {
    info: {
      name: 'LaSO Backend API v1',
      schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    },
    variable: [
      { key: 'baseUrl', value: 'http://localhost:3000' },
      { key: 'accessToken', value: '' },
    ],
    item: items,
  };
  fs.writeFileSync(path.join(docsDir, 'postman_collection.json'), JSON.stringify(postman, null, 2));
  console.log(`Generated OpenAPI (${Object.keys(document.paths || {}).length} paths) & Postman collection (${items.length} endpoints).`);

  await app.close();
}

generateOpenApi().catch((err) => {
  console.error('OpenAPI generation failed:', err);
  process.exit(1);
});
