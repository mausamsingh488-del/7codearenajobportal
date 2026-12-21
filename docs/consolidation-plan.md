# Seven Code Arena — Workspace Consolidation Plan

**Status:** Recommendation Only (Do **not** delete, move, or modify `7codearena-frontend/recruiter-panel/` or `7codearena-complete-portal/` without explicit approval).  
**Reference Audit:** [duplicate-panel-comparison.md](file:///c:/Users/Mausam/Downloads/7codearena-backend-mongodb%20(1)/docs/duplicate-panel-comparison.md)

---

## 1. Current Folder Roles

1. **`7codearena-backend/`** — Active Express + MongoDB backend with Phases 1–8 security, RBAC, expiry & alert schedulers, storage/email/LLM adapters, and automated tests.
2. **`7codearena-frontend/job-seeker/`** — Active unified SPA (Candidate Portal `/` + Recruiter/Admin Suite `/recruiter/*`), configured as the Netlify build target in root `netlify.toml`.
3. **`7codearena-frontend/recruiter-panel/`** — Frozen standalone Recruiter/Admin SPA (older Phases 1–4 snapshot). Not targeted by root `netlify.toml`.
4. **`7codearena-complete-portal/`** — Frozen archive copy missing Phases 5–8 work (`backend/`, `frontend/job-seeker/`, `frontend/recruiter-panel/`, `old-backup/`).

---

## 2. Recommendation

Adopt **`7codearena-frontend/job-seeker/` + `7codearena-backend/`** as the single canonical production codebase and retire the duplicate copies (`recruiter-panel/` and `7codearena-complete-portal/`) once final verification is complete.

### Why keep `7codearena-frontend/job-seeker/` unified:
- It already serves all Candidate, Recruiter (`/recruiter/*`), and Admin (`/recruiter/superadmin`, `/recruiter/admin`) routes under one shared `AuthContext`, shared `api.js`, shared design tokens, and code-split `React.lazy` chunks.
- Eliminates maintaining 13+ parallel recruiter/admin page files across two separate React apps.
- Matches root `netlify.toml` (`base = "7codearena-frontend/job-seeker"`).

---

## 3. Recommended Consolidation Steps (After Explicit Approval)

1. **Tag Pre-Consolidation Snapshot in Git:** Create a lightweight release/archive tag (`git tag pre-consolidation-archive`) so full history of frozen folders stays preserved permanently in Git.
2. **Verify Zero Cross-Folder Imports:** Confirm root `package.json`, `netlify.toml`, and CI scripts have zero references to `recruiter-panel/` or `7codearena-complete-portal/`.
3. **Update Netlify Host Mapping (if needed):** If a dedicated recruiter subdomain exists (`recruiter.7codearena.com`), configure an edge/DNS redirect to `https://<main-domain>/recruiter` instead of maintaining a separate frontend build.
4. **Archive & Remove Duplicates:** After stakeholder sign-off, remove `7codearena-complete-portal/` and `7codearena-frontend/recruiter-panel/` (plus standalone prototype `.html` files if no longer needed) in a dedicated cleanup commit.
5. **Post-Cleanup Verification:** Run backend `npm test` and frontend `npm run build` + tests after cleanup.

---

## 4. Risks & Mitigations

| Risk | Mitigation |
| :--- | :--- |
| Someone still opens `localhost:5174` expecting standalone recruiter login | Redirect/document `http://localhost:5173/recruiter` and update root `README.md`. |
| Loss of historical files in `old-backup/` | Retain full Git history via tag before removal. |
| Separate Netlify site linked to `recruiter-panel/` | Re-point any second Netlify site `base` to `7codearena-frontend/job-seeker` or redirect traffic cleanly. |
