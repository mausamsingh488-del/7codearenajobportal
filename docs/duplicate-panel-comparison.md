# 7CodeArena Duplicate Recruiter Panel & Portal Comparison

**Date:** 2026-12-21  
**Status:** Audit & Consolidation Proposal (No files deleted or moved; awaiting user approval)

---

## 1. Executive Summary

The repository currently contains three places where recruiter/job-portal UI or full-stack code lives:

1. **`7codearena-frontend/job-seeker`** (Active unified SPA with both Job Seeker routes `/` and embedded Recruiter + Admin routes `/recruiter/*`)
2. **`7codearena-frontend/recruiter-panel`** (Standalone Recruiter + Admin SPA mounted at `/`)
3. **`7codearena-complete-portal/`** (Archived portable snapshot containing `backend/`, `frontend/job-seeker/`, `frontend/recruiter-panel/`, `frontend/old-backup/`, and `7codearena-career-platform.html`)

*(An additional standalone prototype file, `7codearena-career-platform.html`, also exists at the root alongside `7codearena-complete-portal/7codearena-career-platform.html`.)*

---

## 2. Side-by-Side Comparison

| Dimension | `7codearena-frontend/job-seeker` (Recruiter Section) | `7codearena-frontend/recruiter-panel` | `7codearena-complete-portal/` |
| :--- | :--- | :--- | :--- |
| **Primary Purpose** | Unified Seven Code Arena career platform hosting both **Job Seeker (`/`)** and **Recruiter / Admin Suite (`/recruiter/*`)** with a role-aware mode switcher | Dedicated standalone **Recruiter & Admin SPA** mounted at `/` (originally built for port `5174` / subdomain deployment) | Self-contained portable archive bundling backend, both frontends, and legacy `old-backup` scripts/Dockerfiles before Phase 1–4 security & module hardening |
| **Deployment / Active Status** | **Active & Configured for Production Deploy:** Root `netlify.toml` and `.netlify/netlify.toml` build with `base = "7codearena-frontend/job-seeker"`, `command = "npm run build"`, `publish = "dist"`. Dev server: `:5173`. | **Actively Synced Standalone Build (Not Root-Deployed):** Has its own `vite.config.js` (`:5174`) and `netlify.toml` (`publish = "dist"`), and has been updated alongside `job-seeker` through Phases 1–4, but is **not** targeted by root `netlify.toml`. | **Stale / Archived Snapshot:** Its `netlify.toml` points to `frontend/job-seeker`, and its backend has **125 files** vs **145 files** in active `7codearena-backend/`. Missing Phase 1–4 security middleware, `platformExtrasController.js`, validation, pagination, and tests. |
| **Router Mount Base** | `/recruiter/*` (`basePath = "/recruiter"`) via `Layout.jsx` switching between `SeekerShell` and `RecruiterShell` | Root `/` (`basePath = ""`) via `Layout.jsx` + `RecruiterShell` | Mixed: contains copies of both old `job-seeker` and old `recruiter-panel` + `frontend/old-backup/` |
| **Admin / SuperAdmin Visibility** | Visible in `RecruiterShell` under Governance (`/recruiter/superadmin` & `/recruiter/admin`) | Available at `/superadmin` and `/admin` in `App.jsx` & `RecruiterShell` | Old version without Phase 3 RBAC, audit-log overrides, settings runtime enforcement, and 10 modular admin tabs |

---

## 3. Exact File Differences

### A. `7codearena-frontend/recruiter-panel/src` vs `7codearena-frontend/job-seeker/src`

Both apps share identical business logic for recruiter/admin features across Phases 1–4, with structural differences in imports, routing base paths, and shared shells:

- **Identical shared recruiter subcomponents (`SAME`):**
  - `components/recruiter/AiHiringAssistant.jsx`
  - `components/recruiter/HiringFunnel.jsx`
  - `components/recruiter/JobPerformanceCard.jsx`
  - `components/recruiter/RecentApplicationsList.jsx`
  - `components/recruiter/RecruiterIcons.jsx`
  - `components/recruiter/UniqueModulesSection.jsx`
  - `components/recruiter/UpcomingActivitiesCard.jsx`
