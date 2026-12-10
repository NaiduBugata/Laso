import 'dotenv/config';
import mongoose from 'mongoose';
import { loadEnv } from '../config/env.config';

async function verify() {
  const env = loadEnv();
  await mongoose.connect(env.MONGODB_URI, {
    dbName: env.MONGODB_DB_NAME,
    serverSelectionTimeoutMS: 8000,
  });

  const admin = mongoose.connection.db!.admin();
  const hello = await admin.command({ hello: 1 });
  const isReplicaSet = Boolean(hello.setName || hello.isreplicaset || hello.msg === 'isdbgrid');

  if (!isReplicaSet) {
    throw new Error('MongoDB is not running as a replica set or sharded cluster; transactions are unsupported.');
  }

  // Test starting and aborting a multi-document transaction session cleanly without mutating data
  const session = await mongoose.connection.startSession();
  session.startTransaction();
  await mongoose.connection.db!.collection('schema_migrations').findOne({}, { session });
  await session.abortTransaction();
  await session.endSession();

  console.log(
    JSON.stringify({
      status: 'ok',
      database: mongoose.connection.db!.databaseName,
      topology: hello.setName ? `replicaSet(${hello.setName})` : 'sharded',
      transactionsSupported: true,
    }),
  );

  await mongoose.disconnect();
}

verify().catch((err) => {
  console.error('MongoDB verification failed:', (err as Error).message);
  process.exit(1);
});
