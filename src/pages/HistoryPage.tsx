/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useMemo, useState } from 'react';
import { History, Trash2 } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { VideoCard } from '../components/cards/VideoCard';
import { Button, ConfirmDialog, EmptyState, ErrorBanner, SkeletonCard } from '../components/ui/Primitives';
import { useDiscoveryData } from '../hooks/useDiscoveryData';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { clearWatchHistory } from '../lib/firebase/dbService';
import { formatHumanDuration, formatShortDateTime } from '../lib/formatters';

export function HistoryPage() {
  const { firebaseUser } = useAuth();
  const { showToast } = useToast();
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
    handleDeleteHistory,
    handleDeletePost,
  } = useDiscoveryData();

  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  const entries = useMemo(() => {
    const map = new Map(videos.map((v) => [v.id, v]));
    return watchHistory
      .map((h) => ({ entry: h, video: map.get(h.videoId) }))
      .filter((x): x is { entry: typeof x.entry; video: NonNullable<typeof x.video> } => Boolean(x.video));
  }, [videos, watchHistory]);

  const handleClearAll = async () => {
    if (!firebaseUser) return;
    setClearing(true);
    try {
      await clearWatchHistory(firebaseUser.uid);
      await reload();
      setConfirmClear(false);
      showToast('Watch history cleared.', 'success');
    } catch {
      showToast('Failed to clear watch history.', 'error');
    } finally {
      setClearing(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-[#F5F5F2] tracking-tight">Watch History</h1>
            <p className="text-sm text-[#A0A7B1]">
              Private log of videos you have watched inside xoan.
            </p>
          </div>
          {entries.length > 0 && (
            <Button variant="danger" size="sm" onClick={() => setConfirmClear(true)}>
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Watch History</span>
            </Button>
          )}
        </div>

        {error && <ErrorBanner message={error} onRetry={() => void reload()} />}

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 4 }).map((_, idx) => (
              <SkeletonCard key={idx} />
            ))}
          </div>
        ) : entries.length === 0 ? (
          <EmptyState
            icon={<History className="w-6 h-6" />}
            title="Watch history is empty"
            description="Your private viewing timeline will appear here after you watch videos."
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {entries.map(({ video, entry }) => (
              <div key={video.id} className="space-y-1.5">
                <div className="flex items-center justify-between px-1 text-[11px] text-[#A0A7B1] tabular-nums">
                  <span>{formatShortDateTime(entry.lastWatchedAt)}</span>
                  <span>
                    {entry.progressPercent}% · {formatHumanDuration(entry.verifiedWatchSeconds)}
                  </span>
                </div>
                <VideoCard
                  video={video}
                  variant="history"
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
                  onDeleteHistory={handleDeleteHistory}
                  onDeletePost={handleDeletePost}
                  onCollectionUpdated={() => void reload()}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        onConfirm={() => void handleClearAll()}
        title="Clear Watch History"
        message="This removes all entries from your private Watch History and Continue Watching list. Shared videos themselves are not deleted."
        confirmLabel="Clear History"
        danger
        loading={clearing}
      />
    </AppShell>
  );
}
