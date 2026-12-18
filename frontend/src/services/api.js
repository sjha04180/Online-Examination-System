import axios from 'axios';
import { APP_CONFIG } from '@/lib/constants';
import { getStoredToken, clearStoredAuth } from '@/lib/storage';

const apiClient = axios.create({
  baseURL: APP_CONFIG.apiBaseUrl,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use(
  (config) => {
    const token = getStoredToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => response.data,
  (error) => {
    if (error.response?.status === 401 && typeof window !== 'undefined') {
      clearStoredAuth();
    }

    const message =
      error.response?.data?.message ||
      error.message ||
      'Unable to reach the backend service';

    return Promise.reject({
      status: error.response?.status || 0,
      message,
      raw: error,
    });
  }
);

export default apiClient;
