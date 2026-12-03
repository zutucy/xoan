/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import { auth } from '../firebase/client';
import type { ParsedVideoUrl } from '../domain/videoProviders';
import type { WatchSegment } from '../domain/analytics';
import { parseRetryAfterMs, sleepWithAbort, withRetry } from '../retry';

export interface ApiErrorPayload {
  code?: string;
  message?: string;
}

export class ApiClientError extends Error {
  status: number;
  code: string;
  retryAfterMs: number | null;

  constructor(status: number, code: string, message: string, retryAfterMs: number | null = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfterMs = retryAfterMs;
  }
}

function isRetryableApiError(err: unknown): boolean {
  if (!(err instanceof ApiClientError)) return false;
  if (err.code === 'NETWORK_ERROR' || err.code === 'TIMEOUT') return true;
  return err.status === 429 || err.status === 502 || err.status === 503 || err.status === 504;
}

async function requestJson<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'DELETE';
    body?: unknown;
    requireAuth?: boolean;
    timeoutMs?: number;
    signal?: AbortSignal;
    retrySafe?: boolean;
    maxRetries?: number;
  } = {}
): Promise<T> {
  const {
    method = 'GET',
    body,
    requireAuth = false,
    timeoutMs = 10_000,
    signal,
    retrySafe = method === 'GET',
    maxRetries = retrySafe ? 2 : 0,
  } = options;

  const executeAttempt = async (): Promise<T> => {
    const headers: Record<string, string> = {
      'X-Requested-With': 'xoan-web',
    };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (requireAuth) {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        throw new ApiClientError(401, 'NOT_AUTHENTICATED', 'Please sign in to continue.');
      }
      headers.Authorization = `Bearer ${token}`;
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);
    const onExternalAbort = () => controller.abort();
    if (signal) {
      if (signal.aborted) {
        controller.abort();
      } else {
        signal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }

    try {
      const response = await fetch(path, {
        method,
        headers,
        credentials: 'same-origin',
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      const retryAfterMs = parseRetryAfterMs(response.headers.get('Retry-After'));
      const data = (await response.json().catch(() => ({}))) as T & ApiErrorPayload;
      if (!response.ok) {
        if (response.status === 429 && retryAfterMs && retryAfterMs > 0) {
          await sleepWithAbort(Math.min(retryAfterMs, 5_000), signal);
        }
        throw new ApiClientError(
          response.status,
          data.code || 'REQUEST_FAILED',
          data.message || `Request failed with status ${response.status}`,
          retryAfterMs
        );
      }
      return data;
    } catch (err) {
      if (err instanceof ApiClientError) throw err;
      if (err instanceof Error && err.name === 'AbortError') {
        throw new ApiClientError(408, 'TIMEOUT', 'The request timed out. Please try again.');
      }
      throw new ApiClientError(503, 'NETWORK_ERROR', 'Unable to reach the xoan server.');
    } finally {
      window.clearTimeout(timeoutId);
      signal?.removeEventListener('abort', onExternalAbort);
    }
  };

  if (maxRetries <= 0) {
    return executeAttempt();
  }

  return withRetry(executeAttempt, {
    maxRetries,
    signal,
    shouldRetry: (err) => isRetryableApiError(err),
  });
}

export interface HealthStatusResponse {
  status: string;
  service: string;
  timestamp: string;
  firebaseConfigured: boolean;
  firestoreDatabaseId: string | null;
  capabilities: {
    firebaseAuth: boolean;
    firestore: boolean;
    gcsResumableUploads: boolean;
    transcoderApi: boolean;
    pubsubNotifications: boolean;
    cloudCdnSignedCookies: boolean;
  };
  security?: {
    sessionSecretReady: boolean;
    invitationPepperReady: boolean;
    persistentInviteSecret: boolean;
  };
  limits: {
    maxVideoBytes: number;
    maxImageBytes: number;
    maxVideoDurationSeconds: number;
    idleThresholdSeconds: number;
    qualifiedViewRatio: number;
  };
}

export interface ServerSessionResponse {
  authenticated: boolean;
  uid?: string;
  isAnonymous?: boolean;
  expiresAt?: string;
}

export interface VideoPreviewResponse extends ParsedVideoUrl {
  title: string | null;
  authorName: string | null;
  durationSeconds: number | null;
  metadataStatus: 'fetched' | 'unavailable';
}

export interface UploadIntentResponse {
  assetId: string;
  objectKey: string;
  gcsConfigured: boolean;
  transcoderConfigured: boolean;
  firebaseStorageBucket: string | null;
  expiresAt: string;
}

export const apiClient = {
  getHealth: (signal?: AbortSignal) => requestJson<HealthStatusResponse>('/v1/health', { signal }),

  syncServerSession: () =>
    requestJson<ServerSessionResponse>('/v1/session', {
      method: 'POST',
      requireAuth: true,
      retrySafe: true,
      maxRetries: 1,
    }),

  verifyServerSession: (signal?: AbortSignal) =>
    requestJson<ServerSessionResponse>('/v1/session', {
      method: 'GET',
      signal,
      maxRetries: 1,
    }),

  clearServerSession: () =>
    requestJson<{ ok: boolean; authenticated: boolean }>('/v1/session', {
      method: 'DELETE',
    }),

  digestInvitationCode: (code: string) =>
    requestJson<{ codeDigest: string }>('/v1/invitations/digest', {
      method: 'POST',
      body: { code },
    }),

  generateInvitationCode: () =>
    requestJson<{
      code: string;
      codeDigest: string;
      createdAt: string;
      expiresAt: string;
      ttlMinutes: number;
    }>('/v1/invitations/generate', {
      method: 'POST',
      requireAuth: true,
    }),

  previewExternalVideo: (url: string, signal?: AbortSignal) =>
    requestJson<VideoPreviewResponse>('/v1/videos/preview', {
      method: 'POST',
      body: { url },
      requireAuth: true,
      signal,
      retrySafe: true,
      maxRetries: 1,
    }),

  evaluatePlaybackSegments: (params: {
    segments: WatchSegment[];
    durationSeconds: number;
    reliableTelemetry: boolean;
  }) =>
    requestJson<{
      uniqueSeconds: number;
      coverageRatio: number;
      qualified: boolean;
      completed: boolean;
    }>('/v1/playback/evaluate', {
      method: 'POST',
      body: params,
      requireAuth: true,
    }),

  createUploadIntent: (params: {
    mediaType: 'video' | 'image';
    filename: string;
    mimeType: string;
    fileSizeBytes: number;
    magicBytesBase64?: string;
  }) =>
    requestJson<UploadIntentResponse>('/v1/media/upload-intent', {
      method: 'POST',
      body: params,
      requireAuth: true,
    }),
};
