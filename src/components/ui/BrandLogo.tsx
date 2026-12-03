/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React from 'react';

export const XOAN_MARK_SRC = '/assets/aistudio/Bright_Orange_Abstract_X_Logo_8faccf82.png';
export const XOAN_WORDMARK_SRC = '/assets/aistudio/Orange_X_and_xoan_Wordmark_cbc3234b.png';

export function BrandCircularMark({ size = 60 }: { size?: 56 | 60 | 64 }) {
  return (
    <div
      style={{ width: size, height: size }}
      className="rounded-full bg-[#F5F5F2] border border-[#2B323C] p-2.5 flex items-center justify-center shrink-0 shadow-sm overflow-hidden"
    >
      <img
        src={XOAN_MARK_SRC}
        alt="xoan"
        className="w-full h-full object-contain select-none"
        draggable={false}
      />
    </div>
  );
}

export function BrandMarkIcon({ height = 26, className = '' }: { height?: number; className?: string }) {
  return (
    <img
      src={XOAN_MARK_SRC}
      alt="xoan"
      style={{ height, width: 'auto' }}
      className={`object-contain select-none shrink-0 block ${className}`}
      decoding="async"
      draggable={false}
    />
  );
}

export function BrandWordmark({ height = 28 }: { height?: number }) {
  return (
    <img
      src={XOAN_WORDMARK_SRC}
      alt="xoan"
      style={{ height, width: 'auto' }}
      className="object-contain select-none shrink-0 block"
      decoding="async"
      draggable={false}
    />
  );
}
