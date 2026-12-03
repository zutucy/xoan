/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import type { UserRole, AccountStatus } from '../lib/domain/permissions';
import type { VideoCapabilities, VideoProviderId } from '../lib/domain/videoProviders';
import type { InvitationStatus, InvitationType } from '../lib/domain/invitations';
import type { UploadLifecycleStatus } from '../lib/domain/uploads';

export interface UserPreferences {
  defaultPlaybackSpeed: number;
  autoplayNext: boolean;
  resumePlayback: boolean;
  reducedMotion: boolean;
  compactDensity: boolean;
  notifyAnnouncements: boolean;
  notifyMilestones: boolean;
  notifySecurity: boolean;
  interestCategories: string[];
  dismissedRecommendationIds?: string[];
}

export interface UserPrivacySettings {
  hideSubmitterPublicly: boolean;
  showPersonalAnalytics: boolean;
  retainSearchHistory: boolean;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  username: string;
  bio?: string;
  avatarUrl?: string;
  role: UserRole;
  status: AccountStatus;
  mustChangePassword?: boolean;
  recoveredFromUid?: string;
  recoveredToUid?: string;
  recoveryDigest?: string;
  preferences?: UserPreferences;
  privacy?: UserPrivacySettings;
  createdAt: string;
  updatedAt: string;
}

export interface LegalDocumentRecord {
  id: 'terms' | 'privacy' | 'copyright';
  docType: 'terms' | 'privacy' | 'copyright';
  title: string;
  version: string;
  effectiveDate: string;
  updatedAt: string;
}

export interface LegalAcceptanceRecord {
  id: string;
  userId: string;
  docType: 'terms' | 'privacy';
  version: string;
  acceptedAt: string;
}

export interface UserPrivateInfo {
  uid: string;
  email?: string;
  recoveryNote?: string;
  timezone?: string;
  updatedAt: string;
}

export interface AdminRecord {
  uid: string;
  email: string;
  role: 'owner' | 'admin';
  status: 'active' | 'revoked';
  mustChangePassword?: boolean;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminConfig {
  maxAdmins: number;
  activeAdminCount: number;
  ownerEmail: string;
  idleThresholdSeconds?: number;
  qualifiedViewRatio?: number;
  updatedAt: string;
}

export interface InvitationRecord {
  id: string;
  codeDigest: string;
  type: InvitationType;
  targetUid?: string;
  note?: string;
  status: InvitationStatus;
  createdByUid: string;
  redeemedByUid?: string;
  expiresAt: string;
  createdAt: string;
  redeemedAt?: string;
}

export interface CategoryRecord {
  id: string;
  name: string;
  slug: string;
  description?: string;
  subcategories?: string[];
  order: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VideoPost {
  id: string;
  title: string;
  description?: string;
  sourceType: 'external' | 'upload';
  provider: VideoProviderId;
  originalUrl?: string;
  externalVideoId?: string;
  embedUrl?: string;
  mediaAssetId?: string;
  thumbnailUrl?: string;
  thumbnailAspectRatio?: string;
  durationSeconds?: number;
  categoryId: string;
  subcategory?: string;
  tags?: string[];
  submittedByUserId: string;
  hideSubmitterPublicly?: boolean;
  visibility: 'members' | 'unlisted' | 'removed';
  processingStatus: 'uploading' | 'uploaded' | 'processing' | 'ready' | 'failed' | 'cancelled';
  publicationStatus: 'published' | 'draft' | 'removed';
  capabilities?: VideoCapabilities;
  likesCount?: number;
  savesCount?: number;
  qualifiedViewsCount?: number;
  externalOpensCount?: number;
  totalWatchSeconds?: number;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

export interface MediaAssetRecord {
  id: string;
  ownerUserId: string;
  mediaType: 'video' | 'image';
  storageProvider: 'gcs' | 'firebase_storage' | 'inline_preview';
  objectKey?: string;
  originalFilename?: string;
  mimeType: string;
  fileSizeBytes: number;
  width?: number;
  height?: number;
  durationSeconds?: number;
  aspectRatio?: string;
  uploadStatus: UploadLifecycleStatus;
  processingStatus: 'pending' | 'processing' | 'ready' | 'failed' | 'cancelled';
  playbackUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SavedVideoRecord {
  videoId: string;
  userId: string;
  watchLater?: boolean;
  createdAt: string;
}

export interface PinnedVideoRecord {
  videoId: string;
  userId: string;
  createdAt: string;
}

export interface WatchHistoryRecord {
  videoId: string;
  userId: string;
  lastPositionSeconds: number;
  durationSeconds?: number;
  progressPercent: number;
  verifiedWatchSeconds: number;
  completed: boolean;
  removedFromContinue?: boolean;
  lastWatchedAt: string;
  updatedAt: string;
}

export interface CollectionRecord {
  id: string;
  userId: string;
  name: string;
  description?: string;
  coverUrl?: string;
  videoIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface SearchHistoryRecord {
  id: string;
  userId: string;
  query: string;
  createdAt: string;
}

export interface DailyStatRecord {
  dateKey: string;
  userId: string;
  activeSeconds: number;
  watchSeconds: number;
  videosWatched?: number;
  qualifiedViews?: number;
  videosShared?: number;
  updatedAt: string;
}

export interface PersonalRecordEntry {
  id: string;
  userId: string;
  monthKey: string;
  activeSeconds: number;
  previousRecordSeconds?: number;
  previousRecordMonth?: string;
  dismissed: boolean;
  createdAt: string;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  type: 'security' | 'invitation' | 'milestone' | 'announcement' | 'moderation';
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface ReportRecord {
  id: string;
  videoId: string;
  reporterUid: string;
  reason: 'broken_link' | 'inappropriate' | 'spam' | 'copyright' | 'misleading' | 'other';
  details?: string;
  status: 'open' | 'reviewing' | 'resolved' | 'dismissed';
  resolvedByUid?: string;
  resolutionNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorUid: string;
  actorEmail?: string;
  action: string;
  targetType: string;
  targetId: string;
  result: 'success' | 'failure' | 'denied';
  summary?: string;
  createdAt: string;
}
