import apiClient from './api';

export async function submitAppeal(payload) {
  return apiClient.post('/appeals', payload);
}

export async function fetchMyAppeals() {
  return apiClient.get('/appeals/me');
}

export async function fetchStaffAppeals(params = {}) {
  return apiClient.get('/appeals', { params });
}

export async function fetchAppealById(appealId) {
  return apiClient.get(`/appeals/${encodeURIComponent(appealId)}`);
}

export async function reviewAppeal(appealId, payload) {
  return apiClient.patch(`/appeals/${encodeURIComponent(appealId)}/review`, payload);
}
