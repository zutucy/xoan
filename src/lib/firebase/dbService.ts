/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './client';
import type {
  AdminConfig,
  AdminRecord,
  AuditLogRecord,
  CategoryRecord,
  CollectionRecord,
  DailyStatRecord,
  InvitationRecord,
  LegalAcceptanceRecord,
  LegalDocumentRecord,
  MediaAssetRecord,
  NotificationRecord,
  PersonalRecordEntry,
  PinnedVideoRecord,
  ReportRecord,
  SavedVideoRecord,
  SearchHistoryRecord,
  UserPrivateInfo,
  UserProfile,
  VideoPost,
  WatchHistoryRecord,
} from '../../types/xoan';
import { evaluateInvitationStatus } from '../domain/invitations';
import {
  QUALIFIED_VIEW_THRESHOLD,
  buildQualifiedViewId,
  evaluateMonthlyPersonalRecord,
} from '../domain/analytics';
import { MAX_ACTIVE_ADMINS, OWNER_EMAIL } from '../domain/permissions';
import { LEGAL_DOC_LIST, LEGAL_VERSION } from '../legal/legalContent';

function omitUndefined<T extends object>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out as T;
}

export function createClientId(prefix = ''): string {
  const raw =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return prefix ? `${prefix}_${raw}` : raw;
}

export const DEFAULT_USER_PREFERENCES = {
  defaultPlaybackSpeed: 1,
  autoplayNext: false,
  resumePlayback: true,
  reducedMotion: false,
  compactDensity: false,
  notifyAnnouncements: true,
  notifyMilestones: true,
  notifySecurity: true,
  interestCategories: [] as string[],
  dismissedRecommendationIds: [] as string[],
};

export const DEFAULT_USER_PRIVACY = {
  hideSubmitterPublicly: true,
  showPersonalAnalytics: true,
  retainSearchHistory: true,
};

const DEFAULT_CATEGORIES: Array<Omit<CategoryRecord, 'createdAt' | 'updatedAt'>> = [
  {
    id: 'cat_cinema',
    name: 'Film & Cinema',
    slug: 'film-cinema',
    description: 'Short films, cinematography, director breakdowns, and indie storytelling.',
    subcategories: ['Short Films', 'Cinematography', 'Animation', 'Essays'],
    order: 1,
    isActive: true,
  },
  {
    id: 'cat_music',
    name: 'Music & Live',
    slug: 'music-live',
    description: 'Live sessions, studio performances, sound design, and music videos.',
    subcategories: ['Live Sessions', 'Electronic', 'Acoustic', 'Production'],
    order: 2,
    isActive: true,
  },
  {
    id: 'cat_tech',
    name: 'Tech & Craft',
    slug: 'tech-craft',
    description: 'Engineering deep dives, creative coding, hardware builds, and design tools.',
    subcategories: ['Software', 'Hardware', 'Design', 'AI & Systems'],
    order: 3,
    isActive: true,
  },
  {
    id: 'cat_documentary',
    name: 'Documentary',
    slug: 'documentary',
    description: 'Mini-documentaries, investigative pieces, history, and profiles.',
    subcategories: ['History', 'Culture', 'Biographies', 'Investigative'],
    order: 4,
    isActive: true,
  },
  {
    id: 'cat_nature',
    name: 'Nature & Travel',
    slug: 'nature-travel',
    description: 'Expeditions, wildlife, scenic landscapes, and architectural walks.',
    subcategories: ['Expeditions', 'Wildlife', 'City Walks', 'Aerial'],
    order: 5,
    isActive: true,
  },
  {
    id: 'cat_comedy',
    name: 'Comedy & Shorts',
    slug: 'comedy-shorts',
    description: 'Sketches, stand-up clips, clever edits, and memorable internet gems.',
    subcategories: ['Sketches', 'Stand-up', 'Clever Edits'],
    order: 6,
    isActive: true,
  },
  {
    id: 'cat_art',
    name: 'Art & Design',
    slug: 'art-design',
    description: 'Illustration, motion design, sculpture, photography, and visual art.',
    subcategories: ['Motion', 'Illustration', 'Photography', 'Architecture'],
    order: 7,
    isActive: true,
  },
  {
    id: 'cat_science',
    name: 'Science & Ideas',
    slug: 'science-ideas',
    description: 'Physics, space, psychology, math explainers, and thoughtful talks.',
    subcategories: ['Space', 'Physics', 'Talks', 'Explainers'],
    order: 8,
    isActive: true,
  },
];

// --- Admin & Owner Bootstrap ---

export async function getAdminRecord(uid: string): Promise<AdminRecord | null> {
  const path = `admins/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists() ? (snap.data() as AdminRecord) : null;
  } catch (err) {
    // Expected for normal members when reading their own non-existent admin doc
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('Missing or insufficient permissions')) {
      return null;
    }
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function ensureOwnerBootstrapped(params: {
  uid: string;
  email: string;
}): Promise<{ admin: AdminRecord | null; profile: UserProfile | null }> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const now = new Date().toISOString();
  let admin = await getAdminRecord(params.uid);

  if (!admin && normalizedEmail === OWNER_EMAIL) {
    const ownerRecord: AdminRecord = {
      uid: params.uid,
      email: normalizedEmail,
      role: 'owner',
      status: 'active',
      mustChangePassword: false,
      createdBy: params.uid,
      createdAt: now,
      updatedAt: now,
    };
    try {
      await setDoc(doc(db, 'admins', params.uid), ownerRecord);
      await setDoc(
        doc(db, 'adminConfig', 'system'),
        {
          maxAdmins: MAX_ACTIVE_ADMINS,
          activeAdminCount: 1,
          ownerEmail: OWNER_EMAIL,
          idleThresholdSeconds: 60,
          qualifiedViewRatio: QUALIFIED_VIEW_THRESHOLD,
          updatedAt: now,
        },
        { merge: true }
      );
      admin = ownerRecord;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `admins/${params.uid}`);
    }
  }

  if (!admin || admin.status !== 'active') {
    return { admin: null, profile: null };
  }

  let profile = await getUserProfile(params.uid);
  if (!profile) {
    const defaultProfile: UserProfile = {
      uid: params.uid,
      displayName: admin.role === 'owner' ? 'Platform Owner' : 'Administrator',
      username: admin.role === 'owner' ? 'xoan_owner' : `xoan_admin_${params.uid.slice(0, 6).toLowerCase()}`,
      bio: 'xoan platform administrator',
      role: admin.role,
      status: 'active',
      mustChangePassword: Boolean(admin.mustChangePassword),
      preferences: DEFAULT_USER_PREFERENCES,
      privacy: DEFAULT_USER_PRIVACY,
      createdAt: now,
      updatedAt: now,
    };
    try {
      await setDoc(doc(db, 'users', params.uid), omitUndefined(defaultProfile));
      profile = defaultProfile;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${params.uid}`);
    }
  }

  if (admin.role === 'owner') {
    await seedDefaultCategoriesIfEmpty().catch(() => []);
  }

  return { admin, profile };
}

