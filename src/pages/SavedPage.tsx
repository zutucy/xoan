/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useMemo, useState } from 'react';
import { Bookmark, Clock } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { VideoCard } from '../components/cards/VideoCard';
import { EmptyState, ErrorBanner, SkeletonCard, buttonClasses } from '../components/ui/Primitives';
import { useDiscoveryData } from '../hooks/useDiscoveryData';
import { Link } from '../lib/router';

export function SavedPage() {
  const {
    videos,
    categories,
    savedIds,
    watchLaterIds,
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

  const [tab, setTab] = useState<'all' | 'watch_later'>('all');

  const savedVideos = useMemo(() => {
    return videos.filter((v) =>
      tab === 'watch_later' ? watchLaterIds.has(v.id) : savedIds.has(v.id)
    );
  }, [videos, savedIds, watchLaterIds, tab]);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-[#F5F5F2] tracking-tight">Saved Videos</h1>
            <p className="text-sm text-[#A0A7B1]">
              Your private bookmarks and Watch Later queue.
            </p>
          </div>

          <div className="inline-flex p-1 rounded-xl bg-[#15191F] border border-[#2B323C] self-start">
            <button
              type="button"
              onClick={() => setTab('all')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium xoan-transition cursor-pointer ${
                tab === 'all' ? 'bg-[#F07845] text-[#0D0F12]' : 'text-[#A0A7B1] hover:text-[#F5F5F2]'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>All Saved ({savedIds.size})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('watch_later')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium xoan-transition cursor-pointer ${
                tab === 'watch_later'
                  ? 'bg-[#F07845] text-[#0D0F12]'
                  : 'text-[#A0A7B1] hover:text-[#F5F5F2]'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Watch Later ({watchLaterIds.size})</span>
            </button>
          </div>
        </div>

        {error && <ErrorBanner message={error} onRetry={() => void reload()} />}

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 4 }).map((_, idx) => (
              <SkeletonCard key={idx} />
            ))}
          </div>
        ) : savedVideos.length === 0 ? (
          <EmptyState
            icon={<Bookmark className="w-6 h-6" />}
            title={tab === 'watch_later' ? 'Watch Later queue is empty' : 'No saved videos yet'}
            description="Use the menu on any video card or the Save button on a video page to build your personal library."
            action={
              <Link
                to="/explore"
                className={buttonClasses({ variant: 'primary', size: 'md' })}
              >
                Explore Videos
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {savedVideos.map((video) => (
              <VideoCard
                key={video.id}
                video={video}
                variant="saved"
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
        )}
      </div>
    </AppShell>
  );
}
