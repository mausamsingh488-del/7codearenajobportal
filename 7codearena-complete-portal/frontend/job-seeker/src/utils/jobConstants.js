// Aligned with 7CodeArena-Frontend-main/src/components/learningGround/job/create/jobConstants.js
// and 7CodeArena-Frontend-main/src/pages/learningGround/SuperAdminManager.jsx

export const EMPLOYMENT_TYPES = [
  'Full-Time',
  'Part-Time',
  'Internship',
  'Contract',
  'Freelance'
]

export const WORK_MODES = ['Remote', 'Hybrid', 'Onsite']

export const EXPERIENCE_LEVELS = [
  'Fresher',
  '0-1 Years',
  '1-3 Years',
  '3-5 Years',
  '5+ Years'
]

export const JOB_CATEGORIES = [
  'Software Development',
  'Frontend Engineer',
  'Backend Engineer',
  'Full Stack Engineer',
  'Mobile Development',
  'Data Science',
  'Machine Learning',
  'Artificial Intelligence',
  'DevOps',
  'Cloud',
  'Cyber Security',
  'QA / Testing',
  'Product Management',
  'UI/UX Designer',
  'Technical Support',
  'Other'
]

export const SKILLS = [
  'C++', 'Java', 'Python', 'JavaScript', 'TypeScript',
  'React', 'Node.js', 'Express.js', 'MongoDB', 'SQL',
  'PostgreSQL', 'MySQL', 'AWS', 'Azure', 'Docker',
  'Kubernetes', 'Git', 'DSA', 'System Design', 'REST API',
  'Spring Boot', 'Next.js', 'Angular', 'Flutter',
  'Machine Learning', 'Deep Learning'
]

export const PERKS = [
  'Flexible Working Hours',
  'Remote Work Option',
  'Health Insurance',
  'Certificate of Completion',
  'Letter of Recommendation',
  'Pre-Placement Offer (PPO)',
  'Performance Bonus',
  'Learning & Development Budget',
  'Mentorship Program',
  'Paid Leave'
]

export const TAGS = [
  'Fresher Friendly',
  'Off Campus',
  'On Campus',
  'High Paying',
  'Product Based',
  'Service Based',
  'Remote',
  'Internship',
  'Mass Hiring'
]

export const COURSES = [
  'BCA', 'B.Tech', 'BE', 'MCA', 'M.Tech', 'MBA', 'B.Sc', 'M.Sc', 'Any'
]

export const BRANCHES = [
  'Computer Science',
  'Information Technology',
  'Computer Applications',
  'Electronics',
  'Electrical',
  'Mechanical',
  'Civil',
  'Data Science',
  'AI / ML',
  'All Branches'
]

export const BATCH_YEARS = [2023, 2024, 2025, 2026, 2027, 2028]

export const CURRENCIES = ['INR', 'USD', 'EUR']

export const PERMISSION_GROUPS = {
  Job: ['job:create', 'job:read', 'job:update', 'job:delete'],
  Recruiter: [
    'application:read',
    'application:update',
    'application:delete',
    'company:read',
    'company:update',
    'interview:manage',
    'assessment:manage',
    'campus:manage',
    'eligibility_code:manage'
  ],
  'Admin Management': [
    'admin:create',
    'admin:read',
    'admin:update',
    'admin:delete',
    'admin:permission:update'
  ],
  Course: ['course:create', 'course:read', 'course:update', 'course:delete'],
  'DSA Problem': ['problem:create', 'problem:read', 'problem:update', 'problem:delete'],
  MCQ: ['mcq:create', 'mcq:read', 'mcq:update', 'mcq:delete'],
  Room: ['room:create', 'room:read', 'room:update', 'room:delete'],
  Shop: ['shop:create', 'shop:read', 'shop:update', 'shop:delete'],
  Action: ['action:create', 'action:read', 'action:update', 'action:delete'],
  Achievement: ['achievement:create', 'achievement:read', 'achievement:update', 'achievement:delete'],
  Bundle: ['bundle:create', 'bundle:read', 'bundle:update', 'bundle:delete']
}
