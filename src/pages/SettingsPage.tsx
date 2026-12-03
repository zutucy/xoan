/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useState } from 'react';
import { Download, ExternalLink, FileText, RotateCcw, Shield, Trash2 } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { Button, ConfirmDialog, Input, Select } from '../components/ui/Primitives';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  clearSearchHistory,
  clearWatchHistory,
  DEFAULT_USER_PREFERENCES,
  DEFAULT_USER_PRIVACY,
  deleteOwnAccountAndPersonalData,
  listCollections,
  listDailyStats,
  listSavedVideos,
  listWatchHistory,
  resetRecommendationPreferences,
  updateUserProfile,
} from '../lib/firebase/dbService';
import { navigate } from '../lib/router';
import { PWAInstallSettingsSection } from '../components/pwa/PWAInstallControls';

export function SettingsPage() {
  const { firebaseUser, profile, refreshSession, signOut } = useAuth();
  const { showToast } = useToast();

  const prefs = { ...DEFAULT_USER_PREFERENCES, ...(profile?.preferences || {}) };
  const priv = { ...DEFAULT_USER_PRIVACY, ...(profile?.privacy || {}) };

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [hideSubmitter, setHideSubmitter] = useState(priv.hideSubmitterPublicly);
  const [showStats, setShowStats] = useState(priv.showPersonalAnalytics);
  const [retainSearch, setRetainSearch] = useState(priv.retainSearchHistory);

  const [speed, setSpeed] = useState(String(prefs.defaultPlaybackSpeed));
  const [autoplay, setAutoplay] = useState(prefs.autoplayNext);
  const [resume, setResume] = useState(prefs.resumePlayback);
  const [reducedMotion, setReducedMotion] = useState(prefs.reducedMotion);
  const [notifyAnnouncements, setNotifyAnnouncements] = useState(prefs.notifyAnnouncements);
  const [notifyMilestones, setNotifyMilestones] = useState(prefs.notifyMilestones);
  const [notifySecurity, setNotifySecurity] = useState(prefs.notifySecurity);

  const [saving, setSaving] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile) return;
    setSaving(true);
    try {
      await updateUserProfile(firebaseUser.uid, {
        displayName: displayName.trim() || profile.displayName,
        privacy: {
          hideSubmitterPublicly: hideSubmitter,
          showPersonalAnalytics: showStats,
          retainSearchHistory: retainSearch,
        },
        preferences: {
          ...prefs,
          defaultPlaybackSpeed: Number(speed) || 1,
          autoplayNext: autoplay,
          resumePlayback: resume,
          reducedMotion,
          notifyAnnouncements,
          notifyMilestones,
          notifySecurity,
        },
      });
      await refreshSession();
      showToast('Settings saved.', 'success');
    } catch {
      showToast('Could not save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleExportData = async () => {
    if (!firebaseUser) return;
    try {
      const [history, saved, cols, stats] = await Promise.all([
        listWatchHistory(firebaseUser.uid),
        listSavedVideos(firebaseUser.uid),
        listCollections(firebaseUser.uid),
        listDailyStats(firebaseUser.uid),
      ]);
      const payload = {
        exportedAt: new Date().toISOString(),
        profile,
        watchHistory: history,
        savedVideos: saved,
        collections: cols,
        dailyStats: stats,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `xoan-personal-data-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Personal activity archive downloaded.', 'success');
    } catch {
      showToast('Could not export personal data.', 'error');
    }
  };

  const handleDeleteAccount = async () => {
    if (!firebaseUser) return;
    setDeleting(true);
    try {
      await deleteOwnAccountAndPersonalData(firebaseUser.uid);
      await signOut();
      navigate('/invite', { replace: true });
    } catch {
      showToast('Failed to delete account data.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AppShell>
      <form onSubmit={handleSave} className="max-w-3xl space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-[#F5F5F2] tracking-tight">Settings</h1>
            <p className="text-sm text-[#A0A7B1]">
              Manage privacy defaults, playback preferences, accessibility, and personal activity data.
            </p>
          </div>
          <Button type="submit" disabled={saving}>
            {saving ? 'Saving...' : 'Save Changes'}
          </Button>
        </div>

        {/* Account */}
        <section className="rounded-xl bg-[#15191F] border border-[#2B323C] p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#F5F5F2]">Account</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Display Name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
            <Input
              label="Username"
              value={`@${profile?.username || ''}`}
              disabled
              hint="Usernames are locked for consistency."
            />
          </div>
        </section>

        {/* Privacy */}
        <section className="rounded-xl bg-[#15191F] border border-[#2B323C] p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#F5F5F2]">Privacy</h2>
          <label className="flex items-start justify-between gap-4 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-[#F5F5F2]">Hide submitter identity on public cards</div>
              <div className="text-xs text-[#A0A7B1]">
                Keep shared video cards focused on content while retaining ownership privately for you and admins.
              </div>
            </div>
            <input
              type="checkbox"
              checked={hideSubmitter}
              onChange={(e) => setHideSubmitter(e.target.checked)}
              className="mt-1 w-4 h-4 accent-[#F07845]"
            />
          </label>
          <label className="flex items-start justify-between gap-4 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-[#F5F5F2]">Keep personal watch analytics private</div>
              <div className="text-xs text-[#A0A7B1]">
                Watch history and personal stats are never shared with other members.
              </div>
            </div>
            <input
              type="checkbox"
              checked={showStats}
              onChange={(e) => setShowStats(e.target.checked)}
              className="mt-1 w-4 h-4 accent-[#F07845]"
            />
          </label>
          <label className="flex items-start justify-between gap-4 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-[#F5F5F2]">Save search history</div>
              <div className="text-xs text-[#A0A7B1]">
                Store recent search queries privately for faster lookback.
              </div>
            </div>
            <input
              type="checkbox"
              checked={retainSearch}
              onChange={(e) => setRetainSearch(e.target.checked)}
              className="mt-1 w-4 h-4 accent-[#F07845]"
            />
          </label>
        </section>

        {/* Playback & Accessibility */}
        <section className="rounded-xl bg-[#15191F] border border-[#2B323C] p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#F5F5F2]">Playback & Accessibility</h2>
          <div className="max-w-xs">
            <Select label="Default Playback Speed" value={speed} onChange={(e) => setSpeed(e.target.value)}>
              <option value="0.75">0.75x</option>
              <option value="1">1.0x (Normal)</option>
              <option value="1.25">1.25x</option>
              <option value="1.5">1.5x</option>
              <option value="2">2.0x</option>
            </Select>
          </div>
          <label className="flex items-start justify-between gap-4 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-[#F5F5F2]">Resume playback from saved position</div>
              <div className="text-xs text-[#A0A7B1]">Automatically continue supported videos where you left off.</div>
            </div>
            <input
              type="checkbox"
              checked={resume}
              onChange={(e) => setResume(e.target.checked)}
              className="mt-1 w-4 h-4 accent-[#F07845]"
            />
          </label>
          <label className="flex items-start justify-between gap-4 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-[#F5F5F2]">Autoplay next recommended video</div>
              <div className="text-xs text-[#A0A7B1]">Advance automatically when a supported video finishes.</div>
            </div>
            <input
              type="checkbox"
              checked={autoplay}
              onChange={(e) => setAutoplay(e.target.checked)}
              className="mt-1 w-4 h-4 accent-[#F07845]"
            />
          </label>
          <label className="flex items-start justify-between gap-4 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-[#F5F5F2]">Reduced motion</div>
              <div className="text-xs text-[#A0A7B1]">Minimize UI animations across transitions and modals.</div>
            </div>
            <input
              type="checkbox"
              checked={reducedMotion}
              onChange={(e) => setReducedMotion(e.target.checked)}
              className="mt-1 w-4 h-4 accent-[#F07845]"
            />
          </label>
        </section>

        {/* Notifications */}
        <section className="rounded-xl bg-[#15191F] border border-[#2B323C] p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#F5F5F2]">Notifications</h2>
          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <span className="text-sm text-[#F5F5F2]">Personal record & milestone alerts</span>
            <input
              type="checkbox"
              checked={notifyMilestones}
              onChange={(e) => setNotifyMilestones(e.target.checked)}
              className="w-4 h-4 accent-[#F07845]"
            />
          </label>
          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <span className="text-sm text-[#F5F5F2]">Platform announcements</span>
            <input
              type="checkbox"
              checked={notifyAnnouncements}
              onChange={(e) => setNotifyAnnouncements(e.target.checked)}
              className="w-4 h-4 accent-[#F07845]"
            />
          </label>
          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <span className="text-sm text-[#F5F5F2]">Security & session notices</span>
            <input
              type="checkbox"
              checked={notifySecurity}
              onChange={(e) => setNotifySecurity(e.target.checked)}
              className="w-4 h-4 accent-[#F07845]"
            />
          </label>
        </section>

        {/* Data & Danger Zone */}
        <section className="rounded-xl bg-[#15191F] border border-[#2B323C] p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#F5F5F2]">Activity & Data Management</h2>
          <div className="flex flex-wrap gap-3">
            <Button type="button" variant="secondary" size="sm" onClick={() => void handleExportData()}>
              <Download className="w-3.5 h-3.5" />
              <span>Export Personal Data (JSON)</span>
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={async () => {
                if (!firebaseUser) return;
                try {
                  await clearWatchHistory(firebaseUser.uid);
                  showToast('Watch history cleared.', 'info');
                } catch {
                  showToast('Could not clear watch history.', 'error');
                }
              }}
            >
              Clear Watch History
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={async () => {
                if (!firebaseUser) return;
                try {
                  await clearSearchHistory(firebaseUser.uid);
                  showToast('Search history cleared.', 'info');
                } catch {
                  showToast('Could not clear search history.', 'error');
                }
              }}
            >
              Clear Search History
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={async () => {
                if (!firebaseUser) return;
                try {
                  await resetRecommendationPreferences(firebaseUser.uid, prefs);
                  await refreshSession();
                  showToast('Personalized recommendations reset.', 'success');
                } catch {
                  showToast('Could not reset recommendation preferences.', 'error');
                }
              }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Personalized Recommendations</span>
            </Button>
          </div>

          <div className="pt-4 border-t border-[#2B323C] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-[#A0A7B1] flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#E16A6A]" />
              <span>Permanently delete your profile, saved items, collections, and private history.</span>
            </div>
            <Button type="button" variant="danger" size="sm" onClick={() => setDeleteDialogOpen(true)}>
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Account</span>
            </Button>
          </div>
        </section>

        <PWAInstallSettingsSection />

        {/* Legal & Policies */}
        <section className="rounded-xl bg-[#15191F] border border-[#2B323C] p-6 space-y-3">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#A0A7B1]" />
            <h2 className="text-base font-semibold text-[#F5F5F2]">Legal & Policies</h2>
          </div>
          <p className="text-xs text-[#A0A7B1]">
            Review how private invitation access, activity data, and uploaded or shared media rights are governed.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <a
              href="/legal/terms"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D0F12] border border-[#2B323C] hover:border-[#F07845] text-xs text-[#F5F5F2] xoan-transition"
            >
              <span>Terms of Service</span>
              <ExternalLink className="w-3 h-3 text-[#A0A7B1]" />
            </a>
            <a
              href="/legal/privacy"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D0F12] border border-[#2B323C] hover:border-[#F07845] text-xs text-[#F5F5F2] xoan-transition"
            >
              <span>Privacy Policy</span>
              <ExternalLink className="w-3 h-3 text-[#A0A7B1]" />
            </a>
            <a
              href="/legal/copyright"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D0F12] border border-[#2B323C] hover:border-[#F07845] text-xs text-[#F5F5F2] xoan-transition"
            >
              <span>Copyright Policy</span>
              <ExternalLink className="w-3 h-3 text-[#A0A7B1]" />
            </a>
          </div>
        </section>
      </form>

      <ConfirmDialog
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        onConfirm={() => void handleDeleteAccount()}
        title="Delete Your Account"
        message="This permanently deletes your xoan profile, saved videos, watch history, collections, and statistics. This action cannot be undone."
        confirmLabel="Permanently Delete"
        danger
        loading={deleting}
      />
    </AppShell>
  );
}
