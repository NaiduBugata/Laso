# LaSO Mobility & Logistics Platform

LaSO is a multi-application ride-hailing, parcel delivery, fleet management, and administration platform powered by a shared **NestJS + Fastify** backend, **MongoDB Atlas**, **Redis**, **BullMQ**, and **Socket.IO**.

## Repository Structure

```text
Laso/
├── admin-mobile/          # Admin Android application (React Native / Expo)
├── admin-web/             # Admin Web portal (React + TypeScript + Vite)
├── admin-laravel/         # Admin Web portal (Laravel 12 + PHP 8.4 + Blade + Chart.js + Socket.IO)
│   ├── app/               # Laravel controllers, API clients, auth & RBAC services
│   ├── resources/         # Blade views & UI templates
│   ├── routes/            # Laravel web routes
│   ├── config/            # Application & LaSO integration config
│   └── tests/             # PHPUnit unit & feature tests
├── driver-frontend/       # Driver Android application (React Native / Expo)
├── rider-frontend/        # Rider Consumer Android application (React Native / Expo)
├── backend/               # Shared Node.js / NestJS modular monolith API & workers
├── docs/                  # Architecture, backend analysis & platform documentation
├── scripts/               # Shared startup and utility scripts
├── .gitignore
└── README.md
```

## Architecture Overview

- **Backend (`backend/`)**: NestJS + Fastify REST API (`/api/v1/*`), Socket.IO real-time gateway, Mongoose schemas (`laso_dev`), Redis caching/GEO, BullMQ dispatch & expiry workers, Ed25519 JWT auth, Argon2id password hashing, TOTP MFA, and double-entry wallet ledger.
- **Rider App (`rider-frontend/`)**: React Native / Expo consumer app (`com.laso.consumer`) supporting passenger ride booking, parcel logistics, wallet, notifications, live tracking, and 6-language localization.
- **Driver App (`driver-frontend/`)**: React Native / Expo driver app (`com.laso.driver`) supporting KYC onboarding, vehicle registration, online/offline availability, ride & parcel offers, OTP ride/pickup verification, and earnings.
- **Admin Portals (`admin-web/`, `admin-laravel/`, `admin-mobile/`)**: Operational management tools for live dispatch monitoring, KYC & vehicle approvals, riders, fleet & pricing rules, payments/ledger/payouts, analytics, safety SOS, support tickets, and RBAC administration.

## Prerequisites

- **Node.js 22 LTS** and npm
- **PHP 8.4** and Composer (inside WSL on Windows) for `admin-laravel/`
- **Redis** (local or WSL) and **MongoDB Atlas** replica set URI
- **JDK 17** and Android SDK (for mobile development)

## Quick Start

### 1. Environment Setup

Copy `.env.example` to `.env` inside each component and provide your local secrets (`MONGODB_URI`, `OTP_HMAC_SECRET`, `APP_KEY`, Google Maps keys, etc.):

- `backend/.env.example` -> `backend/.env`
- `admin-laravel/.env.example` -> `admin-laravel/.env` (run `php artisan key:generate`)
- `admin-web/.env.example` -> `admin-web/.env`
- `rider-frontend/.env.example` -> `rider-frontend/.env.development`
- `driver-frontend/.env.example` -> `driver-frontend/.env`

### 2. Shared Backend (`backend/`)

```bash
cd backend
npm install
npm run build
npm run start        # NestJS HTTP + Socket.IO server on port 3000
npm run start:worker # BullMQ dispatch & expiration workers
```

### 3. Admin Portals

**React Admin Web (`admin-web/`, port 5173):**
```bash
cd admin-web
npm install
npm run dev
```

**Laravel Admin Web (`admin-laravel/`, port 8000):**
```powershell
cd admin-laravel
.\start-laravel.ps1
```
Or in Linux/WSL:
```bash
cd admin-laravel
bash ./start-laravel.sh
```

**Admin Android (`admin-mobile/`, port 8082):**
```bash
cd admin-mobile
npm install
npm start
```

### 4. Mobile Applications (`rider-frontend/` & `driver-frontend/`)

**Rider App (`rider-frontend/`, port 8081):**
```powershell
cd rider-frontend
npm install
npm run start:dev
```
Or launch from root helper script (handles Windows ASCII drive alias for paths with non-ASCII characters):
```powershell
.\scripts\start-dev.ps1
```

**Driver App (`driver-frontend/`, port 8083):**
```bash
cd driver-frontend
npm install
npm run start:dev
```

### 5. Unified Helper Scripts (`scripts/`)

- `.\scripts\start-backend.ps1` — Checks Redis and starts NestJS API + BullMQ worker.
- `.\scripts\start-admin.ps1` — Starts React Admin Web (`5173`) and Laravel Admin (`8000`).
- `.\scripts\start-all.ps1` — Starts Backend, Worker, Admin Web portals, and Mobile Metro bundlers (`8081`, `8082`, `8083`).

## Verification Commands

- Backend: `cd backend && npm run typecheck && npm run build && npm test`
- React Admin: `cd admin-web && npm run build`
- Laravel Admin: `cd admin-laravel && php artisan test`
- Rider App: `cd rider-frontend && npx tsc --noEmit`
- Driver App: `cd driver-frontend && npm run typecheck && npm run check:locales`
- Admin Mobile: `cd admin-mobile && npm run typecheck`
