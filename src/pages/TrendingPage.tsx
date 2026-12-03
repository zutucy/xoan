/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useMemo, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { VideoCard } from '../components/cards/VideoCard';
import { EmptyState, ErrorBanner, SkeletonCard } from '../components/ui/Primitives';
import { useDiscoveryData } from '../hooks/useDiscoveryData';
import { calculateTrendingScore } from '../lib/domain/analytics';

type WindowTab = 'today' | 'week' | 'month';

export function TrendingPage() {
  const {
    videos,
    categories,
    savedIds,
    likedIds,
    pinnedIds,
    collections,
    loading,
    error,
    reload,
    handleToggleSave,
    handleWatchLater,
    handleToggleLike,
    handleTogglePin,
    handleDeletePost,
  } = useDiscoveryData();

  const [tab, setTab] = useState<WindowTab>('today');

  const ranked = useMemo(() => {
    const now = Date.now();
    const maxAgeMs =
      tab === 'today' ? 48 * 3600_000 : tab === 'week' ? 7 * 86_400_000 : 30 * 86_400_000;

    return videos
      .filter((v) => {
        const ts = Date.parse(v.publishedAt || v.createdAt);
        return Number.isNaN(ts) || now - ts <= maxAgeMs;
      })
      .map((v) => ({
        video: v,
        score: calculateTrendingScore(
          {
            qualifiedViewsCount: v.qualifiedViewsCount || 0,
            totalWatchSeconds: v.totalWatchSeconds || 0,
            likesCount: v.likesCount || 0,
            savesCount: v.savesCount || 0,
            publishedAtIso: v.publishedAt || v.createdAt,
          },
          now
        ),
      }))
      .sort((a, b) => b.score - a.score);
  }, [videos, tab]);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-[#F5F5F2] tracking-tight">Trending</h1>
            <p className="text-sm text-[#A0A7B1]">
              Ranked by verified qualified views, watch time, saves, and freshness.
            </p>
          </div>

          <div className="inline-flex p-1 rounded-xl bg-[#15191F] border border-[#2B323C] self-start">
            {(
              [
                ['today', 'Today'],
                ['week', 'This Week'],
                ['month', 'This Month'],
              ] as Array<[WindowTab, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium xoan-transition cursor-pointer ${
                  tab === key ? 'bg-[#F07845] text-[#0D0F12]' : 'text-[#A0A7B1] hover:text-[#F5F5F2]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {error && <ErrorBanner message={error} onRetry={() => void reload()} />}

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 8 }).map((_, idx) => (
              <SkeletonCard key={idx} />
            ))}
          </div>
        ) : ranked.length === 0 ? (
          <EmptyState
            icon={<TrendingUp className="w-6 h-6" />}
            title="No trending videos in this window"
            description="Switch to This Week or This Month, or share a video to start building momentum."
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {ranked.map(({ video }, index) => (
              <div key={video.id} className="space-y-2">
                <div className="flex items-center justify-between px-1 text-xs font-mono tabular-nums text-[#A0A7B1]">
                  <span>{String(index + 1).padStart(2, '0')}</span>
                  <span>{(video.qualifiedViewsCount || 0).toLocaleString()} qualified views</span>
                </div>
                <VideoCard
                  video={video}
                  categories={categories}
                  isSaved={savedIds.has(video.id)}
                  isLiked={likedIds.has(video.id)}
                  isPinned={pinnedIds.has(video.id)}
                  collections={collections}
                  onToggleSave={handleToggleSave}
                  onWatchLater={handleWatchLater}
                  onToggleLike={handleToggleLike}
                  onTogglePin={handleTogglePin}
                  onDeletePost={handleDeletePost}
                  onCollectionUpdated={() => void reload()}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