- **Maintained in parallel with path/import offsets (`DIFF` — 13 recruiter/admin files):**
  - `components/recruiter/RecruiterShell.jsx` & `CandidateProfileModal.jsx` (default `basePath = "/recruiter"` vs `""` and `../` vs `../../` imports)
  - `pages/recruiter/*` vs `pages/*`: `Dashboard.jsx`, `PostJob.jsx`, `ManageJobs.jsx`, `Applicants.jsx`, `Pipeline.jsx`, `FindCandidates.jsx`, `TalentPool.jsx`, `CampusHiring.jsx`, `Tools.jsx`, `Admin.jsx`, `SuperAdmin.jsx`
- **Standalone wrapper files (`RP_ONLY` in `recruiter-panel`):**
  - `App.jsx`, `main.jsx`, `components/Layout.jsx`, `components/ProtectedRoute.jsx`, `components/AuthModal.jsx`, `components/UI.jsx`, `components/PortalFooter.jsx`, `context/AuthContext.jsx`, `utils/api.js`, `utils/data.js`, `utils/firebase.js`, `utils/jobConstants.js`, `styles/styles.css`, `styles/recruiter-command.css`
  - `components/admin/*` (`AdminOverviewTab`, `AdminUsersTab`, `AdminJobsTab`, `AdminRecruitersTab`, `AdminJobSeekersTab`, `AdminApplicationsTab`, `AdminSupportTab`, `AdminAnalyticsTab`, `AdminSettingsTab`, `AdminGovernanceTab`, `AdminControls`) — duplicated cleanly in `job-seeker/src/components/admin/`.
  - **Notable UX differences:**
    - `job-seeker` includes the full Candidate/Seeker portal (`FindJobs`, `ResumeStudio`, `SmartMatches`, `Applications`, `Interviews`, etc.), **Portal Switch Pill** (`Job Seeker` ↔ `Recruiter Command`) in `Layout.jsx`, and **Maintenance Banner** in `SeekerShell`/`RecruiterShell`.
    - `recruiter-panel` launches directly into Recruiter Login (`AuthModal defaultRole="recruiter"`) with no candidate routes, slightly smaller bundle (`~598 KB` JS vs `~798 KB` in `job-seeker`).

### B. `7codearena-complete-portal/` vs Active Workspace (`7codearena-backend` + `7codearena-frontend`)

- **Backend differences (`7codearena-complete-portal/backend` vs `7codearena-backend`):**
  - `7codearena-complete-portal/backend` lacks **20 files** added in Phases 1–4, including `controllers/platformExtrasController.js`, `services/platformExtrasService.js`, `config/permissions.js`, `utils/piiMasking.js`, `utils/ownership.js`, `utils/pagination.js`, `utils/statusTransitions.js`, `utils/auditLogger.js`, migrations, and all `tests/unit` & `tests/integration` suites.
- **Frontend differences:**
  - `job-seeker/src`: **22 files** differ and **3 Admin tabs are completely missing** (`AdminSettingsTab.jsx`, `AdminSupportTab.jsx`, `AdminUsersTab.jsx`).
  - `recruiter-panel/src`: **22 files** differ and **7 core files are missing** (`AuthModal.jsx`, `ProtectedRoute.jsx`, `AuthContext.jsx`, `utils/firebase.js`, `AdminSettingsTab.jsx`, `AdminSupportTab.jsx`, `AdminUsersTab.jsx`).
- **Unique to `7codearena-complete-portal/`:**
  - `frontend/old-backup/` containing legacy `unified-server.js`, `Dockerfile`, `docker-compose.yml`, Windows `.bat` launchers (`start.bat`, `start-dev.bat`), and old pre-alignment `backend/` files.

---

## 4. Unique Features & Strengths Summary

