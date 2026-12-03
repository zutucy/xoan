/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  deleteHistoryEntry,
  deleteVideoPost,
  listCategories,
  listCollections,
  listPinnedVideos,
  listPublishedVideos,
  listSavedVideos,
  listUserLikedVideoIds,
  listWatchHistory,
  removeFromContinueWatching,
  subscribeCategories,
  subscribePublishedVideos,
  subscribeUserCollections,
  subscribeUserLikedVideoIds,
  subscribeUserPinnedVideos,
  subscribeUserSavedVideos,
  subscribeUserWatchHistory,
  togglePinnedVideo,
  toggleSavedVideo,
  toggleVideoLike,
  updateVideoPost,
} from '../lib/firebase/dbService';
import type {
  CategoryRecord,
  CollectionRecord,
  SavedVideoRecord,
  VideoPost,
  WatchHistoryRecord,
} from '../types/xoan';

export function useDiscoveryData() {
  const { firebaseUser, profile } = useAuth();
  const { showToast } = useToast();
  const pendingActionKeysRef = useRef<Set<string>>(new Set());

  const [videos, setVideos] = useState<VideoPost[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [savedRecords, setSavedRecords] = useState<SavedVideoRecord[]>([]);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [watchLaterIds, setWatchLaterIds] = useState<Set<string>>(new Set());
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(new Set());
  const [watchHistory, setWatchHistory] = useState<WatchHistoryRecord[]>([]);
  const [collections, setCollections] = useState<CollectionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!firebaseUser || !profile || profile.status !== 'active') {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [vids, cats, saved, liked, pinned, history, cols] = await Promise.all([
        listPublishedVideos(150),
        listCategories(false),
        listSavedVideos(firebaseUser.uid),
        listUserLikedVideoIds(firebaseUser.uid),
        listPinnedVideos(firebaseUser.uid),
        listWatchHistory(firebaseUser.uid),
        listCollections(firebaseUser.uid),
      ]);
      setVideos(vids);
      setCategories(cats);
      setSavedRecords(saved);
      setSavedIds(new Set(saved.map((s) => s.videoId)));
      setWatchLaterIds(new Set(saved.filter((s) => s.watchLater).map((s) => s.videoId)));
      setLikedIds(liked);
      setPinnedIds(new Set(pinned.map((p) => p.videoId)));
      setWatchHistory(history);
      setCollections(cols);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not load video discovery data.';
      setError(msg.startsWith('{') ? 'Permission denied while loading library data.' : msg);
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, profile]);

  // Real-time Firestore subscriptions for instant updates of views, likes, saves, history & collections
  useEffect(() => {
    if (!firebaseUser || !profile || profile.status !== 'active') {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    const handleSnapErr = (err: Error) => {
      if (cancelled) return;
      const msg = err?.message || 'Could not load live updates.';
      setError(msg.startsWith('{') ? 'Permission denied while loading library data.' : msg);
      setLoading(false);
    };

    const unsubs = [
      subscribePublishedVideos((vids) => {
        if (cancelled) return;
        setVideos(vids);
        setLoading(false);
      }, handleSnapErr),
      subscribeCategories((cats) => {
        if (!cancelled) setCategories(cats);
      }, handleSnapErr),
      subscribeUserSavedVideos(
        firebaseUser.uid,
        (saved) => {
          if (cancelled) return;
          setSavedRecords(saved);
          setSavedIds(new Set(saved.map((s) => s.videoId)));
          setWatchLaterIds(new Set(saved.filter((s) => s.watchLater).map((s) => s.videoId)));
        },
        handleSnapErr
      ),
      subscribeUserLikedVideoIds(
        firebaseUser.uid,
        (liked) => {
          if (!cancelled) setLikedIds(liked);
        },
        handleSnapErr
      ),
      subscribeUserPinnedVideos(
        firebaseUser.uid,
        (pinned) => {
          if (!cancelled) setPinnedIds(pinned);
        },
        handleSnapErr
      ),
      subscribeUserWatchHistory(
        firebaseUser.uid,
        (history) => {
          if (!cancelled) setWatchHistory(history);
        },
        handleSnapErr
      ),
      subscribeUserCollections(
        firebaseUser.uid,
        (cols) => {
          if (!cancelled) setCollections(cols);
        },
        handleSnapErr
      ),
    ];

    const onOnline = () => {
      if (!cancelled) {
        void loadAll();
      }
    };
    window.addEventListener('online', onOnline);

    return () => {
      cancelled = true;
      window.removeEventListener('online', onOnline);
      unsubs.forEach((unsub) => {
        try {
          unsub();
        } catch {
          // Ignore teardown noise
        }
      });
    };
  }, [firebaseUser?.uid, profile?.status, loadAll]);

  const ensureOnline = useCallback(() => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      showToast("You're offline. Reconnect to save changes.", 'error');
      return false;
    }
    return true;
  }, [showToast]);

  const handleToggleSave = useCallback(
    async (videoId: string) => {
      if (!firebaseUser || !ensureOnline()) return;
      const lockKey = `save:${videoId}`;
      if (pendingActionKeysRef.current.has(lockKey)) return;
      pendingActionKeysRef.current.add(lockKey);
      const currentlySaved = savedIds.has(videoId);
      try {
        const next = await toggleSavedVideo(firebaseUser.uid, videoId, { currentlySaved });
        if (next !== currentlySaved) {
          setSavedIds((prev) => {
            const copy = new Set(prev);
            if (next) copy.add(videoId);
            else copy.delete(videoId);
            return copy;
          });
          setVideos((prev) =>
            prev.map((v) =>
              v.id === videoId
                ? { ...v, savesCount: Math.max(0, (v.savesCount || 0) + (next ? 1 : -1)) }
                : v
            )
          );
          showToast(next ? 'Saved to your library.' : 'Removed from Saved.', 'success');
        }
      } catch {
        showToast('Could not update saved state.', 'error');
      } finally {
        pendingActionKeysRef.current.delete(lockKey);
      }
    },
    [firebaseUser, savedIds, showToast, ensureOnline]
  );

  const handleWatchLater = useCallback(
    async (videoId: string) => {
      if (!firebaseUser || !ensureOnline()) return;
      const lockKey = `watchlater:${videoId}`;
      if (pendingActionKeysRef.current.has(lockKey)) return;
      pendingActionKeysRef.current.add(lockKey);
      const currentlySaved = savedIds.has(videoId);
      try {
        await toggleSavedVideo(firebaseUser.uid, videoId, {
          currentlySaved,
          watchLater: true,
        });
        setSavedIds((prev) => new Set(prev).add(videoId));
        setWatchLaterIds((prev) => new Set(prev).add(videoId));
        showToast('Added to Watch Later.', 'success');
      } catch {
        showToast('Could not add to Watch Later.', 'error');
      } finally {
        pendingActionKeysRef.current.delete(lockKey);
      }
    },
    [firebaseUser, savedIds, showToast, ensureOnline]
  );

  const handleToggleLike = useCallback(
    async (videoId: string) => {
      if (!firebaseUser || !ensureOnline()) return;
      const lockKey = `like:${videoId}`;
      if (pendingActionKeysRef.current.has(lockKey)) return;
      pendingActionKeysRef.current.add(lockKey);
      const currentlyLiked = likedIds.has(videoId);
      try {
        const next = await toggleVideoLike(videoId, firebaseUser.uid, currentlyLiked);
        if (next !== currentlyLiked) {
          setLikedIds((prev) => {
            const copy = new Set(prev);
            if (next) copy.add(videoId);
            else copy.delete(videoId);
            return copy;
          });
          setVideos((prev) =>
            prev.map((v) =>
              v.id === videoId
                ? { ...v, likesCount: Math.max(0, (v.likesCount || 0) + (next ? 1 : -1)) }
                : v
            )
          );
        }
      } catch {
        showToast('Could not update like.', 'error');
      } finally {
        pendingActionKeysRef.current.delete(lockKey);
      }
    },
    [firebaseUser, likedIds, showToast, ensureOnline]
  );

  const handleTogglePin = useCallback(
    async (videoId: string) => {
      if (!firebaseUser || !ensureOnline()) return;
      const lockKey = `pin:${videoId}`;
      if (pendingActionKeysRef.current.has(lockKey)) return;
      pendingActionKeysRef.current.add(lockKey);
      const currentlyPinned = pinnedIds.has(videoId);
      try {
        const next = await togglePinnedVideo(firebaseUser.uid, videoId, currentlyPinned);
        setPinnedIds((prev) => {
          const copy = new Set(prev);
          if (next) copy.add(videoId);
          else copy.delete(videoId);
          return copy;
        });
        showToast(next ? 'Pinned to your profile.' : 'Unpinned from profile.', 'success');
      } catch {
        showToast('Could not update pin state.', 'error');
      } finally {
        pendingActionKeysRef.current.delete(lockKey);
      }
    },
    [firebaseUser, pinnedIds, showToast, ensureOnline]
  );

  const handleRemoveContinue = useCallback(
    async (videoId: string) => {
      if (!firebaseUser || !ensureOnline()) return;
      try {
        await removeFromContinueWatching(firebaseUser.uid, videoId);
        setWatchHistory((prev) =>
          prev.map((h) => (h.videoId === videoId ? { ...h, removedFromContinue: true } : h))
        );
        showToast('Removed from Continue Watching.', 'info');
      } catch {
        showToast('Could not update Continue Watching.', 'error');
      }
    },
    [firebaseUser, showToast, ensureOnline]
  );

  const handleDeleteHistory = useCallback(
    async (videoId: string) => {
      if (!firebaseUser || !ensureOnline()) return;
      try {
        await deleteHistoryEntry(firebaseUser.uid, videoId);
        setWatchHistory((prev) => prev.filter((h) => h.videoId !== videoId));
        showToast('Removed from Watch History.', 'info');
      } catch {
        showToast('Could not delete history entry.', 'error');
      }
    },
    [firebaseUser, showToast, ensureOnline]
  );

  const handleDeletePost = useCallback(
    async (video: VideoPost) => {
      if (!ensureOnline()) return;
      try {
        await deleteVideoPost(video.id);
        setVideos((prev) => prev.filter((v) => v.id !== video.id));
        showToast('Video removed.', 'success');
      } catch {
        showToast('Failed to delete video.', 'error');
      }
    },
    [showToast, ensureOnline]
  );

  const handleEditPost = useCallback(
    async (
      videoId: string,
      updates: Partial<Pick<VideoPost, 'title' | 'description' | 'categoryId' | 'tags' | 'thumbnailUrl'>>
    ) => {
      if (!ensureOnline()) return;
      try {
        await updateVideoPost(videoId, updates);
        setVideos((prev) =>
          prev.map((v) => (v.id === videoId ? { ...v, ...updates, updatedAt: new Date().toISOString() } : v))
        );
        showToast('Post updated.', 'success');
      } catch {
        showToast('Could not update video post.', 'error');
      }
    },
    [showToast, ensureOnline]
  );

  return {
    videos,
    categories,
    savedRecords,
    savedIds,
    watchLaterIds,
    likedIds,
    pinnedIds,
    watchHistory,
    collections,
    loading,
    error,
    reload: loadAll,
    handleToggleSave,
    handleWatchLater,
    handleToggleLike,
    handleTogglePin,
    handleRemoveContinue,
    handleDeleteHistory,
    handleDeletePost,
    handleEditPost,
  };
}
