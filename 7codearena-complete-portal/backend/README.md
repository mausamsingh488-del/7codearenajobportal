# 7CodeArena Backend (Refactored & Aligned with Seven Code Arena)

Express + MongoDB (Mongoose) backend for the **7CodeArena Job Portal**, structured and standardized to match the **Seven Code Arena** main platform architecture (`config/`, `models/`, `validators/`, `middlewares/`, `services/`, `controllers/`, `routes/`, `utils/`, `tests/`).

## Directory Structure

```text
7codearena-backend/
├── app.js                 # Exportable Express app factory (security, CORS, routes, errors)
├── server.js              # Database bootstrap, seeding, superadmin promotion, HTTP listener
├── config/
│   ├── db.js              # MongoDB connection with local db.json resilience
│   ├── env.js             # Non-secret environment configuration & CORS origins
│   ├── firebase.js        # Optional Firebase Admin SDK setup
│   ├── permissions.js     # Granular RBAC permissions & ADMIN_MANAGERS presets
│   └── roles.js           # Unified roles (user, recruiter, admin, super_admin)
├── models/                # Mongoose schemas (User, Company, Job, Application, AuditLog, etc.)
├── validators/            # Zod request validation schemas + validateBody/validateQuery
├── middlewares/           # authMiddleware, userMiddleware, recruiterMiddleware, adminMiddleware,
│                          # superAdminMiddleware, requirePermissionMiddleware, rateLimiter, errorMiddleware
├── services/              # Domain business logic (authService, adminService, jobService,
│                          # jobApplicationService, jobEligibilityCodeService, seekerPortalService,
│                          # recruiterService, resumeStudioService, aiAssistantService, storageService)
├── controllers/           # Thin HTTP request handlers delegating to services
├── routes/                # Express route definitions with validators & RBAC guards
├── utils/                 # AppError, response helpers, auditLogger, salaryHelper, JSON helpers
├── scripts/               # Database seeders & superadmin promotion CLI
├── tests/                 # Automated Node unit & HTTP integration tests
└── API_REFERENCE.md       # Complete API & RBAC contract documentation
```

## Role-Based Access Control (RBAC) Matrix

| Role | Identifier(s) | Permissions / Scope |
| :--- | :--- | :--- |
| **Super Admin** | `super_admin`, `superadmin` | Full system access: approve/reject/suspend companies & recruiters, assign roles & permissions, review audit logs & fraud reports, manage jobs. |
| **Admin** | `admin` | Platform & job operations scoped by `permissions[]` and `status === 'approved'`. |
| **Recruiter** | `recruiter` | Must be approved (`status === 'approved'`); receives `RECRUITER_DEFAULT_PERMISSIONS` (`job:*`, `application:*`, `company:*`, `interview:manage`, `assessment:manage`, `campus:manage`, `eligibility_code:manage`). |
| **Job Seeker** | `user` | Browse jobs, save jobs, apply (`1-Click` or multipart upload + eligibility code), manage job alerts, submit company reviews/reports, build ATS resumes. |

## Scripts

```bash
npm start          # Start Express server on PORT (default 5000)
npm run dev        # Watch mode
npm test           # Run unit and integration test suites (node --test)
npm run seed       # Seed empty MongoDB collections from data/db.json
npm run seed:reset # Reset & reseed MongoDB from data/db.json
```

See [API_REFERENCE.md](./API_REFERENCE.md) for detailed endpoint documentation.
