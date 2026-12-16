# 7CodeArena – Complete Job Portal & AI Career Platform

All existing and newly aligned 7CodeArena Job Portal modules combined in one clean, portable folder.

## Folder Structure

```text
7codearena-complete-portal/
├── README.md
├── .env.example                      # ANTHROPIC_API_KEY (server-side Netlify Function secret)
├── .gitignore
├── netlify.toml                      # Netlify config (base = "frontend/job-seeker", publish = "dist")
├── backend/                          # Express + Mongoose (MongoDB Atlas + db.json offline fallback)
│   ├── config/                       # db.js & firebase.js
│   ├── controllers/                  # jobController, jobApplicationController, jobEligibilityCodeController,
│   │                                 # auth, admin, candidates, applications, seekerPortal, resumeStudio, aiAssistant, campus, stats
│   ├── middleware/                   # auth.js (Firebase Bearer + main-platform JWT cookie SSO & req.result)
│   ├── middlewares/                  # userMiddleware.js, adminMiddleware.js, uploadMiddleware.js (multer)
│   ├── models/                       # 19 separate Mongoose model modules + schemaOptions.js + index.js barrel
│   ├── routes/                       # /api/* routes + /job, /job/application, /jobEligibilityCode
│   ├── scripts/                      # seed.js & make-superadmin.js
│   ├── data/db.json                  # Seed & local fallback store
│   ├── .env.example
│   └── server.js
└── frontend/
    ├── job-seeker/                   # Unified Portal (Job Seeker + Recruiter Command Center + AI HUD Assistant)
    │   ├── netlify/functions/
    │   │   └── chat.js               # Serverless Anthropic claude-sonnet-4-6 proxy (/.netlify/functions/chat)
    │   ├── src/
    │   │   ├── components/
    │   │   │   ├── ChatWidget.jsx    # Floating Chatbot + Expanded 3-column J.A.R.V.I.S-style Command HUD
    │   │   │   ├── ChatWidget.css
    │   │   │   ├── Layout.jsx, AuthModal.jsx, ProtectedRoute.jsx, ui.jsx
    │   │   │   ├── seeker/           # SeekerShell.jsx
    │   │   │   └── recruiter/        # RecruiterShell, AiHiringAssistant, HiringFunnel, RecentApplicationsList, etc.
    │   │   ├── pages/                # Dashboard, Jobs (multipart apply + eligibility code), SmartMatches, JobAlerts,
    │   │   │                         # SalaryAndReviews, Applications, ResumeStudio, PublicProfile, Profile, Hiring, Library, Messages, More, Referrals
    │   │   ├── pages/recruiter/      # Dashboard, PostJob, ManageJobs (Open/Close, Eligibility Codes, Analytics),
    │   │   │                         # Applicants (notes/interviewDate/rejectionReason), FindCandidates, TalentPool, CampusHiring, Pipeline, Tools, Admin, SuperAdmin
    │   │   └── utils/assistantLocal.js
    │   ├── .env.example
    │   └── dist/                     # Latest Vite production build
    └── recruiter-panel/              # Standalone Recruiter Command Center + latest dist/ build
```

## Included Features (Old + New Combined)

- **Main 7CodeArena Platform Alignment**:
  - 19 separate Mongoose model modules (`User`, `Job`, `Application`, `JobEligibilityCode`, `Candidate`, `Assessment`, `Question`, `Submission`, `Interview`, `Message`, `Notification`, `Resume`, `ResumeProfile`, `Ticket`, `CampusDrive`, `JobAlert`, `CompanyReview`, `JobReport`, `Setting`).
  - Full `/job/*`, `/job/application/*`, and `/jobEligibilityCode/*` routes (plus `/api/*` aliases) supporting `resume` (<= 5 MB) & `currentPhoto` (<= 2 MB) uploads, eligibility code verification/generation/revoke, Battle Arena level validation, open/close toggles, and job/application analytics.
  - Supports Firebase Bearer authentication and main-platform JWT cookie auth (`req.user` & `req.result`).
- **7CodeArena AI Assistant + Command HUD**:
  - Floating bottom-right chatbot (`#3A0F34` / `#DDE3E8` / `#BFE9FF` theme) + expandable 3-column HUD with Portal Monitor, animated Neural Core, Activity Log, File Upload dropzone, Microphone voice input, and `/.netlify/functions/chat`.
- **Job Seeker & Recruiter Portals**:
  - Clean Job Seeker sidebar (`Career Guidance` retained under `AI & PRACTICE`), 12-section Job Search, Smart Matches, Job Alerts, Salary Insights, Company Reviews, Kanban Applications, Resume Studio + ATS Analyzer, Public Portfolio, and full Recruiter Command Center.

## Quick Start

1. **Backend (`Port 5000`)**
   ```bash
   cd backend
   cp .env.example .env
   npm install
   node server.js
   ```
2. **Unified Portal (`Port 5173`)**
   ```bash
   cd frontend/job-seeker
   cp .env.example .env
   npm install
   npm run dev
   ```
3. **Standalone Recruiter Panel (`Port 5174`)**
   ```bash
   cd frontend/recruiter-panel
   npm install
   npm run dev
   ```
4. **Netlify Deployment**
   - Deploy from `7codearena-complete-portal` (or repo root) using `netlify.toml`, and set `ANTHROPIC_API_KEY` under **Netlify Environment variables** (Functions scope).
