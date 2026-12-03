/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React from 'react';
import { User } from 'lucide-react';

export function getUserInitials(name?: string | null): string {
  const clean = (name || '').trim();
  if (!clean) return '';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 1).toUpperCase();
  }
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

export function ImageFallback({
  name,
  textClassName = 'text-xs',
  iconClassName = 'w-4 h-4',
}: {
  name?: string | null;
  textClassName?: string;
  iconClassName?: string;
}) {
  const initials = getUserInitials(name);
  if (!initials) {
    return <User className={`${iconClassName} text-[#A0A7B1]`} aria-hidden="true" />;
  }
  return (
    <span className={`font-semibold text-[#F07845] select-none leading-none ${textClassName}`}>
      {initials}
    </span>
  );
}
