# Startup Guide — LaSO Laravel Admin

## Prerequisites

- Shared Node.js / NestJS backend running on port `3000` with MongoDB Atlas and Redis connected (`GET http://127.0.0.1:3000/health/ready`).
- PHP `8.4` with `curl`, `dom`, `intl`, `mbstring`, `openssl`, `xml`, and `zip` extensions (available inside Ubuntu WSL as `php8.4`).

## Running on Local Machine

### Option A: PowerShell (Recommended on Windows)
```powershell
Set-Location "c:\Users\HP\OneDrive\画像\ドキュメント\Internship\Laso\admin-laravel"
.\start-laravel.ps1
```

### Option B: WSL Bash Directly
```bash
cd "/mnt/c/Users/HP/OneDrive/画像/ドキュメント/Internship/Laso/admin-laravel"
bash ./start-laravel.sh
```

`start-laravel.sh` automatically detects the WSL host gateway IP reaching port `3000`, exports `PHP_CLI_SERVER_WORKERS=4`, and serves Laravel at `http://127.0.0.1:8000` (with `--no-reload` enabled so concurrent worker threads handle CSS, JS, Chart.js, and asset proxies smoothly).

## Running Automated Verification Tests

```bash
cd "/mnt/c/Users/HP/OneDrive/画像/ドキュメント/Internship/Laso/admin-laravel"
php8.4 artisan test
```
