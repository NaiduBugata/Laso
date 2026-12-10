import { generateKeyPairSync } from 'crypto';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { getConnectionToken } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import { resetCachedEnvForTests } from '../src/config/env.config';
import { seedBaselineDatabase } from '../src/scripts/seed-dev';

export interface IsolatedTestEnv {
  replSet: MongoMemoryReplSet;
  app: NestFastifyApplication;
  connection: Connection;
  baseUrl: string;
  close: () => Promise<void>;
}

export async function createIsolatedTestApp(): Promise<IsolatedTestEnv> {
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  const uri = replSet.getUri();

  const { publicKey, privateKey } = generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  process.env.NODE_ENV = 'test';
  process.env.PORT = '3001';
  process.env.MONGODB_URI = uri;
  process.env.MONGODB_DB_NAME = 'laso_test';
  process.env.REDIS_URL = 'redis://127.0.0.1:6399'; // Forces isolated in-memory test Redis unless live needed
  process.env.ENABLE_WORKERS = 'false';
  process.env.JWT_ALGORITHM = 'EdDSA';
  process.env.JWT_PRIVATE_KEY_PEM = privateKey;
  process.env.JWT_PUBLIC_KEY_PEM = publicKey;
  process.env.OTP_HMAC_SECRET = 'test-hmac-secret-at-least-32-characters-long';
  process.env.TEST_OTP_MODE = 'true';
  process.env.TEST_OTP_FIXED_CODE = '123456';
  process.env.SMS_PROVIDER = 'test';
  process.env.PAYMENT_PROVIDER = 'sandbox';
  process.env.PAYMENT_WEBHOOK_SECRET = 'test-webhook-secret';

  resetCachedEnvForTests();

  const { createConfiguredApp } = await import('../src/main');
  const app = await createConfiguredApp();
  await app.init();
  await app.listen(0, '127.0.0.1');

  const connection = app.get<Connection>(getConnectionToken());
  await seedBaselineDatabase(connection);

  // Ensure indexes are built cleanly inside memory replica set (critical for 2dsphere + unique locks)
  for (const modelName of connection.modelNames()) {
    await connection.model(modelName).syncIndexes();
  }

  const address = app.getHttpServer().address();
  const port = typeof address === 'string' ? 3000 : address?.port || 3000;

  return {
    replSet,
    app,
    connection,
    baseUrl: `http://127.0.0.1:${port}`,
    close: async () => {
      await app.close();
      await replSet.stop();
    },
  };
}
