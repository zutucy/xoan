/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

export interface WatchSegment {
  start: number;
  end: number;
}

export const QUALIFIED_VIEW_THRESHOLD = 0.07;
export const COMPLETION_THRESHOLD = 0.90;
export const DEFAULT_IDLE_THRESHOLD_SECONDS = 60;

/**
 * Merges overlapping or contiguous playback intervals so re-watching or seeking
 * over the same timestamps never inflates unique timeline coverage.
 */
export function mergeWatchedSegments(
  segments: WatchSegment[],
  durationSeconds?: number
): WatchSegment[] {
  const cleaned = segments
    .filter((s) => Number.isFinite(s.start) && Number.isFinite(s.end) && s.end > s.start && s.start >= 0)
    .map((s) => ({
      start: Math.max(0, s.start),
      end: durationSeconds && durationSeconds > 0 ? Math.min(durationSeconds, s.end) : s.end,
    }))
    .filter((s) => s.end > s.start)
    .sort((a, b) => a.start - b.start);

  if (cleaned.length === 0) return [];

  const merged: WatchSegment[] = [{ ...cleaned[0] }];
  for (let i = 1; i < cleaned.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = cleaned[i];
    if (curr.start <= prev.end + 0.5) {
      prev.end = Math.max(prev.end, curr.end);
    } else {
      merged.push({ ...curr });
    }
  }
  return merged;
}

export function calculateUniqueWatchedSeconds(
  segments: WatchSegment[],
  durationSeconds?: number
): number {
  const merged = mergeWatchedSegments(segments, durationSeconds);
  return merged.reduce((sum, seg) => sum + (seg.end - seg.start), 0);
}

/**
 * Validates whether a playback session qualifies as a genuine view (>= 7% unique timeline).
 * Seeking forward does NOT create segments; only continuous verified playback segments count.
 */
export function evaluateQualifiedView(params: {
  segments: WatchSegment[];
  durationSeconds: number;
  reliableTelemetry: boolean;
  threshold?: number;
}): {
  uniqueSeconds: number;
  coverageRatio: number;
  qualified: boolean;
  completed: boolean;
} {
  const threshold = params.threshold ?? QUALIFIED_VIEW_THRESHOLD;
  if (!params.reliableTelemetry || !Number.isFinite(params.durationSeconds) || params.durationSeconds <= 0) {
    return { uniqueSeconds: 0, coverageRatio: 0, qualified: false, completed: false };
  }
  const uniqueSeconds = calculateUniqueWatchedSeconds(params.segments, params.durationSeconds);
  const coverageRatio = Math.min(1, uniqueSeconds / params.durationSeconds);
  return {
    uniqueSeconds,
    coverageRatio,
    qualified: coverageRatio >= threshold,
    completed: coverageRatio >= COMPLETION_THRESHOLD,
  };
}

export function buildQualifiedViewId(videoId: string, uid: string, dateUtcIso: string = new Date().toISOString()): string {
  const dayBucket = dateUtcIso.slice(0, 10); // YYYY-MM-DD UTC (24-hour dedup window)
  return `${videoId}_${uid}_${dayBucket}`;
}

export interface TrendingSignals {
  qualifiedViewsCount: number;
  totalWatchSeconds: number;
  likesCount: number;
  savesCount: number;
  publishedAtIso: string;
  durationSeconds?: number;
}

export function calculateTrendingScore(signals: TrendingSignals, nowMs: number = Date.now()): number {
  const publishedMs = Date.parse(signals.publishedAtIso);
  const ageHours = Number.isNaN(publishedMs) ? 168 : Math.max(1, (nowMs - publishedMs) / (1000 * 60 * 60));

  const viewScore = signals.qualifiedViewsCount * 10;
  const watchMinutesScore = (signals.totalWatchSeconds / 60) * 2.5;
  const engagementScore = signals.likesCount * 4 + signals.savesCount * 6;
  const rawPoints = viewScore + watchMinutesScore + engagementScore;

  // Time decay gravity (freshness factor without drowning solid evergreen items)
  const decay = Math.pow(ageHours + 6, 1.15);
  return Number(((rawPoints + 1) / decay * 100).toFixed(4));
}

