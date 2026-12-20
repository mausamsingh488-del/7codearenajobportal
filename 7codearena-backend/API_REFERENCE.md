# 7CodeArena Job Portal — Unified REST API Reference

Base URL: `http://localhost:5000` (with `/api/*` and main-platform prefixes `/job/*`, `/job/application/*`, `/jobEligibilityCode/*`, `/superadmin/*`)

---

## Authentication & Headers

The backend supports both **Seven Code Arena HTTP-only JWT cookies (`token`)** and **Firebase Bearer ID tokens (`Authorization: Bearer <token>`)**.

- In non-production local environments without Firebase credentials (`ALLOW_MOCK_AUTH !== 'false'`), development tokens (`mock-token:<uid>:<email>:<role>`) are accepted for local testing.
- **Error Shape**: All validation, RBAC, and runtime errors return:
  ```json
  {
    "success": false,
    "error": "Human readable error message",
    "message": "Human readable error message",
    "details": {}
  }
  ```

---

## System & Health

- `GET /` · `GET /api` · `GET /api/health` — Returns service uptime, active status, and registered endpoint map.
- `GET /download` · `GET /api/download` — Downloads packaged archive when present.

---

## Auth & Profile (`/api/auth`)

| Method | Path | Access | Body / Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register-profile` | Authenticated | `{ email, name, role: "user" \| "recruiter" \| "admin", companyName?, username?, state? }`. Recruiters/admins start `pending` and get default recruiter permissions. |
| `GET` | `/api/auth/me` | Authenticated | Returns hydrated user profile & `emailVerified`. |
| `PATCH` | `/api/auth/profile` | Authenticated | Updates `name`, `companyName`, `photoURL`, `headline`, `location`, `summary`, `skills`. |

---

## Super Admin & Company Governance (`/superadmin` & `/api/admin`)

Strictly guarded by `superAdminMiddleware` (`super_admin` / `superadmin` only).

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/superadmin/dashboard` · `/api/admin/dashboard` | Total jobs, active/pending/rejected/expired jobs, recruiters, seekers, applications, fraud reports & recent activities. |
| `GET` | `/api/admin/analytics` | Job stats, application funnel, top recruiter activity, user growth, and category analytics. |
| `GET` | `/api/admin/jobs` | Paginated, sorted, searchable/filterable list of all jobs (`page`, `limit`, `search`, `status`, `category`, `sort`). |
| `PATCH` | `/api/admin/jobs/:jobId/moderate` | Approve (`Active`), Reject (with `reason`), Activate/Deactivate, or mark `Expired` / update `deadline`. |
| `GET` | `/api/admin/recruiters` | Paginated recruiter & admin accounts enriched with company & jobs count (`page`, `limit`, `search`, `status`). |
| `GET` | `/api/admin/job-seekers` | Paginated candidate accounts with application counts & reported flags (`reportedOnly=true`). |
| `PATCH` | `/api/admin/applications/:applicationId/moderate` | Flag/clear suspicious applications (`reported`, `flaggedReason`, `status`). |
| `PATCH` | `/api/admin/reports/:reportId` | Moderate fraud reports (`Under Review`, `Resolved`, `Dismissed`). |
| `GET` | `/superadmin/admins` · `/api/admin/users` | Lists users/recruiters/admins with search & role filters. |
| `GET` | `/superadmin/companies/pending` · `/api/admin/pending-companies` | Lists pending `recruiter` & `admin` company accounts awaiting verification. |
| `GET` | `/superadmin/audit-logs` · `/api/admin/audit-logs` | Paginated audit trail (`page`, `limit`, `action`, `search`). |
| `PATCH` | `/superadmin/users/:userId/role` · `/api/admin/users/:uid/role` | Body: `{ role: "user" \| "recruiter" \| "admin" \| "super_admin" }` (Super Admin only). |
| `PATCH` | `/superadmin/users/:userId/status` · `/api/admin/users/:uid/status` | Body: `{ status: "pending" \| "approved" \| "rejected" \| "suspended" }`. Syncs `Company` verification status. |
| `PATCH` | `/superadmin/admins/:userId/permissions` · `/api/admin/users/:uid/permissions` | Body: `{ permissions: string[] }` validated against `ALL_PERMISSIONS` (Super Admin only). |
| `DELETE` | `/api/admin/users/:uid` | Deletes target account (Super Admin only; self-deletion forbidden). |

---

## Jobs (`/job` & `/api/jobs`)

### Public & Job Seeker Endpoints
- `GET /job/getalljobs` · `GET /api/jobs` — Search & filter active jobs (`q`, `title`, `category`, `mode`, `type`, `exp`, `location`, `skills`, `minSalary`, `maxSalary`, `posted`, `ppo`, `verified`, `easyApply`, `sort`).
- `GET /api/jobs/filters` · `GET /api/jobs/metadata` — Filter options and salary presets.
- `GET /api/jobs/:id` · `GET /job/:jobId` · `GET /job/details/:id` — Fetch single job (increments view counters).
- `GET /job/featured` · `GET /job/recommended` · `GET /job/search` · `GET /job/similar/:id` · `GET /job/referrals` — Authenticated (`userMiddleware`).
- `GET /job/saved` · `POST /job/save/:id` · `DELETE /job/unsave/:id` — Save/unsave jobs for the signed-in user.
- `GET /job/validate-battle-level/:jobId` — Checks user `battleArenaLevel` against `job.minimumBattleArenaLevel`.

