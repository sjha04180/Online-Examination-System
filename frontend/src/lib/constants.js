export const APP_CONFIG = {
  name: 'Online Examination System',
  organization: 'Creare Mind',
  teamId: 'TEAM-41479',
  projectId: 'CM-PROJ-021',
  apiBaseUrl:
    process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api',
};

export const ROLES = {
  ADMIN: 'admin',
  EXAMINER: 'examiner',
  CANDIDATE: 'candidate',
};

export const ROLE_DASHBOARD_CONFIG = {
  admin: {
    label: 'Admin',
    basePath: '/admin',
    badgeTone: 'danger',
    description: 'Platform governance, user management, and system oversight',
    navItems: [
      { label: 'Overview', href: '/admin' },
      { label: 'Dashboard Hub', href: '/dashboard' },
      { label: 'Examiner Portal', href: '/examiner' },
      { label: 'Candidate Portal', href: '/candidate' },
    ],
  },
  examiner: {
    label: 'Examiner',
    basePath: '/examiner',
    badgeTone: 'info',
    description: 'Question banks, exam scheduling, grading, and appeal reviews',
    navItems: [
      { label: 'Overview', href: '/examiner' },
      { label: 'Question Bank & Exams', href: '/examiner/authoring' },
      { label: 'Dashboard Hub', href: '/dashboard' },
    ],
  },
  candidate: {
    label: 'Candidate',
    basePath: '/candidate',
    badgeTone: 'success',
    description: 'Upcoming exams, active attempts, scores, and appeals',
    navItems: [
      { label: 'Overview', href: '/candidate' },
      { label: 'Dashboard Hub', href: '/dashboard' },
    ],
  },
};