export async function getAdminConfig(): Promise<AdminConfig | null> {
  const path = 'adminConfig/system';
  try {
    const snap = await getDoc(doc(db, 'adminConfig', 'system'));
    return snap.exists() ? (snap.data() as AdminConfig) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function listAdmins(): Promise<AdminRecord[]> {
  const path = 'admins';
  try {
    const snap = await getDocs(collection(db, 'admins'));
    return snap.docs.map((d) => d.data() as AdminRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function reserveSecondAdminAccount(params: {
  ownerUid: string;
  targetUid: string;
  targetEmail: string;
  displayName: string;
  username: string;
}): Promise<void> {
  const now = new Date().toISOString();
  try {
    await runTransaction(db, async (tx) => {
      const configRef = doc(db, 'adminConfig', 'system');
      const configSnap = await tx.get(configRef);
      const currentCount = configSnap.exists() ? Number(configSnap.data().activeAdminCount || 1) : 1;
      if (currentCount >= MAX_ACTIVE_ADMINS) {
        throw new Error(`Maximum of ${MAX_ACTIVE_ADMINS} active administrators already reached.`);
      }

      const adminRef = doc(db, 'admins', params.targetUid);
      const adminSnap = await tx.get(adminRef);
      if (adminSnap.exists() && adminSnap.data().status === 'active') {
        throw new Error('This account is already an active administrator.');
      }

      tx.set(adminRef, {
        uid: params.targetUid,
        email: params.targetEmail.trim().toLowerCase(),
        role: 'admin',
        status: 'active',
        mustChangePassword: true,
        createdBy: params.ownerUid,
        createdAt: now,
        updatedAt: now,
      } satisfies AdminRecord);

      tx.set(doc(db, 'users', params.targetUid), {
        uid: params.targetUid,
        displayName: params.displayName.trim(),
        username: params.username.trim().toLowerCase(),
        role: 'admin',
        status: 'active',
        mustChangePassword: true,
        preferences: DEFAULT_USER_PREFERENCES,
        privacy: DEFAULT_USER_PRIVACY,
        createdAt: now,
        updatedAt: now,
      } satisfies UserProfile);

      tx.set(configRef, {
        maxAdmins: MAX_ACTIVE_ADMINS,
        activeAdminCount: currentCount + 1,
        ownerEmail: OWNER_EMAIL,
        idleThresholdSeconds: 60,
        qualifiedViewRatio: QUALIFIED_VIEW_THRESHOLD,
        updatedAt: now,
      } satisfies AdminConfig);
    });
  } catch (err) {
    if (err instanceof Error && (err.message.includes('Maximum') || err.message.includes('already'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, 'admins');
  }
}

export async function revokeSecondAdminAccount(targetUid: string): Promise<void> {
  const now = new Date().toISOString();
  try {
    await runTransaction(db, async (tx) => {
      const adminRef = doc(db, 'admins', targetUid);
      const adminSnap = await tx.get(adminRef);
      if (!adminSnap.exists()) return;
      const adminData = adminSnap.data() as AdminRecord;
      if (adminData.role === 'owner') {
        throw new Error('The Owner Administrator cannot be revoked.');
      }

      tx.update(adminRef, { status: 'revoked', updatedAt: now });
      const configRef = doc(db, 'adminConfig', 'system');
      const configSnap = await tx.get(configRef);
      const currentCount = configSnap.exists() ? Number(configSnap.data().activeAdminCount || 2) : 2;
      tx.set(
        configRef,
        {
          maxAdmins: MAX_ACTIVE_ADMINS,
          activeAdminCount: Math.max(1, currentCount - 1),
          ownerEmail: OWNER_EMAIL,
          updatedAt: now,
        },
        { merge: true }
      );
    });
  } catch (err) {
    if (err instanceof Error && err.message.includes('Owner')) throw err;
    handleFirestoreError(err, OperationType.UPDATE, `admins/${targetUid}`);
  }
}

export async function markAdminPasswordChanged(uid: string): Promise<void> {
  const now = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'users', uid), { mustChangePassword: false, updatedAt: now });
    const adminSnap = await getDoc(doc(db, 'admins', uid));
    if (adminSnap.exists() && adminSnap.data().role === 'owner') {
      await updateDoc(doc(db, 'admins', uid), { mustChangePassword: false, updatedAt: now });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

// --- Users & Profiles ---

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function listAllUsersAdmin(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const snap = await getDocs(collection(db, 'users'));
    return snap.docs
      .map((d) => d.data() as UserProfile)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      'displayName' | 'username' | 'bio' | 'avatarUrl' | 'preferences' | 'privacy' | 'mustChangePassword'
    >
  >
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(
      doc(db, 'users', uid),
      omitUndefined({
        ...updates,
        updatedAt: new Date().toISOString(),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateUserStatusAdmin(uid: string, status: 'active' | 'suspended' | 'deleted'): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      status,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveUserPrivateInfo(uid: string, info: Partial<UserPrivateInfo>): Promise<void> {
  const path = `users/${uid}/private/info`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'private', 'info'),
      omitUndefined({
        uid,
        email: info.email,
        recoveryNote: info.recoveryNote,
        timezone: info.timezone,
        updatedAt: new Date().toISOString(),
      }),
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function getUserPrivateInfo(uid: string): Promise<UserPrivateInfo | null> {
  const path = `users/${uid}/private/info`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
    return snap.exists() ? (snap.data() as UserPrivateInfo) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function deleteOwnAccountAndPersonalData(uid: string): Promise<void> {
  const subcollections = ['savedVideos', 'pinnedVideos', 'watchHistory', 'collections', 'searchHistory', 'dailyStats', 'notifications', 'private'];
  try {
    for (const sub of subcollections) {
      const snap = await getDocs(collection(db, 'users', uid, sub));
      if (!snap.empty) {
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }
    await deleteDoc(doc(db, 'users', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
  }
}

// --- Invitations ---

export async function createInvitationRecord(record: InvitationRecord): Promise<void> {
  const path = `invitations/${record.codeDigest}`;
  try {
    await setDoc(doc(db, 'invitations', record.codeDigest), omitUndefined(record));
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function listInvitationsAdmin(): Promise<InvitationRecord[]> {
  const path = 'invitations';
  try {
    const snap = await getDocs(collection(db, 'invitations'));
    return snap.docs
      .map((d) => d.data() as InvitationRecord)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function revokeInvitationAdmin(codeDigest: string): Promise<void> {
  const path = `invitations/${codeDigest}`;
  try {
    await updateDoc(doc(db, 'invitations', codeDigest), { status: 'revoked' });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function checkInvitationByDigest(codeDigest: string): Promise<{
  valid: boolean;
  record?: InvitationRecord;
  reason?: string;
}> {
  const path = `invitations/${codeDigest}`;
  try {
    const snap = await getDoc(doc(db, 'invitations', codeDigest));
    if (!snap.exists()) {
      return { valid: false, reason: 'Invalid invitation code. Please double-check the 7 digits.' };
    }
    const record = snap.data() as InvitationRecord;
    const statusCheck = evaluateInvitationStatus(record);
    if (!statusCheck.valid) {
      return { valid: false, record, reason: statusCheck.reason };
    }
    return { valid: true, record };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function redeemInvitationAndCreateProfile(params: {
  codeDigest: string;
  uid: string;
  displayName: string;
  username: string;
  bio?: string;
  avatarUrl?: string;
}): Promise<UserProfile> {
  const now = new Date().toISOString();
  const profile: UserProfile = omitUndefined({
    uid: params.uid,
    displayName: params.displayName.trim(),
    username: params.username.trim().toLowerCase(),
    bio: params.bio?.trim() || undefined,
    avatarUrl: params.avatarUrl?.trim() || undefined,
    role: 'member' as const,
    status: 'active' as const,
    preferences: DEFAULT_USER_PREFERENCES,
    privacy: DEFAULT_USER_PRIVACY,
    createdAt: now,
    updatedAt: now,
  });

  try {
    await runTransaction(db, async (tx) => {
      const invRef = doc(db, 'invitations', params.codeDigest);
      const invSnap = await tx.get(invRef);
      if (!invSnap.exists()) {
        throw new Error('Invitation code not found.');
      }
      const inv = invSnap.data() as InvitationRecord;
      const evalResult = evaluateInvitationStatus(inv);
      if (!evalResult.valid) {
        throw new Error(evalResult.reason || 'Invitation code is no longer valid.');
      }

      tx.update(invRef, {
        status: 'redeemed',
        redeemedByUid: params.uid,
        redeemedAt: now,
      });

      const userRef = doc(db, 'users', params.uid);
      tx.set(userRef, profile);
    });
    return profile;
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('Invitation') || err.message.includes('used') || err.message.includes('expired') || err.message.includes('revoked'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `invitations/${params.codeDigest}`);
  }
}

export async function redeemRecoveryInvitationAndRestoreAccount(params: {
  codeDigest: string;
  uid: string;
}): Promise<UserProfile> {
  const now = new Date().toISOString();
  let targetUid = '';

  try {
    await runTransaction(db, async (tx) => {
      const invRef = doc(db, 'invitations', params.codeDigest);
      const invSnap = await tx.get(invRef);
      if (!invSnap.exists()) {
        throw new Error('Recovery code not found.');
      }
      const inv = invSnap.data() as InvitationRecord;
      const evalResult = evaluateInvitationStatus(inv);
      if (!evalResult.valid) {
        throw new Error(evalResult.reason || 'Recovery code is no longer valid.');
      }
      if (inv.type !== 'recovery' || !inv.targetUid) {
        throw new Error('This invitation code is not linked to an existing member recovery.');
      }
      targetUid = inv.targetUid;

      tx.update(invRef, {
        status: 'redeemed',
        redeemedByUid: params.uid,
        redeemedAt: now,
      });

      const placeholderProfile: UserProfile = {
        uid: params.uid,
        displayName: 'Restoring Member',
        username: `restoring_${params.uid.slice(0, 8).toLowerCase()}`,
        role: 'member',
        status: 'active',
        recoveredFromUid: targetUid,
        recoveryDigest: params.codeDigest,
        preferences: DEFAULT_USER_PREFERENCES,
        privacy: DEFAULT_USER_PRIVACY,
        createdAt: now,
        updatedAt: now,
      };
      tx.set(doc(db, 'users', params.uid), omitUndefined(placeholderProfile));
    });

    if (targetUid === params.uid) {
      const existingSelf = await getUserProfile(params.uid);
      if (existingSelf) return existingSelf;
    }

    // Copy original member profile & private libraries into the recovered device session
    const sourceSnap = await getDoc(doc(db, 'users', targetUid));
    if (!sourceSnap.exists()) {
      throw new Error('Original member profile could not be located.');
    }
    const sourceProfile = sourceSnap.data() as UserProfile;
    if (sourceProfile.role !== 'member') {
      throw new Error('Recovery codes only apply to member accounts.');
    }

    const restoredProfile: UserProfile = omitUndefined({
      uid: params.uid,
      displayName: sourceProfile.displayName,
      username: sourceProfile.username,
      bio: sourceProfile.bio,
      avatarUrl: sourceProfile.avatarUrl,
      role: 'member' as const,
      status: 'active' as const,
      recoveredFromUid: targetUid,
      recoveryDigest: params.codeDigest,
      preferences: sourceProfile.preferences ?? DEFAULT_USER_PREFERENCES,
      privacy: sourceProfile.privacy ?? DEFAULT_USER_PRIVACY,
      createdAt: sourceProfile.createdAt,
      updatedAt: now,
    });

    await setDoc(doc(db, 'users', params.uid), restoredProfile);

    // Copy user-scoped subcollections cleanly
    const subcollectionsWithUserId = [
      'savedVideos',
      'pinnedVideos',
      'watchHistory',
      'collections',
      'dailyStats',
      'personalRecords',
    ] as const;

    for (const sub of subcollectionsWithUserId) {
      const subSnap = await getDocs(collection(db, 'users', targetUid, sub));
      if (!subSnap.empty) {
        const batch = writeBatch(db);
        subSnap.docs.forEach((d) => {
          const data = d.data() as Record<string, unknown>;
          batch.set(doc(db, 'users', params.uid, sub, d.id), {
            ...data,
            userId: params.uid,
          });
        });
        await batch.commit();
      }
    }

    const privSnap = await getDocs(collection(db, 'users', targetUid, 'private'));
    if (!privSnap.empty) {
      const batch = writeBatch(db);
      privSnap.docs.forEach((d) => {
        const data = d.data() as Record<string, unknown>;
        batch.set(doc(db, 'users', params.uid, 'private', d.id), {
          ...data,
          uid: params.uid,
          updatedAt: now,
        });
      });
      await batch.commit();
    }

    // Mark superseded UID profile deleted with pointer so zero duplicate active member records exist
    await updateDoc(doc(db, 'users', targetUid), {
      status: 'deleted',
      recoveredToUid: params.uid,
      updatedAt: now,
    });

    return restoredProfile;
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('Recovery') ||
        err.message.includes('Invitation') ||
        err.message.includes('used') ||
        err.message.includes('expired') ||
        err.message.includes('revoked') ||
        err.message.includes('member'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `invitations/${params.codeDigest}`);
  }
}

// --- Categories ---

export async function seedDefaultCategoriesIfEmpty(): Promise<CategoryRecord[]> {
  const path = 'categories';
  try {
    const snap = await getDocs(collection(db, 'categories'));
    if (!snap.empty) {
      return snap.docs
        .map((d) => d.data() as CategoryRecord)
        .sort((a, b) => a.order - b.order);
    }
    const now = new Date().toISOString();
    const batch = writeBatch(db);
    const seeded: CategoryRecord[] = DEFAULT_CATEGORIES.map((c) => ({
      ...c,
      createdAt: now,
      updatedAt: now,
    }));
    seeded.forEach((cat) => {
      batch.set(doc(db, 'categories', cat.id), cat);
    });
    await batch.commit();
    return seeded;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function listCategories(includeInactive = false): Promise<CategoryRecord[]> {
  const path = 'categories';
  try {
    const snap = await getDocs(collection(db, 'categories'));
    const all = snap.docs
      .map((d) => d.data() as CategoryRecord)
      .sort((a, b) => a.order - b.order);
    return includeInactive ? all : all.filter((c) => c.isActive);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function upsertCategoryAdmin(cat: CategoryRecord): Promise<void> {
  const path = `categories/${cat.id}`;
  try {
    await setDoc(doc(db, 'categories', cat.id), omitUndefined(cat));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// --- Videos ---

export async function listPublishedVideos(maxItems = 120): Promise<VideoPost[]> {
  const path = 'videos';
  try {
    const q = query(
      collection(db, 'videos'),
      where('visibility', '==', 'members'),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as VideoPost)
      .filter((v) => v.publicationStatus === 'published')
      .sort((a, b) => (b.publishedAt || b.createdAt).localeCompare(a.publishedAt || a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function listOwnVideos(uid: string): Promise<VideoPost[]> {
  const path = 'videos';
  try {
    const q = query(
      collection(db, 'videos'),
      where('visibility', 'in', ['members', 'unlisted']),
      where('submittedByUserId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as VideoPost)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function listAllVideosAdmin(): Promise<VideoPost[]> {
  const path = 'videos';
  try {
    const snap = await getDocs(collection(db, 'videos'));
    return snap.docs
      .map((d) => d.data() as VideoPost)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function getVideoById(videoId: string): Promise<VideoPost | null> {
  const path = `videos/${videoId}`;
  try {
    const snap = await getDoc(doc(db, 'videos', videoId));
    return snap.exists() ? (snap.data() as VideoPost) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function findDuplicateVideoByUrl(normalizedUrl: string): Promise<VideoPost | null> {
  const path = 'videos';
  try {
    const q = query(
      collection(db, 'videos'),
      where('visibility', '==', 'members'),
      where('originalUrl', '==', normalizedUrl),
      limit(1)
    );
    const snap = await getDocs(q);
    return snap.empty ? null : (snap.docs[0].data() as VideoPost);
  } catch {
    return null;
  }
}

export async function createVideoPost(video: VideoPost): Promise<void> {
  const path = `videos/${video.id}`;
  try {
    await setDoc(doc(db, 'videos', video.id), omitUndefined(video));
    // Increment daily videosShared count
    const dateKey = new Date().toISOString().slice(0, 10);
    const statRef = doc(db, 'users', video.submittedByUserId, 'dailyStats', dateKey);
    const now = new Date().toISOString();
    await setDoc(
      statRef,
      {
        dateKey,
        userId: video.submittedByUserId,
        activeSeconds: increment(0),
        watchSeconds: increment(0),
        videosShared: increment(1),
        updatedAt: now,
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateVideoPost(
  videoId: string,
  updates: Partial<
    Pick<
      VideoPost,
      'title' | 'description' | 'categoryId' | 'subcategory' | 'tags' | 'thumbnailUrl' | 'thumbnailAspectRatio' | 'visibility' | 'publicationStatus' | 'processingStatus' | 'publishedAt'
    >
  >
): Promise<void> {
  const path = `videos/${videoId}`;
  try {
    await updateDoc(
      doc(db, 'videos', videoId),
      omitUndefined({
        ...updates,
        updatedAt: new Date().toISOString(),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteVideoPost(videoId: string): Promise<void> {
  const path = `videos/${videoId}`;
  try {
    await deleteDoc(doc(db, 'videos', videoId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function incrementExternalOpen(videoId: string): Promise<void> {
  const path = `videos/${videoId}`;
  try {
    await updateDoc(doc(db, 'videos', videoId), {
      externalOpensCount: increment(1),
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// --- Likes, Saves, Pins ---

export async function listUserLikedVideoIds(uid: string): Promise<Set<string>> {
  const path = 'videoLikes';
  try {
    const q = query(collection(db, 'videoLikes'), where('userId', '==', uid));
    const snap = await getDocs(q);
    return new Set(snap.docs.map((d) => String(d.data().videoId)));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function toggleVideoLike(videoId: string, uid: string, currentlyLiked: boolean): Promise<boolean> {
  const likeId = `${videoId}_${uid}`;
  const path = `videoLikes/${likeId}`;
  const now = new Date().toISOString();
  try {
    const finalState = await runTransaction(db, async (tx) => {
      const likeRef = doc(db, 'videoLikes', likeId);
      const videoRef = doc(db, 'videos', videoId);
      const [likeSnap, videoSnap] = await Promise.all([tx.get(likeRef), tx.get(videoRef)]);
      if (!videoSnap.exists() || videoSnap.data()?.visibility === 'removed') return false;
      const currentLikes = Number(videoSnap.data()?.likesCount || 0);
      if (currentlyLiked && likeSnap.exists()) {
        tx.delete(likeRef);
        tx.update(videoRef, { likesCount: Math.max(0, currentLikes - 1), updatedAt: now });
        return false;
      }
      if (!currentlyLiked && !likeSnap.exists()) {
        tx.set(likeRef, { videoId, userId: uid, createdAt: now });
        tx.update(videoRef, { likesCount: currentLikes + 1, updatedAt: now });
        return true;
      }
      return likeSnap.exists();
    });
    return finalState;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function listSavedVideos(uid: string): Promise<SavedVideoRecord[]> {
  const path = `users/${uid}/savedVideos`;
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'savedVideos'));
    return snap.docs
      .map((d) => d.data() as SavedVideoRecord)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function toggleSavedVideo(
  uid: string,
  videoId: string,
  options: { currentlySaved: boolean; watchLater?: boolean }
): Promise<boolean> {
  const path = `users/${uid}/savedVideos/${videoId}`;
  const now = new Date().toISOString();
  try {
    const finalSaved = await runTransaction(db, async (tx) => {
      const saveRef = doc(db, 'users', uid, 'savedVideos', videoId);
      const videoRef = doc(db, 'videos', videoId);
      const [saveSnap, videoSnap] = await Promise.all([tx.get(saveRef), tx.get(videoRef)]);
      const currentSaves = Number(videoSnap.data()?.savesCount || 0);

      if (options.currentlySaved && options.watchLater === undefined) {
        if (saveSnap.exists()) {
          tx.delete(saveRef);
          if (videoSnap.exists()) {
            tx.update(videoRef, { savesCount: Math.max(0, currentSaves - 1), updatedAt: now });
          }
        }
        return false;
      }

      const nextWatchLater =
        options.watchLater !== undefined
          ? options.watchLater
          : Boolean(saveSnap.data()?.watchLater ?? false);

      tx.set(
        saveRef,
        omitUndefined({
          videoId,
          userId: uid,
          watchLater: nextWatchLater,
          createdAt: saveSnap.exists() ? String(saveSnap.data()?.createdAt || now) : now,
        })
      );

      if (!saveSnap.exists() && videoSnap.exists()) {
        tx.update(videoRef, { savesCount: currentSaves + 1, updatedAt: now });
      }
      return true;
    });
    return finalSaved;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function listPinnedVideos(uid: string): Promise<PinnedVideoRecord[]> {
  const path = `users/${uid}/pinnedVideos`;
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'pinnedVideos'));
    return snap.docs
      .map((d) => d.data() as PinnedVideoRecord)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function togglePinnedVideo(uid: string, videoId: string, currentlyPinned: boolean): Promise<boolean> {
  const path = `users/${uid}/pinnedVideos/${videoId}`;
  try {
    const ref = doc(db, 'users', uid, 'pinnedVideos', videoId);
    if (currentlyPinned) {
      await deleteDoc(ref);
      return false;
    }
    await setDoc(ref, { videoId, userId: uid, createdAt: new Date().toISOString() });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// --- Watch History & Continue Watching ---

export async function listWatchHistory(uid: string): Promise<WatchHistoryRecord[]> {
  const path = `users/${uid}/watchHistory`;
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'watchHistory'));
    return snap.docs
      .map((d) => d.data() as WatchHistoryRecord)
      .sort((a, b) => b.lastWatchedAt.localeCompare(a.lastWatchedAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function upsertWatchProgress(params: {
  uid: string;
  videoId: string;
  lastPositionSeconds: number;
  durationSeconds?: number;
  progressPercent: number;
  verifiedWatchDeltaSeconds: number;
  completed: boolean;
}): Promise<void> {
  const path = `users/${params.uid}/watchHistory/${params.videoId}`;
  const now = new Date().toISOString();
  try {
    const ref = doc(db, 'users', params.uid, 'watchHistory', params.videoId);
    const existing = await getDoc(ref);
    const prevVerified = existing.exists() ? Number(existing.data().verifiedWatchSeconds || 0) : 0;

    await setDoc(
      ref,
      omitUndefined({
        videoId: params.videoId,
        userId: params.uid,
        lastPositionSeconds: Math.max(0, Math.round(params.lastPositionSeconds)),
        durationSeconds: params.durationSeconds ? Math.round(params.durationSeconds) : undefined,
        progressPercent: Math.min(100, Math.max(0, Math.round(params.progressPercent))),
        verifiedWatchSeconds: prevVerified + Math.max(0, Math.round(params.verifiedWatchDeltaSeconds)),
        completed: params.completed,
        removedFromContinue: false,
        lastWatchedAt: now,
        updatedAt: now,
      })
    );

    if (params.verifiedWatchDeltaSeconds > 0) {
      const clampedDelta = Math.min(300, Math.round(params.verifiedWatchDeltaSeconds));
      const dateKey = now.slice(0, 10);
      await setDoc(
        doc(db, 'users', params.uid, 'dailyStats', dateKey),
        {
          dateKey,
          userId: params.uid,
          activeSeconds: increment(0),
          watchSeconds: increment(clampedDelta),
          updatedAt: now,
        },
        { merge: true }
      );
      await updateDoc(doc(db, 'videos', params.videoId), {
        totalWatchSeconds: increment(clampedDelta),
        updatedAt: now,
      }).catch(() => undefined);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function removeFromContinueWatching(uid: string, videoId: string): Promise<void> {
  const path = `users/${uid}/watchHistory/${videoId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'watchHistory', videoId), {
      removedFromContinue: true,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteHistoryEntry(uid: string, videoId: string): Promise<void> {
  const path = `users/${uid}/watchHistory/${videoId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'watchHistory', videoId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function clearWatchHistory(uid: string): Promise<void> {
  const path = `users/${uid}/watchHistory`;
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'watchHistory'));
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Qualified Views (24-Hour Dedup, >= 7% Unique Watch Coverage) ---

export async function recordQualifiedViewIfEligible(params: {
  uid: string;
  videoId: string;
  coverageRatio: number;
  verifiedSeconds: number;
}): Promise<boolean> {
  if (params.coverageRatio < QUALIFIED_VIEW_THRESHOLD || params.verifiedSeconds <= 0) return false;
  const now = new Date().toISOString();
  const dayBucket = now.slice(0, 10);
  const viewId = buildQualifiedViewId(params.videoId, params.uid, now);
  const path = `qualifiedViews/${viewId}`;

  try {
    const recorded = await runTransaction(db, async (tx) => {
      const qRef = doc(db, 'qualifiedViews', viewId);
      const videoRef = doc(db, 'videos', params.videoId);
      const [qSnap, videoSnap] = await Promise.all([tx.get(qRef), tx.get(videoRef)]);

      if (qSnap.exists() || !videoSnap.exists() || videoSnap.data()?.visibility === 'removed') {
        return false; // 24-hour deduplication satisfied or video no longer available
      }

      tx.set(qRef, {
        id: viewId,
        videoId: params.videoId,
        userId: params.uid,
        dayBucket,
        coverageRatio: Math.min(1, Math.max(QUALIFIED_VIEW_THRESHOLD, Number(params.coverageRatio.toFixed(4)))),
        verifiedSeconds: Math.min(86400, Math.max(1, Math.round(params.verifiedSeconds))),
        createdAt: now,
      });

      const currentViews = Number(videoSnap.data()?.qualifiedViewsCount || 0);
      tx.update(videoRef, {
        qualifiedViewsCount: currentViews + 1,
        updatedAt: now,
      });

      return true;
    });

    if (recorded) {
      await setDoc(
        doc(db, 'users', params.uid, 'dailyStats', dayBucket),
        {
          dateKey: dayBucket,
          userId: params.uid,
          activeSeconds: increment(0),
          watchSeconds: increment(0),
          qualifiedViews: increment(1),
          videosWatched: increment(1),
          updatedAt: now,
        },
        { merge: true }
      ).catch(() => undefined);
    }

    return recorded;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// --- Collections ---

export async function listCollections(uid: string): Promise<CollectionRecord[]> {
  const path = `users/${uid}/collections`;
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'collections'));
    return snap.docs
      .map((d) => d.data() as CollectionRecord)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createCollection(uid: string, name: string, description?: string): Promise<CollectionRecord> {
  const now = new Date().toISOString();
  const id = createClientId('col');
  const col: CollectionRecord = omitUndefined({
    id,
    userId: uid,
    name: name.trim(),
    description: description?.trim() || undefined,
    videoIds: [],
    createdAt: now,
    updatedAt: now,
  });
  const path = `users/${uid}/collections/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'collections', id), col);
    return col;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateCollection(
  uid: string,
  collectionId: string,
  updates: Partial<Pick<CollectionRecord, 'name' | 'description' | 'coverUrl' | 'videoIds'>>
): Promise<void> {
  const path = `users/${uid}/collections/${collectionId}`;
  try {
    await updateDoc(
      doc(db, 'users', uid, 'collections', collectionId),
      omitUndefined({
        ...updates,
        updatedAt: new Date().toISOString(),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteCollection(uid: string, collectionId: string): Promise<void> {
  const path = `users/${uid}/collections/${collectionId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'collections', collectionId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Search History ---

export async function listSearchHistory(uid: string): Promise<SearchHistoryRecord[]> {
  const path = `users/${uid}/searchHistory`;
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'searchHistory'));
    return snap.docs
      .map((d) => d.data() as SearchHistoryRecord)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 15);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function addSearchHistoryTerm(uid: string, queryText: string): Promise<void> {
  const clean = queryText.trim();
  if (!clean) return;
  const id = createClientId('srch');
  const path = `users/${uid}/searchHistory/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'searchHistory', id), {
      id,
      userId: uid,
      query: clean.slice(0, 120),
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteSearchHistoryTerm(uid: string, termId: string): Promise<void> {
  const path = `users/${uid}/searchHistory/${termId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'searchHistory', termId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function clearSearchHistory(uid: string): Promise<void> {
  const path = `users/${uid}/searchHistory`;
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'searchHistory'));
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Active Platform Time, Daily Stats & Monthly Personal Records ---

export async function listDailyStats(uid: string): Promise<DailyStatRecord[]> {
  const path = `users/${uid}/dailyStats`;
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'dailyStats'));
    return snap.docs
      .map((d) => d.data() as DailyStatRecord)
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function recordActiveTimeHeartbeat(uid: string, deltaSeconds: number): Promise<void> {
  if (deltaSeconds <= 0) return;
  const now = new Date().toISOString();
  const dateKey = now.slice(0, 10);
  const path = `users/${uid}/dailyStats/${dateKey}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'dailyStats', dateKey),
      {
        dateKey,
        userId: uid,
        activeSeconds: increment(Math.min(60, Math.round(deltaSeconds))),
        watchSeconds: increment(0),
        updatedAt: now,
      },
      { merge: true }
    );
  } catch {
    // Non-fatal background heartbeat
  }
}

export async function listPersonalRecords(uid: string): Promise<PersonalRecordEntry[]> {
  const path = `users/${uid}/personalRecords`;
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'personalRecords'));
    return snap.docs
      .map((d) => d.data() as PersonalRecordEntry)
      .sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function syncCurrentMonthPersonalRecord(
  uid: string,
  stats: DailyStatRecord[]
): Promise<PersonalRecordEntry | null> {
  const currentMonthKey = new Date().toISOString().slice(0, 7); // YYYY-MM
  const monthActiveSeconds = stats
    .filter((s) => s.dateKey.startsWith(currentMonthKey))
    .reduce((sum, s) => sum + (s.activeSeconds || 0), 0);

  if (monthActiveSeconds < 300) return null; // Minimum 5m active activity before celebrating a monthly record

  const existing = await listPersonalRecords(uid);
  const existingThisMonth = existing.find((r) => r.monthKey === currentMonthKey);
  if (existingThisMonth) {
    if (monthActiveSeconds > existingThisMonth.activeSeconds) {
      await updateDoc(doc(db, 'users', uid, 'personalRecords', existingThisMonth.id), {
        activeSeconds: monthActiveSeconds,
      }).catch(() => undefined);
    }
    return existingThisMonth;
  }

  // Build prior monthly totals from dailyStats
  const monthTotals = new Map<string, number>();
  for (const s of stats) {
    const mk = s.dateKey.slice(0, 7);
    monthTotals.set(mk, (monthTotals.get(mk) || 0) + (s.activeSeconds || 0));
  }
  const priorRecords = Array.from(monthTotals.entries()).map(([monthKey, activeSeconds]) => ({
    monthKey,
    activeSeconds,
  }));

  const evalRes = evaluateMonthlyPersonalRecord({
    monthKey: currentMonthKey,
    monthActiveSeconds,
    existingRecords: priorRecords,
  });

  if (!evalRes.isNewRecord || priorRecords.length < 2) return null;

  const entry: PersonalRecordEntry = omitUndefined({
    id: `rec_${currentMonthKey}`,
    userId: uid,
    monthKey: currentMonthKey,
    activeSeconds: monthActiveSeconds,
    previousRecordSeconds: evalRes.previousRecordSeconds,
    previousRecordMonth: evalRes.previousRecordMonth || undefined,
    dismissed: false,
    createdAt: new Date().toISOString(),
  });
  await setDoc(doc(db, 'users', uid, 'personalRecords', entry.id), entry).catch(() => undefined);
  return entry;
}

export async function dismissPersonalRecord(uid: string, recordId: string): Promise<void> {
  const path = `users/${uid}/personalRecords/${recordId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'personalRecords', recordId), { dismissed: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// --- Notifications ---

export async function listNotifications(uid: string): Promise<NotificationRecord[]> {
  const path = `users/${uid}/notifications`;
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'notifications'));
    return snap.docs
      .map((d) => d.data() as NotificationRecord)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function markNotificationRead(uid: string, notificationId: string): Promise<void> {
  const path = `users/${uid}/notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', notificationId), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsRead(uid: string, items: NotificationRecord[]): Promise<void> {
  const unread = items.filter((n) => !n.read);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    unread.forEach((n) => {
      batch.update(doc(db, 'users', uid, 'notifications', n.id), { read: true });
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/notifications`);
  }
}

// --- Media Assets ---

export async function createMediaAsset(asset: MediaAssetRecord): Promise<void> {
  const path = `mediaAssets/${asset.id}`;
  try {
    await setDoc(doc(db, 'mediaAssets', asset.id), omitUndefined(asset));
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateMediaAsset(
  assetId: string,
  updates: Partial<MediaAssetRecord>
): Promise<void> {
  const path = `mediaAssets/${assetId}`;
  try {
    await updateDoc(
      doc(db, 'mediaAssets', assetId),
      omitUndefined({
        ...updates,
        updatedAt: new Date().toISOString(),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// --- Reports & Audit Logs ---

export async function createReport(params: {
  videoId: string;
  reporterUid: string;
  reason: ReportRecord['reason'];
  details?: string;
}): Promise<void> {
  const id = createClientId('rep');
  const now = new Date().toISOString();
  const record: ReportRecord = omitUndefined({
    id,
    videoId: params.videoId,
    reporterUid: params.reporterUid,
    reason: params.reason,
    details: params.details?.trim() || undefined,
    status: 'open' as const,
    createdAt: now,
    updatedAt: now,
  });
  try {
    await setDoc(doc(db, 'reports', id), record);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reports/${id}`);
  }
}

export async function listReportsAdmin(): Promise<ReportRecord[]> {
  const path = 'reports';
  try {
    const snap = await getDocs(collection(db, 'reports'));
    return snap.docs
      .map((d) => d.data() as ReportRecord)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function resolveReportAdmin(params: {
  reportId: string;
  status: 'reviewing' | 'resolved' | 'dismissed';
  resolvedByUid: string;
  resolutionNote?: string;
}): Promise<void> {
  const path = `reports/${params.reportId}`;
  try {
    await updateDoc(
      doc(db, 'reports', params.reportId),
      omitUndefined({
        status: params.status,
        resolvedByUid: params.resolvedByUid,
        resolutionNote: params.resolutionNote?.trim() || undefined,
        updatedAt: new Date().toISOString(),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function appendAuditLog(params: {
  actorUid: string;
  actorEmail?: string;
  action: string;
  targetType: string;
  targetId: string;
  result: 'success' | 'failure' | 'denied';
  summary?: string;
}): Promise<void> {
  const id = createClientId('aud');
  const entry: AuditLogRecord = omitUndefined({
    id,
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    action: params.action,
    targetType: params.targetType,
    targetId: params.targetId,
    result: params.result,
    summary: params.summary?.slice(0, 400),
    createdAt: new Date().toISOString(),
  });
  try {
    await setDoc(doc(db, 'auditLogs', id), entry);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `auditLogs/${id}`);
  }
}

export async function listAuditLogsAdmin(): Promise<AuditLogRecord[]> {
  const path = 'auditLogs';
  try {
    const snap = await getDocs(collection(db, 'auditLogs'));
    return snap.docs
      .map((d) => d.data() as AuditLogRecord)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

// --- Legal Versioning & Acceptance Records ---

export async function getLegalDocumentsRegistry(): Promise<LegalDocumentRecord[]> {
  try {
    const snap = await getDocs(collection(db, 'legalDocuments'));
    return snap.docs.map((d) => d.data() as LegalDocumentRecord);
  } catch {
    return [];
  }
}

export async function syncLegalDocumentsRegistry(): Promise<void> {
  const now = new Date().toISOString();
  try {
    const batch = writeBatch(db);
    LEGAL_DOC_LIST.forEach((d) => {
      const record: LegalDocumentRecord = {
        id: d.slug,
        docType: d.slug,
        title: d.title,
        version: d.version,
        effectiveDate: d.effectiveDate,
        updatedAt: now,
      };
      batch.set(doc(db, 'legalDocuments', d.slug), record, { merge: true });
    });
    await batch.commit();
  } catch {
    // Non-fatal if caller does not hold admin privileges
  }
}

export async function recordLegalAcceptances(
  uid: string,
  version: string = LEGAL_VERSION
): Promise<void> {
  const now = new Date().toISOString();
  const safeVersion = version.replace(/[^a-zA-Z0-9_.-]/g, '_');
  const docsToAccept: Array<'terms' | 'privacy'> = ['terms', 'privacy'];
  try {
    const batch = writeBatch(db);
    docsToAccept.forEach((docType) => {
      const id = `${uid}_${docType}_${safeVersion}`;
      const record: LegalAcceptanceRecord = {
        id,
        userId: uid,
        docType,
        version,
        acceptedAt: now,
      };
      batch.set(doc(db, 'legalAcceptances', id), record);
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `legalAcceptances/${uid}`);
  }
}

export async function listUserLegalAcceptances(uid: string): Promise<LegalAcceptanceRecord[]> {
  try {
    const q = query(collection(db, 'legalAcceptances'), where('userId', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as LegalAcceptanceRecord)
      .sort((a, b) => b.acceptedAt.localeCompare(a.acceptedAt));
  } catch {
    return [];
  }
}

// --- Personalized Recommendation Controls ---

export async function dismissRecommendedVideo(
  uid: string,
  videoId: string,
  currentPrefs?: UserProfile['preferences']
): Promise<string[]> {
  const base = currentPrefs ?? DEFAULT_USER_PREFERENCES;
  const existing = base.dismissedRecommendationIds ?? [];
  const next = Array.from(new Set([...existing, videoId])).slice(-100);
  await updateUserProfile(uid, {
    preferences: {
      ...base,
      dismissedRecommendationIds: next,
    },
  });
  return next;
}

export async function resetRecommendationPreferences(
  uid: string,
  currentPrefs?: UserProfile['preferences']
): Promise<void> {
  const base = currentPrefs ?? DEFAULT_USER_PREFERENCES;
  await updateUserProfile(uid, {
    preferences: {
      ...base,
      dismissedRecommendationIds: [],
      interestCategories: [],
    },
  });
}

// --- Real-Time Firestore Subscriptions (onSnapshot) ---

export function subscribePublishedVideos(
  onData: (videos: VideoPost[]) => void,
  onError?: (err: Error) => void,
  maxItems = 150
): Unsubscribe {
  const q = query(
    collection(db, 'videos'),
    where('visibility', '==', 'members'),
    limit(maxItems)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as VideoPost)
        .filter((v) => v.publicationStatus === 'published')
        .sort((a, b) => (b.publishedAt || b.createdAt).localeCompare(a.publishedAt || a.createdAt));
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export function subscribeCategories(
  onData: (categories: CategoryRecord[]) => void,
  onError?: (err: Error) => void,
  includeInactive = false
): Unsubscribe {
  return onSnapshot(
    collection(db, 'categories'),
    (snap) => {
      const all = snap.docs
        .map((d) => d.data() as CategoryRecord)
        .sort((a, b) => a.order - b.order);
      onData(includeInactive ? all : all.filter((c) => c.isActive));
    },
    (err) => onError?.(err)
  );
}

export function subscribeUserSavedVideos(
  uid: string,
  onData: (records: SavedVideoRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'users', uid, 'savedVideos'),
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as SavedVideoRecord)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export function subscribeUserLikedVideoIds(
  uid: string,
  onData: (likedIds: Set<string>) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'videoLikes'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      onData(new Set(snap.docs.map((d) => String(d.data().videoId))));
    },
    (err) => onError?.(err)
  );
}

export function subscribeUserPinnedVideos(
  uid: string,
  onData: (pinnedIds: Set<string>) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'users', uid, 'pinnedVideos'),
    (snap) => {
      onData(new Set(snap.docs.map((d) => String(d.data().videoId))));
    },
    (err) => onError?.(err)
  );
}

export function subscribeUserWatchHistory(
  uid: string,
  onData: (history: WatchHistoryRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'users', uid, 'watchHistory'),
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as WatchHistoryRecord)
        .sort((a, b) => b.lastWatchedAt.localeCompare(a.lastWatchedAt));
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export function subscribeUserCollections(
  uid: string,
  onData: (collections: CollectionRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'users', uid, 'collections'),
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as CollectionRecord)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export function subscribeUserNotifications(
  uid: string,
  onData: (notifications: NotificationRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'users', uid, 'notifications'),
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as NotificationRecord)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(list);
    },
    (err) => onError?.(err)
  );
}
