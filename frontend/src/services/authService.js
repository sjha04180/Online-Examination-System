import apiClient from './api';
import { setStoredAuth, clearStoredAuth } from '@/lib/storage';

export async function registerAccount(payload) {
  const response = await apiClient.post('/auth/register', payload);
  if (response?.data?.token) {
    setStoredAuth(response.data.token, response.data.user);
  }
  return response;
}

export async function loginAccount(payload) {
  const response = await apiClient.post('/auth/login', payload);
  if (response?.data?.token) {
    setStoredAuth(response.data.token, response.data.user);
  }
  return response;
}

export async function fetchCurrentUser() {
  return apiClient.get('/auth/me');
}

export function logoutAccount() {
  clearStoredAuth();
}
