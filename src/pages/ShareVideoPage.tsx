/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useEffect, useRef, useState } from 'react';
import { getDownloadURL, ref as storageRef, uploadBytesResumable, type UploadTask } from 'firebase/storage';
import {
  AlertTriangle,
  CheckCircle2,
  Film,
  Link2,
  Upload,
} from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { MediaErrorBoundary, VideoThumbnail } from '../components/media';
import { Button, Input, Select, Textarea } from '../components/ui/Primitives';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { apiClient, type VideoPreviewResponse } from '../lib/api/client';
import { storage } from '../lib/firebase/client';
import {
  createClientId,
  createMediaAsset,
  createVideoPost,
  findDuplicateVideoByUrl,
  listCategories,
  updateMediaAsset,
} from '../lib/firebase/dbService';
import { formatDuration, formatProviderName } from '../lib/formatters';
import {
  canPublishUploadedVideo,
  formatBytes,
  validateImageFileMeta,
  validateVideoFileMeta,
} from '../lib/domain/uploads';
import { navigate } from '../lib/router';
import type { CategoryRecord, VideoPost } from '../types/xoan';

export function ShareVideoPage() {
  const { firebaseUser, profile } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState<'url' | 'upload'>('url');
  const [categories, setCategories] = useState<CategoryRecord[]>([]);

  // Shared post fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [subcategory, setSubcategory] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [hideSubmitter, setHideSubmitter] = useState(
    profile?.privacy?.hideSubmitterPublicly ?? true
  );

  // URL mode state
  const [urlInput, setUrlInput] = useState('');
  const [preview, setPreview] = useState<VideoPreviewResponse | null>(null);
  const [duplicatePost, setDuplicatePost] = useState<VideoPost | null>(null);
  const [urlLoading, setUrlLoading] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);

  // Upload mode state
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoDuration, setVideoDuration] = useState<number>(0);
  const [videoAspect, setVideoAspect] = useState<string>('16:9');
  const [customThumbFile, setCustomThumbFile] = useState<File | null>(null);
  const [customThumbPreview, setCustomThumbPreview] = useState<string>('');
  const [uploadStatus, setUploadStatus] = useState<
    'idle' | 'validating' | 'uploading' | 'uploaded' | 'processing' | 'ready' | 'failed' | 'cancelled'
  >('idle');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadedAssetId, setUploadedAssetId] = useState<string | null>(null);
  const [uploadedPlaybackUrl, setUploadedPlaybackUrl] = useState<string | null>(null);
  const uploadTaskRef = useRef<UploadTask | null>(null);

  const [publishing, setPublishing] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const SHARE_DRAFT_KEY = 'xoan_share_draft_v1';

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SHARE_DRAFT_KEY);
      if (raw) {
        const draft = JSON.parse(raw) as Partial<{
          mode: 'url' | 'upload';
          urlInput: string;
          title: string;
          description: string;
          categoryId: string;
          subcategory: string;
          tagsInput: string;
          thumbnailUrl: string;
          hideSubmitter: boolean;
        }>;
        if (draft.mode === 'url' || draft.mode === 'upload') setMode(draft.mode);
        if (typeof draft.urlInput === 'string') setUrlInput(draft.urlInput);
        if (typeof draft.title === 'string') setTitle(draft.title);
        if (typeof draft.description === 'string') setDescription(draft.description);
        if (typeof draft.categoryId === 'string') setCategoryId(draft.categoryId);
        if (typeof draft.subcategory === 'string') setSubcategory(draft.subcategory);
        if (typeof draft.tagsInput === 'string') setTagsInput(draft.tagsInput);
        if (typeof draft.thumbnailUrl === 'string') setThumbnailUrl(draft.thumbnailUrl);
        if (typeof draft.hideSubmitter === 'boolean') setHideSubmitter(draft.hideSubmitter);
        if (draft.title || draft.urlInput || draft.description) {
          setDraftRestored(true);
        }
      }
    } catch {
      // Ignore malformed local draft
    }

    listCategories(false)
      .then((cats) => {
        setCategories(cats);
        if (cats[0]) setCategoryId((prev) => prev || cats[0].id);
      })
      .catch(() => undefined);
  }, []);

  // Save non-sensitive share draft locally (never stores tokens or private credentials)
  useEffect(() => {
    try {
      const hasContent = Boolean(urlInput.trim() || title.trim() || description.trim() || tagsInput.trim());
      if (!hasContent) {
        window.localStorage.removeItem(SHARE_DRAFT_KEY);
        return;
      }
      window.localStorage.setItem(
        SHARE_DRAFT_KEY,
        JSON.stringify({
          mode,
          urlInput,
          title,
          description,
          categoryId,
          subcategory,
          tagsInput,
          thumbnailUrl,
          hideSubmitter,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [mode, urlInput, title, description, categoryId, subcategory, tagsInput, thumbnailUrl, hideSubmitter]);

  const discardLocalDraft = () => {
    try {
      window.localStorage.removeItem(SHARE_DRAFT_KEY);
    } catch {
      // Ignore
    }
    setUrlInput('');
    setTitle('');
    setDescription('');
    setSubcategory('');
    setTagsInput('');
    setThumbnailUrl('');
    setPreview(null);
    setDraftRestored(false);
  };

  const activeCat = categories.find((c) => c.id === categoryId);

  const inspectUrl = async (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      setPreview(null);
      setDuplicatePost(null);
      setUrlError(null);
      return;
    }
    setUrlLoading(true);
    setUrlError(null);
    setDuplicatePost(null);
    try {
      const res = await apiClient.previewExternalVideo(trimmed);
      setPreview(res);
      if (res.title && !title) setTitle(res.title);
      if (res.thumbnailUrl && !thumbnailUrl) setThumbnailUrl(res.thumbnailUrl);

      const dup = await findDuplicateVideoByUrl(res.normalizedUrl);
      setDuplicatePost(dup);
    } catch (err) {
      setPreview(null);
      setUrlError(err instanceof Error ? err.message : 'Unable to validate this URL.');
    } finally {
      setUrlLoading(false);
    }
  };

  const handleSelectVideoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    const metaCheck = validateVideoFileMeta({ name: file.name, size: file.size, type: file.type });
    if (!metaCheck.valid) {
      setUploadError(metaCheck.error || 'Unsupported video file.');
      setVideoFile(null);
      return;
    }

    setVideoFile(file);
    if (!title) {
      setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
    }

    // Extract real local video duration and aspect ratio
    const objectUrl = URL.createObjectURL(file);
    const tempVideo = document.createElement('video');
    tempVideo.preload = 'metadata';
    tempVideo.src = objectUrl;
    tempVideo.onloadedmetadata = () => {
      if (Number.isFinite(tempVideo.duration)) {
        setVideoDuration(Math.round(tempVideo.duration));
      }
      if (tempVideo.videoWidth && tempVideo.videoHeight) {
        setVideoAspect(`${tempVideo.videoWidth}:${tempVideo.videoHeight}`);
      }
      URL.revokeObjectURL(objectUrl);
    };
    tempVideo.onerror = () => {
      URL.revokeObjectURL(objectUrl);
    };
    setUploadStatus('idle');
    setUploadProgress(0);
    setUploadedPlaybackUrl(null);
  };

  const handleSelectThumbFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const check = validateImageFileMeta({ name: file.name, size: file.size, type: file.type });
    if (!check.valid) {
      showToast(check.error || 'Unsupported thumbnail format.', 'error');
      return;
    }
    setCustomThumbFile(file);
    const previewUrl = URL.createObjectURL(file);
    setCustomThumbPreview(previewUrl);
  };

  const handleStartUpload = async () => {
    if (!firebaseUser || !videoFile) return;
    setUploadStatus('validating');
    setUploadError(null);
    setUploadProgress(0);

    try {
      const headerSlice = new Uint8Array(await videoFile.slice(0, 16).arrayBuffer());
      const magicBytesBase64 = btoa(String.fromCharCode(...headerSlice));
      const intent = await apiClient.createUploadIntent({
        mediaType: 'video',
        filename: videoFile.name,
        mimeType: videoFile.type || 'video/mp4',
        fileSizeBytes: videoFile.size,
        magicBytesBase64,
      });

      const now = new Date().toISOString();
      await createMediaAsset({
        id: intent.assetId,
        ownerUserId: firebaseUser.uid,
        mediaType: 'video',
        storageProvider: intent.gcsConfigured ? 'gcs' : 'firebase_storage',
        objectKey: intent.objectKey,
        originalFilename: videoFile.name,
        mimeType: videoFile.type || 'video/mp4',
        fileSizeBytes: videoFile.size,
        durationSeconds: videoDuration || undefined,
        aspectRatio: videoAspect,
        uploadStatus: 'uploading',
        processingStatus: 'pending',
        createdAt: now,
        updatedAt: now,
      });
      setUploadedAssetId(intent.assetId);

      // Upload thumbnail if supplied
      if (customThumbFile) {
        try {
          const thumbRef = storageRef(storage, `thumbnails/${firebaseUser.uid}/${intent.assetId}_${customThumbFile.name}`);
          const thumbSnap = await uploadBytesResumable(thumbRef, customThumbFile);
          const thumbDownloadUrl = await getDownloadURL(thumbSnap.ref);
          setThumbnailUrl(thumbDownloadUrl);
        } catch {
          // Non-fatal if Storage bucket rules aren't configured yet
        }
      }

      setUploadStatus('uploading');
      const mediaRef = storageRef(storage, intent.objectKey);
      const task = uploadBytesResumable(mediaRef, videoFile, {
        contentType: videoFile.type || 'video/mp4',
      });
      uploadTaskRef.current = task;

      task.on(
        'state_changed',
        (snap) => {
          const pct = Math.round((snap.bytesTransferred / Math.max(1, snap.totalBytes)) * 100);
          setUploadProgress(pct);
        },
        async (err) => {
          setUploadStatus('failed');
          await updateMediaAsset(intent.assetId, {
            uploadStatus: 'failed',
            processingStatus: 'failed',
          }).catch(() => undefined);

          const msg = err.message || '';
          if (msg.includes('storage/unauthorized') || msg.includes('storage/unknown') || !intent.gcsConfigured) {
            setUploadError(
              'Cloud Storage upload permission or GCS Transcoder bucket is not enabled yet in Firebase/GCP. Configure Storage rules or GCS_RAW_VIDEOS_BUCKET (see Admin -> System Readiness), or share an external video link instead.'
            );
          } else if (err.code === 'storage/canceled') {
            setUploadStatus('cancelled');
            setUploadError('Upload cancelled.');
          } else {
            setUploadError(err.message || 'Upload failed.');
          }
        },
        async () => {
          const downloadUrl = await getDownloadURL(task.snapshot.ref);
          setUploadedPlaybackUrl(downloadUrl);
          setUploadStatus('ready');
          await updateMediaAsset(intent.assetId, {
            uploadStatus: 'uploaded',
            processingStatus: 'ready',
            playbackUrl: downloadUrl,
          }).catch(() => undefined);
          showToast('Video uploaded and ready to publish.', 'success');
        }
      );
    } catch (err) {
      setUploadStatus('failed');
      setUploadError(err instanceof Error ? err.message : 'Upload validation failed.');
    }
  };

  const handleCancelUpload = () => {
    uploadTaskRef.current?.cancel();
    setUploadStatus('cancelled');
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !categoryId) return;
    if (!title.trim()) {
      showToast('Please enter a video title.', 'error');
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      showToast("You're offline. Your draft is saved locally — reconnect to publish.", 'error');
      return;
    }

    if (mode === 'url' && (!preview || !preview.valid)) {
      showToast('Please validate a safe external video URL first.', 'error');
      return;
    }

    if (mode === 'upload' && (!canPublishUploadedVideo(uploadStatus === 'ready' ? 'ready' : 'selected') || !uploadedPlaybackUrl)) {
      showToast('Uploaded videos can only be published once upload & processing reach ready status.', 'error');
      return;
    }

    setPublishing(true);
    try {
      const now = new Date().toISOString();
      const id = createClientId('vid');
      const tags = tagsInput
        .split(',')
        .map((t) => t.trim().replace(/^#/, '').toLowerCase())
        .filter(Boolean)
        .slice(0, 10);

      const post: VideoPost =
        mode === 'url' && preview
          ? {
              id,
              title: title.trim(),
              description: description.trim() || undefined,
              sourceType: 'external',
              provider: preview.provider,
              originalUrl: preview.normalizedUrl,
              externalVideoId: preview.externalVideoId || undefined,
              embedUrl: preview.embedUrl || undefined,
              thumbnailUrl: thumbnailUrl.trim() || preview.thumbnailUrl || undefined,
              thumbnailAspectRatio: '16:9',
              durationSeconds: preview.durationSeconds || undefined,
              categoryId,
              subcategory: subcategory || undefined,
              tags,
              submittedByUserId: firebaseUser.uid,
              hideSubmitterPublicly: hideSubmitter,
              visibility: 'members',
              processingStatus: 'ready',
              publicationStatus: 'published',
              capabilities: preview.capabilities,
              likesCount: 0,
              savesCount: 0,
              qualifiedViewsCount: 0,
              externalOpensCount: 0,
              totalWatchSeconds: 0,
              createdAt: now,
              updatedAt: now,
              publishedAt: now,
            }
          : {
              id,
              title: title.trim(),
              description: description.trim() || undefined,
              sourceType: 'upload',
              provider: 'direct',
              embedUrl: uploadedPlaybackUrl!,
              mediaAssetId: uploadedAssetId || undefined,
              thumbnailUrl: thumbnailUrl.trim() || undefined,
              thumbnailAspectRatio: videoAspect,
              durationSeconds: videoDuration || undefined,
              categoryId,
              subcategory: subcategory || undefined,
              tags,
              submittedByUserId: firebaseUser.uid,
              hideSubmitterPublicly: hideSubmitter,
              visibility: 'members',
              processingStatus: 'ready',
              publicationStatus: 'published',
              capabilities: {
                embeddable: true,
                reliableDuration: true,
                playbackProgress: true,
                reliableWatchTime: true,
                playbackSpeed: true,
                captions: true,
                pictureInPicture: true,
                fullscreen: true,
                resumable: true,
              },
              likesCount: 0,
              savesCount: 0,
              qualifiedViewsCount: 0,
              externalOpensCount: 0,
              totalWatchSeconds: 0,
              createdAt: now,
              updatedAt: now,
              publishedAt: now,
            };

      await createVideoPost(post);
      try {
        window.localStorage.removeItem(SHARE_DRAFT_KEY);
      } catch {
        // Ignore
      }
      setDraftRestored(false);
      showToast('Video published to xoan!', 'success');
      navigate(`/videos/${id}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to publish video.', 'error');
    } finally {
      setPublishing(false);
    }
  };

  const previewImg = customThumbPreview || thumbnailUrl || preview?.thumbnailUrl || '';

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-[#F5F5F2] tracking-tight">Share Video</h1>
            <p className="text-sm text-[#A0A7B1]">
              Share a video link from another platform or upload an authorized file from your device.
            </p>
          </div>

          <div className="inline-flex p-1 rounded-xl bg-[#15191F] border border-[#2B323C] self-start">
            <button
              type="button"
              onClick={() => setMode('url')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium cursor-pointer xoan-transition ${
                mode === 'url' ? 'bg-[#F07845] text-[#0D0F12]' : 'text-[#A0A7B1] hover:text-[#F5F5F2]'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>External Video URL</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('upload')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium cursor-pointer xoan-transition ${
                mode === 'upload' ? 'bg-[#F07845] text-[#0D0F12]' : 'text-[#A0A7B1] hover:text-[#F5F5F2]'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Device Upload</span>
            </button>
          </div>
        </div>

        {draftRestored && (
          <div className="rounded-xl bg-[#15191F] border border-[#2B323C] px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-[#A0A7B1]">
            <span>Local share draft restored (not yet published to xoan).</span>
            <button
              type="button"
              onClick={discardLocalDraft}
              className="text-[#F07845] hover:underline font-medium cursor-pointer shrink-0"
            >
              Discard Draft
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Submission Form */}
          <form
            onSubmit={handlePublish}
            className="lg:col-span-7 rounded-2xl bg-[#15191F] border border-[#2B323C] p-6 space-y-5"
          >
            {mode === 'url' ? (
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-2.5 sm:items-end">
                  <div className="flex-1 min-w-0">
                    <Input
                      label="Video URL"
                      type="url"
                      placeholder="https://www.youtube.com/watch?v=..."
                      value={urlInput}
                      onChange={(e) => setUrlInput(e.target.value)}
                      error={urlError || undefined}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => void inspectUrl(urlInput)}
                    loading={urlLoading}
                    disabled={!urlInput.trim()}
                    className="sm:self-end"
                  >
                    {urlLoading ? 'Checking...' : 'Fetch Preview'}
                  </Button>
                </div>

                {preview && preview.valid && (
                  <div className="rounded-xl bg-[#0D0F12] border border-[#2B323C] p-3.5 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between text-[#F5F5F2]">
                      <span className="font-medium">
                        Provider: {preview.providerLabel}
                      </span>
                      <span className={preview.capabilities.embeddable ? 'text-[#55B88A]' : 'text-[#E8B65A]'}>
                        {preview.capabilities.embeddable
                          ? 'In-platform playback supported'
                          : 'Opens via external confirmation'}
                      </span>
                    </div>
                    <p className="text-[#A0A7B1]">
                      {preview.capabilities.reliableWatchTime
                        ? 'Full watch-time and 7% qualified view telemetry supported.'
                        : 'Provider does not expose verified playback duration; opens are tracked separately.'}
                    </p>
                  </div>
                )}

                {duplicatePost && (
                  <div className="rounded-xl bg-[#E8B65A]/10 border border-[#E8B65A]/40 p-3.5 flex items-start gap-2.5 text-xs text-[#F5F5F2]">
                    <AlertTriangle className="w-4 h-4 text-[#E8B65A] shrink-0 mt-0.5" />
                    <div>
                      <span className="font-medium">Duplicate URL notice:</span> This video was already shared as &ldquo;{duplicatePost.title}&rdquo;. You can still publish if needed, or{' '}
                      <button
                        type="button"
                        onClick={() => navigate(`/videos/${duplicatePost.id}`)}
                        className="text-[#F07845] underline cursor-pointer"
                      >
                        open existing video
                      </button>
                      .
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-xl border border-dashed border-[#2B323C] bg-[#0D0F12] p-5 text-center space-y-3">
                  <Film className="w-7 h-7 text-[#F07845] mx-auto" />
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-[#F5F5F2]">
                      {videoFile ? videoFile.name : 'Select an authorized video file'}
                    </p>
                    <p className="text-xs text-[#A0A7B1]">
                      MP4, WebM, or MOV up to 500 MiB. Real file headers are verified before upload.
                    </p>
                    {videoFile && (
                      <p className="text-xs font-mono tabular-nums text-[#55B88A]">
                        {formatBytes(videoFile.size)} {videoDuration > 0 ? `· ${formatDuration(videoDuration)}` : ''}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <label className="inline-flex items-center px-3.5 py-2 rounded-lg bg-[#1D232B] hover:bg-[#252D37] border border-[#2B323C] text-xs font-medium text-[#F5F5F2] cursor-pointer">
                      <input
                        type="file"
                        accept=".mp4,.webm,.mov,video/mp4,video/webm,video/quicktime"
                        className="hidden"
                        onChange={(e) => void handleSelectVideoFile(e)}
                      />
                      <span>Choose Video File</span>
                    </label>
                    <label className="inline-flex items-center px-3.5 py-2 rounded-lg bg-[#1D232B] hover:bg-[#252D37] border border-[#2B323C] text-xs font-medium text-[#F5F5F2] cursor-pointer">
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={handleSelectThumbFile}
                      />
                      <span>{customThumbFile ? 'Change Thumbnail' : 'Optional Thumbnail'}</span>
                    </label>
                  </div>
                </div>

                {videoFile && uploadStatus !== 'ready' && (
                  <div className="flex items-center gap-3">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => void handleStartUpload()}
                      disabled={uploadStatus === 'uploading' || uploadStatus === 'validating'}
                    >
                      {uploadStatus === 'uploading'
                        ? `Uploading (${uploadProgress}%)`
                        : uploadStatus === 'validating'
                        ? 'Validating...'
                        : 'Start Upload'}
                    </Button>
                    {uploadStatus === 'uploading' && (
                      <Button type="button" variant="danger" size="sm" onClick={handleCancelUpload}>
                        Cancel
                      </Button>
                    )}
                  </div>
                )}

                {uploadStatus === 'uploading' && (
                  <div className="w-full h-2 rounded-full bg-[#0D0F12] overflow-hidden border border-[#2B323C]">
                    <div
                      className="h-full bg-[#F07845] xoan-transition"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                )}

                {uploadStatus === 'ready' && (
                  <div className="rounded-lg bg-[#55B88A]/10 border border-[#55B88A]/40 p-3 flex items-center gap-2 text-xs text-[#55B88A]">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Upload complete and verified. Ready to publish.</span>
                  </div>
                )}

                {uploadError && (
                  <div className="rounded-lg bg-[#E16A6A]/10 border border-[#E16A6A]/35 p-3 text-xs text-[#F5F5F2] leading-relaxed">
                    {uploadError}
                  </div>
                )}
              </div>
            )}

            <Input
              label="Title"
              required
              maxLength={180}
              placeholder="Give this video a clear, helpful title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                label="Category"
                value={categoryId}
                onChange={(e) => {
                  setCategoryId(e.target.value);
                  setSubcategory('');
                }}
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </Select>

              <Select
                label="Subcategory (optional)"
                value={subcategory}
                onChange={(e) => setSubcategory(e.target.value)}
                disabled={!(activeCat?.subcategories?.length)}
              >
                <option value="">None</option>
                {(activeCat?.subcategories || []).map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </Select>
            </div>

            <Textarea
              label="Description / Notes (optional)"
              rows={3}
              maxLength={3000}
              placeholder="Why is this worth watching?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />

            <Input
              label="Hashtags (comma-separated, optional)"
              placeholder="cinematography, live_session, space"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
            />

            <Input
              label="Thumbnail URL (optional)"
              type="url"
              placeholder="https://..."
              value={thumbnailUrl}
              onChange={(e) => setThumbnailUrl(e.target.value)}
            />

            <label className="flex items-center gap-2.5 text-xs text-[#A0A7B1] cursor-pointer">
              <input
                type="checkbox"
                checked={hideSubmitter}
                onChange={(e) => setHideSubmitter(e.target.checked)}
                className="w-4 h-4 accent-[#F07845]"
              />
              <span>Hide my name publicly on this video card (recommended)</span>
            </label>

            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={
                publishing ||
                (mode === 'url' && (!preview || !preview.valid)) ||
                (mode === 'upload' && uploadStatus !== 'ready')
              }
            >
              {publishing ? 'Publishing...' : 'Publish to xoan'}
            </Button>
          </form>

          {/* Realistic 16:9 Live Card Preview */}
          <aside className="lg:col-span-5 space-y-3 lg:sticky lg:top-24">
            <h2 className="text-sm font-medium text-[#A0A7B1]">Live Card Preview</h2>
            <div className="rounded-xl bg-[#15191F] border border-[#2B323C] overflow-hidden">
              <MediaErrorBoundary>
                <VideoThumbnail
                  src={previewImg}
                  title={title || 'Thumbnail preview'}
                  provider={mode === 'url' && preview ? preview.provider : 'direct'}
                  durationSeconds={mode === 'url' ? preview?.durationSeconds ?? undefined : videoDuration}
                  embeddable={mode === 'url' ? preview?.capabilities.embeddable ?? true : true}
                  showHoverPlay={false}
                />
              </MediaErrorBoundary>
              <div className="p-4 space-y-2">
                <div className="text-sm font-semibold text-[#F5F5F2] line-clamp-2">
                  {title.trim() || 'Your video title appears here'}
                </div>
                <div className="text-xs text-[#A0A7B1] flex items-center gap-1.5">
                  <span>{activeCat?.name || 'Category'}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {mode === 'url'
                      ? preview
                        ? formatProviderName(preview.provider)
                        : 'External URL'
                      : 'Uploaded Video'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Just now</span>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}