### Recruiter / Admin / Super Admin Endpoints
Requires `recruiterMiddleware` (approved `recruiter`/`admin` or `super_admin`) + granular `requirePermission('job:*')`.
- `GET /job/admin/getalljobs` — All jobs including drafts/closed (`job:read`).
- `GET /job/admin/analytics` · `GET /job/admin/analytics/:jobId` — Conversion & view metrics (`job:read`).
- `POST /job/create` · `POST /api/jobs` — Validated by `createJobSchema` (`job:create`).
- `PUT /job/update/:jobId` · `PUT/PATCH /api/jobs/:id` — Ownership verified for recruiters/admins (`job:update`).
- `PATCH /job/open/:id` · `PATCH /job/close/:id` — Toggle job open/closed (`job:update`).
- `DELETE /job/delete/:jobId` · `DELETE /api/jobs/:id` — Ownership verified (`job:delete`).
- `PUT /api/jobs/filters` — Super Admin only.

---

## Applications (`/job/application` & `/api/applications`)

### Job Seeker Endpoints
- `POST /job/application/apply` — (`userMiddleware`, multipart `resume` <= 5MB + `currentPhoto` <= 2MB or JSON) Validates Aadhaar, CGPA, graduation year, duplicate prevention, Battle Arena level & optional `eligibilityCode`.
- `POST /job/apply/:id` — Alias to apply directly for `:id`.
- `GET /job/application/applied` · `GET /job/applied` — Paginated applications of signed-in user.
- `GET /job/application/check/:jobId` — Check whether user already applied.
- `GET /job/application/:applicationId` · `DELETE /job/application/:applicationId` — View or withdraw own application.
- `GET /api/applications` · `POST /api/applications` — Legacy 1-click portal endpoints.

### Recruiter / Admin Pipeline Endpoints
Requires `recruiterMiddleware` + `requirePermission('application:*')`.
- `GET /job/application/admin/all` · `GET /job/application/admin/stats`
- `GET /job/application/job/:jobId` · `GET /job/application/admin/job/:jobId`
- `PUT /job/application/:applicationId/status` · `PUT /job/application/admin/:applicationId/status` · `PUT/PATCH /api/applications/:id` — Body validated against `VALID_APPLICATION_STATUSES`.
- `DELETE /job/application/admin/:applicationId`

---

## Job Eligibility Codes (`/jobEligibilityCode`)

- `POST /jobEligibilityCode/verify` — (`userMiddleware`) Validates code against job, expiry, revocation, usage & assigned user.
- `POST /jobEligibilityCode/generate` — (`recruiterMiddleware`, `eligibility_code:manage`) Generates `1–200` unique hex codes.
- `GET /jobEligibilityCode/job/:jobId` · `GET /jobEligibilityCode/:codeId`
- `PUT /jobEligibilityCode/update/:codeId` · `PATCH /jobEligibilityCode/revoke/:codeId` · `PATCH /jobEligibilityCode/activate/:codeId` · `DELETE /jobEligibilityCode/delete/:codeId`

---

## Extended Seeker, Recruiter & Career Portal Endpoints (`/api`)

| Module | Endpoints | Auth / RBAC |
| :--- | :--- | :--- |
| **Company** | `GET /api/company`, `PUT /api/company` | Read optional; Write `recruiterMiddleware` (`company:update`) |
| **Candidates** | `GET /api/candidates`, `GET/PUT/PATCH /api/candidates/:id` | List optional; Detail/Status `recruiterMiddleware` (`application:*`) |
| **Interviews** | `GET /api/interviews`, `POST/PUT/PATCH /api/interviews/:id` | Read optional; Create/Update `recruiterMiddleware` (`interview:manage`) |
| **Assessments** | `GET /api/assessments`, `GET /api/assessments/questions`, `GET /api/assessments/submissions`, `POST /api/assessments`, `POST /api/assessments/submit` | Create & Submissions `recruiterMiddleware` (`assessment:manage`); Attempt submit optional |
| **Campus Hiring** | `GET /api/campus-drives`, `POST/PUT/PATCH /api/campus-drives/:id` | Read optional; Write `recruiterMiddleware` (`campus:manage`) |
| **AI Hiring Assistant** | `POST /api/ai/hiring-assistant` | `aiLimiter` + `recruiterMiddleware` + `aiPromptSchema` |
| **Analytics & KPIs** | `GET /api/stats/jobseeker`, `GET /api/stats/seeker-overview`, `GET /api/stats/recruiter`, `GET /api/stats/recruiter-overview` | `/api/stats/recruiter` requires `recruiterMiddleware` |
| **Saved Jobs** | `GET /api/saved-jobs`, `POST /api/saved-jobs/toggle` | `optionalAuth` |
| **Job Alerts** | `GET/POST /api/job-alerts`, `PATCH/DELETE /api/job-alerts/:id` | `optionalAuth` + `createJobAlertSchema` |
| **Reviews & Salary** | `GET/POST /api/reviews`, `GET /api/salary-insights` | Public / `optionalAuth` + `createReviewSchema` |
| **Job Fraud Reports** | `POST /api/job-reports`, `GET /api/job-reports` | Submit public/`optionalAuth`; View `superAdminMiddleware` |
| **Resume Studio & ATS** | `GET/POST /api/resume-profiles`, `PUT/DELETE /api/resume-profiles/:id`, `POST /api/resume-profiles/ai-generate`, `POST /api/ats/analyze`, `GET /api/public-profile/:slug` | `optionalAuth` / public portfolio |
| **Messages, Notifications, Resumes, Tickets, Profile** | `/api/messages`, `/api/notifications`, `/api/resumes`, `/api/tickets`, `/api/profile` | `optionalAuth` |
