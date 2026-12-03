/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useState } from 'react';
import { ImagePlus, Play } from 'lucide-react';
import { formatDuration, formatProviderName } from '../../lib/formatters';
import type { VideoProviderId } from '../../lib/domain/videoProviders';
import { MediaImage } from './MediaImage';
import { MediaPlaceholder } from './MediaPlaceholder';

interface VideoThumbnailProps {
  src?: string | null;
  title: string;
  provider: VideoProviderId;
  durationSeconds?: number;
  embeddable?: boolean;
  progressPercent?: number;
  showHoverPlay?: boolean;
  showBadge?: boolean;
  onReplaceThumbnail?: () => void;
  className?: string;
}

export function VideoThumbnail({
  src,
  title,
  provider,
  durationSeconds,
  embeddable = true,
  progressPercent = 0,
  showHoverPlay = true,
  showBadge = true,
  onReplaceThumbnail,
  className = '',
}: VideoThumbnailProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const badgeText =
    durationSeconds && durationSeconds > 0
      ? formatDuration(durationSeconds)
      : embeddable === false
      ? 'External'
      : formatProviderName(provider);

  return (
    <div
      className={`relative aspect-video w-full bg-[#0D0F12] overflow-hidden flex items-center justify-center ${className}`}
    >
      <MediaImage
        src={src}
        alt={title || 'Video thumbnail'}
        fit="contain"
        loading="lazy"
        containerClassName="w-full h-full flex items-center justify-center"
        onErrorStateChange={setImgFailed}
        fallback={
          <MediaPlaceholder
            variant={embeddable === false ? 'external' : 'video'}
            label={formatProviderName(provider)}
            sublabel={imgFailed ? 'Thumbnail unavailable' : undefined}
            className="w-full h-full"
          />
        }
      />

      {showBadge && (
        <div className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded bg-[#0D0F12]/90 border border-[#2B323C]/90 text-[11px] font-mono tabular-nums text-[#F5F5F2] pointer-events-none">
          {badgeText}
        </div>
      )}

      {onReplaceThumbnail && (!src || imgFailed) && (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onReplaceThumbnail();
          }}
          className="absolute top-2.5 right-2.5 z-10 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1D232B]/95 hover:bg-[#252D37] border border-[#2B323C] text-[11px] font-medium text-[#F5F5F2] cursor-pointer xoan-transition"
        >
          <ImagePlus className="w-3.5 h-3.5 text-[#F07845]" />
          <span>Update Thumbnail</span>
        </button>
      )}

      {showHoverPlay && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 xoan-transition bg-black/25">
          <div className="w-11 h-11 rounded-full bg-[#F07845] text-[#0D0F12] flex items-center justify-center shadow-lg">
            <Play className="w-5 h-5 fill-current ml-0.5" />
          </div>
        </div>
      )}

      {progressPercent > 0 && (
        <div className="absolute bottom-0 inset-x-0 h-1 bg-[#2B323C]">
          <div
            className="h-full bg-[#F07845]"
            style={{ width: `${Math.min(100, Math.max(4, progressPercent))}%` }}
          />
        </div>
      )}
    </div>
  );
}
