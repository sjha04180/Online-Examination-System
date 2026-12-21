import apiClient from './api';

export async function getApiHealth() {
  return apiClient.get('/health');
}

export async function getPublicStats() {
  return apiClient.get('/health/stats');
}
