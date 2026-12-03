/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { BarChart3, Edit3, Film, Pin, Plus } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { VideoCard } from '../components/cards/VideoCard';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Input,
  Modal,
  Select,
  Textarea,
  buttonClasses,
} from '../components/ui/Primitives';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useDiscoveryData } from '../hooks/useDiscoveryData';
import { listOwnVideos, updateUserProfile } from '../lib/firebase/dbService';
import type { VideoPost } from '../types/xoan';
import { Link } from '../lib/router';
import { MediaErrorBoundary, UserAvatar, VideoThumbnail } from '../components/media';

export function ProfilePage() {
  const { firebaseUser, profile, refreshSession } = useAuth();
  const { showToast } = useToast();
  const {
    videos: publishedVideos,
    categories,
    savedIds,
    likedIds,
    pinnedIds,
    collections,
    reload,
    handleToggleSave,
    handleWatchLater,
    handleToggleLike,
    handleTogglePin,
    handleEditPost,
    handleDeletePost,
  } = useDiscoveryData();

  const [ownPosts, setOwnPosts] = useState<VideoPost[]>([]);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [editingPost, setEditingPost] = useState<VideoPost | null>(null);
  const [postTitle, setPostTitle] = useState('');
  const [postDesc, setPostDesc] = useState('');
  const [postCategory, setPostCategory] = useState('');
  const [postTags, setPostTags] = useState('');
  const [postThumbUrl, setPostThumbUrl] = useState('');
  const [savingPost, setSavingPost] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<VideoPost | null>(null);

  useEffect(() => {
    if (!firebaseUser) return;
    listOwnVideos(firebaseUser.uid)
      .then(setOwnPosts)
      .catch(() => setOwnPosts([]));
  }, [firebaseUser, publishedVideos]);

  const pinnedVideos = useMemo(
    () => publishedVideos.filter((v) => pinnedIds.has(v.id)),
    [publishedVideos, pinnedIds]
  );

  const openProfileEditor = () => {
    setDisplayName(profile?.displayName || '');
    setBio(profile?.bio || '');
    setAvatarUrl(profile?.avatarUrl || '');
    setEditProfileOpen(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !displayName.trim()) return;
    setSavingProfile(true);
    try {
      await updateUserProfile(firebaseUser.uid, {
        displayName: displayName.trim(),
        bio: bio.trim(),
        avatarUrl: avatarUrl.trim() || undefined,
      });
      await refreshSession();
      setEditProfileOpen(false);
      showToast('Profile updated.', 'success');
    } catch {
      showToast('Failed to update profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const openEditPost = (video: VideoPost) => {
    setEditingPost(video);
    setPostTitle(video.title);
    setPostDesc(video.description || '');
    setPostCategory(video.categoryId);
    setPostTags((video.tags || []).join(', '));
    setPostThumbUrl(video.thumbnailUrl || '');
  };

  const submitPostEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPost || !postTitle.trim()) return;
    setSavingPost(true);
    try {
      const cleanTags = postTags
        .split(',')
        .map((t) => t.trim().replace(/^#/, '').toLowerCase())
        .filter(Boolean)
        .slice(0, 10);
      await handleEditPost(editingPost.id, {
        title: postTitle.trim(),
        description: postDesc.trim() || undefined,
        categoryId: postCategory,
        tags: cleanTags,
        thumbnailUrl: postThumbUrl.trim() || undefined,
      });
      setEditingPost(null);
      await reload();
    } finally {
      setSavingPost(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-8 min-w-0">
        {/* Profile Header Card — responsive 3-zone layout prevents right clipping or mid-word squeezing */}
        <section className="rounded-2xl bg-[#15191F] border border-[#2B323C] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5 overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0 flex-1">
            <UserAvatar src={profile?.avatarUrl} name={profile?.displayName} size="lg" />
            <div className="space-y-1.5 min-w-0 flex-1">
              <h1 className="text-xl font-semibold text-[#F5F5F2] tracking-tight truncate">
                {profile?.displayName}
              </h1>
              <div className="text-xs text-[#A0A7B1] flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-mono text-[#F5F5F2]/90 whitespace-nowrap">
                  @{profile?.username}
                </span>
                <span className="tabular-nums whitespace-nowrap">
                  <strong className="text-[#F5F5F2] font-medium">{ownPosts.length}</strong>{' '}
                  {ownPosts.length === 1 ? 'shared video' : 'shared videos'}
                </span>
                <span className="tabular-nums whitespace-nowrap">
                  <strong className="text-[#F5F5F2] font-medium">{pinnedVideos.length}</strong> pinned
                </span>
              </div>
              {profile?.bio && (
                <p className="text-sm text-[#A0A7B1] leading-relaxed max-w-2xl line-clamp-3 break-words">
                  {profile.bio}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button variant="secondary" size="sm" onClick={openProfileEditor}>
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit Profile</span>
            </Button>
            <Link
              to="/statistics"
              className={buttonClasses({ variant: 'secondary', size: 'sm' })}
            >
              <BarChart3 className="w-3.5 h-3.5 text-[#A0A7B1]" />
              <span>Personal Stats</span>
            </Link>
          </div>
        </section>

        {/* Pinned Videos */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Pin className="w-4 h-4 text-[#F07845]" />
            <h2 className="text-lg font-semibold text-[#F5F5F2]">Pinned Videos</h2>
          </div>
          {pinnedVideos.length === 0 ? (
            <EmptyState
              icon={<Pin className="w-5 h-5" />}
              title="No pinned videos"
              description="Pin favorite videos from their More menu to keep them quick to revisit here."
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {pinnedVideos.map((video) => (
                <VideoCard
                  key={video.id}
                  video={video}
                  categories={categories}
                  isSaved={savedIds.has(video.id)}
                  isLiked={likedIds.has(video.id)}
                  isPinned
                  collections={collections}
                  onToggleSave={handleToggleSave}
                  onWatchLater={handleWatchLater}
                  onToggleLike={handleToggleLike}
                  onTogglePin={handleTogglePin}
                  onCollectionUpdated={() => void reload()}
                />
              ))}
            </div>
          )}
        </section>

        {/* Shared By You (Owner-Only Visibility of Own Submissions) */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg font-semibold text-[#F5F5F2]">Your Shared Videos</h2>
              <p className="text-xs text-[#A0A7B1]">
                Visible here for your management. Submitter identity remains hidden on public video cards by default.
              </p>
            </div>
            <Link
              to="/share"
              className={`${buttonClasses({ variant: 'primary', size: 'sm' })} self-start sm:self-auto`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Share Video</span>
            </Link>
          </div>

          {ownPosts.length === 0 ? (
            <EmptyState
              icon={<Film className="w-5 h-5" />}
              title="You haven't shared any videos yet"
              description="Share a video URL or upload a file to contribute to the group catalog."
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {ownPosts.map((video) => (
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
                  onEditPost={openEditPost}
                  onDeletePost={(v) => setDeleteTarget(v)}
                  onCollectionUpdated={() => void reload()}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Edit Profile Modal */}
      <Modal open={editProfileOpen} onClose={() => setEditProfileOpen(false)} title="Edit Profile">
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="flex items-center gap-3.5">
            <UserAvatar src={avatarUrl} name={displayName || profile?.displayName} size="md" />
            <div className="text-xs text-[#A0A7B1]">
              Live avatar preview. Leave Avatar URL empty to display clean monogram initials.
            </div>
          </div>
          <Input
            label="Display Name"
            required
            maxLength={80}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
          <Textarea
            label="Bio"
            rows={3}
            maxLength={300}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
          />
          <Input
            label="Avatar URL (optional)"
            type="url"
            value={avatarUrl}
            onChange={(e) => setAvatarUrl(e.target.value)}
          />
          <div className="flex justify-end gap-3">
            <Button type="button" variant="secondary" onClick={() => setEditProfileOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingProfile}>
              {savingProfile ? 'Saving...' : 'Save Profile'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Video Post Modal */}
      <Modal open={Boolean(editingPost)} onClose={() => setEditingPost(null)} title="Edit Video Post">
        <form onSubmit={submitPostEdit} className="space-y-4">
          {editingPost && (
            <div className="rounded-xl overflow-hidden border border-[#2B323C]">
              <MediaErrorBoundary>
                <VideoThumbnail
                  src={postThumbUrl || editingPost.thumbnailUrl}
                  title={postTitle || editingPost.title}
                  provider={editingPost.provider}
                  durationSeconds={editingPost.durationSeconds}
                  embeddable={editingPost.capabilities?.embeddable}
                  showHoverPlay={false}
                />
              </MediaErrorBoundary>
            </div>
          )}
          <Input
            label="Title"
            required
            maxLength={180}
            value={postTitle}
            onChange={(e) => setPostTitle(e.target.value)}
          />
          <Select
            label="Category"
            value={postCategory}
            onChange={(e) => setPostCategory(e.target.value)}
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Input
            label="Thumbnail URL (optional)"
            type="url"
            placeholder="https://..."
            value={postThumbUrl}
            onChange={(e) => setPostThumbUrl(e.target.value)}
          />
          <Textarea
            label="Description"
            rows={3}
            maxLength={3000}
            value={postDesc}
            onChange={(e) => setPostDesc(e.target.value)}
          />
          <Input
            label="Tags (comma-separated)"
            value={postTags}
            onChange={(e) => setPostTags(e.target.value)}
          />
          <div className="flex justify-end gap-3">
            <Button type="button" variant="secondary" onClick={() => setEditingPost(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingPost}>
              {savingPost ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Video Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await handleDeletePost(deleteTarget);
          setDeleteTarget(null);
        }}
        title="Delete Video Post"
        message={`Permanently remove "${deleteTarget?.title || ''}" from xoan?`}
        confirmLabel="Delete Video"
        danger
      />
    </AppShell>
  );
}
