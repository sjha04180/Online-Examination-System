import apiClient from './api';

export async function getApiHealth() {
  return apiClient.get('/health');
}
