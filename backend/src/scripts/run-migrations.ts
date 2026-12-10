import 'dotenv/config';
import mongoose from 'mongoose';
import { loadEnv } from '../config/env.config';
import { SchemaMigration, SchemaMigrationSchema } from '../database/schemas/comms-support-admin-reliability.schemas';
import { seedBaselineDatabase } from './seed-dev';

async function runMigrations() {
  const env = loadEnv();
  await mongoose.connect(env.MONGODB_URI, { dbName: env.MONGODB_DB_NAME });
  const MigrationModel = mongoose.model(SchemaMigration.name, SchemaMigrationSchema);

  const migrations: Array<{ version: string; name: string; run: () => Promise<void> }> = [
    {
      version: '001',
      name: 'initial_bhutan_baseline_seed',
      run: async () => seedBaselineDatabase(mongoose.connection),
    },
    {
      version: '002',
      name: 'extended_vehicle_categories_and_kyc_checklists',
      run: async () => seedBaselineDatabase(mongoose.connection),
    },
    {
      version: '003',
      name: 'admin_redesign_extended_catalogs',
      run: async () => seedBaselineDatabase(mongoose.connection),
    },
  ];

  for (const m of migrations) {
    const exists = await MigrationModel.findOne({ version: m.version }).lean().exec();
    if (exists) continue;
    await m.run();
    await MigrationModel.updateOne(
      { version: m.version },
      { $set: { name: m.name, appliedAt: new Date() } },
      { upsert: true },
    );
    console.log(`Applied migration ${m.version}: ${m.name}`);
  }

  console.log('All schema migrations up to date.');
  await mongoose.disconnect();
}

runMigrations().catch((err) => {
  console.error('Migration failed:', (err as Error).message);
  process.exit(1);
});
