/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React from 'react';
import { ExternalLink, Film, ImageOff } from 'lucide-react';
import { XOAN_MARK_SRC } from '../ui/BrandLogo';

interface MediaPlaceholderProps {
  label?: string;
  sublabel?: string;
  variant?: 'video' | 'external' | 'image';
  compact?: boolean;
  className?: string;
}

export function MediaPlaceholder({
  label,
  sublabel,
  variant = 'video',
  compact = false,
  className = '',
}: MediaPlaceholderProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-2 px-4 text-center bg-[#0D0F12] select-none ${className}`}
    >
      <div
        className={`${
          compact ? 'w-8 h-8 rounded-lg p-1.5' : 'w-11 h-11 rounded-xl p-2'
        } bg-[#15191F] border border-[#2B323C] flex items-center justify-center shrink-0`}
      >
        {variant === 'external' ? (
          <ExternalLink className={`${compact ? 'w-4 h-4' : 'w-5 h-5'} text-[#A0A7B1]`} />
        ) : variant === 'image' ? (
          <ImageOff className={`${compact ? 'w-4 h-4' : 'w-5 h-5'} text-[#A0A7B1]`} />
        ) : (
          <img
            src={XOAN_MARK_SRC}
            alt="xoan"
            draggable={false}
            className="w-full h-full object-contain opacity-90"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
        )}
      </div>
      {label && (
        <span className={`${compact ? 'text-[11px]' : 'text-xs'} text-[#A0A7B1] font-medium line-clamp-1`}>
          {label}
        </span>
      )}
      {sublabel && !compact && (
        <span className="text-[11px] text-[#A0A7B1]/75 line-clamp-1">{sublabel}</span>
      )}
      {!label && !compact && (
        <span className="inline-flex items-center gap-1 text-[11px] text-[#A0A7B1]">
          <Film className="w-3 h-3" />
          <span>Preview unavailable</span>
        </span>
      )}
    </div>
  );
}
