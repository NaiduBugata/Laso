# LaSO Platform Backend (`laso-backend`)

Modular Monolith Backend built with **NestJS**, **Fastify**, **TypeScript**, **MongoDB + Mongoose (ACID Replica-Set Transactions & 2dsphere GeoJSON)**, **Redis + BullMQ**, and **Socket.IO**.

## Quick Start

1. **Configure Environment**:
   Copy `.env.example` to `.env` and populate `MONGODB_URI`, `MONGODB_DB_NAME`, `REDIS_URL`, `OTP_HMAC_SECRET`, and Ed25519 keys.
2. **Generate Ed25519 JWT Keys (if not already present in `backend/keys/`)**:
   ```bash
   mkdir -p keys
   node -e "const { generateKeyPairSync } = require('crypto'); const fs = require('fs'); const { publicKey, privateKey } = generateKeyPairSync('ed25519', { publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } }); fs.writeFileSync('keys/jwt-private.pem', privateKey); fs.writeFileSync('keys/jwt-public.pem', publicKey);"
   ```
3. **Verify MongoDB Connection & Transactions**:
   ```bash
   npm run db:verify
   npm run db:indexes
   npm run db:migrate
   ```
4. **Start Redis (Docker Compose or WSL) & API**:
   ```bash
   docker compose up -d redis
   npm run start:dev
   ```
   Background Worker (optional standalone process):
   ```bash
   npm run start:worker:dev
   ```
5. **Bootstrap Administrator (no hardcoded defaults)**:
   ```bash
   ADMIN_BOOTSTRAP_EMAIL=admin@laso.example ADMIN_BOOTSTRAP_PASSWORD="YourStrongPassword123!" npm run admin:bootstrap
   ```
6. **API & Swagger Documentation**:
   - Swagger UI: `http://localhost:3000/api/docs`
   - OpenAPI Spec: `backend/docs/openapi.json`
   - Postman Collection: `backend/docs/postman_collection.json`
7. **Connect Local Android Emulator**:
   - Configure React Native `.env.development` with `EXPO_PUBLIC_LASO_SIMULATION_MODE=false`, `EXPO_PUBLIC_API_BASE_URL=http://10.0.2.2:3000/api/v1`, `EXPO_PUBLIC_SOCKET_URL=http://10.0.2.2:3000` (or `127.0.0.1:3000` with `adb reverse tcp:3000 tcp:3000`).
   - Run the ASCII-path Expo launcher from project root: `powershell -ExecutionPolicy Bypass -File scripts/start-dev.ps1`.
8. **Run Automated Tests**:
   ```bash
   npm test
   npm run test:unit
   npm run test:integration
   npm run test:concurrency
   npm run test:e2e
   ```
