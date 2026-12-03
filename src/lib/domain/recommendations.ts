/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import type { VideoPost, WatchHistoryRecord, SavedVideoRecord } from '../../types/xoan';

export interface RecommendationSignals {
  likedVideoIds: Set<string>;
  savedRecords: SavedVideoRecord[];
  watchHistory: WatchHistoryRecord[];
  dismissedVideoIds?: Set<string>;
  nowMs?: number;
}

export interface RecommendationWeights {
  categoryAffinity: number;
  recentInterest: number;
  freshness: number;
  popularity: number;
  completionQuality: number;
  savedSimilarity: number;
}

export const DEFAULT_RECOMMENDATION_WEIGHTS: RecommendationWeights = {
  categoryAffinity: 0.3,
  recentInterest: 0.2,
  freshness: 0.2,
  popularity: 0.15,
  completionQuality: 0.1,
  savedSimilarity: 0.05,
};

export interface ScoredRecommendation {
  video: VideoPost;
  score: number;
  reasons: string[];
}

/**
 * Pure personalized recommendation scorer matching XOAN discovery priorities:
 * 30% category affinity, 20% recent watch interest, 20% freshness,
 * 15% qualified popularity, 10% completion quality, 5% saved relevance.
 */
export function rankRecommendedVideos(
  videos: VideoPost[],
  signals: RecommendationSignals,
  options: {
    limit?: number;
    maxPerCategory?: number;
    weights?: RecommendationWeights;
  } = {}
): VideoPost[] {
  const limit = options.limit ?? 18;
  const maxPerCategory = options.maxPerCategory ?? 4;
  const w = options.weights ?? DEFAULT_RECOMMENDATION_WEIGHTS;
  const nowMs = signals.nowMs ?? Date.now();
  const dismissed = signals.dismissedVideoIds ?? new Set<string>();

  const eligible = videos.filter(
    (v) =>
      v.publicationStatus === 'published' &&
      v.visibility === 'members' &&
      v.processingStatus === 'ready' &&
      !dismissed.has(v.id)
  );

  if (eligible.length === 0) return [];

  const videoById = new Map(videos.map((v) => [v.id, v]));
  const historyByVideoId = new Map(signals.watchHistory.map((h) => [h.videoId, h]));

  // Build category affinity and tag interest profiles from history, saves, and likes
  const categoryScore = new Map<string, number>();
  const recentCategoryScore = new Map<string, number>();
  const tagAffinity = new Map<string, number>();
  const savedCategoryScore = new Map<string, number>();

  let maxCatScore = 1;
  let maxRecentScore = 1;
  let maxSavedCatScore = 1;

  for (const hist of signals.watchHistory) {
    const v = videoById.get(hist.videoId);
    if (!v) continue;
    const progressFactor = Math.max(0.2, (hist.progressPercent || 0) / 100);
    const prev = categoryScore.get(v.categoryId) || 0;
    const next = prev + progressFactor * 2;
    categoryScore.set(v.categoryId, next);
    if (next > maxCatScore) maxCatScore = next;

    const watchedAtMs = Date.parse(hist.lastWatchedAt);
    const ageDays = Number.isFinite(watchedAtMs) ? Math.max(0, (nowMs - watchedAtMs) / 86_400_000) : 30;
    const recencyWeight = Math.exp(-ageDays / 7);
    const prevRecent = recentCategoryScore.get(v.categoryId) || 0;
    const nextRecent = prevRecent + recencyWeight * progressFactor * 2;
    recentCategoryScore.set(v.categoryId, nextRecent);
    if (nextRecent > maxRecentScore) maxRecentScore = nextRecent;

    for (const tag of v.tags || []) {
      const clean = tag.toLowerCase();
      tagAffinity.set(clean, (tagAffinity.get(clean) || 0) + recencyWeight);
    }
  }

  for (const vid of signals.likedVideoIds) {
    const v = videoById.get(vid);
    if (!v) continue;
    const next = (categoryScore.get(v.categoryId) || 0) + 2.5;
    categoryScore.set(v.categoryId, next);
    if (next > maxCatScore) maxCatScore = next;
    for (const tag of v.tags || []) {
      const clean = tag.toLowerCase();
      tagAffinity.set(clean, (tagAffinity.get(clean) || 0) + 1.4);
    }
  }

  for (const saved of signals.savedRecords) {
    const v = videoById.get(saved.videoId);
    if (!v) continue;
    const nextCat = (categoryScore.get(v.categoryId) || 0) + 1.5;
    categoryScore.set(v.categoryId, nextCat);
    if (nextCat > maxCatScore) maxCatScore = nextCat;

    const nextSaved = (savedCategoryScore.get(v.categoryId) || 0) + 1;
    savedCategoryScore.set(v.categoryId, nextSaved);
    if (nextSaved > maxSavedCatScore) maxSavedCatScore = nextSaved;

    for (const tag of v.tags || []) {
      const clean = tag.toLowerCase();
      tagAffinity.set(clean, (tagAffinity.get(clean) || 0) + 1.0);
    }
  }

  const maxTagAffinity = Math.max(1, ...Array.from(tagAffinity.values()));
  const maxPopularity = Math.max(
    1,
    ...eligible.map(
      (v) => (v.qualifiedViewsCount || 0) * 2 + (v.likesCount || 0) * 3 + (v.savesCount || 0) * 2
    )
  );

  const scored: ScoredRecommendation[] = eligible.map((video) => {
    const catAff = (categoryScore.get(video.categoryId) || 0) / maxCatScore;
    const recentCat = (recentCategoryScore.get(video.categoryId) || 0) / maxRecentScore;

    let tagScore = 0;
    if (video.tags && video.tags.length > 0) {
      const total = video.tags.reduce((acc, t) => acc + (tagAffinity.get(t.toLowerCase()) || 0), 0);
      tagScore = Math.min(1, total / (video.tags.length * maxTagAffinity));
    }
    const recentInterest = recentCat * 0.7 + tagScore * 0.3;

    const createdMs = Date.parse(video.publishedAt || video.createdAt);
    const ageHours = Number.isFinite(createdMs) ? Math.max(0, (nowMs - createdMs) / 3_600_000) : 720;
    const freshness = Math.exp(-ageHours / (14 * 24));

    const qViews = video.qualifiedViewsCount || 0;
    const lCount = video.likesCount || 0;
    const sCount = video.savesCount || 0;
    const watchSecs = video.totalWatchSeconds || 0;

    const popRaw = qViews * 2 + lCount * 3 + sCount * 2;
    const popularity = Math.min(1, Math.log1p(popRaw) / Math.log1p(maxPopularity));

    const avgViewRatio =
      video.durationSeconds && video.durationSeconds > 0 && qViews > 0
        ? Math.min(1, watchSecs / (qViews * video.durationSeconds))
        : qViews > 0
        ? 0.55
        : 0.4;

    const savedSim = (savedCategoryScore.get(video.categoryId) || 0) / maxSavedCatScore;

    let rawScore =
      w.categoryAffinity * catAff +
      w.recentInterest * recentInterest +
      w.freshness * freshness +
      w.popularity * popularity +
      w.completionQuality * avgViewRatio +
      w.savedSimilarity * savedSim;

    // Downrank already completed videos so fresh or unfinished discoveries surface first
    const hist = historyByVideoId.get(video.id);
    if (hist?.completed) {
      rawScore *= 0.25;
    } else if (hist && hist.progressPercent > 0 && hist.progressPercent < 90) {
      rawScore *= 0.72;
    }

    return { video, score: rawScore, reasons: [] };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.video.createdAt.localeCompare(a.video.createdAt);
  });

  // Diversity pass: prevent a single category from monopolizing top recommendations
  const result: VideoPost[] = [];
  const overflow: VideoPost[] = [];
  const categoryCounts = new Map<string, number>();

  for (const item of scored) {
    const count = categoryCounts.get(item.video.categoryId) || 0;
    if (count < maxPerCategory) {
      result.push(item.video);
      categoryCounts.set(item.video.categoryId, count + 1);
      if (result.length >= limit) break;
    } else {
      overflow.push(item.video);
    }
  }

  for (const item of overflow) {
    if (result.length >= limit) break;
    result.push(item);
  }

  return result;
}
