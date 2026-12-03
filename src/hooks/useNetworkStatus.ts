/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { apiClient } from '../lib/api/client';

export function useNetworkStatus() {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [justRestored, setJustRestored] = useState(false);
  const [checking, setChecking] = useState(false);
  const wasOfflineRef = useRef(false);

  const checkConnection = useCallback(async () => {
    setChecking(true);
    const controller = new AbortController();
    try {
      await apiClient.getHealth(controller.signal);
      setIsOnline(true);
      if (wasOfflineRef.current) {
        wasOfflineRef.current = false;
        setJustRestored(true);
      }
      return true;
    } catch {
      const browserOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
      if (!browserOnline) {
        wasOfflineRef.current = true;
        setIsOnline(false);
      }
      return false;
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    const onOffline = () => {
      wasOfflineRef.current = true;
      setIsOnline(false);
      setJustRestored(false);
    };
    const onOnline = () => {
      setIsOnline(true);
      if (wasOfflineRef.current) {
        wasOfflineRef.current = false;
        setJustRestored(true);
      }
    };

    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  useEffect(() => {
    if (!justRestored) return;
    const id = window.setTimeout(() => setJustRestored(false), 4_000);
    return () => window.clearTimeout(id);
  }, [justRestored]);

  return {
    isOnline,
    isOffline: !isOnline,
    justRestored,
    checking,
    checkConnection,
  };
}
