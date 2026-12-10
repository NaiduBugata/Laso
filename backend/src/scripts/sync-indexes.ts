import 'dotenv/config';
import mongoose from 'mongoose';
import { loadEnv } from '../config/env.config';
import { ALL_SCHEMA_DEFINITIONS } from '../database/database.module';

async function syncIndexes() {
  const env = loadEnv();
  await mongoose.connect(env.MONGODB_URI, {
    dbName: env.MONGODB_DB_NAME,
    serverSelectionTimeoutMS: 10000,
  });

  const results: Array<{ collection: string; synced: number }> = [];
  for (const def of ALL_SCHEMA_DEFINITIONS) {
    const model = mongoose.model(def.name, def.schema);
    await model.createCollection().catch(() => undefined);
    const indexes = await model.syncIndexes();
    results.push({ collection: model.collection.name, synced: indexes.length });
  }

  console.log(`Synchronized indexes across ${results.length} collections in database "${env.MONGODB_DB_NAME}".`);
  await mongoose.disconnect();
}

syncIndexes().catch((err) => {
  console.error('Index sync failed:', (err as Error).message);
  process.exit(1);
});
