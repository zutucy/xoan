/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Edit3, FolderHeart, Plus, Trash2, X } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { VideoCard } from '../components/cards/VideoCard';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Input,
  Modal,
  Textarea,
} from '../components/ui/Primitives';
import { useDiscoveryData } from '../hooks/useDiscoveryData';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { createCollection, deleteCollection, updateCollection } from '../lib/firebase/dbService';
import type { CollectionRecord } from '../types/xoan';

export function CollectionsPage() {
  const { firebaseUser } = useAuth();
  const { showToast } = useToast();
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
  } = useDiscoveryData();

  const [activeId, setActiveId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editCol, setEditCol] = useState<CollectionRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CollectionRecord | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [descInput, setDescInput] = useState('');
  const [saving, setSaving] = useState(false);

  const selected = useMemo(
    () => collections.find((c) => c.id === activeId) || collections[0] || null,
    [collections, activeId]
  );

  const videoMap = useMemo(() => new Map(videos.map((v) => [v.id, v])), [videos]);

  const selectedVideos = useMemo(() => {
    if (!selected) return [];
    return selected.videoIds.map((id) => videoMap.get(id)).filter((v): v is NonNullable<typeof v> => Boolean(v));
  }, [selected, videoMap]);

  const openCreate = () => {
    setNameInput('');
    setDescInput('');
    setCreateOpen(true);
  };

  const openEdit = (col: CollectionRecord) => {
    setNameInput(col.name);
    setDescInput(col.description || '');
    setEditCol(col);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !nameInput.trim()) return;
    setSaving(true);
    try {
      const col = await createCollection(firebaseUser.uid, nameInput, descInput);
      setActiveId(col.id);
      setCreateOpen(false);
      await reload();
      showToast('Collection created.', 'success');
    } catch {
      showToast('Could not create collection.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !editCol || !nameInput.trim()) return;
    setSaving(true);
    try {
      await updateCollection(firebaseUser.uid, editCol.id, {
        name: nameInput.trim(),
        description: descInput.trim() || undefined,
      });
      setEditCol(null);
      await reload();
      showToast('Collection updated.', 'success');
    } catch {
      showToast('Could not update collection.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCollection = async () => {
    if (!firebaseUser || !deleteTarget) return;
    setSaving(true);
    try {
      await deleteCollection(firebaseUser.uid, deleteTarget.id);
      if (activeId === deleteTarget.id) setActiveId(null);
      setDeleteTarget(null);
      await reload();
      showToast('Collection deleted. Underlying videos remain intact.', 'success');
    } catch {
      showToast('Could not delete collection.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const moveVideo = async (index: number, dir: -1 | 1) => {
    if (!firebaseUser || !selected) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      showToast("You're offline. Reconnect to reorder collections.", 'error');
      return;
    }
    const nextIdx = index + dir;
    if (nextIdx < 0 || nextIdx >= selected.videoIds.length) return;
    const nextIds = [...selected.videoIds];
    [nextIds[index], nextIds[nextIdx]] = [nextIds[nextIdx], nextIds[index]];
    try {
      await updateCollection(firebaseUser.uid, selected.id, { videoIds: nextIds });
      await reload();
    } catch {
      showToast('Could not reorder collection.', 'error');
    }
  };

  const removeVideoFromCollection = async (videoId: string) => {
    if (!firebaseUser || !selected) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      showToast("You're offline. Reconnect to update collections.", 'error');
      return;
    }
    const nextIds = selected.videoIds.filter((id) => id !== videoId);
    try {
      await updateCollection(firebaseUser.uid, selected.id, { videoIds: nextIds });
      await reload();
      showToast('Removed from collection.', 'info');
    } catch {
      showToast('Could not remove video from collection.', 'error');
    }
  };

  return (
    <AppShell>
      <div className="space-y-6 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold text-[#F5F5F2] tracking-tight">Collections</h1>
            <p className="text-sm text-[#A0A7B1]">
              Organize favorite discoveries into custom personal playlists.
            </p>
          </div>
          <Button onClick={openCreate} className="self-start sm:self-auto">
            <Plus className="w-4 h-4" />
            <span>New Collection</span>
          </Button>
        </div>

        {error && <ErrorBanner message={error} onRetry={() => void reload()} />}

        {!loading && collections.length === 0 ? (
          <EmptyState
            icon={<FolderHeart className="w-6 h-6" />}
            title="No collections created yet"
            description="Group videos by theme, weekend watchlists, or shared friend favorites."
            action={<Button onClick={openCreate}>Create First Collection</Button>}
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Collection List */}
            <div className="lg:col-span-4 space-y-2 min-w-0">
              {collections.map((col) => {
                const isActive = selected?.id === col.id;
                return (
                  <div
                    key={col.id}
                    className={`rounded-xl border p-4 xoan-transition flex items-start justify-between gap-3 min-w-0 ${
                      isActive
                        ? 'bg-[#1D232B] border-[#F07845]'
                        : 'bg-[#15191F] border-[#2B323C] hover:border-[#3A4350]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveId(col.id)}
                      className="text-left flex-1 min-w-0 cursor-pointer"
                    >
                      <div className="text-sm font-semibold text-[#F5F5F2] truncate">{col.name}</div>
                      {col.description && (
                        <p className="text-xs text-[#A0A7B1] line-clamp-2 mt-1 break-words">{col.description}</p>
                      )}
                      <div className="text-[11px] font-mono tabular-nums text-[#A0A7B1] mt-2">
                        {col.videoIds.length} {col.videoIds.length === 1 ? 'video' : 'videos'}
                      </div>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={`Edit ${col.name}`}
                        onClick={() => openEdit(col)}
                        className="p-1.5 rounded-lg text-[#A0A7B1] hover:text-[#F5F5F2] hover:bg-[#15191F] cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${col.name}`}
                        onClick={() => setDeleteTarget(col)}
                        className="p-1.5 rounded-lg text-[#A0A7B1] hover:text-[#E16A6A] hover:bg-[#E16A6A]/10 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Active Collection Videos */}
            <div className="lg:col-span-8 space-y-4 min-w-0">
              {selected && (
                <>
                  <div className="rounded-xl bg-[#15191F] border border-[#2B323C] p-5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <h2 className="text-lg font-semibold text-[#F5F5F2] truncate">{selected.name}</h2>
                      {selected.description && (
                        <p className="text-sm text-[#A0A7B1] mt-0.5 break-words">{selected.description}</p>
                      )}
                    </div>
                    <span className="text-xs font-mono tabular-nums text-[#A0A7B1] shrink-0">
                      {selectedVideos.length} items
                    </span>
                  </div>

                  {selectedVideos.length === 0 ? (
                    <EmptyState
                      icon={<FolderHeart className="w-6 h-6" />}
                      title="Collection is empty"
                      description="Use the menu on any video card to add videos to this collection."
                    />
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      {selectedVideos.map((video, idx) => (
                        <div key={video.id} className="space-y-2">
                          <div className="flex items-center justify-between px-1">
                            <span className="text-xs font-mono tabular-nums text-[#A0A7B1]">
                              #{String(idx + 1).padStart(2, '0')}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => void moveVideo(idx, -1)}
                                aria-label={`Move ${video.title} up`}
                                className="p-1 rounded text-[#A0A7B1] hover:text-[#F5F5F2] disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === selectedVideos.length - 1}
                                onClick={() => void moveVideo(idx, 1)}
                                aria-label={`Move ${video.title} down`}
                                className="p-1 rounded text-[#A0A7B1] hover:text-[#F5F5F2] disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void removeVideoFromCollection(video.id)}
                                aria-label={`Remove ${video.title} from collection`}
                                className="p-1 rounded text-[#A0A7B1] hover:text-[#E16A6A] cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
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
                            onCollectionUpdated={() => void reload()}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Create Collection Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="New Collection">
        <form onSubmit={handleCreate} className="space-y-4">
          <Input
            label="Collection Name"
            required
            maxLength={100}
            placeholder="Weekend Docs"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
          />
          <Textarea
            label="Description (optional)"
            rows={3}
            maxLength={400}
            placeholder="Short documentaries and deep dives to watch together."
            value={descInput}
            onChange={(e) => setDescInput(e.target.value)}
          />
          <div className="flex justify-end gap-3">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Creating...' : 'Create Collection'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Collection Modal */}
      <Modal open={Boolean(editCol)} onClose={() => setEditCol(null)} title="Edit Collection">
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <Input
            label="Collection Name"
            required
            maxLength={100}
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
          />
          <Textarea
            label="Description (optional)"
            rows={3}
            maxLength={400}
            value={descInput}
            onChange={(e) => setDescInput(e.target.value)}
          />
          <div className="flex justify-end gap-3">
            <Button type="button" variant="secondary" onClick={() => setEditCol(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDeleteCollection()}
        title="Delete Collection"
        message={`Delete "${deleteTarget?.name || ''}"? Videos inside this collection will remain available on xoan.`}
        confirmLabel="Delete Collection"
        danger
        loading={saving}
      />
    </AppShell>
  );
}
