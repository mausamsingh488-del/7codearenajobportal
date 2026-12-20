# 7CodeArena Full-Stack Platform

A complete, high-performance recruitment and job-seeking ecosystem connecting candidates and recruiters in real-time with an integrated atomic backend.

---

## 🌟 Overview & Live Ports

| Service | Port | URL | Description |
| :--- | :--- | :--- | :--- |
| **Central Hub & Portal** | `5000` | [http://localhost:5000](http://localhost:5000) | Central dashboard with live system metrics & portal launchers |
| **REST API Server** | `5000` | [http://localhost:5000/api](http://localhost:5000/api) | High-performance REST API with atomic JSON data persistence |
| **Job Seeker Panel** | `5173` | [http://localhost:5173](http://localhost:5173) | Candidate portal (Find Jobs, Apply, Track, Assessments, Chat) |
| **Recruiter Panel** | `5174` | [http://localhost:5174](http://localhost:5174) | Recruiter portal (Post Jobs, Review Candidates, Shortlist, Pipeline) |

---

## ⚡ Quick Start (One Command)

### Option 1: Standalone Unified Server (Recommended)
Zero extra configuration required! Starts the Backend, Job Seeker, and Recruiter Panel instantly:
```bash
node unified-server.js
```
*Or on Windows: double-click `start.bat`.*

### Option 2: Live Development Mode (Vite Hot-Reload)
Runs with Vite dev servers and live backend synchronization:
```bash
npm run dev
# or
node run-all.js
```
*Or on Windows: double-click `start-dev.bat`.*

### Option 3: Docker Deployment
```bash
docker-compose up --build
```

---

## 📁 Repository Directory Structure

```
codearena/
├── backend/
│   ├── data/
│   │   └── db.json               # Persistent database file
│   ├── db.js                     # In-memory + disk atomic persistence layer
│   ├── server.js                 # Complete REST API
│   └── package.json
├── job-seeker/                   # Job Seeker React application
│   ├── dist/                     # Pre-built production assets
│   ├── src/
│   │   ├── api.js                # Integrated API client
│   │   ├── App.jsx               # Candidate routing & real-time synchronization
│   │   ├── components/           # UI elements & layout
│   │   ├── data.js               # Initial / mock fallback schema
│   │   └── pages/                # Dashboard, Find Jobs, Applications, Profile, Hiring, Library, Messages
│   ├── vite.config.js            # Vite config with backend proxy on /api
│   └── package.json
├── recruiter-panel/              # Recruiter React application
│   ├── dist/                     # Pre-built production assets
│   ├── src/
│   │   ├── api.js                # Integrated API client
│   │   ├── App.jsx               # Recruiter routing & candidate synchronization
│   │   ├── components/           # UI elements & layout
│   │   ├── data.js               # Initial / mock fallback schema
│   │   └── pages/                # Dashboard, Post Job, Manage Jobs, Applicants, Pipeline, Tools, Admin
│   ├── vite.config.js            # Vite config with backend proxy on /api
│   └── package.json
├── unified-server.js             # Standalone all-in-one Node.js server (runs all 3 services)
├── run-all.js                    # Cross-platform developer runner (starts all 3 in dev mode)
├── start.bat                     # Windows one-click launcher (unified production)
├── start-dev.bat                 # Windows one-click launcher (Vite dev mode)
├── test-unified.js               # Health check and endpoint validation script
├── test-e2e.js                   # Cross-application data-flow verification suite
├── Dockerfile                    # Container build file
├── docker-compose.yml            # Multi-service container orchestration
├── ARCHITECTURE.md               # Detailed system design & cross-sync documentation
├── API_REFERENCE.md              # Complete REST API documentation
└── package.json                  # Root npm scripts
```

---

## 🔄 Real-Time Cross-Panel Synchronization

Both frontends communicate through the shared atomic backend:

1. **Job Posting to Discovery:**
   - A recruiter posts a job in the Recruiter Panel (`/post-job`).
   - The job is persisted into `backend/data/db.json` and immediately available in the Job Seeker's *Find Jobs* (`/jobs`) and *Dashboard Recommended Jobs*.
2. **Instant Job Applications:**
   - A candidate applies to any opening in the Job Seeker Panel.
   - The recruiter immediately sees the candidate in the *Applicants* list (`/applicants`) with their resume match score and profile details.
3. **Pipeline Evaluation & Tracking:**
   - A recruiter marks an applicant as **Shortlisted** or **Scheduled for Interview**.
   - The candidate's status in *My Applications* (`/applications`) updates automatically, keeping both sides in sync.
4. **Interactive Coding Assessments:**
   - A candidate takes timed coding and MCQ tests in *Assessments* (`/assessments`).
   - Automated grading scores the submission and reports directly to the Recruiter's *Submissions Table* (`/assessments`).
5. **Direct Messaging:**
   - Messages sent by candidates or hiring teams appear in real-time in the conversation thread.

---

## 🧪 Testing & Verification

Run the automated test suite anytime to verify all endpoints and real-time synchronization:
```bash
npm test
```
Or run the full end-to-end simulation:
```bash
node test-e2e.js
```
