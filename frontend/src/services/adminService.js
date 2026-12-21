import apiClient from './api';

export async function fetchAdminStats() {
  return apiClient.get('/admin/stats');
}

export async function fetchAdminExams(params = {}) {
  return apiClient.get('/admin/exams', { params });
}

export async function updateAdminExamStatus(examId, status) {
  return apiClient.patch(`/admin/exams/${examId}/status`, { status });
}

export async function fetchAdminAuditLogs(params = {}) {
  return apiClient.get('/admin/audit-logs', { params });
}

export async function fetchUsers(params = {}) {
  return apiClient.get('/users', { params });
}

export async function createUserAccount(payload) {
  return apiClient.post('/users', payload);
}

export async function updateUserAccount(userId, payload) {
  return apiClient.patch(`/users/${userId}`, payload);
}

export async function toggleUserStatus(userId, isActive) {
  return apiClient.patch(`/users/${userId}/status`, { isActive });
}
