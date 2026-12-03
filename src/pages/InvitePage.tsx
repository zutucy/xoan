/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useState } from 'react';
import { signInAnonymously } from 'firebase/auth';
import { ArrowRight, KeyRound, Shield } from 'lucide-react';
import { auth } from '../lib/firebase/client';
import { apiClient, ApiClientError } from '../lib/api/client';
import {
  checkInvitationByDigest,
  getUserProfile,
  redeemRecoveryInvitationAndRestoreAccount,
} from '../lib/firebase/dbService';
import { isValidInvitationCodeFormat, normalizeInvitationInput } from '../lib/domain/invitations';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { Link, navigate, useLocationState } from '../lib/router';
import { buildProfileSetupUrlWithNext, sanitizeNextPath } from '../lib/domain/redirects';
import { BrandCircularMark, BrandWordmark } from '../components/ui/BrandLogo';
import { Button } from '../components/ui/Primitives';

export function InvitePage() {
  const { setPendingInviteDigest, refreshSession } = useAuth();
  const { showToast } = useToast();
  const { searchParams } = useLocationState();
  const safeNext = sanitizeNextPath(searchParams.get('next'), '/home');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    setCode(normalizeInvitationInput(e.target.value));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidInvitationCodeFormat(code)) {
      setError('Please enter your 7-digit numeric invitation code.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const { codeDigest } = await apiClient.digestInvitationCode(code);

      if (!auth.currentUser) {
        try {
          await signInAnonymously(auth);
        } catch (authErr) {
          const msg = authErr instanceof Error ? authErr.message : String(authErr);
          if (msg.includes('operation-not-allowed') || msg.includes('admin-restricted-operation')) {
            setError(
              'Anonymous member sign-in is disabled in Firebase Console. Enable Anonymous Authentication under Firebase Auth -> Sign-in method to redeem 7-digit invitation codes.'
            );
            setSubmitting(false);
            return;
          }
          throw authErr;
        }
      }

      const check = await checkInvitationByDigest(codeDigest);
      if (!check.valid || !check.record) {
        setError(check.reason || 'Invitation code is invalid or expired.');
        setSubmitting(false);
        return;
      }

      if (check.record.type === 'recovery' && check.record.targetUid && auth.currentUser) {
        const existingProfile = await getUserProfile(auth.currentUser.uid).catch(() => null);
        if (existingProfile && existingProfile.uid === check.record.targetUid && existingProfile.status === 'active') {
          setPendingInviteDigest(null);
          await refreshSession();
          showToast('Your existing session is already active.', 'success');
          navigate(safeNext, { replace: true });
          return;
        }

        await redeemRecoveryInvitationAndRestoreAccount({
          codeDigest,
          uid: auth.currentUser.uid,
        });
        setPendingInviteDigest(null);
        await refreshSession();
        showToast('Account restored! Welcome back to xoan.', 'success');
        navigate(safeNext, { replace: true });
        return;
      }

      setPendingInviteDigest(codeDigest);
      navigate(buildProfileSetupUrlWithNext(safeNext));
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Could not verify your invitation code right now. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0D0F12] text-[#F5F5F2] flex flex-col justify-between p-4 sm:p-6">
      <div className="max-w-md w-full mx-auto pt-8 sm:pt-14 flex flex-col items-center">
        <div className="flex flex-col items-center gap-4 mb-8 text-center">
          <BrandCircularMark size={60} />
          <BrandWordmark height={26} />
          <p className="text-sm text-[#A0A7B1] max-w-xs leading-relaxed">
            A private video discovery space for friends. Enter your 7-digit invitation code to join.
          </p>
        </div>

        <div className="w-full rounded-2xl bg-[#15191F] border border-[#2B323C] p-6 sm:p-7 space-y-6">
          <div className="space-y-1">
            <h1 className="text-lg font-semibold text-[#F5F5F2]">Enter Invitation Code</h1>
            <p className="text-xs text-[#A0A7B1]">
              Codes are single-use and expire 7 minutes after creation.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="invite-code-input" className="block text-sm font-medium text-[#F5F5F2]">
                7-digit invitation code
              </label>
              <input
                id="invite-code-input"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={7}
                value={code}
                onChange={handleChange}
                placeholder="0000000"
                className="w-full px-4 py-3.5 rounded-xl bg-[#0D0F12] border border-[#2B323C] focus:border-[#F07845] text-center text-2xl font-mono tracking-[0.35em] tabular-nums text-[#F5F5F2] placeholder:text-[#A0A7B1]/30 focus:outline-none focus:ring-2 focus:ring-[#F07845]/30 xoan-transition"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg bg-[#E16A6A]/10 border border-[#E16A6A]/35 px-3.5 py-2.5 text-xs text-[#F5F5F2] leading-relaxed"
              >
                {error}
              </div>
            )}

            <Button type="submit" size="lg" className="w-full" loading={submitting}>
              <span>{submitting ? 'Verifying code...' : 'Continue'}</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </form>

          <div className="pt-4 border-t border-[#2B323C] space-y-2 text-xs text-[#A0A7B1]">
            <div className="flex items-start gap-2">
              <KeyRound className="w-4 h-4 text-[#A0A7B1] shrink-0 mt-0.5" />
              <span>
                Lost access to an existing account? Ask an administrator for a 7-digit recovery code to restore your profile and library directly.
              </span>
            </div>
          </div>
        </div>
      </div>

      <footer className="max-w-md w-full mx-auto pt-8 pb-2 flex flex-col gap-3 text-xs text-[#A0A7B1]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>Private invitation-only access</span>
          <Link
            to="/admin/login"
            className="inline-flex items-center gap-1.5 text-[#A0A7B1] hover:text-[#F5F5F2] xoan-transition"
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Administrator Sign-In</span>
          </Link>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#2B323C]/50">
          <span>© 2026. All rights reserved.</span>
          <div className="flex items-center gap-3">
            <a href="/legal/terms" target="_blank" rel="noopener noreferrer" className="hover:text-[#F5F5F2]">
              Terms
            </a>
            <a href="/legal/privacy" target="_blank" rel="noopener noreferrer" className="hover:text-[#F5F5F2]">
              Privacy
            </a>
            <a href="/legal/copyright" target="_blank" rel="noopener noreferrer" className="hover:text-[#F5F5F2]">
              Copyright
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
