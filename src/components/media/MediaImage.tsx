/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useEffect, useState } from 'react';
import { MediaSkeleton } from './MediaSkeleton';

export function isValidMediaSrc(src?: string | null): src is string {
  if (!src || typeof src !== 'string') return false;
  const trimmed = src.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) return true;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  if (trimmed.startsWith('blob:')) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) return true;
  return false;
}

interface MediaImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  containerClassName?: string;
  fit?: 'contain' | 'cover';
  loading?: 'lazy' | 'eager';
  showSkeleton?: boolean;
  fallback?: React.ReactNode;
  onErrorStateChange?: (failed: boolean) => void;
  onNaturalDimensions?: (width: number, height: number) => void;
}

export function MediaImage({
  src,
  alt,
  className = '',
  containerClassName = 'w-full h-full',
  fit = 'contain',
  loading = 'lazy',
  showSkeleton = true,
  fallback = null,
  onErrorStateChange,
  onNaturalDimensions,
}: MediaImageProps) {
  const valid = isValidMediaSrc(src);
  const imgRef = React.useRef<HTMLImageElement | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  // Reset image load/error state cleanly whenever src changes
  useEffect(() => {
    setFailed(false);
    onErrorStateChange?.(false);
    const el = imgRef.current;
    if (valid && el && el.complete) {
      if (el.naturalWidth > 0) {
        setLoaded(true);
        onNaturalDimensions?.(el.naturalWidth, el.naturalHeight);
      } else {
        setLoaded(false);
        setFailed(true);
        onErrorStateChange?.(true);
      }
    } else {
      setLoaded(false);
    }
  }, [src, valid]);

  if (!valid || failed) {
    return <>{fallback}</>;
  }

  return (
    <div className={`relative overflow-hidden ${containerClassName}`}>
      {showSkeleton && !loaded && (
        <MediaSkeleton className="absolute inset-0 w-full h-full" />
      )}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        loading={loading}
        decoding="async"
        referrerPolicy="no-referrer"
        draggable={false}
        onLoad={(e) => {
          setLoaded(true);
          if (e.currentTarget.naturalWidth && e.currentTarget.naturalHeight) {
            onNaturalDimensions?.(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight);
          }
        }}
        onError={() => {
          setFailed(true);
          onErrorStateChange?.(true);
        }}
        className={`w-full h-full ${
          fit === 'cover' ? 'object-cover object-center' : 'object-contain object-center'
        } transition-opacity duration-150 ${loaded ? 'opacity-100' : 'opacity-0'} ${className}`}
      />
    </div>
  );
}
