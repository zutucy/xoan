/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useMemo } from 'react';
import { Clock } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { VideoCard } from '../components/cards/VideoCard';
import { EmptyState, ErrorBanner, SkeletonCard, buttonClasses } from '../components/ui/Primitives';
import { useDiscoveryData } from '../hooks/useDiscoveryData';
import { Link } from '../lib/router';

export function ContinueWatchingPage() {
  const {
    videos,
    categories,
    savedIds,
    likedIds,
    pinnedIds,
    watchHistory,
    collections,
    loading,
    error,
    reload,
    handleToggleSave,
    handleWatchLater,
    handleToggleLike,
    handleTogglePin,
    handleRemoveContinue,
    handleDeletePost,
  } = useDiscoveryData();

  const items = useMemo(() => {
    const map = new Map(videos.map((v) => [v.id, v]));
    return watchHistory
      .filter((h) => !h.completed && !h.removedFromContinue && h.progressPercent > 0)
      .map((h) => ({ entry: h, video: map.get(h.videoId) }))
      .filter((x): x is { entry: typeof x.entry; video: NonNullable<typeof x.video> } => Boolean(x.video));
  }, [videos, watchHistory]);

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-[#F5F5F2] tracking-tight">Continue Watching</h1>
          <p className="text-sm text-[#A0A7B1]">
            Pick up right where you left off across supported videos.
          </p>
        </div>

        {error && <ErrorBanner message={error} onRetry={() => void reload()} />}

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 4 }).map((_, idx) => (
              <SkeletonCard key={idx} />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Clock className="w-6 h-6" />}
            title="Nothing in progress"
            description="Videos you start watching will appear here with your saved playback position."
            action={
              <Link
                to="/home"
                className={buttonClasses({ variant: 'primary', size: 'md' })}
              >
                Back to Home
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {items.map(({ video, entry }) => (
              <VideoCard
                key={video.id}
                video={video}
                variant="continueWatching"
                watchEntry={entry}
                categories={categories}
                isSaved={savedIds.has(video.id)}
                isLiked={likedIds.has(video.id)}
                isPinned={pinnedIds.has(video.id)}
                collections={collections}
                onToggleSave={handleToggleSave}
                onWatchLater={handleWatchLater}
                onToggleLike={handleToggleLike}
                onTogglePin={handleTogglePin}
                onRemoveContinue={handleRemoveContinue}
                onDeletePost={handleDeletePost}
                onCollectionUpdated={() => void reload()}
              />
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
