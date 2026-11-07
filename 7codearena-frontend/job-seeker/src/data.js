export const NAV = [
  ['/', 'Dashboard', 'grid'], ['/profile', 'My Profile', 'user'], ['/jobs', 'Find Jobs', 'search'], ['/applications', 'My Applications', 'file'],
  ['/saved', 'Saved Jobs', 'bookmark'], ['/assessments', 'Assessments', 'code'], ['/interviews', 'Interviews', 'cal'],
  ['/documents', 'Resume & Documents', 'folder'], ['/learning', 'Courses & Learning', 'book'], ['/certificates', 'Certificates', 'award'],
  ['/messages', 'Messages & Notifications', 'mail'], ['/guidance', 'Career Guidance', 'compass'], ['/settings', 'Settings', 'gear'], ['/help', 'Help & Support', 'help'],
]
export const ICONS = {
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z', user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4', file: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6', bookmark: 'M7 4h10v17l-5-4-5 4z',
  code: 'M9 7l-5 5 5 5M15 7l5 5-5 5', cal: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5', folder: 'M3 6h6l2 2h10v11H3z',
  book: 'M5 4h10a3 3 0 013 3v13H8a3 3 0 01-3-3zM5 17a3 3 0 013-3h10', award: 'M12 14a5 5 0 100-10 5 5 0 000 10zM8.5 13.5L7 21l5-3 5 3-1.5-7.5',
  mail: 'M3 6h18v12H3zM3 7l9 7 9-7', compass: 'M12 21a9 9 0 100-18 9 9 0 000 18zM15.5 8.5l-2 5-5 2 2-5z',
  gear: 'M12 15a3 3 0 100-6 3 3 0 000 6zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1',
  help: 'M12 21a9 9 0 100-18 9 9 0 000 18zM9.5 9.5a2.5 2.5 0 114 2c-1 .6-1.5 1-1.5 2M12 17h.01', pin: 'M12 21s6-5.5 6-11a6 6 0 10-12 0c0 5.5 6 11 6 11zM12 12a2 2 0 100-4',
}
export const TONE = {
  Applied: 'info', 'Under Review': 'warn', Shortlisted: 'ok', 'Assessment Pending': 'warn', 'Assessment Completed': 'info', 'Interview Scheduled': 'info', Selected: 'ok', Rejected: 'bad', 'Offer Released': 'ok', Hired: 'ok', Withdrawn: 'n',
  Assigned: 'info', 'Not Started': 'n', 'In Progress': 'warn', Submitted: 'info', Evaluated: 'ok', Expired: 'bad',
  Scheduled: 'info', Confirmed: 'ok', Rescheduled: 'warn', Completed: 'ok', Cancelled: 'bad', 'No Show': 'bad',
  Open: 'ok', 'Closing Soon': 'warn', Closed: 'bad', Paused: 'n', Issued: 'ok', 'Verification Pending': 'warn', Verified: 'ok',
  Resolved: 'ok', Closed_: 'n', 'Waiting for User': 'warn',
}
export const PIPELINE = ['Applied', 'Under Review', 'Shortlisted', 'Assessment Pending', 'Interview Scheduled', 'Selected', 'Offer Released', 'Hired']
export const JOBS = [
  { id: 1, title: 'Frontend Engineer', company: 'Northwind Labs', loc: 'Kolkata', mode: 'Hybrid', type: 'Full-time', exp: '0–2 years', pay: '₹6–8 LPA', skills: ['React', 'JavaScript', 'CSS'], deadline: '30 Nov 2026', status: 'Open', match: 92, why: 'Matches your React and JavaScript skills', verified: true, elig: 'B.Tech/MCA · CGPA 7.0+ · 2026 batch' },
  { id: 2, title: 'Backend Intern', company: 'Brightpath Systems', loc: 'Remote', mode: 'Remote', type: 'Intern', exp: 'Fresher', pay: '₹25,000/month', skills: ['Node.js', 'SQL'], deadline: '10 Nov 2026', status: 'Closing Soon', match: 86, why: 'Your Node.js project fits this role', verified: true, elig: 'Any degree · CGPA 6.5+' },
  { id: 3, title: 'Data Analyst', company: 'Meridian Analytics', loc: 'Bengaluru', mode: 'On-site', type: 'Full-time', exp: '1–3 years', pay: '₹7–9 LPA', skills: ['Python', 'SQL', 'Tableau'], deadline: '15 Dec 2026', status: 'Open', match: 74, why: 'You listed SQL and Python', verified: false, elig: 'Any degree · CGPA 7.0+' },
  { id: 4, title: 'QA Automation Intern', company: 'Pixel Forge', loc: 'Pune', mode: 'Hybrid', type: 'Intern', exp: 'Fresher', pay: '₹18,000/month', skills: ['Selenium', 'Java'], deadline: '20 Oct 2026', status: 'Closed', match: 61, why: 'Java appears in your skills', verified: true, elig: 'B.Tech · CGPA 6.0+' },
  { id: 5, title: 'Full Stack Developer', company: 'Lumen Works', loc: 'Hyderabad', mode: 'On-site', type: 'Full-time', exp: '0–1 years', pay: '₹8–10 LPA', skills: ['React', 'Node.js', 'MongoDB'], deadline: '05 Dec 2026', status: 'Open', match: 88, why: 'Strong match on React and Node.js', verified: true, elig: 'B.Tech/MCA · CGPA 7.5+' },
]
export const APPS = [
  { id: 'APP-1001', jobId: 1, status: 'Shortlisted', applied: '12 Oct 2026', updated: '28 Oct 2026', next: 'Complete the coding assessment by 06 Nov' },
  { id: 'APP-1002', jobId: 3, status: 'Under Review', applied: '20 Oct 2026', updated: '25 Oct 2026', next: 'No action needed' },
  { id: 'APP-1003', jobId: 4, status: 'Rejected', applied: '02 Oct 2026', updated: '18 Oct 2026', next: 'Position closed' },
]
export const ASSESS = [
  { id: 1, title: 'Frontend Coding Round', employer: 'Northwind Labs', job: 'Frontend Engineer', mins: 10, deadline: '06 Nov 2026, 11:59 PM IST', attempts: '1 of 1', status: 'Assigned' },
  { id: 2, title: 'Aptitude Test', employer: 'Meridian Analytics', job: 'Data Analyst', mins: 30, deadline: '12 Nov 2026, 11:59 PM IST', attempts: '1 of 1', status: 'Not Started' },
  { id: 3, title: 'SQL MCQ', employer: 'Brightpath Systems', job: 'Backend Intern', mins: 20, deadline: '01 Oct 2026', attempts: '1 of 1', status: 'Evaluated' },
]
export const QUESTIONS = [
  { q: 'Which hook runs code after every render when its dependencies change?', o: ['useState', 'useEffect', 'useMemo', 'useRef'], a: 1 },
  { q: 'What does the CSS property "gap" control inside flex and grid layouts?', o: ['Border width', 'Space between items', 'Font spacing', 'Z-index'], a: 1 },
  { q: 'Which HTTP status code means "resource not found"?', o: ['200', '301', '404', '500'], a: 2 },
]
