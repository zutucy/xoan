/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut as firebaseSignOut, type User as FirebaseUser } from 'firebase/auth';
import { auth } from '../lib/firebase/client';
import { apiClient } from '../lib/api/client';
import {
  ensureOwnerBootstrapped,
  getAdminRecord,
  getUserProfile,
  listNotifications,
  recordActiveTimeHeartbeat,
  subscribeUserNotifications,
} from '../lib/firebase/dbService';
import type { AdminRecord, NotificationRecord, UserProfile } from '../types/xoan';
import { DEFAULT_IDLE_THRESHOLD_SECONDS } from '../lib/domain/analytics';

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  profile: UserProfile | null;
  adminRecord: AdminRecord | null;
  unreadNotifications: number;
  notifications: NotificationRecord[];
  loading: boolean;
  pendingInviteDigest: string | null;
  setPendingInviteDigest: (digest: string | null) => void;
  refreshSession: () => Promise<{ admin: AdminRecord | null; profile: UserProfile | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const PENDING_INVITE_KEY = 'xoan_pending_invite_digest';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [adminRecord, setAdminRecord] = useState<AdminRecord | null>(null);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingInviteDigest, setPendingInviteDigestState] = useState<string | null>(() => {
    try {
      return window.sessionStorage.getItem(PENDING_INVITE_KEY);
    } catch {
      return null;
    }
  });

  const lastInteractionRef = useRef<number>(Date.now());

  const setPendingInviteDigest = useCallback((digest: string | null) => {
    setPendingInviteDigestState(digest);
    try {
      if (digest) {
        window.sessionStorage.setItem(PENDING_INVITE_KEY, digest);
      } else {
        window.sessionStorage.removeItem(PENDING_INVITE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const loadUserState = useCallback(async (fbUser: FirebaseUser | null): Promise<{ admin: AdminRecord | null; profile: UserProfile | null }> => {
    if (!fbUser) {
      setProfile(null);
      setAdminRecord(null);
      setNotifications([]);
      setLoading(false);
      return { admin: null, profile: null };
    }

    // Mint/refresh server-signed HttpOnly session cookie (best effort, never blocks offline render)
    if (typeof navigator === 'undefined' || navigator.onLine) {
      void apiClient.syncServerSession().catch(() => undefined);
    }

    try {
      if (fbUser.email && !fbUser.isAnonymous) {
        const boot = await ensureOwnerBootstrapped({
          uid: fbUser.uid,
          email: fbUser.email,
        });
        if (boot.admin) {
          setAdminRecord(boot.admin);
          setProfile(boot.profile);
          const notifs = await listNotifications(fbUser.uid).catch(() => []);
          setNotifications(notifs);
          setLoading(false);
          return { admin: boot.admin, profile: boot.profile };
        }
      }

      const [userProf, admRec] = await Promise.all([
        getUserProfile(fbUser.uid).catch(() => null),
        getAdminRecord(fbUser.uid).catch(() => null),
      ]);
      const activeAdm = admRec && admRec.status === 'active' ? admRec : null;
      setProfile(userProf);
      setAdminRecord(activeAdm);

      if (userProf && userProf.status === 'active') {
        const notifs = await listNotifications(fbUser.uid).catch(() => []);
        setNotifications(notifs);
      } else {
        setNotifications([]);
      }
      return { admin: activeAdm, profile: userProf };
    } catch {
      setProfile(null);
      setAdminRecord(null);
      return { admin: null, profile: null };
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
      setLoading(true);
      void loadUserState(fbUser);
    });
    return () => unsub();
  }, [loadUserState]);

  // Real-time notifications listener for active members
  useEffect(() => {
    if (!firebaseUser || !profile || profile.status !== 'active') return;
    const unsub = subscribeUserNotifications(
      firebaseUser.uid,
      (items) => setNotifications(items),
      () => undefined
    );
    return () => {
      try {
        unsub();
      } catch {
        // Ignore teardown noise
      }
    };
  }, [firebaseUser?.uid, profile?.status]);

  const refreshSession = useCallback(async () => {
    if (auth.currentUser) {
      await auth.currentUser.reload().catch(() => undefined);
      setFirebaseUser(auth.currentUser);
      return await loadUserState(auth.currentUser);
    } else {
      return await loadUserState(null);
    }
  }, [loadUserState]);

  useEffect(() => {
    const onOnline = () => {
      if (auth.currentUser) {
        void refreshSession();
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [refreshSession]);

  const signOut = useCallback(async () => {
    setPendingInviteDigest(null);
    await apiClient.clearServerSession().catch(() => undefined);
    await firebaseSignOut(auth);
    setProfile(null);
    setAdminRecord(null);
    setNotifications([]);
  }, [setPendingInviteDigest]);

  // Apply reduced-motion class preference on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (profile?.preferences?.reducedMotion) {
      root.classList.add('reduce-motion');
    } else {
      root.classList.remove('reduce-motion');
    }
  }, [profile?.preferences?.reducedMotion]);

  // Active platform time heartbeat (strictly separated from video watch time, 60s idle cutoff, visible tab only)
  useEffect(() => {
    if (!firebaseUser || !profile || profile.status !== 'active') return;

    const markInteraction = () => {
      lastInteractionRef.current = Date.now();
    };

    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((evt) => window.addEventListener(evt, markInteraction, { passive: true }));

    const intervalId = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const idleMs = Date.now() - lastInteractionRef.current;
      if (idleMs <= DEFAULT_IDLE_THRESHOLD_SECONDS * 1000) {
        void recordActiveTimeHeartbeat(firebaseUser.uid, 15);
      }
    }, 15_000);

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, markInteraction));
      window.clearInterval(intervalId);
    };
  }, [firebaseUser, profile]);

  const unreadNotifications = notifications.filter((n) => !n.read).length;

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        adminRecord,
        unreadNotifications,
        notifications,
        loading,
        pendingInviteDigest,
        setPendingInviteDigest,
        refreshSession,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
