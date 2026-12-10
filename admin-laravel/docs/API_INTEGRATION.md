# Backend API & Real-Time Integration

## Configuration

| Variable | Description |
|---|---|
| `LASO_API_BASE_URL` | Authoritative NestJS REST endpoint (`http://127.0.0.1:3000/api/v1` native or WSL host gateway IP from WSL). |
| `LASO_SOCKET_URL` | Browser-facing Socket.IO origin (`http://127.0.0.1:3000`). |
| `LASO_API_TIMEOUT` | Server-to-server request timeout in seconds (default `30`). |

## Authentication & Token Lifecycle

1. `POST /login` validates credentials + optional `totpCode` against `POST /api/v1/admin/auth/login`.
2. Returned `accessToken`, `refreshToken`, `expiresIn`, and `admin` profile are stored strictly inside Laravel's encrypted server-side session after `session()->regenerate()`.
3. Neither `refreshToken` nor `accessToken` is rendered in Blade HTML, URLs, `localStorage`, or `sessionStorage`.
4. Before sending authenticated API calls, `LasoApiClient` checks remaining token TTL (`< 60s`) and proactively rotates tokens under `Cache::lock` (`POST /admin/auth/token/refresh`). Non-idempotent POST writes are never blindly retried after ambiguous execution.
5. Upon `401` on `GET` requests, one single-flight refresh attempt occurs; refresh revocation immediately invalidates the Laravel session and redirects to `/login`.

## Socket.IO `admin:ops` & Polling Fallback

- Browser JavaScript requests a short-lived `accessToken` into IIFE closure memory via CSRF-protected `POST /realtime/socket-auth`, joins `admin:subscribe_ops`, and listens for:
  - `admin:ride_update`
  - `admin:parcel_update`
  - `admin:sos_alert` / `admin:sos_update`
  - `admin:driver_update` / `admin:driver_location`
- `GET /realtime/poll` provides an HTTP polling fallback endpoint when WebSocket connectivity is unavailable.

## Spreadsheet Formula-Injection Mitigation

Both CSV export handlers (`/reports/daily-rides/export` and `/reports/export/{dataset}`) pass upstream Node.js CSV output through `App\Support\Format::sanitizeCsvContent()`, prefixing cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with `'`.
