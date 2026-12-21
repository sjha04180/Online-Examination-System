import apiClient from './api';
import { getStoredToken, setStoredAuth, clearStoredAuth } from '@/lib/storage';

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

export async function updateOwnProfile(payload) {
  const response = await apiClient.patch('/auth/me', payload);
  if (response?.data?.user) {
    const token = getStoredToken();
    setStoredAuth(token, response.data.user);
  }
  return response;
}

export async function changeOwnPassword(payload) {
  const response = await apiClient.post('/auth/change-password', payload);
  if (response?.data?.token) {
    setStoredAuth(response.data.token, response.data.user);
  }
  return response;
}

export async function logoutAccount() {
  try {
    if (getStoredToken()) {
      await apiClient.post('/auth/logout');
    }
  } catch {
    // Stateless JWT fallback: always clear local session state
  } finally {
    clearStoredAuth();
  }
}
