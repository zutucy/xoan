/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useEffect, useState } from 'react';
import { Check, ExternalLink, UserCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  DEFAULT_USER_PREFERENCES,
  listCategories,
  recordLegalAcceptances,
  redeemInvitationAndCreateProfile,
  updateUserProfile,
} from '../lib/firebase/dbService';
import { LEGAL_VERSION } from '../lib/legal/legalContent';
import { apiClient } from '../lib/api/client';
import { validateImageFileMeta } from '../lib/domain/uploads';
import { navigate, useLocationState } from '../lib/router';
import { sanitizeNextPath, buildInviteUrlWithNext } from '../lib/domain/redirects';
import { BrandCircularMark, BrandWordmark } from '../components/ui/BrandLogo';
import { UserAvatar } from '../components/media';
import { Button, Input, Textarea } from '../components/ui/Primitives';
import type { CategoryRecord } from '../types/xoan';

export function ProfileSetupPage() {
  const { firebaseUser, pendingInviteDigest, setPendingInviteDigest, refreshSession } = useAuth();
  const { showToast } = useToast();
  const { searchParams } = useLocationState();
  const safeNext = sanitizeNextPath(searchParams.get('next'), '/home');

  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [selectedCats, setSelectedCats] = useState<string[]>([]);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!pendingInviteDigest) {
      navigate(safeNext !== '/home' ? buildInviteUrlWithNext(safeNext) : '/invite', { replace: true });
      return;
    }
    listCategories(false)
      .then(setCategories)
      .catch(() => setCategories([]));
  }, [pendingInviteDigest]);

  const handleUsernameChange = (val: string) => {
    const clean = val.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 32);
    setUsername(clean);
  };

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const check = validateImageFileMeta({ name: file.name, size: file.size, type: file.type });
    if (!check.valid) {
      showToast(check.error || 'Invalid avatar image.', 'error');
      return;
    }
    try {
      const headerSlice = new Uint8Array(await file.slice(0, 16).arrayBuffer());
      const magicBytesBase64 = btoa(String.fromCharCode(...headerSlice));
      await apiClient.createUploadIntent({
        mediaType: 'image',
        filename: file.name,
        mimeType: file.type,
        fileSizeBytes: file.size,
        magicBytesBase64,
      });
      if (file.size <= 150 * 1024) {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string' && reader.result.length < 950) {
            setAvatarUrl(reader.result);
          } else {
            showToast('Use an HTTPS avatar URL for images larger than 1 KB, or leave avatar blank.', 'info');
          }
        };
        reader.readAsDataURL(file);
      } else {
        showToast('Avatar image validated. Paste an HTTPS image URL or leave blank to use initials.', 'info');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not validate image signature.', 'error');
    }
  };

  const toggleInterest = (id: string) => {
    setSelectedCats((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !pendingInviteDigest) {
      setError('Your invitation session expired. Please re-enter your 7-digit code.');
      return;
    }
    if (displayName.trim().length < 2) {
      setError('Display name must be at least 2 characters.');
      return;
    }
    if (!/^[a-z0-9_]{3,32}$/.test(username)) {
      setError('Username must be 3-32 lowercase letters, numbers, or underscores.');
      return;
    }
    if (!termsAccepted || !privacyAccepted) {
      setError('Please read and accept both the Terms of Service and Privacy Policy to continue.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await redeemInvitationAndCreateProfile({
        codeDigest: pendingInviteDigest,
        uid: firebaseUser.uid,
        displayName,
        username,
        bio,
        avatarUrl: avatarUrl || undefined,
      });
      if (selectedCats.length > 0) {
        await updateUserProfile(firebaseUser.uid, {
          preferences: {
            ...DEFAULT_USER_PREFERENCES,
            interestCategories: selectedCats,
          },
        }).catch(() => undefined);
      }
      await recordLegalAcceptances(firebaseUser.uid, LEGAL_VERSION).catch(() => undefined);
      setPendingInviteDigest(null);
      await refreshSession();
      showToast('Welcome to xoan! Your account is ready.', 'success');
      navigate(safeNext, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete profile setup.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0D0F12] text-[#F5F5F2] py-10 px-4">
      <div className="max-w-lg mx-auto space-y-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <BrandCircularMark size={56} />
          <BrandWordmark height={24} />
          <h1 className="text-xl font-semibold">Set up your profile</h1>
          <p className="text-sm text-[#A0A7B1]">
            Complete onboarding to redeem your invitation and enter the private platform.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-2xl bg-[#15191F] border border-[#2B323C] p-6 space-y-5"
        >
          <Input
            label="Display Name"
            required
            maxLength={80}
            placeholder="Alex Rivera"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />

          <Input
            label="Username"
            required
            maxLength={32}
            placeholder="alex_r"
            hint="3–32 lowercase letters, numbers, or underscores"
            value={username}
            onChange={(e) => handleUsernameChange(e.target.value)}
          />

          <Textarea
            label="Short Bio (optional)"
            rows={2}
            maxLength={300}
            placeholder="What kinds of videos do you enjoy discovering?"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
          />

          <div className="space-y-3">
            <div className="flex items-center gap-3.5">
              <UserAvatar src={avatarUrl} name={displayName || username || 'XOAN'} size="lg" />
              <div className="flex-1 min-w-0">
                <Input
                  label="Avatar URL (optional)"
                  type="url"
                  placeholder="https://..."
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                />
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-[#A0A7B1] hover:text-[#F5F5F2] cursor-pointer">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => void handleAvatarFile(e)}
              />
              <span className="underline">Or verify an image file signature</span>
            </label>
          </div>

          {categories.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-medium text-[#F5F5F2]">Topics you enjoy (optional)</p>
              <div className="flex flex-wrap gap-2">
                {categories.map((cat) => {
                  const selected = selectedCats.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => toggleInterest(cat.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border xoan-transition cursor-pointer ${
                        selected
                          ? 'bg-[#F07845]/15 border-[#F07845] text-[#F07845]'
                          : 'bg-[#0D0F12] border-[#2B323C] text-[#A0A7B1] hover:text-[#F5F5F2]'
                      }`}
                    >
                      {selected && <Check className="w-3.5 h-3.5" />}
                      <span>{cat.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Mandatory Un-Prechecked Legal Agreements */}
          <div className="pt-3 border-t border-[#2B323C] space-y-3">
            <label className="flex items-start gap-3 text-xs text-[#A0A7B1] cursor-pointer">
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => {
                  setTermsAccepted(e.target.checked);
                  setError(null);
                }}
                className="mt-0.5 w-4 h-4 accent-[#F07845] shrink-0"
              />
              <span className="leading-relaxed">
                I have read and agree to the{' '}
                <a
                  href="/legal/terms"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#F07845] hover:underline inline-flex items-center gap-0.5"
                >
                  Terms of Service
                  <ExternalLink className="w-3 h-3" />
                </a>{' '}
                (v{LEGAL_VERSION}), including private invitation rules and responsible sharing standards.
              </span>
            </label>

            <label className="flex items-start gap-3 text-xs text-[#A0A7B1] cursor-pointer">
              <input
                type="checkbox"
                checked={privacyAccepted}
                onChange={(e) => {
                  setPrivacyAccepted(e.target.checked);
                  setError(null);
                }}
                className="mt-0.5 w-4 h-4 accent-[#F07845] shrink-0"
              />
              <span className="leading-relaxed">
                I acknowledge the{' '}
                <a
                  href="/legal/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#F07845] hover:underline inline-flex items-center gap-0.5"
                >
                  Privacy Policy
                  <ExternalLink className="w-3 h-3" />
                </a>{' '}
                explaining how private activity stats, saved videos, and profile records are processed.
              </span>
            </label>
          </div>

          {error && (
            <div role="alert" className="rounded-lg bg-[#E16A6A]/10 border border-[#E16A6A]/35 p-3 text-xs text-[#F5F5F2]">
              {error}
            </div>
          )}

          <Button type="submit" size="lg" className="w-full" disabled={submitting}>
            <UserCheck className="w-4 h-4" />
            <span>{submitting ? 'Creating Account...' : 'Finish & Enter xoan'}</span>
          </Button>
        </form>
      </div>
    </div>
  );
}
