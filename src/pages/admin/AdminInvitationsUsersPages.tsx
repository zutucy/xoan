/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useEffect, useState } from 'react';
import { Ban, Check, Copy, KeyRound, Plus, RefreshCw, ShieldAlert } from 'lucide-react';
import { AdminShell } from '../../components/layout/AdminShell';
import { UserAvatar } from '../../components/media';
import { Button, ErrorBanner, Input } from '../../components/ui/Primitives';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { apiClient } from '../../lib/api/client';
import {
  appendAuditLog,
  createInvitationRecord,
  listAllUsersAdmin,
  listInvitationsAdmin,
  revokeInvitationAdmin,
  updateUserStatusAdmin,
} from '../../lib/firebase/dbService';
import { evaluateInvitationStatus, formatRemainingTime } from '../../lib/domain/invitations';
import { formatShortDateTime } from '../../lib/formatters';
import type { InvitationRecord, UserProfile } from '../../types/xoan';

export function AdminInvitationsPage() {
  const { firebaseUser } = useAuth();
  const { showToast } = useToast();

  const [invitations, setInvitations] = useState<InvitationRecord[]>([]);
  const [note, setNote] = useState('');
  const [latestCode, setLatestCode] = useState<{ code: string; expiresAt: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [nowTick, setNowTick] = useState(Date.now());
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setError(null);
    try {
      const list = await listInvitationsAdmin();
      setInvitations(list);
    } catch {
      setError('Could not load invitations.');
    }
  };

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setGenerating(true);
    try {
      const generated = await apiClient.generateInvitationCode();
      await createInvitationRecord({
        id: generated.codeDigest,
        codeDigest: generated.codeDigest,
        type: 'onboarding',
        note: note.trim() || undefined,
        status: 'active',
        createdByUid: firebaseUser.uid,
        expiresAt: generated.expiresAt,
        createdAt: generated.createdAt,
      });
      await appendAuditLog({
        actorUid: firebaseUser.uid,
        actorEmail: firebaseUser.email || undefined,
        action: 'invitation_created',
        targetType: 'invitation',
        targetId: generated.codeDigest.slice(0, 12),
        result: 'success',
        summary: note.trim() ? `Generated 7-min invitation (${note.trim()})` : 'Generated 7-min invitation',
      });
      setLatestCode({ code: generated.code, expiresAt: generated.expiresAt });
      setNote('');
      await load();
      showToast('7-digit invitation generated (valid for 7 minutes).', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to generate invitation.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleRevoke = async (inv: InvitationRecord) => {
    if (!firebaseUser) return;
    try {
      await revokeInvitationAdmin(inv.codeDigest);
      await appendAuditLog({
        actorUid: firebaseUser.uid,
        actorEmail: firebaseUser.email || undefined,
        action: 'invitation_revoked',
        targetType: 'invitation',
        targetId: inv.codeDigest.slice(0, 12),
        result: 'success',
      });
      await load();
      showToast('Invitation revoked.', 'info');
    } catch {
      showToast('Could not revoke invitation.', 'error');
    }
  };

  return (
    <AdminShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-[#F5F5F2] tracking-tight">Invitations</h1>
          <p className="text-sm text-[#A0A7B1]">
            Generate single-use 7-digit codes that expire automatically after 7 minutes.
          </p>
        </div>

        <form
          onSubmit={handleGenerate}
          className="rounded-2xl bg-[#15191F] border border-[#2B323C] p-5 flex flex-col sm:flex-row items-end gap-3"
        >
          <div className="flex-1 w-full">
            <Input
              label="Friend / Label Note (optional)"
              placeholder="e.g. Sam from film club"
              maxLength={120}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={generating}>
            <Plus className="w-4 h-4" />
            <span>{generating ? 'Generating...' : 'Generate 7-Digit Code'}</span>
          </Button>
        </form>

        {latestCode && (
          <div className="rounded-2xl bg-[#1D232B] border border-[#F07845]/60 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs text-[#F07845] font-medium">
                Copy now — plaintext codes are never stored after generation
              </div>
              <div className="text-3xl font-mono font-bold tracking-[0.25em] tabular-nums text-[#F5F5F2]">
                {latestCode.code}
              </div>
              <div className="text-xs font-mono tabular-nums text-[#A0A7B1]">
                Expires in: {formatRemainingTime(latestCode.expiresAt, nowTick)}
              </div>
            </div>
            <Button
              variant="secondary"
              onClick={async () => {
                await navigator.clipboard.writeText(latestCode.code);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? <Check className="w-4 h-4 text-[#55B88A]" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Copied' : 'Copy Code'}</span>
            </Button>
          </div>
        )}

        {error && <ErrorBanner message={error} onRetry={() => void load()} />}

        <div className="rounded-2xl bg-[#15191F] border border-[#2B323C] overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-[#2B323C] text-xs text-[#A0A7B1]">
              <tr>
                <th className="px-4 py-3 font-medium">Digest Prefix</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Note</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Remaining / Created</th>
                <th className="px-4 py-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2B323C]">
              {invitations.map((inv) => {
                const statusEval = evaluateInvitationStatus(inv, nowTick);
                return (
                  <tr key={inv.id} className="hover:bg-[#1D232B]/50">
                    <td className="px-4 py-3 font-mono text-xs text-[#F5F5F2]">
                      {inv.codeDigest.slice(0, 12)}…
                    </td>
                    <td className="px-4 py-3 text-xs text-[#A0A7B1] capitalize">{inv.type}</td>
                    <td className="px-4 py-3 text-xs text-[#F5F5F2]">{inv.note || '—'}</td>
                    <td className="px-4 py-3 text-xs font-medium">
                      <span
                        className={
                          statusEval.effectiveStatus === 'active'
                            ? 'text-[#55B88A]'
                            : statusEval.effectiveStatus === 'redeemed'
                            ? 'text-[#F07845]'
                            : 'text-[#A0A7B1]'
                        }
                      >
                        {statusEval.effectiveStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs font-mono tabular-nums text-[#A0A7B1]">
                      {statusEval.valid
                        ? formatRemainingTime(inv.expiresAt, nowTick)
                        : formatShortDateTime(inv.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {statusEval.valid ? (
                        <Button size="sm" variant="danger" onClick={() => void handleRevoke(inv)}>
                          <Ban className="w-3.5 h-3.5" />
                          <span>Revoke</span>
                        </Button>
                      ) : (
                        <span className="text-xs text-[#A0A7B1]">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </AdminShell>
  );
}

export function AdminUsersPage() {
  const { firebaseUser } = useAuth();
  const { showToast } = useToast();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [search, setSearch] = useState('');
  const [recoveryResult, setRecoveryResult] = useState<{ username: string; code: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setError(null);
    try {
      setUsers(await listAllUsersAdmin());
    } catch {
      setError('Could not load user directory.');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const filtered = users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      u.displayName.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q)
    );
  });

  const handleToggleSuspend = async (user: UserProfile) => {
    if (!firebaseUser) return;
    if (user.role === 'owner' || user.uid === firebaseUser.uid) {
      showToast('Cannot suspend your own or owner account.', 'error');
      return;
    }
    const nextStatus = user.status === 'active' ? 'suspended' : 'active';
    await updateUserStatusAdmin(user.uid, nextStatus);
    await appendAuditLog({
      actorUid: firebaseUser.uid,
      actorEmail: firebaseUser.email || undefined,
      action: nextStatus === 'suspended' ? 'user_suspended' : 'user_restored',
      targetType: 'user',
      targetId: user.uid,
      result: 'success',
      summary: `@${user.username} status changed to ${nextStatus}`,
    });
    await load();
    showToast(`@${user.username} is now ${nextStatus}.`, 'success');
  };

  const handleIssueRecovery = async (user: UserProfile) => {
    if (!firebaseUser) return;
    try {
      const generated = await apiClient.generateInvitationCode();
      await createInvitationRecord({
        id: generated.codeDigest,
        codeDigest: generated.codeDigest,
        type: 'recovery',
        targetUid: user.uid,
        note: `Recovery for @${user.username}`,
        status: 'active',
        createdByUid: firebaseUser.uid,
        expiresAt: generated.expiresAt,
        createdAt: generated.createdAt,
      });
      await appendAuditLog({
        actorUid: firebaseUser.uid,
        actorEmail: firebaseUser.email || undefined,
        action: 'recovery_code_issued',
        targetType: 'user',
        targetId: user.uid,
        result: 'success',
      });
      setRecoveryResult({ username: user.username, code: generated.code });
      showToast(`Recovery code issued for @${user.username}.`, 'success');
    } catch {
      showToast('Could not generate recovery code.', 'error');
    }
  };

  return (
    <AdminShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-[#F5F5F2] tracking-tight">Users</h1>
            <p className="text-sm text-[#A0A7B1]">Manage invited members, account status, and recovery codes.</p>
          </div>
          <div className="w-full sm:w-64">
            <Input
              aria-label="Search users"
              placeholder="Search name or username..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {recoveryResult && (
          <div className="rounded-xl bg-[#1D232B] border border-[#F07845]/60 p-4 flex items-center justify-between gap-4">
            <div className="text-sm">
              Recovery code for <span className="font-mono text-[#F07845]">@{recoveryResult.username}</span>:{' '}
              <span className="font-mono font-bold tracking-widest text-[#F5F5F2]">{recoveryResult.code}</span>{' '}
              <span className="text-xs text-[#A0A7B1]">(expires in 7 minutes)</span>
            </div>
            <Button size="sm" variant="ghost" onClick={() => setRecoveryResult(null)}>
              Dismiss
            </Button>
          </div>
        )}

        {error && <ErrorBanner message={error} onRetry={() => void load()} />}

        <div className="rounded-2xl bg-[#15191F] border border-[#2B323C] overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-[#2B323C] text-xs text-[#A0A7B1]">
              <tr>
                <th className="px-4 py-3 font-medium">Member</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Joined</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2B323C]">
              {filtered.map((user) => (
                <tr key={user.uid} className="hover:bg-[#1D232B]/50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <UserAvatar src={user.avatarUrl} name={user.displayName} size="sm" />
                      <div>
                        <div className="font-medium text-[#F5F5F2]">{user.displayName}</div>
                        <div className="text-xs font-mono text-[#A0A7B1]">@{user.username}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs capitalize text-[#A0A7B1]">{user.role}</td>
                  <td className="px-4 py-3 text-xs font-medium">
                    <span className={user.status === 'active' ? 'text-[#55B88A]' : 'text-[#E16A6A]'}>
                      {user.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs font-mono tabular-nums text-[#A0A7B1]">
                    {formatShortDateTime(user.createdAt)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <Button size="sm" variant="secondary" onClick={() => void handleIssueRecovery(user)}>
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>Recovery</span>
                      </Button>
                      {user.role !== 'owner' && (
                        <Button
                          size="sm"
                          variant={user.status === 'active' ? 'danger' : 'secondary'}
                          onClick={() => void handleToggleSuspend(user)}
                        >
                          {user.status === 'active' ? (
                            <>
                              <ShieldAlert className="w-3.5 h-3.5" />
                              <span>Suspend</span>
                            </>
                          ) : (
                            <>
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>Restore</span>
                            </>
                          )}
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AdminShell>
  );
}
