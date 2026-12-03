/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React from 'react';
import { AlertTriangle, ExternalLink, RefreshCw } from 'lucide-react';
import { Button } from '../ui/Primitives';
import { MediaImage } from './MediaImage';
import { MediaPlaceholder } from './MediaPlaceholder';

interface VideoPosterProps {
  posterUrl?: string | null;
  title: string;
  providerLabel: string;
  maxHeightClass?: string;
}

export function VideoPoster({
  posterUrl,
  title,
  providerLabel,
  maxHeightClass = 'max-h-56',
}: VideoPosterProps) {
  return (
    <div className={`w-full flex items-center justify-center mb-4 ${maxHeightClass}`}>
      <MediaImage
        src={posterUrl}
        alt={title}
        fit="contain"
        loading="eager"
        containerClassName={`w-full ${maxHeightClass} rounded-lg flex items-center justify-center`}
        className={maxHeightClass}
        fallback={
          <MediaPlaceholder
            variant="external"
            label={providerLabel}
            className="w-48 h-28 rounded-xl border border-[#2B323C]"
          />
        }
      />
    </div>
  );
}

export function VideoPlaybackErrorOverlay({
  message,
  onRetry,
  onOpenExternal,
  providerLabel,
}: {
  message?: string;
  onRetry?: () => void;
  onOpenExternal?: () => void;
  providerLabel?: string;
}) {
  return (
    <div className="absolute inset-0 z-10 bg-[#0D0F12]/95 flex flex-col items-center justify-center p-6 text-center gap-3">
      <div className="w-11 h-11 rounded-xl bg-[#15191F] border border-[#2B323C] flex items-center justify-center">
        <AlertTriangle className="w-5 h-5 text-[#E8B65A]" />
      </div>
      <div className="max-w-sm space-y-1">
        <h3 className="text-sm font-semibold text-[#F5F5F2]">Video playback unavailable</h3>
        <p className="text-xs text-[#A0A7B1] leading-relaxed">
          {message || 'This media stream could not be loaded right now. Check your connection or retry.'}
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
        {onRetry && (
          <Button size="sm" variant="secondary" onClick={onRetry}>
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry Playback</span>
          </Button>
        )}
        {onOpenExternal && (
          <Button size="sm" variant="primary" onClick={onOpenExternal}>
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Open on {providerLabel || 'Source'}</span>
          </Button>
        )}
      </div>
    </div>
  );
}
