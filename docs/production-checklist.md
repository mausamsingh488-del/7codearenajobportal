# Seven Code Arena Job Portal — Production Deployment Checklist

## 1. Mandatory Security & Runtime Environment Variables (`7codearena-backend/.env`)

- **`NODE_ENV=production`**
- **`ALLOW_MOCK_AUTH=false`** — Server startup refuses to boot in production if `true`.
- **`ALLOW_DEMO_DATA=false`** — Server startup refuses to boot in production if `true`; keeps demo seeds isolated.
- **`PII_ENCRYPTION_KEY`** — Strong 32+ character cryptographic secret (server startup refuses to boot if missing in production; never rotate without migrating encrypted Aadhaar values first).
- **`MONGODB_URI`** — MongoDB Atlas SRV connection string with least-privilege DB user.
- **`CLIENT_URL` / `FRONTEND_URL`** — Exact comma-separated allowed CORS origins (e.g., `https://7codearena.com,https://app.7codearena.com`). Never use `*` in production.
- **`TRUST_PROXY=1`** — Required when deployed behind reverse proxies (Netlify Proxy, Render, Railway, Cloud Run, Nginx) so `express-rate-limit` and `req.ip` read the client IP accurately instead of sharing a proxy IP.
- **Auth Providers (at least one required):**
  - Firebase Admin SDK: `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`
  - Optional SSO Cookie JWT: `JWT_SECRET_KEY`
- **Cookie Security Flags:** Any SSO session cookies read/issued in production must use `httpOnly: true`, `secure: true` (HTTPS only), and `sameSite: 'none'` (cross-origin) or `'lax'` (same-site), matching `getSessionCookieOptions(true)` in `config/env.js`.

## 2. Frontend Environment Variables (`7codearena-frontend/job-seeker`)

- **`VITE_API_URL`** — Live HTTPS backend origin (no trailing slash), configured in Netlify Site Environment Variables.
- **`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`** — Required so production clients use real Firebase authentication instead of dev mock mode.

## 3. MongoDB Atlas Network Access & Backups

- Restrict Atlas IP Access List to your backend host static/egress IPs (avoid `0.0.0.0/0` in production unless behind VPC peering/PrivateLink).
- Enable **Continuous Cloud Backup / Automated Snapshots** before running any non-dry-run migrations.
- Verify Atlas user has `readWrite` permissions scoped strictly to the `7codearena` database (never cluster-wide admin).

## 4. Provider Adapters (Storage, Email, AI)

- **File Storage (`STORAGE_PROVIDER`):**
  - Default `local` writes to ephemeral disk on container platforms. Before production scale or stateless deploys (Render/Cloud Run), add an S3/Cloudinary adapter file per `docs/storage-adapter.md` and switch `STORAGE_PROVIDER`.
- **Email (`EMAIL_PROVIDER`):**
  - Default `console` logs non-PII status lines only. For live delivery, install `nodemailer` (with approval), register the SMTP transport in `services/email/emailService.js`, configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, and set `EMAIL_PROVIDER=smtp`.
- **AI / LLM (`LLM_PROVIDER`):**
  - Default `disabled` (rule-based deterministic ATS & job matching). Keep `LLM_PROVIDER=disabled` unless an external provider adapter is deliberately registered.

## 5. Health Check, Rate Limits & Graceful Shutdown

- Health endpoint: `GET /health` and `GET /api/health` (returns service status, DB connection boolean, active providers — zero secrets).
- Per-IP rate limiters enabled on: `/api/auth` (`authLimiter` & `authWriteLimiter`), `/api/tickets` (`ticketLimiter`), `/api/messages` (`messageLimiter`), `/api/ai` (`aiLimiter`), and all public discovery endpoints (`createPublicDiscoveryLimiter`).
- Request payload limits: `5mb` JSON/URL-encoded body cap (`app.js`), `5mb` max resume upload, `2mb` max photo/logo upload.
- Server handles `SIGTERM` and `SIGINT` cleanly by stopping background schedulers, draining HTTP requests, and closing Mongoose before exiting.

## 6. Dependency & Secret Audit Summary (Pre-Production)

- Run `npm audit --omit=dev` in `7codearena-backend` and `7codearena-frontend/job-seeker` before release (Phase 8 audit recorded 3 critical transitive advisories in `mongodb`/`mongoose` + `websocket-driver` on backend, and 7 advisories across `firebase`, `react-router-dom`, and `websocket-driver` on frontend — schedule tested upgrades carefully without blind `--force` major bumps).
- Confirm `.env` and Firebase service account JSONs remain excluded via `.gitignore` (verified zero real keys committed in repo history).

## 7. Pre-Release Execution & Rollback Plan

1. Verify backups on MongoDB Atlas.
2. Run database migrations first with `--dry-run`, verify counts, then apply:
   - `node scripts/migrate-phase2-schema.js`
   - `node scripts/migrate-phase6-indexes.js`
   - `node scripts/migrate-phase7.js`
   - `node scripts/migrate-phase8-indexes.js`
3. Deploy backend and smoke-test `GET /health`.
4. Build & deploy `7codearena-frontend/job-seeker` to Netlify.
5. **Rollback steps if an issue occurs:**
   - Roll back schema/index migrations cleanly without deleting user data (`--rollback` supported on Phase 2, Phase 6, Phase 7, and Phase 8 migration scripts).
   - Revert Netlify deploy to previous atomic publish snapshot in the Netlify Deploys dashboard.
   - Restore previous backend container/commit and verify `GET /health`.
