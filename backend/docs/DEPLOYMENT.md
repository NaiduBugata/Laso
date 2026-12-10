# LaSO Backend Deployment & Operations Guide

## 1. Local & Containerized Stack
- **Dockerfile**: Multi-stage Node 22 Alpine build executing under unprivileged `laso` user (`USER laso`).
- **Docker Compose**: Includes `redis:7-alpine`, `minio/minio`, `api`, and `worker` services (`docker-compose.yml`). Notice MongoDB connects externally via `MONGODB_URI` (Atlas replica set) so no duplicate container competes with Atlas.

## 2. Production Hardening Checklist
1. **Secrets & Environment**:
   - Set `NODE_ENV=production`
   - Ensure `TEST_OTP_MODE=false` and `PAYMENT_PROVIDER` is NOT `sandbox` (`env.config.ts` throws startup errors otherwise!)
   - Provide `MONGODB_URI` with TLS enabled (`mongodb+srv://...` or `tls=true`)
   - Generate production Ed25519 JWT keypair stored via secrets manager or mounted `JWT_PRIVATE_KEY_PATH` / `JWT_PUBLIC_KEY_PATH`
   - Configure `OTP_HMAC_SECRET` (>= 32 bytes CSPRNG) and live SMS, Google Maps Server API, Payment gateway, S3 & FCM credentials.
2. **Database Operations**:
   ```bash
   npm run db:verify
   npm run db:indexes
   npm run db:migrate
   ADMIN_BOOTSTRAP_EMAIL=ops@laso.example ADMIN_BOOTSTRAP_PASSWORD="..." npm run admin:bootstrap
   ```
3. **Graceful Shutdown & Health Probes**:
   - Liveness: `GET /health/live`
   - Readiness: `GET /health/ready` (verifies MongoDB readyState + replica-set transaction capability + Redis connectivity)
   - App hooks `enableShutdownHooks()` to close Mongoose, Redis, and BullMQ cleanly on `SIGTERM`.
4. **MongoDB Backup & Restore Procedure**:
   - Enable Atlas Continuous Cloud Backup (or `mongodump --oplog` snapshots on self-managed replica sets).
   - Restoration must be tested into an isolated staging cluster via `mongorestore --oplogReplay` and verified with `npm run db:verify` before certifying RTO/RPO targets.
