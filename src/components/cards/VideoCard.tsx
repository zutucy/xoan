/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Clock,
  Edit3,
  Eye,
  EyeOff,
  Film,
  Flag,
  FolderPlus,
  Heart,
  MoreVertical,
  Pin,
  Share2,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type { CategoryRecord, CollectionRecord, ReportRecord, VideoPost, WatchHistoryRecord } from '../../types/xoan';
import { formatCompactCount, formatProviderName, formatRelativeDate } from '../../lib/formatters';
import { Link, navigate } from '../../lib/router';
import { Button, ConfirmDialog, Modal, Select, Textarea, buttonClasses } from '../ui/Primitives';
import { ShareModal } from '../modals/ShareModal';
import { MediaErrorBoundary, VideoThumbnail } from '../media';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { createReport, updateCollection } from '../../lib/firebase/dbService';

export type VideoCardVariant = 'standard' | 'continueWatching' | 'saved' | 'history' | 'admin' | 'compact';

interface VideoCardProps {
  video: VideoPost;
  categories?: CategoryRecord[];
  variant?: VideoCardVariant;
  watchEntry?: WatchHistoryRecord;
  isSaved?: boolean;
  isLiked?: boolean;
  isPinned?: boolean;
  collections?: CollectionRecord[];
  onToggleSave?: (videoId: string) => void;
  onWatchLater?: (videoId: string) => void;
  onToggleLike?: (videoId: string) => void;
  onTogglePin?: (videoId: string) => void;
  onRemoveContinue?: (videoId: string) => void;
  onDeleteHistory?: (videoId: string) => void;
  onDismissRecommendation?: (videoId: string) => void;
  onEditPost?: (video: VideoPost) => void;
  onDeletePost?: (video: VideoPost) => void;
  onCollectionUpdated?: () => void;
}

