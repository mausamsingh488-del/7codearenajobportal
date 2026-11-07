# 7CodeArena System Architecture

This document describes the high-level architecture, communication protocols, state management, and persistence design of the **7CodeArena Full-Stack Platform**.

---

## 🏛 High-Level Architecture Diagram

```
+---------------------------------------------------------------------------------+
|                                 USER BROWSER                                    |
|                                                                                 |
|   +-----------------------------+             +-----------------------------+   |
|   |      Job Seeker Portal      |             |       Recruiter Panel       |   |
|   |   (React 18 + React Router) |             |   (React 18 + React Router) |   |
|   |     http://localhost:5173   |             |     http://localhost:5174   |   |
|   +--------------+--------------+             +--------------+--------------+   |
+------------------|-------------------------------------------|------------------+
                   |                                           |
                   | HTTP / JSON                               | HTTP / JSON
                   | (Proxy via /api)                          | (Proxy via /api)
                   v                                           v
+---------------------------------------------------------------------------------+
|                       UNIFIED BACKEND SERVER (Node.js)                          |
|                             http://localhost:5000                               |
|                                                                                 |
|   +-------------------------------------------------------------------------+   |
|   |                           REST API CONTROLLERS                          |   |
|   |   /api/jobs          - Job postings, listings, and search               |   |
|   |   /api/candidates    - Recruiter candidate pool & pipeline              |   |
|   |   /api/applications  - Application tracking & status transitions        |   |
|   |   /api/assessments   - Automated test questions & score grading         |   |
|   |   /api/interviews    - Multi-stage interview scheduling & video links   |   |
|   |   /api/messages      - Real-time conversation exchange                  |   |
|   |   /api/profile       - Candidate skills, education, & resume data       |   |
|   |   /api/company       - Recruiter company profile & culture              |   |
|   |   /api/stats/*       - Aggregated KPIs for seeker & recruiter           |   |
|   +-------------------------------------------------------------------------+   |
|                                       |                                         |
|                                       v                                         |
|   +-------------------------------------------------------------------------+   |
|   |                      ATOMIC PERSISTENCE LAYER                           |   |
|   |        (backend/db.js - Memory Cache + Atomic Disk Write db.json)       |   |
|   +-------------------------------------------------------------------------+   |
+---------------------------------------------------------------------------------+
```

---

## 🔄 Data Flow Lifecycles

### 1. Job Creation Flow
```
[Recruiter Panel]
      |
      | 1. POST /api/jobs (Title, Salary, Skills, Eligibility)
      v
[Backend API]
      |
      | 2. Validates & stores job with unique ID into db.json
      v
[Job Seeker Panel]
      |
      | 3. Periodic sync / on-demand fetch retrieves active jobs
      | 4. Calculates candidate match percentage & displays job card
```

### 2. Application & Review Flow
```
[Job Seeker Panel]
      |
      | 1. Candidate applies (POST /api/applications)
      v
[Backend API]
      |
      | 2. Increments job applicant counter
      | 3. Creates corresponding Candidate profile in Recruiter view
      v
[Recruiter Panel]
      |
      | 4. Candidate appears in 'Applicants' table with Match Score
      | 5. Recruiter clicks 'Shortlist' (PUT /api/candidates/:id)
      v
[Backend API]
      |
      | 6. Updates Application status to 'Shortlisted'
      v
[Job Seeker Panel]
      |
      | 7. 'My Applications' badge updates to 'Shortlisted'
```

---

## 🔒 Reliability & Zero-Downtime Design

- **Thread-Safe Atomic File Storage:** `db.js` uses atomic write techniques ensuring data integrity even during sudden restarts.
- **Fail-Safe Fallbacks:** Both frontends maintain offline mock fallbacks in `src/data.js` to ensure the UI remains functional even during server maintenance.
- **Unified Micro-Server:** `unified-server.js` serves both production SPAs and the API concurrently without needing external web servers like Nginx.

