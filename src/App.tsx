/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useEffect } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastProvider } from './contexts/ToastContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { PlayerProvider } from './contexts/PlayerContext';
import { FloatingMiniPlayer } from './components/player/FloatingMiniPlayer';
import { useLocationState, navigate } from './lib/router';
import {
  buildInviteUrlWithNext,
  buildProfileSetupUrlWithNext,
  sanitizeNextPath,
} from './lib/domain/redirects';
import { BrandMarkIcon } from './components/ui/BrandLogo';
import { OfflineBanner } from './components/ui/OfflineBanner';
import { PWAStatusCoordinator } from './lib/pwa/usePWA';
import { Button } from './components/ui/Primitives';

// Pages
import { InvitePage } from './pages/InvitePage';
import { ProfileSetupPage } from './pages/ProfileSetupPage';
import { HomePage } from './pages/HomePage';
import { ExplorePage } from './pages/ExplorePage';
import { TrendingPage } from './pages/TrendingPage';
import { SearchPage } from './pages/SearchPage';
import { VideoWatchPage } from './pages/VideoWatchPage';
import { ShareVideoPage } from './pages/ShareVideoPage';
import { SavedPage } from './pages/SavedPage';
import { ContinueWatchingPage } from './pages/ContinueWatchingPage';
import { HistoryPage } from './pages/HistoryPage';
import { CollectionsPage } from './pages/CollectionsPage';
import { ProfilePage } from './pages/ProfilePage';
import { StatisticsPage } from './pages/StatisticsPage';
import { SettingsPage } from './pages/SettingsPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { LegalDocumentPage } from './pages/LegalPages';
import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminInvitationsPage, AdminUsersPage } from './pages/admin/AdminInvitationsUsersPages';
import {
  AdminAuditLogsPage,
  AdminCategoriesPage,
  AdminReportsPage,
  AdminVideosPage,
} from './pages/admin/AdminModerationPages';
import { AdminSettingsPage, AdminSystemPage } from './pages/admin/AdminSettingsSystemPages';
import { ForbiddenPage, NotFoundPage } from './pages/ErrorPages';