1. **`7codearena-frontend/job-seeker`:** Single production deploy target on Netlify (`netlify.toml`), role-based portal switcher, unified SSO session across Candidate ↔ Recruiter ↔ Admin roles, complete Phase 1–4 hardening, 6 automated frontend test specs.
2. **`7codearena-frontend/recruiter-panel`:** Dedicated employer-only bundle without candidate-facing pages (~25% smaller Vite bundle), root-level employer routes (`/`, `/jobs`, `/applicants`), direct recruiter sign-in modal, passes Phase 3 & Phase 4 frontend test specs.
3. **`7codearena-complete-portal/`:** Historical portable bundle & Docker/Windows starter scripts inside `frontend/old-backup/`, but outdated and missing critical security fixes.

---

## 5. Risks of Keeping Duplicates

1. **Feature & Bugfix Drift:** Every fix (e.g., Aadhaar masking, job edit status preservation, company scoping, team search/pagination) must be applied manually twice across `job-seeker` and `recruiter-panel` and often misses one copy if omitted.
2. **Critical Security Regression Risk:** Deploying or accidentally running `7codearena-complete-portal/` exposes unpatched endpoints (pre-Phase 1–4 auth/ownership/Aadhaar vulnerabilities) and stale frontend components without `ProtectedRoute.jsx` or SuperAdmin governance controls.
3. **Confused Onboarding & Tooling Overhead:** Developers and CI/test pipelines must track which root folder is authoritative (3 `package.json` frontend apps + 2 backend trees + root prototype HTML).
4. **Deployment Target Mismatch:** Root `netlify.toml` deploys `job-seeker`, meaning updates made only to `recruiter-panel` never reach production unless dual-hosted or consolidated.

---

## 6. Recommended Consolidation Plan

> **Important:** Do not delete or move anything until approved.

### Phase A — Archive / Retire Stale Snapshot (`7codearena-complete-portal/` & root prototype HTML)
1. **Verify no active runtime references** point into `7codearena-complete-portal/` (confirmed: root `netlify.toml` and `.netlify/netlify.toml` both point to `7codearena-frontend/job-seeker`, and `7codearena-backend` runs independently).
2. **Extract any needed ops scripts** (`Dockerfile`, `docker-compose.yml` only if desired) to a top-level `deploy/` folder, updated for `7codearena-backend` and `7codearena-frontend/job-seeker`.
3. **Archive or remove `7codearena-complete-portal/`** (and confirm whether root `7codearena-career-platform.html` should remain as a static marketing preview or move to `docs/`).
   - *Risk & Mitigation:* Tag a git commit (`archive/pre-consolidation`) beforehand so old scripts/backups remain recoverable from Git history.

### Phase B — Choose One Authoritative Recruiter Frontend Architecture
Choose **one** of two clean patterns:

- **Option 1 (Recommended): Single Unified App (`7codearena-frontend/job-seeker`) + Retire Standalone `recruiter-panel`**
  - Keep `/recruiter/*` inside `7codearena-frontend/job-seeker` as the single source of truth (already targeted by `netlify.toml`, shares auth, design system, and `ProtectedRoute`).
  - Add an optional route redirect or subdomain/entry flag if employers want a direct `/recruiter` login bookmark (`AuthModal` defaulting to `'recruiter'` when visiting `/recruiter/*`).
  - Once verified in production, retire `7codearena-frontend/recruiter-panel`.
  - *Risk & Mitigation:* Employers bookmarked at root `/` on a separate recruiter URL would need a proxy/redirect rule to `/recruiter`. Also code-split `/recruiter/*` with `React.lazy()` so job seekers don't download recruiter/admin chunks.

- **Option 2 (Monorepo Shared Workspace — Only if separate domains like `app.` vs `hire.` are strictly required):**
  - Convert `7codearena-frontend/` to npm/pnpm workspaces and extract `packages/shared-recruiter/` (`pages/recruiter`, `components/recruiter`, `components/admin`, `utils/api.js`) imported by both `job-seeker` (mounted at `/recruiter/*`) and `recruiter-panel` (mounted at `/`).
  - *Risk & Mitigation:* Adds monorepo build/Vite resolution complexity for Netlify builds unless Netlify `base` sits at `7codearena-frontend/`.
