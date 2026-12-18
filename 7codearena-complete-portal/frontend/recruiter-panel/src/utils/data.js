/* --- Sidebar Navigation Links --- */

export const NAV = [
  ['/', 'Dashboard', 'grid'],
  ['/post-job', 'Post a Job', 'plus'],
  ['/jobs', 'Manage Jobs', 'brief'],
  ['/applicants', 'Applicants', 'users'],
  ['/shortlisted', 'Shortlisted', 'star'],
  ['/interviews', 'Interviews', 'cal'],
  ['/assessments', 'Assessments', 'code'],
  ['/messages', 'Messages', 'mail'],
  ['/company', 'Company Profile', 'build'],
  ['/analytics', 'Analytics', 'chart'],
  ['/settings', 'Settings', 'gear'],
  ['/help', 'Help & Support', 'help']
]

/* --- SVG Icon Paths --- */

export const ICONS = {
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  plus: 'M12 5v14M5 12h14',
  brief: 'M4 8h16v11H4zM9 8V5h6v3',
  users: 'M9 11a3 3 0 100-6 3 3 0 000 6zM3 20c0-3 3-5 6-5s6 2 6 5M17 11a3 3 0 100-6M21 20c0-2-1.5-4-4-4.6',
  star: 'M12 4l2.5 5 5.5.8-4 3.9 1 5.5-5-2.6-5 2.6 1-5.5-4-3.9 5.5-.8z',
  cal: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',
  code: 'M9 7l-5 5 5 5M15 7l5 5-5 5',
  mail: 'M3 6h18v12H3zM3 7l9 7 9-7',
  build: 'M5 20V5h9v15M14 10h5v10M8 9h3M8 13h3M3 20h18',
  chart: 'M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-3',
  gear: 'M12 15a3 3 0 100-6 3 3 0 000 6zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1',
  help: 'M12 21a9 9 0 100-18 9 9 0 000 18zM9.5 9.5a2.5 2.5 0 114 2c-1 .6-1.5 1-1.5 2M12 17h.01',
  search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4',
  check: 'M5 12l5 5 9-10'
}

/* --- Initial Demo Datasets --- */

export const CANDIDATES = [
  { id: 1, name: 'Aarav Mehta', role: 'Frontend Engineer', college: 'IIT Kharagpur', cgpa: 8.9, ai: 92, status: 'New', skills: { React: 90, 'Node.js': 72, SQL: 60 } },
  { id: 2, name: 'Diya Sharma', role: 'Backend Intern', college: 'Jadavpur University', cgpa: 8.4, ai: 86, status: 'Under review', skills: { 'Node.js': 88, SQL: 80, Docker: 55 } },
  { id: 3, name: 'Rohan Das', role: 'Data Analyst', college: 'NIT Durgapur', cgpa: 7.8, ai: 74, status: 'Pending', skills: { Python: 85, SQL: 78, Tableau: 60 } },
  { id: 4, name: 'Ishita Roy', role: 'Frontend Engineer', college: 'IIEST Shibpur', cgpa: 8.1, ai: 81, status: 'New', skills: { React: 78, CSS: 84, TypeScript: 66 } },
  { id: 5, name: 'Kabir Singh', role: 'Backend Intern', college: 'Heritage Institute', cgpa: 7.2, ai: 63, status: 'Under review', skills: { Java: 70, SQL: 58, Spring: 52 } }
]

export const JOBS = [
  { title: 'Frontend Engineer', dept: 'Engineering', type: 'Full-time', apps: 148, status: 'Active', deadline: '30 Nov 2026' },
  { title: 'Backend Intern', dept: 'Engineering', type: 'Intern', apps: 212, status: 'Active', deadline: '15 Nov 2026' },
  { title: 'Data Analyst', dept: 'Analytics', type: 'Full-time', apps: 64, status: 'Paused', deadline: '10 Dec 2026' },
  { title: 'DevOps Engineer', dept: 'Platform', type: 'Full-time', apps: 0, status: 'Draft', deadline: '—' },
  { title: 'QA Intern', dept: 'Quality', type: 'Intern', apps: 87, status: 'Expired', deadline: '20 Oct 2026' },
  { title: 'Product Designer', dept: 'Design', type: 'Part-time', apps: 41, status: 'Closed', deadline: '05 Oct 2026' }
]

export const INTERVIEWS = [
  { time: '10:00', name: 'Aarav Mehta', round: 'Round 1 · Video', mode: 'Online' },
  { time: '12:30', name: 'Diya Sharma', round: 'Round 2 · Technical', mode: 'Office' },
  { time: '15:00', name: 'Ishita Roy', round: 'Round 1 · Video', mode: 'Online' }
]

/* --- Status Badge Mapping --- */

export const tone = {
  New: 'info',
  'Under review': 'warn',
  Pending: 'n',
  Active: 'ok',
  Paused: 'warn',
  Draft: 'n',
  Expired: 'bad',
  Closed: 'n'
}
