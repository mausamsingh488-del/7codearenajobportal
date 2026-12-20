# 7CodeArena REST API Reference

Base URL: `http://localhost:5000/api`

---

## 📌 System & Health

### `GET /api/health`
Returns the operational health and uptime status of the backend.
- **Response:**
  ```json
  {
    "status": "online",
    "service": "7CodeArena Unified API Server",
    "port": 5000,
    "timestamp": "2026-11-05T04:30:00.000Z"
  }
  ```

---

## 💼 Jobs API

### `GET /api/jobs`
List all jobs with optional filtering.
- **Query Parameters:**
  - `q`: Search keyword across title, company, skills, or description.
  - `mode`: Filter by work mode (`Remote`, `Hybrid`, `On-site`).
  - `type`: Filter by job type (`Full-time`, `Intern`).
  - `status`: Filter by status (`Active`, `Paused`, `Closed`).

### `POST /api/jobs`
Post a new job vacancy (Recruiter action).
- **Request Body:**
  ```json
  {
    "title": "Senior React Developer",
    "company": "Northwind Labs",
    "dept": "Engineering",
    "location": "Bengaluru",
    "mode": "Hybrid",
    "type": "Full-time",
    "salary": "₹18–24 LPA",
    "skills": ["React", "TypeScript", "Tailwind"],
    "deadline": "31 Dec 2026",
    "openings": 2,
    "cgpa": "7.5",
    "backlogs": "0",
    "desc": "Build scalable user interfaces..."
  }
  ```

### `PUT /api/jobs/:id`
Update an existing job's details or status (`Active`, `Paused`, `Closed`).

---

## 👥 Candidates API

### `GET /api/candidates`
Get all applicants and candidates for the Recruiter pipeline.
- **Query Parameters:** `status`, `role`, `q`

### `PUT /api/candidates/:id`
Update candidate recruitment stage (`Screened`, `Shortlisted`, `Rejected`, `Hired`).
- Automatically updates the candidate's linked application status on the Job Seeker side.

---

## 📝 Applications API

### `GET /api/applications`
Retrieve candidate's active and historical job applications.

### `POST /api/applications`
Submit a new job application.
- **Request Body:**
  ```json
  {
    "jobId": 1,
    "resume": "Aarav_Mehta_Resume.pdf",
    "answer": "Relevant experience in modern frontend development"
  }
  ```

### `PUT /api/applications/:id`
Update application status or next steps.

---

## 🎓 Assessments API

### `GET /api/assessments`
Retrieve available coding tests and MCQ assessments.

### `GET /api/assessments/submissions`
List all candidate test submissions with scores and proctoring metrics.

### `POST /api/assessments/submit`
Submit completed assessment for automated evaluation.
- **Request Body:**
  ```json
  {
    "testId": 1,
    "answers": { "q1": "B", "q2": "C" },
    "tabSwitches": 0
  }
  ```

---

## 📅 Interviews API

### `GET /api/interviews`
List scheduled candidate interview rounds.

### `POST /api/interviews`
Schedule an interview with a candidate (Recruiter action).
- **Request Body:**
  ```json
  {
    "round": "Technical Round 1",
    "interviewer": "Engineering Lead",
    "date": "Tomorrow",
    "time": "4:00 PM IST",
    "link": "https://meet.google.com/xyz"
  }
  ```

---

## 💬 Messages API

### `GET /api/messages`
Retrieve direct messaging history.

### `POST /api/messages`
Send a new message between recruiter and candidate.
- **Request Body:**
  ```json
  {
    "sender": "candidate",
    "text": "Hello, thank you for considering my application!"
  }
  ```

---

## 📊 Analytics & Stats

### `GET /api/stats/jobseeker`
Aggregated counts: `totalApplied`, `inReview`, `interviews`, `shortlisted`.

### `GET /api/stats/recruiter`
Aggregated counts: `activeJobs`, `totalApplicants`, `shortlisted`, `interviews`.

