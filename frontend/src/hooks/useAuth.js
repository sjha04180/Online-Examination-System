'use client';

import { useState, useEffect, useCallback } from 'react';
import { getStoredUser, getStoredToken, setStoredAuth, clearStoredAuth } from '@/lib/storage';
import { fetchCurrentUser, logoutAccount } from '@/services/authService';

export function useAuth() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const syncUser = useCallback(async () => {
    const token = getStoredToken();
    const cachedUser = getStoredUser();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }

    if (cachedUser) {
      setUser(cachedUser);
    }

    try {
      const response = await fetchCurrentUser();
      if (response?.data?.user) {
        setUser(response.data.user);
        setStoredAuth(token, response.data.user);
      }
    } catch {
      clearStoredAuth();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    syncUser();
  }, [syncUser]);

  const logout = useCallback(async () => {
    await logoutAccount();
    setUser(null);
  }, []);

  return {
    user,
    loading,
    isAuthenticated: Boolean(user),
    refreshAuth: syncUser,
    logout,
  };
}
