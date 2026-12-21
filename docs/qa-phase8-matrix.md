# Seven Code Arena — Phase 8 Full QA Test Matrix

## 1. Automated End-to-End & Integration Journey Matrix

| Persona | Critical Journey | Automated Verification | Status |
| :--- | :--- | :--- | :--- |
| **Logged-out Visitor** | View active public jobs, search/filter/sort, view job detail (expired returns 410), view `/companies` + logos, blocked on protected APIs (`401`) & private resume/app files (`401`) | `discovery_phase6_complete.test.js`, `phase7_notifications_storage_ai.test.js`, `phase6_discovery_ui.test.mjs`, `phase8_qa_hardening.test.js` | **PASS** |
| **Job Seeker** | Register/profile update, upload resume (type/size checked, path traversal blocked), ATS score computed from real data (`null` when empty), apply to active job (blocks expired/duplicate/cross-user access), withdraw app, save jobs, create alert & receive sweep notification, respond to interview, message recruiter, mark notification read/unread/delete | `seeker_phase5_complete.test.js`, `phase7_notifications_storage_ai.test.js`, `qa_phase5.test.js`, `phase5_seeker_ui.test.mjs`, `phase7_ui.test.mjs` | **PASS** |
| **Recruiter** | Pending approval blocks job creation; once approved, update company profile, upload logo (`public` logo route works), post job, manage pipeline/shortlist/interview, download own-company applicant resume (`200`), blocked on cross-company resumes/candidates/jobs (`403`), renew expired job | `recruiter_phase4_complete.test.js`, `job_expiry.test.js`, `phase7_notifications_storage_ai.test.js`, `phase4_recruiter_ui.test.mjs` | **PASS** |
| **Admin / SuperAdmin** | View overview/analytics, approve/reject jobs (triggers notification), verify/suspend recruiters, manage users/roles/permissions, resolve tickets (triggers notification), audit log overrides, trigger expiry & alert sweeps, enforce platform settings | `admin_panel.test.js`, `admin_phase3_complete.test.js`, `qa_phase5.test.js`, `phase3_admin_ui.test.mjs` | **PASS** |
| **Hardening & Ops** | `GET /health` exposes no secrets, route rate limits return `429`, invalid payloads return `400`, ErrorBoundary hides stack traces, `NotFound` (`404`) page renders cleanly, migrations dry-run writes 0 DB rows | `phase8_qa_hardening.test.js`, `phase8_ui.test.mjs`, `security_phase1.test.js` | **PASS** |

---

## 2. Manual Browser QA Checklist (Requires Live Browser Verification)

- [ ] **Responsive Layout:** Verify Desktop (`1440px`), Tablet (`768px`), and Mobile (`375px`) across `/`, `/jobs`, `/jobs/:id`, `/companies`, `/applications`, `/resume-studio`, and `/recruiter/dashboard` — zero horizontal overflow, clean drawer toggle, and clear Profile Completion card (AI Assistant collapsed by default).
- [ ] **Keyboard Accessibility:** Tab through Top Navbar, Sidebar, Filters, Modals, and Notification bell popover; confirm visible focus rings (`:focus-visible`) and `Esc` closes modals/popovers cleanly.
- [ ] **Real Firebase Auth Flows (with production Firebase keys):** Email signup verification link, Google OAuth popup, password reset email, and sign out.
- [ ] **File Upload & Preview in Browser:** Upload a PDF resume in Documents & Files, click **Preview**, confirm blob preview opens cleanly via `downloadAuthorizedFile` (`Authorization` header), and confirm uploading an `.exe` or >5 MB PDF shows a clear inline error.
- [ ] **Code-Splitting Network Check:** Open DevTools Network tab on `/`, confirm lazy route chunks load cleanly on navigation to `/jobs` or `/recruiter/dashboard`, and confirm visiting `/nonexistent-route` renders the 404 Not Found page cleanly.
- [ ] **Polling Check:** Leave dashboard open in a background tab for 60s and confirm no unnecessary background `/api/*` requests fire while `document.hidden === true`.
