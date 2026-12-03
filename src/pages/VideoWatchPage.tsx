/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Calendar,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  Film,
  Flag,
  Folder,
  FolderPlus,
  Globe,
  Heart,
  MoreHorizontal,
  Pin,
  Share2,
} from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { UnifiedPlayer } from '../features/player/UnifiedPlayer';
import { AddToCollectionModal, ReportVideoModal, VideoCard } from '../components/cards/VideoCard';
import { ShareModal } from '../components/modals/ShareModal';
import { Button, EmptyState, ErrorBanner } from '../components/ui/Primitives';
import { useDiscoveryData } from '../hooks/useDiscoveryData';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { Link, navigate } from '../lib/router';
import { formatCompactCount, formatDuration, formatProviderName, formatRelativeDate } from '../lib/formatters';
import { getVideoById } from '../lib/firebase/dbService';
import type { VideoPost } from '../types/xoan';

export function VideoWatchPage({ videoId }: { videoId: string }) {
  const { firebaseUser, profile, adminRecord } = useAuth();
  const { showToast } = useToast();
  const {
    videos,
    categories,
    savedIds,
    watchLaterIds,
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
  } = useDiscoveryData();

  const [theaterMode, setTheaterMode] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [collectionOpen, setCollectionOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [directVideo, setDirectVideo] = useState<VideoPost | null>(null);
  const [directLoading, setDirectLoading] = useState(false);
  const [directError, setDirectError] = useState<string | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  const listVideo = useMemo(() => videos.find((v) => v.id === videoId) || null, [videos, videoId]);
  const isAdmin = Boolean(adminRecord && adminRecord.status === 'active');

  useEffect(() => {
    setDirectVideo(null);
    setDirectError(null);
    if (loading || listVideo) return;

    let cancelled = false;
    setDirectLoading(true);
    void getVideoById(videoId)
      .then((found) => {
        if (cancelled) return;
        if (found && (found.visibility !== 'removed' || isAdmin)) {
          setDirectVideo(found);
        } else {
          setDirectVideo(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDirectError('Could not load video details. Check your connection and try again.');
        }
      })
      .finally(() => {
        if (!cancelled) setDirectLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [videoId, loading, listVideo, isAdmin]);

  const video = listVideo || directVideo;
  const watchEntry = useMemo(
    () => watchHistory.find((h) => h.videoId === videoId),
    [watchHistory, videoId]
  );

  const related = useMemo(() => {
    if (!video) return [];
    return videos
      .filter((v) => v.id !== video.id)
      .sort((a, b) => (a.categoryId === video.categoryId ? -1 : 1) - (b.categoryId === video.categoryId ? -1 : 1))
      .slice(0, 6);
  }, [videos, video]);

  useEffect(() => {
    if (!moreMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [moreMenuOpen]);

  const handleCopyLink = async () => {
    if (!video) return;
    const canonicalUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/videos/${video.id}`
        : `/videos/${video.id}`;
    try {
      await navigator.clipboard.writeText(canonicalUrl);
      setCopiedLink(true);
      showToast('Video link copied.', 'success');
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      showToast('Could not copy link automatically.', 'error');
    }
  };

  const categoryName = categories.find((c) => c.id === video?.categoryId)?.name || 'General';
  const isOwner = Boolean(firebaseUser && video?.submittedByUserId === firebaseUser.uid);
  const isLiked = Boolean(video && likedIds.has(video.id));
  const isSaved = Boolean(video && savedIds.has(video.id));
  const isWatchLater = Boolean(video && watchLaterIds.has(video.id));
  const isPinned = Boolean(video && pinnedIds.has(video.id));

  const hasSecondaryDetails = Boolean(
    video && (video.description || (video.tags && video.tags.length > 0) || isOwner || isAdmin)
  );

  const pageError = error || directError;

  return (
    <AppShell>
      {pageError && <ErrorBanner message={pageError} onRetry={() => void reload()} />}

      {loading || directLoading ? (
        <div className="space-y-4 animate-pulse">
          <div className="aspect-video rounded-2xl bg-[#15191F]" />
          <div className="h-6 bg-[#15191F] rounded w-1/2" />
        </div>
      ) : !video ? (
        <EmptyState
          icon={<Film className="w-6 h-6" />}
          title="Video not found"
          description="This video may have been removed or is unavailable."
          action={<Button onClick={() => navigate('/home')}>Return Home</Button>}
        />
      ) : (
        <div className={`grid grid-cols-1 ${theaterMode ? '' : 'xl:grid-cols-12'} gap-6 items-start`}>
          <div className={`${theaterMode ? 'space-y-5' : 'xl:col-span-8 space-y-5'} min-w-0`}>
            <UnifiedPlayer
              video={video}
              initialPositionSeconds={watchEntry?.lastPositionSeconds || 0}
              theaterMode={theaterMode}
              onToggleTheater={() => setTheaterMode((t) => !t)}
              onVideoEnded={() => {
                if (profile?.preferences?.autoplayNext && related[0]) {
                  navigate(`/videos/${related[0].id}`);
                }
              }}
            />

            {/* Redesigned Seamless Video Details Header & Action Toolbar */}
            <section className="space-y-4 px-1">
              <div className="space-y-2.5">
                <h1 className="text-xl sm:text-2xl font-semibold text-[#F5F5F2] leading-snug tracking-tight text-pretty">
                  {video.title}
                </h1>

                {/* Subtle Lucide-assisted Metadata Row */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#A0A7B1]">
                  <span className="inline-flex items-center gap-1.5">
                    <Folder className="w-3.5 h-3.5 text-[#A0A7B1]/80" />
                    <span>
                      {categoryName}
                      {video.subcategory ? ` / ${video.subcategory}` : ''}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-[#A0A7B1]/80" />
                    <span>{formatProviderName(video.provider)}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#A0A7B1]/80" />
                    <span>{formatRelativeDate(video.publishedAt || video.createdAt)}</span>
                  </span>
                  {video.durationSeconds && video.durationSeconds > 0 ? (
                    <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-[#A0A7B1]/80" />
                      <span>{formatDuration(video.durationSeconds)}</span>
                    </span>
                  ) : null}
                  <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                    <Eye className="w-3.5 h-3.5 text-[#A0A7B1]/80" />
                    <span>
                      {formatCompactCount(video.qualifiedViewsCount || 0)}{' '}
                      {(video.qualifiedViewsCount || 0) === 1 ? 'view' : 'views'}
                    </span>
                  </span>
                </div>
              </div>

              {/* Unified Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 pb-2 border-b border-[#2B323C]">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant={isLiked ? 'soft' : 'secondary'}
                    onClick={() => void handleToggleLike(video.id)}
                  >
                    <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                    <span className="tabular-nums">
                      {(video.likesCount || 0) > 0 ? formatCompactCount(video.likesCount || 0) : 'Like'}
                    </span>
                  </Button>

                  <Button
                    size="sm"
                    variant={isSaved ? 'soft' : 'secondary'}
                    onClick={() => void handleToggleSave(video.id)}
                  >
                    <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
                    <span>{isSaved ? 'Saved' : 'Save'}</span>
                  </Button>

                  <Button
                    size="sm"
                    variant={isWatchLater ? 'soft' : 'secondary'}
                    onClick={() => void handleWatchLater(video.id)}
                  >
                    <Clock className="w-4 h-4" />
                    <span>Watch Later</span>
                  </Button>

                  <Button
                    size="sm"
                    variant={isPinned ? 'soft' : 'secondary'}
                    onClick={() => void handleTogglePin(video.id)}
                  >
                    <Pin className="w-4 h-4" />
                    <span>{isPinned ? 'Pinned' : 'Pin'}</span>
                  </Button>
                </div>

                <div className="flex items-center gap-2">
                  <Button size="sm" variant="secondary" onClick={() => void handleCopyLink()}>
                    {copiedLink ? <Check className="w-4 h-4 text-[#55B88A]" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
                  </Button>

                  <Button size="sm" variant="secondary" onClick={() => setShareOpen(true)}>
                    <Share2 className="w-4 h-4" />
                    <span>Share</span>
                  </Button>

                  <div ref={moreMenuRef} className="relative">
                    <Button
                      size="sm"
                      variant="secondary"
                      className="px-2.5"
                      aria-label="More video actions"
                      aria-haspopup="menu"
                      aria-expanded={moreMenuOpen}
                      onClick={() => setMoreMenuOpen((v) => !v)}
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </Button>

                    {moreMenuOpen && (
                      <div
                        role="menu"
                        aria-label="More video options"
                        className="absolute right-0 top-full mt-1.5 z-40 w-52 rounded-xl bg-[#1D232B] border border-[#2B323C] shadow-2xl py-1.5 xoan-dropdown-enter"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMoreMenuOpen(false);
                            setCollectionOpen(true);
                          }}
                          className="w-full px-3.5 py-2 text-left text-sm text-[#F5F5F2] hover:bg-[#252D37] flex items-center gap-2.5 cursor-pointer xoan-transition"
                        >
                          <FolderPlus className="w-4 h-4 text-[#A0A7B1]" />
                          <span>Add to Collection</span>
                        </button>

                        {video.originalUrl && (
                          <a
                            href={video.originalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            role="menuitem"
                            onClick={() => setMoreMenuOpen(false)}
                            className="w-full px-3.5 py-2 text-left text-sm text-[#F5F5F2] hover:bg-[#252D37] flex items-center gap-2.5 xoan-transition"
                          >
                            <ExternalLink className="w-4 h-4 text-[#A0A7B1]" />
                            <span>Original Source</span>
                          </a>
                        )}

                        <div className="my-1 border-t border-[#2B323C]" />

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMoreMenuOpen(false);
                            setReportOpen(true);
                          }}
                          className="w-full px-3.5 py-2 text-left text-sm text-[#A0A7B1] hover:text-[#F5F5F2] hover:bg-[#252D37] flex items-center gap-2.5 cursor-pointer xoan-transition"
                        >
                          <Flag className="w-4 h-4" />
                          <span>Report Video</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Description, Tags, and Owner Strip */}
              {hasSecondaryDetails && (
                <div className="rounded-xl bg-[#15191F] border border-[#2B323C] p-4 sm:p-5 space-y-3.5">
                  {video.description && (
                    <p className="text-sm text-[#A0A7B1] leading-relaxed whitespace-pre-line">
                      {video.description}
                    </p>
                  )}

                  {(video.tags?.length || 0) > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {video.tags!.map((tag) => (
                        <Link
                          key={tag}
                          to={`/explore?tag=${encodeURIComponent(tag)}`}
                          className="px-2.5 py-1 rounded-md bg-[#1D232B] border border-[#2B323C] hover:border-[#F07845]/50 text-xs text-[#A0A7B1] hover:text-[#F07845] xoan-transition"
                        >
                          #{tag}
                        </Link>
                      ))}
                    </div>
                  )}

                  {(isOwner || isAdmin) && (
                    <div
                      className={`text-xs text-[#A0A7B1] flex flex-wrap items-center justify-between gap-2 ${
                        video.description || (video.tags?.length || 0) > 0
                          ? 'pt-3 border-t border-[#2B323C]/80'
                          : ''
                      }`}
                    >
                      <span>
                        {isOwner ? 'Shared by you (submitter identity hidden publicly)' : 'Administrator view active'}
                      </span>
                      {isOwner && (
                        <Link to="/profile" className="text-[#F07845] hover:underline font-medium">
                          Manage in Profile
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              )}

              <ShareModal open={shareOpen} onClose={() => setShareOpen(false)} video={video} />
              <AddToCollectionModal
                open={collectionOpen}
                onClose={() => setCollectionOpen(false)}
                videoId={video.id}
                videoTitle={video.title}
                collections={collections}
                onUpdated={() => void reload()}
              />
              <ReportVideoModal
                open={reportOpen}
                onClose={() => setReportOpen(false)}
                video={video}
                onSubmitted={() => showToast('Report submitted for administrator review.', 'success')}
              />
            </section>
          </div>

          {/* Related / Next Up */}
          <aside className={`${theaterMode ? 'space-y-4' : 'xl:col-span-4 space-y-4'} min-w-0`}>
            <h2 className="text-base font-semibold text-[#F5F5F2]">Recommended Next</h2>
            <div className={`grid grid-cols-1 ${theaterMode ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-2 xl:grid-cols-1'} gap-4`}>
              {related.map((item) => (
                <VideoCard
                  key={item.id}
                  video={item}
                  variant="compact"
                  categories={categories}
                  isSaved={savedIds.has(item.id)}
                  isLiked={likedIds.has(item.id)}
                  isPinned={pinnedIds.has(item.id)}
                  collections={collections}
                  onToggleSave={handleToggleSave}
                  onWatchLater={handleWatchLater}
                  onToggleLike={handleToggleLike}
                  onTogglePin={handleTogglePin}
                  onCollectionUpdated={() => void reload()}
                />
              ))}
            </div>
          </aside>
        </div>
      )}
    </AppShell>
  );
}
