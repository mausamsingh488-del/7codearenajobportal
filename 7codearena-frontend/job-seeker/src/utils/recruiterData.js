export const CANDIDATES = [
  { id: 1, name: 'Aarav Mehta', role: 'Frontend Engineer', college: 'IIT Kharagpur', cgpa: 8.9, ai: 92, status: 'New', skills: { React: 90, 'Node.js': 72, SQL: 60 } },
  { id: 2, name: 'Diya Sharma', role: 'Backend Intern', college: 'Jadavpur University', cgpa: 8.4, ai: 86, status: 'Under review', skills: { 'Node.js': 88, SQL: 80, Docker: 55 } },
  { id: 3, name: 'Rohan Das', role: 'Data Analyst', college: 'NIT Durgapur', cgpa: 7.8, ai: 74, status: 'Pending', skills: { Python: 85, SQL: 78, Tableau: 60 } },
  { id: 4, name: 'Ishita Roy', role: 'Frontend Engineer', college: 'IIEST Shibpur', cgpa: 8.1, ai: 81, status: 'New', skills: { React: 78, CSS: 84, TypeScript: 66 } },
  { id: 5, name: 'Kabir Singh', role: 'Backend Intern', college: 'Heritage Institute', cgpa: 7.2, ai: 63, status: 'Under review', skills: { Java: 70, SQL: 58, Spring: 52 } },
]

export const JOBS = [
  { id: 1, title: 'Frontend Engineer', dept: 'Engineering', type: 'Full-time', apps: 148, status: 'Active', deadline: '30 Nov 2026' },
  { id: 2, title: 'Backend Intern', dept: 'Engineering', type: 'Intern', apps: 212, status: 'Active', deadline: '15 Nov 2026' },
  { id: 3, title: 'Data Analyst', dept: 'Analytics', type: 'Full-time', apps: 64, status: 'Paused', deadline: '10 Dec 2026' },
  { id: 4, title: 'DevOps Engineer', dept: 'Platform', type: 'Full-time', apps: 0, status: 'Draft', deadline: '—' },
  { id: 5, title: 'QA Intern', dept: 'Quality', type: 'Intern', apps: 87, status: 'Expired', deadline: '20 Oct 2026' },
  { id: 6, title: 'Product Designer', dept: 'Design', type: 'Part-time', apps: 41, status: 'Closed', deadline: '05 Oct 2026' },
]
export const RECRUITER_JOBS = JOBS

export const INTERVIEWS = [
  { time: '10:00', name: 'Aarav Mehta', round: 'Round 1 · Video', mode: 'Online' },
  { time: '12:30', name: 'Diya Sharma', round: 'Round 2 · Technical', mode: 'Office' },
  { time: '15:00', name: 'Ishita Roy', round: 'Round 1 · Video', mode: 'Online' },
]

export const tone = {
  New: 'info',
  'Under review': 'warn',
  Pending: 'n',
  Active: 'ok',
  Paused: 'warn',
  Draft: 'n',
  Expired: 'bad',
  Closed: 'n',
  Shortlisted: 'ok',
  Rejected: 'bad',
  Hired: 'ok'
}
