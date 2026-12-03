/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useMemo, useState } from 'react';
import { Film, Plus, Compass } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { VideoCard } from '../components/cards/VideoCard';
import { Button, EmptyState, ErrorBanner, SkeletonCard, buttonClasses } from '../components/ui/Primitives';
import { useDiscoveryData } from '../hooks/useDiscoveryData';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { calculateTrendingScore } from '../lib/domain/analytics';
import { rankRecommendedVideos } from '../lib/domain/recommendations';
import { dismissRecommendedVideo } from '../lib/firebase/dbService';
import { Link } from '../lib/router';

export function HomePage() {
  const { firebaseUser, profile, refreshSession } = useAuth();
  const { showToast } = useToast();
  const {
    videos,
    categories,
    savedRecords,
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

  const [moreLimit, setMoreLimit] = useState(6);
  const [localDismissedIds, setLocalDismissedIds] = useState<string[]>([]);

  const historyMap = useMemo(() => {
    return new Map(watchHistory.map((h) => [h.videoId, h]));
  }, [watchHistory]);

  const dismissedSet = useMemo(() => {
    return new Set([
      ...(profile?.preferences?.dismissedRecommendationIds || []),
      ...localDismissedIds,
    ]);
  }, [profile?.preferences?.dismissedRecommendationIds, localDismissedIds]);

  const handleDismissRecommendation = async (videoId: string) => {
    if (!firebaseUser) return;
    setLocalDismissedIds((prev) => Array.from(new Set([...prev, videoId])));
    try {
      await dismissRecommendedVideo(firebaseUser.uid, videoId, profile?.preferences);
      await refreshSession();
      showToast('Hidden from Recommended For You.', 'info');
    } catch {
      showToast('Could not save recommendation preference.', 'error');
    }
  };

  const sections = useMemo(() => {
    const seen = new Set<string>();
    const takeUnique = (list: typeof videos, max: number) => {
      const picked: typeof videos = [];
      for (const item of list) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          picked.push(item);
        }
        if (picked.length >= max) break;
      }
      return picked;
    };

    // 1. Continue Watching (incomplete & not dismissed)
    const continueVids = watchHistory
      .filter((h) => !h.completed && !h.removedFromContinue && h.progressPercent > 0)
      .map((h) => videos.find((v) => v.id === h.videoId))
      .filter((v): v is NonNullable<typeof v> => Boolean(v));
    const continueSlice = takeUnique(continueVids, 3);

    // 2. Personalized Recommended For You (weighted multi-signal ranking + diversity + dismissals)
    const rankedRecommended = rankRecommendedVideos(
      videos,
      {
        likedVideoIds: likedIds,
        savedRecords,
        watchHistory,
        dismissedVideoIds: dismissedSet,
      },
      { limit: 12, maxPerCategory: 3 }
    );
    const recommendedSlice = takeUnique(rankedRecommended, 6);

    // 3. Recently Added
    const recentSorted = [...videos].sort((a, b) =>
      (b.publishedAt || b.createdAt).localeCompare(a.publishedAt || a.createdAt)
    );
    const recentSlice = takeUnique(recentSorted, 6);

    // 4. Popular Today
    const popularSorted = [...videos].sort(
      (a, b) =>
        calculateTrendingScore({
          qualifiedViewsCount: b.qualifiedViewsCount || 0,
          totalWatchSeconds: b.totalWatchSeconds || 0,
          likesCount: b.likesCount || 0,
          savesCount: b.savesCount || 0,
          publishedAtIso: b.publishedAt || b.createdAt,
        }) -
        calculateTrendingScore({
          qualifiedViewsCount: a.qualifiedViewsCount || 0,
          totalWatchSeconds: a.totalWatchSeconds || 0,
          likesCount: a.likesCount || 0,
          savesCount: a.savesCount || 0,
          publishedAtIso: a.publishedAt || a.createdAt,
        })
    );
    const popularSlice = takeUnique(popularSorted, 6);

    // 5. Deeper Catalog Discovery
    const olderCandidates = videos.filter((v) => !seen.has(v.id));
    const moreSlice = olderCandidates.slice(0, moreLimit);

    return {
      continueSlice,
      recommendedSlice,
      recentSlice,
      popularSlice,
      moreSlice,
      hasMoreOlder: olderCandidates.length > moreLimit,
    };
  }, [videos, watchHistory, likedIds, savedRecords, dismissedSet, moreLimit]);

  return (
    <AppShell>
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-[#F5F5F2] tracking-tight">Home</h1>
            <p className="text-sm text-[#A0A7B1]">
              Fresh discoveries and shared clips from your circle.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/explore"
              className={buttonClasses({ variant: 'secondary', size: 'md' })}
            >
              <Compass className="w-4 h-4 text-[#A0A7B1]" />
              <span>Explore Catalog</span>
            </Link>
            <Link
              to="/share"
              className={buttonClasses({ variant: 'primary', size: 'md' })}
            >
              <Plus className="w-4 h-4" />
              <span>Share Video</span>
            </Link>
          </div>
        </div>

        {error && <ErrorBanner message={error} onRetry={() => void reload()} />}

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <SkeletonCard key={idx} />
            ))}
          </div>
        ) : videos.length === 0 ? (
          <EmptyState
            icon={<Film className="w-6 h-6" />}
            title="No videos shared yet"
            description="Share the first external video link or upload an authorized video file to start building your group's private catalog."
            action={
              <Link
                to="/share"
                className={buttonClasses({ variant: 'primary', size: 'md' })}
              >
                <Plus className="w-4 h-4" />
                <span>Share First Video</span>
              </Link>
            }
          />
        ) : (
          <div className="space-y-10">
            {sections.continueSlice.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-[#F5F5F2]">Continue Watching</h2>
                  <Link to="/continue-watching" className="text-xs text-[#F07845] hover:underline">
                    View all
                  </Link>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {sections.continueSlice.map((video) => (
                    <VideoCard
                      key={video.id}
                      video={video}
                      variant="continueWatching"
                      watchEntry={historyMap.get(video.id)}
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
              </section>
            )}

            {sections.recommendedSlice.length > 0 && (
              <section className="space-y-4">
                <h2 className="text-lg font-semibold text-[#F5F5F2]">Recommended For You</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {sections.recommendedSlice.map((video) => (
                    <VideoCard
                      key={video.id}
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
                      onDismissRecommendation={handleDismissRecommendation}
                      onDeletePost={handleDeletePost}
                      onCollectionUpdated={() => void reload()}
                    />
                  ))}
                </div>
              </section>
            )}

            {sections.recentSlice.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-[#F5F5F2]">Recently Added</h2>
                  <Link to="/explore?sort=newest" className="text-xs text-[#F07845] hover:underline">
                    Browse all
                  </Link>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {sections.recentSlice.map((video) => (
                    <VideoCard
                      key={video.id}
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
                  ))}
                </div>
              </section>
            )}

            {sections.popularSlice.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-[#F5F5F2]">Popular Today</h2>
                  <Link to="/trending" className="text-xs text-[#F07845] hover:underline">
                    See trending
                  </Link>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {sections.popularSlice.map((video) => (
                    <VideoCard
                      key={video.id}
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
                  ))}
                </div>
              </section>
            )}

            {sections.moreSlice.length > 0 && (
              <section className="space-y-4">
                <h2 className="text-lg font-semibold text-[#F5F5F2]">More To Explore</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {sections.moreSlice.map((video) => (
                    <VideoCard
                      key={video.id}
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
                  ))}
                </div>
                {sections.hasMoreOlder && (
                  <div className="pt-2 flex justify-center">
                    <Button variant="secondary" onClick={() => setMoreLimit((n) => n + 6)}>
                      Load More Videos
                    </Button>
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
