import 'dotenv/config';
import mongoose from 'mongoose';
import { loadEnv } from '../config/env.config';
import { AdminUser, AdminUserSchema } from '../database/schemas/comms-support-admin-reliability.schemas';
import { hashPasswordArgon2id } from '../common/utils/crypto.util';
import { UserRole } from '../contracts/enums';
import { Secret, TOTP } from 'otpauth';

async function bootstrapAdmin() {
  const email = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_BOOTSTRAP_PASSWORD?.trim();
  const fullName = process.env.ADMIN_BOOTSTRAP_NAME?.trim() || 'Platform Super Admin';
  const enableMfa = process.env.ADMIN_BOOTSTRAP_ENABLE_MFA?.trim().toLowerCase() !== 'false';

  if (!email || !password || password.length < 12) {
    throw new Error(
      'Set ADMIN_BOOTSTRAP_EMAIL and ADMIN_BOOTSTRAP_PASSWORD (>= 12 chars) in the environment before bootstrapping an administrator.',
    );
  }

  const env = loadEnv();
  await mongoose.connect(env.MONGODB_URI, { dbName: env.MONGODB_DB_NAME });
  const AdminModel = mongoose.model(AdminUser.name, AdminUserSchema);

  const existing = await AdminModel.findOne({ email }).exec();
  if (existing) {
    console.log(`Administrator account already exists for ${email}. No changes made.`);
    await mongoose.disconnect();
    return;
  }

  const passwordHash = await hashPasswordArgon2id(password);
  const secret = new Secret({ size: 20 });
  const totp = new TOTP({ secret: secret.base32, issuer: 'LASO Admin', label: email });
  await AdminModel.create({
    email,
    passwordHash,
    mfaSecretEnc: secret.base32,
    mfaEnabled: enableMfa,
    fullName,
    role: UserRole.SUPER_ADMIN,
    permissions: ['*'],
    isActive: true,
  });

  console.log(`Created Super Admin account for ${email} (MFA ${enableMfa ? 'enabled' : 'deferred until Settings enrollment'}).`);
  if (enableMfa) {
    console.log(`TOTP Secret (Base32): ${secret.base32}`);
    console.log(`Authenticator URI: ${totp.toString()}`);
  }
  await mongoose.disconnect();
}

bootstrapAdmin().catch((err) => {
  console.error('Admin bootstrap failed:', (err as Error).message);
  process.exit(1);
});
