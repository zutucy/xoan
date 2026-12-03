/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useEffect, useState } from 'react';
import { deleteApp, initializeApp } from 'firebase/app';
import { createUserWithEmailAndPassword, getAuth, signOut as fbSignOut, updatePassword } from 'firebase/auth';
import { CheckCircle2, Shield, UserPlus, XCircle } from 'lucide-react';
import { AdminShell } from '../../components/layout/AdminShell';
import { Button, ConfirmDialog, Input } from '../../components/ui/Primitives';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { auth, firebaseAppletConfig, testFirestoreConnection } from '../../lib/firebase/client';
import {
  appendAuditLog,
  getAdminConfig,
  listAdmins,
  markAdminPasswordChanged,
  reserveSecondAdminAccount,
  revokeSecondAdminAccount,
} from '../../lib/firebase/dbService';
import { apiClient, type HealthStatusResponse } from '../../lib/api/client';
import { canCreateAdditionalAdmin, MAX_ACTIVE_ADMINS } from '../../lib/domain/permissions';
import type { AdminConfig, AdminRecord } from '../../types/xoan';

export function AdminSettingsPage() {
  const { firebaseUser, adminRecord, refreshSession } = useAuth();
  const { showToast } = useToast();

  const [admins, setAdmins] = useState<AdminRecord[]>([]);
  const [config, setConfig] = useState<AdminConfig | null>(null);
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newTempPass, setNewTempPass] = useState('');
  const [creating, setCreating] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<AdminRecord | null>(null);

  const [nextPassword, setNextPassword] = useState('');
  const [updatingPass, setUpdatingPass] = useState(false);

  const load = async () => {
    const [admList, cfg] = await Promise.all([listAdmins(), getAdminConfig()]);
    setAdmins(admList);
    setConfig(cfg);
  };

  useEffect(() => {
    void load();
  }, []);

  const activeAdmins = admins.filter((a) => a.status === 'active');
  const isOwner = adminRecord?.role === 'owner';
  const addCheck = canCreateAdditionalAdmin({
    actorRole: adminRecord?.role || 'member',
    activeAdminsCount: Math.max(activeAdmins.length, config?.activeAdminCount || 1),
  });

  const handleAddSecondAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !isOwner || !addCheck.allowed) return;
    if (newTempPass.length < 10) {
      showToast('Temporary password must be at least 10 characters.', 'error');
      return;
    }

    setCreating(true);
    let secondaryApp = null as ReturnType<typeof initializeApp> | null;
    try {
      // Isolated secondary app ensures the Owner session is NEVER logged out
      secondaryApp = initializeApp(firebaseAppletConfig, `provision_${Date.now()}`);
      const secondaryAuth = getAuth(secondaryApp);
      const cred = await createUserWithEmailAndPassword(secondaryAuth, newEmail.trim().toLowerCase(), newTempPass);
      const targetUid = cred.user.uid;
      await fbSignOut(secondaryAuth);

      const cleanUsername = `admin_${newEmail
        .split('@')[0]
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '')
        .slice(0, 20)}`;

      await reserveSecondAdminAccount({
        ownerUid: firebaseUser.uid,
        targetUid,
        targetEmail: newEmail,
        displayName: newName.trim() || 'Co-Administrator',
        username: cleanUsername || `admin_${targetUid.slice(0, 6).toLowerCase()}`,
      });

      await appendAuditLog({
        actorUid: firebaseUser.uid,
        actorEmail: firebaseUser.email || undefined,
        action: 'second_admin_created',
        targetType: 'admin',
        targetId: targetUid,
        result: 'success',
        summary: `Added second administrator (${newEmail.trim().toLowerCase()})`,
      });

      setNewEmail('');
      setNewName('');
      setNewTempPass('');
      await load();
      showToast('Second administrator created with forced password change on first login.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create second administrator.', 'error');
    } finally {
      if (secondaryApp) {
        await deleteApp(secondaryApp).catch(() => undefined);
      }
      setCreating(false);
    }
  };

  const handleRevoke = async () => {
    if (!firebaseUser || !revokeTarget) return;
    await revokeSecondAdminAccount(revokeTarget.uid);
    await appendAuditLog({
      actorUid: firebaseUser.uid,
      actorEmail: firebaseUser.email || undefined,
      action: 'admin_revoked',
      targetType: 'admin',
      targetId: revokeTarget.uid,
      result: 'success',
      summary: `Revoked ${revokeTarget.email}`,
    });
    setRevokeTarget(null);
    await load();
    showToast('Administrator revoked.', 'info');
  };

  const handleUpdateMyPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser || nextPassword.length < 10) {
      showToast('New password must be at least 10 characters.', 'error');
      return;
    }
    setUpdatingPass(true);
    try {
      await updatePassword(auth.currentUser, nextPassword);
      await markAdminPasswordChanged(auth.currentUser.uid);
      await refreshSession();
      setNextPassword('');
      showToast('Administrator password updated.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Please sign in again recently before changing password.',
        'error'
      );
    } finally {
      setUpdatingPass(false);
    }
  };

  return (
    <AdminShell>
      <div className="max-w-4xl space-y-8">
        <div>
          <h1 className="text-2xl font-semibold text-[#F5F5F2] tracking-tight">Admin Settings & Security</h1>
          <p className="text-sm text-[#A0A7B1]">
            Enforces strict two-administrator ceiling ({activeAdmins.length} / {MAX_ACTIVE_ADMINS} active).
          </p>
        </div>

        {/* Admin Management (Owner Only) */}
        <section className="rounded-2xl bg-[#15191F] border border-[#2B323C] p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Shield className="w-5 h-5 text-[#F07845]" />
              <h2 className="text-base font-semibold text-[#F5F5F2]">Admin Management</h2>
            </div>
            <span className="text-xs font-mono tabular-nums text-[#A0A7B1]">
              {activeAdmins.length} / {MAX_ACTIVE_ADMINS} active admins
            </span>
          </div>

          <div className="divide-y divide-[#2B323C] border border-[#2B323C] rounded-xl bg-[#0D0F12]">
            {admins.map((adm) => (
              <div key={adm.uid} className="p-4 flex items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <div className="text-sm font-medium text-[#F5F5F2]">{adm.email}</div>
                  <div className="text-xs text-[#A0A7B1] flex items-center gap-2">
                    <span className="capitalize">{adm.role}</span>
                    <span aria-hidden="true">·</span>
                    <span className={adm.status === 'active' ? 'text-[#55B88A]' : 'text-[#E16A6A]'}>
                      {adm.status}
                    </span>
                  </div>
                </div>
                {isOwner && adm.role !== 'owner' && adm.status === 'active' && (
                  <Button size="sm" variant="danger" onClick={() => setRevokeTarget(adm)}>
                    Revoke Admin
                  </Button>
                )}
              </div>
            ))}
          </div>

          {isOwner ? (
            addCheck.allowed ? (
              <form onSubmit={handleAddSecondAdmin} className="pt-2 space-y-4">
                <h3 className="text-sm font-medium text-[#F5F5F2]">Add Second Administrator</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Input
                    label="Email"
                    type="email"
                    required
                    placeholder="coadmin@example.com"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                  />
                  <Input
                    label="Display Name"
                    required
                    placeholder="Co-Admin"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                  />
                  <Input
                    label="Temporary Password"
                    type="password"
                    required
                    minLength={10}
                    placeholder="Min 10 characters"
                    value={newTempPass}
                    onChange={(e) => setNewTempPass(e.target.value)}
                  />
                </div>
                <Button type="submit" disabled={creating}>
                  <UserPlus className="w-4 h-4" />
                  <span>{creating ? 'Provisioning Admin...' : 'Add Second Administrator'}</span>
                </Button>
              </form>
            ) : (
              <p className="text-xs text-[#A0A7B1]">
                {addCheck.reason} Revoke the secondary admin above if you need to replace them.
              </p>
            )
          ) : (
            <p className="text-xs text-[#A0A7B1]">
              Only the Owner Administrator can add or revoke administrators.
            </p>
          )}
        </section>

        {/* Password Change Section */}
        <section className="rounded-2xl bg-[#15191F] border border-[#2B323C] p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#F5F5F2]">Update Your Administrator Password</h2>
          <form onSubmit={handleUpdateMyPassword} className="flex flex-col sm:flex-row items-end gap-3 max-w-lg">
            <div className="flex-1 w-full">
              <Input
                label="New Password"
                type="password"
                minLength={10}
                required
                placeholder="Minimum 10 characters"
                value={nextPassword}
                onChange={(e) => setNextPassword(e.target.value)}
              />
            </div>
            <Button type="submit" disabled={updatingPass}>
              {updatingPass ? 'Updating...' : 'Save Password'}
            </Button>
          </form>
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        onConfirm={() => void handleRevoke()}
        title="Revoke Administrator Access"
        message={`Revoke administrator privileges for ${revokeTarget?.email || ''}?`}
        confirmLabel="Revoke Admin"
        danger
      />
    </AdminShell>
  );
}

export function AdminSystemPage() {
  const [health, setHealth] = useState<HealthStatusResponse | null>(null);
  const [firestoreOk, setFirestoreOk] = useState<boolean | null>(null);

  useEffect(() => {
    apiClient.getHealth().then(setHealth).catch(() => setHealth(null));
    testFirestoreConnection().then((r) => setFirestoreOk(r.ok)).catch(() => setFirestoreOk(false));
  }, []);

  const rows = [
    { label: 'Express API (/v1/health)', active: health?.status === 'ok' },
    {
      label: 'Invitation & Session Signing Secrets',
      active: Boolean(
        health?.security?.sessionSecretReady &&
          health?.security?.invitationPepperReady &&
          health?.security?.persistentInviteSecret
      ),
    },
    { label: 'Firebase Authentication', active: Boolean(health?.capabilities.firebaseAuth) },
    { label: 'Cloud Firestore Database', active: Boolean(firestoreOk) },
    { label: 'GCS Raw Video Bucket', active: Boolean(health?.capabilities.gcsResumableUploads) },
    { label: 'Google Cloud Transcoder API', active: Boolean(health?.capabilities.transcoderApi) },
    { label: 'Pub/Sub Transcoder Notifications', active: Boolean(health?.capabilities.pubsubNotifications) },
    { label: 'Cloud CDN Signed Cookies', active: Boolean(health?.capabilities.cloudCdnSignedCookies) },
  ];

  return (
    <AdminShell>
      <div className="max-w-4xl space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-[#F5F5F2] tracking-tight">System Readiness</h1>
          <p className="text-sm text-[#A0A7B1]">
            Live configuration and Google Cloud service readiness matrix.
          </p>
        </div>

        <div className="rounded-2xl bg-[#15191F] border border-[#2B323C] divide-y divide-[#2B323C]">
          {rows.map((row) => (
            <div key={row.label} className="px-5 py-4 flex items-center justify-between gap-4">
              <span className="text-sm text-[#F5F5F2]">{row.label}</span>
              <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${row.active ? 'text-[#55B88A]' : 'text-[#A0A7B1]'}`}>
                {row.active ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                <span>{row.active ? 'Configured' : 'Optional / Not Configured'}</span>
              </span>
            </div>
          ))}
        </div>

        {health && (
          <div className="rounded-2xl bg-[#15191F] border border-[#2B323C] p-5 text-xs text-[#A0A7B1] space-y-1.5">
            <div>
              Firestore Database ID: <span className="font-mono text-[#F5F5F2]">{health.firestoreDatabaseId || '—'}</span>
            </div>
            <div>
              Qualified View Rule: <span className="font-mono text-[#F5F5F2]">{Math.round(health.limits.qualifiedViewRatio * 100)}% unique non-overlapping timeline</span>
            </div>
            <div>
              Active Time Idle Cutoff: <span className="font-mono text-[#F5F5F2]">{health.limits.idleThresholdSeconds} seconds</span>
            </div>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