export function evaluateMonthlyPersonalRecord(params: {
  monthKey: string;
  monthActiveSeconds: number;
  existingRecords: Array<{ monthKey: string; activeSeconds: number }>;
}): {
  isNewRecord: boolean;
  previousRecordSeconds: number;
  previousRecordMonth: string | null;
} {
  if (params.monthActiveSeconds <= 0) {
    return { isNewRecord: false, previousRecordSeconds: 0, previousRecordMonth: null };
  }
  const prior = params.existingRecords.filter((r) => r.monthKey !== params.monthKey);
  if (prior.length === 0) {
    return { isNewRecord: true, previousRecordSeconds: 0, previousRecordMonth: null };
  }
  const best = prior.reduce((max, curr) => (curr.activeSeconds > max.activeSeconds ? curr : max), prior[0]);
  if (params.monthActiveSeconds > best.activeSeconds) {
    return {
      isNewRecord: true,
      previousRecordSeconds: best.activeSeconds,
      previousRecordMonth: best.monthKey,
    };
  }
  return {
    isNewRecord: false,
    previousRecordSeconds: best.activeSeconds,
    previousRecordMonth: best.monthKey,
  };
}

export type AnalyticsRangeKey = 'today' | 'yesterday' | '7d' | '30d' | '12m' | 'all';

/**
 * Formats a YYYY-MM-DD key in UTC (matching stored dailyStats dateKey values)
 * shifted by offsetDays relative to nowMs.
 */
export function getDateKeyForOffsetDays(offsetDays: number, nowMs: number = Date.now()): string {
  const shifted = new Date(nowMs + offsetDays * 86_400_000);
  return shifted.toISOString().slice(0, 10);
}

/**
 * Computes timezone-aware date filtering bounds for Today, Yesterday, 7d, 30d, 12m, and All Time.
 */
export function getAnalyticsWindowKeys(
  range: AnalyticsRangeKey,
  nowMs: number = Date.now()
): {
  mode: 'exact_day' | 'min_day' | 'all';
  targetKey?: string;
  minDateKey?: string;
} {
  if (range === 'today') {
    return { mode: 'exact_day', targetKey: getDateKeyForOffsetDays(0, nowMs) };
  }
  if (range === 'yesterday') {
    return { mode: 'exact_day', targetKey: getDateKeyForOffsetDays(-1, nowMs) };
  }
  if (range === '7d') {
    return { mode: 'min_day', minDateKey: getDateKeyForOffsetDays(-6, nowMs) };
  }
  if (range === '30d') {
    return { mode: 'min_day', minDateKey: getDateKeyForOffsetDays(-29, nowMs) };
  }
  if (range === '12m') {
    return { mode: 'min_day', minDateKey: getDateKeyForOffsetDays(-364, nowMs) };
  }
  return { mode: 'all' };
}

export interface MostWatchedVideoStat {
  videoId: string;
  title: string;
  categoryName: string;
  provider: string;
  verifiedWatchSeconds: number;
  progressPercent: number;
  completed: boolean;
  lastWatchedAt: string;
  thumbnailUrl?: string;
}

export function computeMostWatchedVideos(
  watchHistory: Array<{
    videoId: string;
    verifiedWatchSeconds: number;
    progressPercent: number;
    completed: boolean;
    lastWatchedAt: string;
  }>,
  videos: Array<{
    id: string;
    title: string;
    categoryId: string;
    provider: string;
    thumbnailUrl?: string;
  }>,
  categoryNamesById: Record<string, string>,
  options: { limit?: number; minWatchedAtIso?: string; maxWatchedAtIso?: string } = {}
): MostWatchedVideoStat[] {
  const videoMap = new Map(videos.map((v) => [v.id, v]));
  const items: MostWatchedVideoStat[] = [];

  for (const h of watchHistory) {
    if (h.verifiedWatchSeconds <= 0) continue;
    if (options.minWatchedAtIso && h.lastWatchedAt < options.minWatchedAtIso) continue;
    if (options.maxWatchedAtIso && h.lastWatchedAt > options.maxWatchedAtIso) continue;
    const v = videoMap.get(h.videoId);
    if (!v) continue;
    items.push({
      videoId: v.id,
      title: v.title,
      categoryName: categoryNamesById[v.categoryId] || 'Other',
      provider: v.provider,
      verifiedWatchSeconds: h.verifiedWatchSeconds,
      progressPercent: h.progressPercent,
      completed: h.completed,
      lastWatchedAt: h.lastWatchedAt,
      thumbnailUrl: v.thumbnailUrl,
    });
  }

  return items
    .sort((a, b) => b.verifiedWatchSeconds - a.verifiedWatchSeconds || b.lastWatchedAt.localeCompare(a.lastWatchedAt))
    .slice(0, options.limit ?? 8);
}

