/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React from 'react';
import { RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';

export function OfflineBanner() {
  const { isOffline, justRestored, checking, checkConnection } = useNetworkStatus();

  if (!isOffline && !justRestored) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`sticky top-0 z-50 w-full border-b px-4 py-2 text-xs flex items-center justify-between gap-3 ${
        isOffline
          ? 'bg-[#1D232B] border-[#E8B65A]/45 text-[#F5F5F2]'
          : 'bg-[#15191F] border-[#55B88A]/45 text-[#55B88A]'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        {isOffline ? (
          <WifiOff className="w-3.5 h-3.5 text-[#E8B65A] shrink-0" />
        ) : (
          <Wifi className="w-3.5 h-3.5 text-[#55B88A] shrink-0" />
        )}
        <span className="truncate">
          {isOffline
            ? "You're offline — limited mode. Local drafts remain safe, while publishing and streaming require connection."
            : 'Connection restored — back online.'}
        </span>
      </div>

      {isOffline && (
        <button
          type="button"
          onClick={() => void checkConnection()}
          disabled={checking}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#15191F] hover:bg-[#252D37] border border-[#2B323C] text-[11px] font-medium text-[#F5F5F2] cursor-pointer shrink-0 disabled:opacity-60"
        >
          <RefreshCw className={`w-3 h-3 ${checking ? 'animate-spin' : ''}`} />
          <span>{checking ? 'Checking...' : 'Retry'}</span>
        </button>
      )}
    </div>
  );
}
