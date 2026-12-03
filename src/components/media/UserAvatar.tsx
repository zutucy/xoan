/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React from 'react';
import { MediaImage } from './MediaImage';
import { ImageFallback } from './ImageFallback';

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_STYLES: Record<AvatarSize, { box: string; text: string; icon: string }> = {
  xs: { box: 'w-6 h-6', text: 'text-[10px]', icon: 'w-3 h-3' },
  sm: { box: 'w-7 h-7', text: 'text-xs', icon: 'w-3.5 h-3.5' },
  md: { box: 'w-10 h-10', text: 'text-sm', icon: 'w-4 h-4' },
  lg: { box: 'w-16 h-16 sm:w-[72px] sm:h-[72px]', text: 'text-xl', icon: 'w-6 h-6' },
  xl: { box: 'w-20 h-20', text: 'text-2xl', icon: 'w-7 h-7' },
};

interface UserAvatarProps {
  src?: string | null;
  name?: string | null;
  size?: AvatarSize;
  className?: string;
}

export function UserAvatar({ src, name, size = 'sm', className = '' }: UserAvatarProps) {
  const styles = SIZE_STYLES[size];
  const fallback = <ImageFallback name={name} textClassName={styles.text} iconClassName={styles.icon} />;

  return (
    <div
      className={`${styles.box} rounded-full bg-[#1D232B] border border-[#2B323C] flex items-center justify-center overflow-hidden shrink-0 ${className}`}
    >
      <MediaImage
        src={src}
        alt={name ? `${name} avatar` : 'User avatar'}
        fit="cover"
        loading="eager"
        showSkeleton={false}
        containerClassName="w-full h-full flex items-center justify-center"
        fallback={fallback}
      />
    </div>
  );
}
