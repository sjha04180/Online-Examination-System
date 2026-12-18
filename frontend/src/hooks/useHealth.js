'use client';

import { useState, useEffect, useCallback } from 'react';
import { getApiHealth } from '@/services/healthService';

export function useHealth() {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const checkHealth = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getApiHealth();
      setHealth(response?.data || null);
    } catch (err) {
      setError(err?.message || 'Failed to connect to backend API');
      setHealth(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkHealth();
  }, [checkHealth]);

  return { health, loading, error, refresh: checkHealth };
}
