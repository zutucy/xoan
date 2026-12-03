/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useEffect } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button } from '../../components/ui/Primitives';

/**
 * Single centralized Service Worker lifecycle coordinator.
 * Uses prompt-based refresh so active video playback or file uploads are never interrupted.
 */
export function PWAStatusCoordinator() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      // Periodically check for updated builds (every 30 minutes) without interrupting sessions
      window.setInterval(() => {
        if (typeof navigator !== 'undefined' && navigator.onLine) {
          void registration.update().catch(() => undefined);
        }
      }, 30 * 60 * 1000);
    },
    onRegisterError() {
      // Non-fatal in preview frames or restricted browsers
    },
  });

  useEffect(() => {
    const onOnline = () => {
      if ('serviceWorker' in navigator) {
        void navigator.serviceWorker.getRegistration().then((reg) => reg?.update().catch(() => undefined));
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, []);

  if (!needRefresh) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 md:bottom-5 right-4 z-50 max-w-sm rounded-xl bg-[#1D232B] border border-[#F07845]/50 shadow-2xl p-3.5 flex items-center gap-3"
    >
      <div className="w-8 h-8 rounded-lg bg-[#F07845]/15 text-[#F07845] flex items-center justify-center shrink-0">
        <RefreshCw className="w-4 h-4" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-semibold text-[#F5F5F2]">Update available</p>
        <p className="text-[11px] text-[#A0A7B1]">A newer build of xoan is ready.</p>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <Button size="sm" onClick={() => void updateServiceWorker(true)}>
          Refresh
        </Button>
        <button
          type="button"
          aria-label="Dismiss update notification"
          onClick={() => setNeedRefresh(false)}
          className="p-1.5 rounded-lg text-[#A0A7B1] hover:text-[#F5F5F2] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
