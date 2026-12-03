/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

export type UploadLifecycleStatus =
  | 'selected'
  | 'uploading'
  | 'uploaded'
  | 'processing'
  | 'ready'
  | 'failed'
  | 'cancelled'
  | 'deleted';

export const MAX_VIDEO_UPLOAD_BYTES = 500 * 1024 * 1024; // 500 MiB default policy
export const MAX_IMAGE_UPLOAD_BYTES = 15 * 1024 * 1024;  // 15 MiB default policy

export const ALLOWED_VIDEO_MIME_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

export const ALLOWED_VIDEO_EXTENSIONS = new Set(['.mp4', '.webm', '.mov']);

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const ALLOWED_IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

export function getExtension(filename: string): string {
  const idx = filename.lastIndexOf('.');
  return idx >= 0 ? filename.slice(idx).toLowerCase() : '';
}

export function validateVideoFileMeta(file: {
  name: string;
  size: number;
  type: string;
}, maxBytes: number = MAX_VIDEO_UPLOAD_BYTES): { valid: boolean; error?: string } {
  if (file.size <= 0) {
    return { valid: false, error: 'Selected video file is empty (0 bytes).' };
  }
  if (file.size > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    return { valid: false, error: `Video exceeds maximum allowed size of ${maxMb} MiB.` };
  }
  const ext = getExtension(file.name);
  if (!ALLOWED_VIDEO_EXTENSIONS.has(ext)) {
    return { valid: false, error: 'Unsupported video extension. Allowed formats: MP4, WebM, MOV.' };
  }
  if (file.type && !ALLOWED_VIDEO_MIME_TYPES.has(file.type.toLowerCase())) {
    return { valid: false, error: 'Unsupported video MIME type. Allowed formats: MP4, WebM, MOV.' };
  }
  return { valid: true };
}

export function validateImageFileMeta(file: {
  name: string;
  size: number;
  type: string;
}, maxBytes: number = MAX_IMAGE_UPLOAD_BYTES): { valid: boolean; error?: string } {
  if (file.size <= 0) {
    return { valid: false, error: 'Selected image file is empty (0 bytes).' };
  }
  if (file.size > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    return { valid: false, error: `Image exceeds maximum allowed size of ${maxMb} MiB.` };
  }
  const ext = getExtension(file.name);
  if (!ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
    return { valid: false, error: 'Unsupported image extension. Allowed formats: JPEG, PNG, WebP.' };
  }
  if (file.type && !ALLOWED_IMAGE_MIME_TYPES.has(file.type.toLowerCase())) {
    return { valid: false, error: 'Unsupported image MIME type. Allowed formats: JPEG, PNG, WebP.' };
  }
  return { valid: true };
}

export function canPublishUploadedVideo(status: UploadLifecycleStatus): boolean {
  return status === 'ready';
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let value = bytes;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx++;
  }
  return `${value.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}
