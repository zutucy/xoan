/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

export type UserRole = 'owner' | 'admin' | 'member';
export type AccountStatus = 'active' | 'suspended' | 'deleted';

export const OWNER_EMAIL = 'zutucy@gmail.com';
export const MAX_ACTIVE_ADMINS = 2;

export function isAdminRole(role?: string | null): boolean {
  return role === 'owner' || role === 'admin';
}

export function canManageAdmins(role?: string | null): boolean {
  return role === 'owner';
}

export function canCreateAdditionalAdmin(params: {
  actorRole: UserRole;
  activeAdminsCount: number;
}): { allowed: boolean; reason?: string } {
  if (params.actorRole !== 'owner') {
    return { allowed: false, reason: 'Only the Owner Administrator can add or revoke administrators.' };
  }
  if (params.activeAdminsCount >= MAX_ACTIVE_ADMINS) {
    return { allowed: false, reason: `Maximum of ${MAX_ACTIVE_ADMINS} active administrators already reached.` };
  }
  return { allowed: true };
}

export function canEditVideoPost(params: {
  actorUid: string;
  actorRole: UserRole;
  postOwnerUid: string;
}): boolean {
  return params.actorUid === params.postOwnerUid;
}

export function canDeleteVideoPost(params: {
  actorUid: string;
  actorRole: UserRole;
  postOwnerUid: string;
}): boolean {
  return params.actorUid === params.postOwnerUid || isAdminRole(params.actorRole);
}

export function sanitizePublicVideoPost<T extends { submittedByUserId?: string; hideSubmitterPublicly?: boolean }>(
  post: T,
  viewerUid: string,
  viewerRole: UserRole
): Omit<T, 'submittedByUserId'> & { isOwner: boolean; submittedByUserId?: string } {
  const isOwner = Boolean(post.submittedByUserId && post.submittedByUserId === viewerUid);
  const canSeeSubmitter = isOwner || isAdminRole(viewerRole) || post.hideSubmitterPublicly === false;
  const copy = { ...post, isOwner };
  if (!canSeeSubmitter) {
    delete copy.submittedByUserId;
  }
  return copy;
}
