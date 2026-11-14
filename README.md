# 7CodeArena - Advanced Job Search & Hiring Portal

A modern, full-stack recruitment platform and career marketplace inspired by Internshala, LinkedIn Jobs, and Indeed. Built with React 18, Vite, Node.js, Express, and MongoDB (Atlas & Mongoose).

---

## 🌟 Key Features

### 🔍 Advanced Job Search Bar
- **Multi-Keyword Search**: Tokenized search across job titles, companies, categories, departments, descriptions, and required technical skills.
- **Dual Input Controls**: Dedicated keywords input and location/city input with instant clear buttons.
- **Dynamic Suggestions & Autocomplete**: Real-time autocomplete suggestions grouped by job titles, companies, and skills.
- **Popular & Recent Searches**: Clickable search tags with search history stored and manageable by users.
- **Live Search Results Count**: Instant counts showing matching job openings.

### 🎛️ Complete 12-Section Filter System
- **1. Work Mode**: Remote, Hybrid, On-site (pill buttons with status indicators).
- **2. Job Category**: Multi-select across 16+ domains (Software Development, Web, Data Science, AI/ML, Cloud, Cyber Security, UI/UX, etc.) with real-time job counts.
- **3. Location & Popular Cities**: Bengaluru, Hyderabad, Pune, Mumbai, Delhi NCR, Kolkata, Chennai, Noida, Gurgaon, Ahmedabad, Remote.
- **4. Job Type**: Full-time, Part-time, Internship, Contract, Freelance, Temporary, Apprenticeship.
- **5. Experience Level**: Fresher, Internship/Trainee, 0–1 Years, 1–2 Years, 2–3 Years, 3–5 Years, 5–8 Years, 8+ Years.
- **6. Salary & Stipend Slider**:
  - Yearly LPA slider (₹0 to ₹40 LPA) with quick presets (`₹1–3 LPA`, `₹3–5 LPA`, `₹5–10 LPA`, `₹10 LPA+`).
  - Monthly stipend mode with chips (`₹5,000+`, `₹10,000+`, `₹15,000+`, `₹20,000+`, `₹30,000+`).
- **7. Technical Skills Multi-Select**: Filter by 33+ popular skills (React, Node, Express, MongoDB, Python, Java, AWS, Docker, AI, etc.) + custom skill adder.
- **8. Education & Academic Eligibility**: B.Tech/B.E., BCA, MCA, B.Sc, M.Sc, MBA, Any Graduate, etc., with Minimum CGPA filter and backlogs tolerance.
- **9. Date Posted**: Last 24 Hours, Last 3 Days, Last 7 Days, Last 15 Days, Last 30 Days, Any Time.
- **10. Internship Specials**: Duration (1, 2, 3, 6, 12 Months), PPO availability, Certificate provided, Fast response employers.
- **11. Company Filters**: Verified companies only, company types (Startup, MNC, Small, Medium, Large).
- **12. Additional Filters**: Easy Apply, Immediate Joining, Walk-in interviews.

### 📑 100% Database-Driven Architecture
- Every category, filter option, city, skill, job listing, applicant profile, and resume is dynamically fetched from the database.
- Backend endpoint `GET /api/jobs/filters` dynamically aggregates distinct facets and real-time statistics from live MongoDB records.

### 📱 Responsive Design
- Desktop left-side sticky filter sidebar.
- Mobile slide-in filter drawer with touch gestures and filter counter badges.
- Card view and compact list view toggle.

---

## 🏗️ Project Architecture

```
7codearena/
├── 7codearena-backend/            # Node.js + Express + MongoDB REST API
│   ├── config/                    # Database connection (MongoDB Atlas + offline fallback)
│   ├── controllers/               # Job, application, candidate, resume controllers
│   ├── models/                    # Mongoose database models
│   ├── routes/                    # API route definitions (/api/jobs, /api/resumes, etc.)
│   ├── data/                      # db.json data store & backup
│   └── server.js                  # Main server entrypoint (Port 5000)
│
├── 7codearena-frontend/
│   ├── job-seeker/                # Candidate Job Search Portal (React 18 + Vite)
│   │   ├── public/                # Static assets & Netlify _redirects
│   │   ├── src/                   # React components, pages (Jobs.jsx), and styles
│   │   └── netlify.toml           # Netlify build configuration
│   │
│   ├── recruiter-panel/           # Employer / HR Dashboard (React 18 + Vite)
│   └── old-backup/                # Archived legacy components (preserved safely)
│
├── netlify.toml                   # Root Netlify deployment configuration
└── README.md
```

---

## 🚀 Getting Started Locally

### 1. Backend Setup
```bash
cd 7codearena-backend
npm install
npm start
```
- Backend runs on `http://localhost:5000`
- Health check: `http://localhost:5000/api/health`
- Dynamic Filter Metadata: `http://localhost:5000/api/jobs/filters`

### 2. Job Seeker Frontend Setup
```bash
cd 7codearena-frontend/job-seeker
npm install
npm run dev
```
- Seeker Portal runs on `http://localhost:5173`

### 3. Recruiter Panel Setup
```bash
cd 7codearena-frontend/recruiter-panel
npm install
npm run dev
```
- Recruiter Panel runs on `http://localhost:5174`

---

## 🌐 Netlify Deployment

The project is pre-configured for Netlify with SPA client-side routing (`_redirects`) and `netlify.toml`:

### Method 1: Git-Connected Continuous Deployment
1. Connect your repository to [Netlify](https://app.netlify.com).
2. Set Build settings:
   - **Base directory**: `7codearena-frontend/job-seeker`
   - **Build command**: `npm run build`
   - **Publish directory**: `dist`
3. In Netlify Environment Variables:
   - Add `VITE_API_URL` pointing to your hosted backend (e.g. `https://your-backend.onrender.com`).

### Method 2: Netlify Drop (Instant Drag & Drop)
1. Run `npm run build` in `7codearena-frontend/job-seeker`.
2. Drag the `dist` folder to [https://app.netlify.com/drop](https://app.netlify.com/drop).

---

## 📄 License
ISC License · 7CodeArena
