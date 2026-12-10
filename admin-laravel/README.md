# LaSO Laravel Admin Web Application

Additional, fully functional PHP / Laravel 12 administrative portal (`admin-laravel/`) connected strictly to the shared LaSO NestJS backend (`LASO_API_BASE_URL`) and Socket.IO gateway (`LASO_SOCKET_URL`).

## Purpose

- Provides administrative functional parity with the existing React Admin Web portal (`admin-web/`) without replacing or modifying any existing frontend or Node.js backend code.
- Renders server-side Blade templates matching LaSO's visual design system (`#0B2B57` Brand Navy, `#087A3E` Primary Green, `#F5F8FA` / `#FFFFFF` Light Surface, `#0B1420` / `#132235` / `#4ADE80` Dark Mode).
- Keeps MongoDB Atlas (`laso_dev`), Redis, BullMQ, and NestJS business logic strictly authoritative behind REST and Socket.IO contracts.

## Quick Start

1. Copy `.env.example` to `.env` and run `php artisan key:generate` if `APP_KEY` is blank.
2. Verify the Node.js backend is reachable (`/health/ready`).
3. Start Laravel Admin on `http://127.0.0.1:8000`:
   - Linux / WSL: `bash ./start-laravel.sh`
   - Windows PowerShell: `.\start-laravel.ps1`
4. Run automated verification: `php8.4 artisan test`

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Backend API & Realtime Integration](docs/API_INTEGRATION.md)
- [React Admin Feature Parity Matrix](docs/FEATURE_PARITY.md)
- [Startup Guide](docs/STARTUP_GUIDE.md)
- [Test & Verification Results](docs/TEST_RESULTS.md)