export function VideoCard({
  video,
  categories = [],
  variant = 'standard',
  watchEntry,
  isSaved = false,
  isLiked = false,
  isPinned = false,
  collections = [],
  onToggleSave,
  onWatchLater,
  onToggleLike,
  onTogglePin,
  onRemoveContinue,
  onDeleteHistory,
  onDismissRecommendation,
  onEditPost,
  onDeletePost,
  onCollectionUpdated,
}: VideoCardProps) {
  const { firebaseUser, adminRecord } = useAuth();
  const { showToast } = useToast();
  const [menuOpen, setMenuOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [collectionOpen, setCollectionOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const menuWrapperRef = useRef<HTMLDivElement | null>(null);

  const isOwner = Boolean(firebaseUser && video.submittedByUserId === firebaseUser.uid);
  const isAdmin = Boolean(adminRecord && adminRecord.status === 'active');
  const categoryName = categories.find((c) => c.id === video.categoryId)?.name || 'General';
  const progressPct = watchEntry?.progressPercent ?? 0;

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuWrapperRef.current && !menuWrapperRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  return (
    <article className="group rounded-xl bg-[#15191F] border border-[#2B323C] hover:border-[#3A4350] xoan-transition flex flex-col relative">
      {/* Neutral 16:9 media frame: clean contain, zero blur, dark skeleton, XOAN fallback */}
      <Link
        to={`/videos/${video.id}`}
        ariaLabel={`Watch ${video.title}`}
        className="block rounded-t-xl overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F07845]"
      >
        <MediaErrorBoundary>
          <VideoThumbnail
            src={video.thumbnailUrl}
            title={video.title}
            provider={video.provider}
            durationSeconds={video.durationSeconds}
            embeddable={video.capabilities?.embeddable}
            progressPercent={variant === 'continueWatching' ? progressPct : 0}
            onReplaceThumbnail={isOwner && onEditPost ? () => onEditPost(video) : undefined}
          />
        </MediaErrorBoundary>
      </Link>

      {/* Content area — spacious, calm hierarchy, clear action separation */}
      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div className="flex items-start justify-between gap-2.5">
          <Link
            to={`/videos/${video.id}`}
            title={video.title}
            className="text-[15px] font-semibold text-[#F5F5F2] hover:text-[#F07845] xoan-transition line-clamp-2 leading-snug focus-visible:outline-none focus-visible:underline"
          >
            {video.title}
          </Link>

          <div ref={menuWrapperRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label={`More options for ${video.title}`}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              className="p-1.5 rounded-lg text-[#A0A7B1] hover:text-[#F5F5F2] hover:bg-[#1D232B] xoan-transition cursor-pointer"
            >
              <MoreVertical className="w-4 h-4" />
            </button>

            {menuOpen && (
              <div
                role="menu"
                aria-label="Video actions"
                className="absolute right-0 top-9 z-40 w-56 rounded-xl bg-[#1D232B] border border-[#2B323C] shadow-2xl py-1.5 text-sm"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    navigate(`/videos/${video.id}`);
                  }}
                  className="w-full px-3.5 py-2 text-left text-[#F5F5F2] hover:bg-[#252D37] flex items-center gap-2.5 cursor-pointer"
                >
                  <Film className="w-4 h-4 text-[#A0A7B1]" />
                  <span>Open Video</span>
                </button>

                {onToggleSave && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onToggleSave(video.id);
                    }}
                    className="w-full px-3.5 py-2 text-left text-[#F5F5F2] hover:bg-[#252D37] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Bookmark className={`w-4 h-4 ${isSaved ? 'text-[#F07845] fill-current' : 'text-[#A0A7B1]'}`} />
                    <span>{isSaved ? 'Remove from Saved' : 'Save Video'}</span>
                  </button>
                )}

                {onWatchLater && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onWatchLater(video.id);
                    }}
                    className="w-full px-3.5 py-2 text-left text-[#F5F5F2] hover:bg-[#252D37] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Clock className="w-4 h-4 text-[#A0A7B1]" />
                    <span>Watch Later</span>
                  </button>
                )}

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setCollectionOpen(true);
                  }}
                  className="w-full px-3.5 py-2 text-left text-[#F5F5F2] hover:bg-[#252D37] flex items-center gap-2.5 cursor-pointer"
                >
                  <FolderPlus className="w-4 h-4 text-[#A0A7B1]" />
                  <span>Add to Collection</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setShareOpen(true);
                  }}
                  className="w-full px-3.5 py-2 text-left text-[#F5F5F2] hover:bg-[#252D37] flex items-center gap-2.5 cursor-pointer"
                >
                  <Share2 className="w-4 h-4 text-[#A0A7B1]" />
                  <span>Share Link</span>
                </button>

                {isOwner && onTogglePin && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onTogglePin(video.id);
                    }}
                    className="w-full px-3.5 py-2 text-left text-[#F5F5F2] hover:bg-[#252D37] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Pin className={`w-4 h-4 ${isPinned ? 'text-[#F07845]' : 'text-[#A0A7B1]'}`} />
                    <span>{isPinned ? 'Unpin from Profile' : 'Pin to Profile'}</span>
                  </button>
                )}

                {onDismissRecommendation && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onDismissRecommendation(video.id);
                    }}
                    className="w-full px-3.5 py-2 text-left text-[#F5F5F2] hover:bg-[#252D37] flex items-center gap-2.5 cursor-pointer"
                  >
                    <EyeOff className="w-4 h-4 text-[#A0A7B1]" />
                    <span>Not Interested</span>
                  </button>
                )}

                {variant === 'continueWatching' && onRemoveContinue && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onRemoveContinue(video.id);
                    }}
                    className="w-full px-3.5 py-2 text-left text-[#F5F5F2] hover:bg-[#252D37] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4 text-[#A0A7B1]" />
                    <span>Remove from Continue</span>
                  </button>
                )}

                {variant === 'history' && onDeleteHistory && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onDeleteHistory(video.id);
                    }}
                    className="w-full px-3.5 py-2 text-left text-[#F5F5F2] hover:bg-[#252D37] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4 text-[#A0A7B1]" />
                    <span>Remove from History</span>
                  </button>
                )}

                {isOwner && onEditPost && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onEditPost(video);
                    }}
                    className="w-full px-3.5 py-2 text-left text-[#F5F5F2] hover:bg-[#252D37] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4 text-[#A0A7B1]" />
                    <span>Edit Video</span>
                  </button>
                )}

                {(isOwner || isAdmin) && onDeletePost && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      setConfirmDeleteOpen(true);
                    }}
                    className="w-full px-3.5 py-2 text-left text-[#E16A6A] hover:bg-[#E16A6A]/10 flex items-center gap-2.5 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>{isAdmin && !isOwner ? 'Admin Remove Video' : 'Delete Video'}</span>
                  </button>
                )}

                {isAdmin && !isOwner && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      navigate('/admin/videos');
                    }}
                    className="w-full px-3.5 py-2 text-left text-[#E8B65A] hover:bg-[#E8B65A]/10 flex items-center gap-2.5 cursor-pointer"
                  >
                    <ShieldAlert className="w-4 h-4" />
                    <span>Moderate in Admin</span>
                  </button>
                )}

                <div className="my-1 border-t border-[#2B323C]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setReportOpen(true);
                  }}
                  className="w-full px-3.5 py-2 text-left text-[#A0A7B1] hover:text-[#F5F5F2] hover:bg-[#252D37] flex items-center gap-2.5 cursor-pointer"
                >
                  <Flag className="w-4 h-4" />
                  <span>Report Video / Copyright</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Clean unboxed metadata row */}
        <div className="text-xs text-[#A0A7B1] flex items-center gap-1.5 truncate">
          <span className="truncate">{categoryName}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{formatProviderName(video.provider)}</span>
          <span aria-hidden="true">·</span>
          <span className="whitespace-nowrap">{formatRelativeDate(video.publishedAt || video.createdAt)}</span>
        </div>

        {/* Distinct bottom engagement & quick-action row */}
        <div className="pt-2 border-t border-[#2B323C]/70 flex items-center justify-between gap-2 text-xs text-[#A0A7B1]">
          <div className="flex items-center gap-3.5 tabular-nums font-mono text-[11px]">
            {onToggleLike ? (
              <button
                type="button"
                onClick={() => onToggleLike(video.id)}
                aria-label={isLiked ? `Unlike ${video.title}` : `Like ${video.title}`}
                className={`inline-flex items-center gap-1 hover:text-[#F5F5F2] xoan-transition cursor-pointer ${
                  isLiked ? 'text-[#F07845]' : 'text-[#A0A7B1]'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} />
                <span>{formatCompactCount(video.likesCount)}</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1">
                <Heart className="w-3.5 h-3.5" />
                <span>{formatCompactCount(video.likesCount)}</span>
              </span>
            )}

            <span className="inline-flex items-center gap-1" title="Qualified views (7%+ unique timeline)">
              <Eye className="w-3.5 h-3.5" />
              <span>{formatCompactCount(video.qualifiedViewsCount)}</span>
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {onToggleSave && (
              <button
                type="button"
                onClick={() => onToggleSave(video.id)}
                aria-label={isSaved ? `Remove ${video.title} from saved` : `Save ${video.title}`}
                title={isSaved ? 'Saved' : 'Save'}
                className={`p-1.5 rounded-lg hover:bg-[#1D232B] xoan-transition cursor-pointer ${
                  isSaved ? 'text-[#F07845]' : 'text-[#A0A7B1] hover:text-[#F5F5F2]'
                }`}
              >
                <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              aria-label={`Share ${video.title}`}
              title="Share link"
              className="p-1.5 rounded-lg hover:bg-[#1D232B] text-[#A0A7B1] hover:text-[#F5F5F2] xoan-transition cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Share Video Modal */}
      <ShareModal open={shareOpen} onClose={() => setShareOpen(false)} video={video} />

      {/* Delete Confirmation */}
      {onDeletePost && (
        <ConfirmDialog
          open={confirmDeleteOpen}
          onClose={() => setConfirmDeleteOpen(false)}
          onConfirm={() => onDeletePost(video)}
          title="Remove Video Post?"
          message={`Are you sure you want to remove "${video.title}" from XOAN?`}
          confirmLabel="Remove Video"
          danger
        />
      )}

      {/* Report Video Modal */}
      <ReportVideoModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        video={video}
        onSubmitted={() => showToast('Report submitted for administrator review.', 'success')}
      />

      {/* Add to Collection Modal */}
      <AddToCollectionModal
        open={collectionOpen}
        onClose={() => setCollectionOpen(false)}
        videoId={video.id}
        videoTitle={video.title}
        collections={collections}
        onUpdated={() => {
          onCollectionUpdated?.();
        }}
      />
    </article>
  );
}

export function ReportVideoModal({
  open,
  onClose,
  video,
  onSubmitted,
}: {
  open: boolean;
  onClose: () => void;
  video: VideoPost;
  onSubmitted: () => void;
}) {
  const { firebaseUser } = useAuth();
  const { showToast } = useToast();
  const [reason, setReason] = useState<ReportRecord['reason']>('broken_link');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setSubmitting(true);
    try {
      await createReport({
        videoId: video.id,
        reporterUid: firebaseUser.uid,
        reason,
        details,
      });
      setDetails('');
      onSubmitted();
      onClose();
    } catch {
      showToast('Failed to submit report. Please try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Report Video"
      description={`Flag an issue with "${video.title}" for administrator review.`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Select
          label="Reason"
          value={reason}
          onChange={(e) => setReason(e.target.value as ReportRecord['reason'])}
        >
          <option value="broken_link">Broken or unavailable link</option>
          <option value="inappropriate">Inappropriate content</option>
          <option value="misleading">Misleading metadata or category</option>
          <option value="copyright">Copyright or unauthorized upload</option>
          <option value="spam">Spam or duplicate</option>
          <option value="other">Other</option>
        </Select>
        <Textarea
          label="Additional details (optional)"
          rows={3}
          maxLength={500}
          placeholder="Describe what happened..."
          value={details}
          onChange={(e) => setDetails(e.target.value)}
        />
        <div className="flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            Submit Report
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function AddToCollectionModal({
  open,
  onClose,
  videoId,
  videoTitle,
  collections,
  onUpdated,
}: {
  open: boolean;
  onClose: () => void;
  videoId: string;
  videoTitle: string;
  collections: CollectionRecord[];
  onUpdated: () => void;
}) {
  const { firebaseUser } = useAuth();
  const { showToast } = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);

  const toggleCollection = async (col: CollectionRecord) => {
    if (!firebaseUser) return;
    setBusyId(col.id);
    try {
      const exists = col.videoIds.includes(videoId);
      const nextIds = exists
        ? col.videoIds.filter((id) => id !== videoId)
        : [...col.videoIds, videoId];
      await updateCollection(firebaseUser.uid, col.id, { videoIds: nextIds });
      showToast(exists ? `Removed from "${col.name}"` : `Added to "${col.name}"`, 'success');
      onUpdated();
    } catch {
      showToast('Could not update collection.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Save to Collection"
      description={`Organize "${videoTitle}" into your personal collections.`}
      maxWidthClass="max-w-md"
    >
      {collections.length === 0 ? (
        <div className="text-sm text-[#A0A7B1] space-y-3">
          <p>You haven&apos;t created any collections yet.</p>
          <Link
            to="/collections"
            className={buttonClasses({ variant: 'primary', size: 'sm' })}
          >
            Go to Collections
          </Link>
        </div>
      ) : (
        <div className="space-y-2">
          {collections.map((col) => {
            const included = col.videoIds.includes(videoId);
            return (
              <button
                key={col.id}
                type="button"
                disabled={busyId === col.id}
                onClick={() => void toggleCollection(col)}
                className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border xoan-transition cursor-pointer text-left ${
                  included
                    ? 'bg-[#F07845]/10 border-[#F07845]/50 text-[#F5F5F2]'
                    : 'bg-[#0D0F12] border-[#2B323C] text-[#F5F5F2] hover:border-[#3A4350]'
                }`}
              >
                <div>
                  <div className="text-sm font-medium">{col.name}</div>
                  <div className="text-xs text-[#A0A7B1] tabular-nums">
                    {col.videoIds.length} {col.videoIds.length === 1 ? 'video' : 'videos'}
                  </div>
                </div>
                <span className={`text-xs font-medium ${included ? 'text-[#F07845]' : 'text-[#A0A7B1]'}`}>
                  {busyId === col.id ? 'Updating...' : included ? 'Added' : 'Add'}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