function LoadingSplash({ label = 'Checking your session...' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-screen bg-[#0D0F12] flex flex-col items-center justify-center gap-5 px-6"
    >
      <BrandMarkIcon height={48} />
      <div className="flex flex-col items-center gap-3">
        <div
          aria-hidden="true"
          className="w-5 h-5 rounded-full border-2 border-[#2B323C] border-t-[#F07845] animate-spin"
        />
        <p className="text-xs font-medium tracking-wide text-[#A0A7B1]">{label}</p>
      </div>
    </div>
  );
}

function Redirect({ to }: { to: string }) {
  useEffect(() => {
    navigate(to, { replace: true });
  }, [to]);
  return <LoadingSplash label="Redirecting..." />;
}

function SuspendedNotice() {
  return (
    <div className="min-h-screen bg-[#0D0F12] text-[#F5F5F2] flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-2xl bg-[#15191F] border border-[#2B323C] p-6 text-center space-y-4">
        <h1 className="text-lg font-semibold">Account Suspended</h1>
        <p className="text-sm text-[#A0A7B1]">
          Your access to xoan has been suspended by an administrator. Contact your administrator for assistance.
        </p>
        <Button variant="secondary" onClick={() => navigate('/invite')}>
          Return to Entry
        </Button>
      </div>
    </div>
  );
}

const MEMBER_PATHS = new Set([
  '/home',
  '/explore',
  '/trending',
  '/search',
  '/share',
  '/saved',
  '/continue-watching',
  '/history',
  '/collections',
  '/profile',
  '/statistics',
  '/settings',
  '/notifications',
]);

function RouteView() {
  const { pathname, search, searchParams } = useLocationState();
  const { firebaseUser, profile, adminRecord, loading, pendingInviteDigest } = useAuth();

  const path = pathname !== '/' && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
  const fullRequestedPath = `${path}${search || ''}`;
  const safeNextFromQuery = sanitizeNextPath(searchParams.get('next'), '/home');

  // Public, read-only legal routes must render immediately without requiring session authentication
  if (path === '/legal/terms') return <LegalDocumentPage slug="terms" />;
  if (path === '/legal/privacy') return <LegalDocumentPage slug="privacy" />;
  if (path === '/legal/copyright') return <LegalDocumentPage slug="copyright" />;

  if (loading) {
    return <LoadingSplash />;
  }

  const isActiveAdmin = Boolean(adminRecord && adminRecord.status === 'active');
  const isActiveMember = Boolean(
    firebaseUser && ((profile && profile.status === 'active') || isActiveAdmin)
  );

  if (path === '/403') return <ForbiddenPage />;
  if (path === '/404') return <NotFoundPage />;

  if (path === '/') {
    if (isActiveMember) return <Redirect to="/home" />;
    if (pendingInviteDigest) return <Redirect to="/profile-setup" />;
    return <Redirect to="/invite" />;
  }

  if (path === '/invite') {
    if (isActiveMember) return <Redirect to={safeNextFromQuery} />;
    return <InvitePage />;
  }

  if (path === '/profile-setup') {
    if (isActiveMember) return <Redirect to={safeNextFromQuery} />;
    return <ProfileSetupPage />;
  }

  if (path === '/admin/login') {
    if (isActiveAdmin) {
      return <Redirect to={sanitizeNextPath(searchParams.get('next'), '/admin/dashboard')} />;
    }
    return <AdminLoginPage />;
  }

  if (path.startsWith('/admin/')) {
    if (!firebaseUser) return <Redirect to="/admin/login" />;
    if (!isActiveAdmin) return <ForbiddenPage />;
    switch (path) {
      case '/admin/dashboard':
        return <AdminDashboardPage />;
      case '/admin/invitations':
        return <AdminInvitationsPage />;
      case '/admin/users':
        return <AdminUsersPage />;
      case '/admin/videos':
        return <AdminVideosPage />;
      case '/admin/categories':
        return <AdminCategoriesPage />;
      case '/admin/reports':
        return <AdminReportsPage />;
      case '/admin/audit-logs':
        return <AdminAuditLogsPage />;
      case '/admin/settings':
        return <AdminSettingsPage />;
      case '/admin/system':
        return <AdminSystemPage />;
      default:
        return <NotFoundPage />;
    }
  }

  const isKnownMemberRoute =
    MEMBER_PATHS.has(path) ||
    (path.startsWith('/videos/') && path.slice('/videos/'.length).trim().length > 0 && !path.slice('/videos/'.length).includes('/'));

  if (!isKnownMemberRoute) {
    return <NotFoundPage />;
  }

  if (profile?.status === 'suspended') {
    return <SuspendedNotice />;
  }

  if (!isActiveMember) {
    if (pendingInviteDigest && firebaseUser) {
      return <Redirect to={buildProfileSetupUrlWithNext(fullRequestedPath)} />;
    }
    return <Redirect to={buildInviteUrlWithNext(fullRequestedPath)} />;
  }

  if (path.startsWith('/videos/')) {
    return <VideoWatchPage videoId={path.slice('/videos/'.length).trim()} />;
  }

  switch (path) {
    case '/home':
      return <HomePage />;
    case '/explore':
      return <ExplorePage />;
    case '/trending':
      return <TrendingPage />;
    case '/search':
      return <SearchPage />;
    case '/share':
      return <ShareVideoPage />;
    case '/saved':
      return <SavedPage />;
    case '/continue-watching':
      return <ContinueWatchingPage />;
    case '/history':
      return <HistoryPage />;
    case '/collections':
      return <CollectionsPage />;
    case '/profile':
      return <ProfilePage />;
    case '/statistics':
      return <StatisticsPage />;
    case '/settings':
      return <SettingsPage />;
    case '/notifications':
      return <NotificationsPage />;
    default:
      return <NotFoundPage />;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <PlayerProvider>
            <OfflineBanner />
            <RouteView />
            <FloatingMiniPlayer />
            <PWAStatusCoordinator />
          </PlayerProvider>
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
