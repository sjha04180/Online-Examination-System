export const APP_CONFIG = {
  name: 'Online Examination System',
  shortName: 'Creare Mind OES',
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
    description: 'Platform governance, user management, exam oversight, and audit trails',
    navItems: [
      { label: 'Overview', href: '/admin' },
      { label: 'User Directory', href: '/admin/users' },
      { label: 'Exam Oversight', href: '/admin/exams' },
      { label: 'Audit Logs', href: '/admin/audit-logs' },
      { label: 'Review Queue', href: '/examiner/reviews' },
      { label: 'Results Oversight', href: '/examiner/results' },
      { label: 'Appeals Queue', href: '/examiner/appeals' },
      { label: 'Profile & Security', href: '/profile' },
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
      { label: 'Review Queue', href: '/examiner/reviews' },
      { label: 'Results', href: '/examiner/results' },
      { label: 'Appeals', href: '/examiner/appeals' },
      { label: 'Profile & Security', href: '/profile' },
    ],
  },
  candidate: {
    label: 'Candidate',
    basePath: '/candidate',
    badgeTone: 'success',
    description: 'Assigned examinations, active attempts, published results, and appeals',
    navItems: [
      { label: 'Exam Portal', href: '/candidate' },
      { label: 'My Results', href: '/candidate/results' },
      { label: 'My Appeals', href: '/candidate/appeals' },
      { label: 'Profile & Security', href: '/profile' },
    ],
  },
};
