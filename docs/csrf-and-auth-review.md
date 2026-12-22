# Seven Code Arena — CSRF, Cookie & Session Security Review

## 1. Authentication Transport Summary

1. **Primary Authentication Path (`Authorization: Bearer <token>`):**
   - The active frontend (`7codearena-frontend/job-seeker/`) obtains Firebase ID tokens via Firebase Auth and transmits them on every API request in the `Authorization: Bearer ...` header (`src/utils/api.js`).
   - **CSRF Immunity:** Browsers never attach `Authorization` headers automatically on cross-origin `<form>`, `<img>`, or simple CORS requests. Bearer-authenticated routes are therefore inherently immune to classic CSRF.

2. **Secondary Legacy SSO Cookie Path (`token` HTTP-only Cookie):**
   - Implemented in `middlewares/authMiddleware.js` (`resolveDecodedToken`) for optional HS256 JWT session cookies when `JWT_SECRET_KEY` is configured and no `Authorization: Bearer` header is sent.
   - **Production Cookie Flags (`config/env.js` -> `getSessionCookieOptions`):**
     - `httpOnly: true` (blocks `document.cookie` / XSS exfiltration)
     - `secure: true` in production (HTTPS-only transport; `false` only in non-production HTTP dev)
     - `sameSite: 'none'` when `NODE_ENV=production` across separate frontend/backend origins (Netlify + backend host), or `'lax'` in local dev.
   - `POST /api/auth/logout` clears the `token` cookie using identical flags (`res.clearCookie('token', getSessionCookieOptions(...))`) and revokes both Firebase refresh tokens and active session tokens immediately.

---

## 2. CSRF Threat Assessment & Mitigations

Because cross-origin cookies require `SameSite=None; Secure`, a misconfigured CORS policy or simple-request endpoint could expose cookie-only users to cross-site request forgery if left unguarded. The following controls are enforced in code:

1. **Strict Origin Allowlist (No Wildcard with Credentials):**
   - `app.js` enforces `credentials: true` strictly against explicit origins in `ENV.CORS_ORIGINS` (`CLIENT_URL` / `FRONTEND_URL`).
   - Wildcard `*` entries are stripped in `config/env.js` and flagged by `validateProductionEnvReport`, preventing credentialed cross-origin responses to untrusted sites.
2. **Bearer Precedence:**
   - When an `Authorization: Bearer` header is present, `resolveDecodedToken` ignores cookie fallback (`cookieToken && !bearerToken`).
3. **JSON Content-Type & CORS Preflight:**
   - State-changing endpoints expect `application/json` (or explicit multipart upload), triggering CORS preflight (`OPTIONS`) checks from modern browsers against the strict origin allowlist before mutation executes.
4. **Revocation & Short Token Lifetimes:**
   - `verifyIdToken(token, true)` checks revocation status on every Firebase-authenticated request.
   - Role changes, account suspension/rejection, account deletion (`adminService.js`), and `/api/auth/logout` revoke refresh tokens and record per-UID revocation timestamps (`tokenRevokedAt`).

---

## 3. Production Recommendation

- If legacy HS256 cookie SSO is **not** required in production, leave `JWT_SECRET_KEY` unset (Firebase Bearer tokens only -> zero cookie surface).
- If cookie SSO **is** enabled in production, host the backend on a first-party subdomain (e.g., `api.7codearena.com` alongside `app.7codearena.com`) so `sameSite` can be tightened to `'lax'`, or require a double-submit CSRF header (`X-CSRF-Token`) on cookie-authenticated mutations.
