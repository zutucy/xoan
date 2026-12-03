/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  Bookmark,
  ChevronDown,
  Clock,
  Compass,
  FolderHeart,
  History,
  Home,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  Shield,
  TrendingUp,
  User,
  X,
} from 'lucide-react';
import { Link, navigate, useLocationState } from '../../lib/router';
import { useAuth } from '../../contexts/AuthContext';
import { BrandMarkIcon, BrandWordmark } from '../ui/BrandLogo';
import { UserAvatar } from '../media';
import { ConfirmDialog, buttonClasses } from '../ui/Primitives';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { IOSInstallModal } from '../pwa/PWAInstallControls';
import { Download } from 'lucide-react';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
}

const DISCOVERY_NAV: NavItem[] = [
  { to: '/home', label: 'Home', icon: <Home className="w-[19px] h-[19px]" /> },
  { to: '/explore', label: 'Explore', icon: <Compass className="w-[19px] h-[19px]" /> },
  { to: '/trending', label: 'Trending', icon: <TrendingUp className="w-[19px] h-[19px]" /> },
];

const CREATE_NAV: NavItem[] = [
  { to: '/share', label: 'Share Video', icon: <Plus className="w-[19px] h-[19px]" /> },
];

const LIBRARY_NAV: NavItem[] = [
  { to: '/continue-watching', label: 'Continue Watching', icon: <Clock className="w-[19px] h-[19px]" /> },
  { to: '/saved', label: 'Saved Videos', icon: <Bookmark className="w-[19px] h-[19px]" /> },
  { to: '/collections', label: 'Collections', icon: <FolderHeart className="w-[19px] h-[19px]" /> },
  { to: '/history', label: 'Watch History', icon: <History className="w-[19px] h-[19px]" /> },
];

const PERSONAL_NAV: NavItem[] = [
  { to: '/statistics', label: 'Watch Analytics', icon: <BarChart3 className="w-[19px] h-[19px]" /> },
  { to: '/profile', label: 'My Profile', icon: <User className="w-[19px] h-[19px]" /> },
  { to: '/notifications', label: 'Notifications', icon: <Bell className="w-[19px] h-[19px]" /> },
  { to: '/settings', label: 'Settings', icon: <Settings className="w-[19px] h-[19px]" /> },
];

const SIDEBAR_STORAGE_KEY = 'xoan_sidebar_collapsed';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocationState();
  const { profile, adminRecord, unreadNotifications, signOut } = useAuth();
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [hoveredTooltip, setHoveredTooltip] = useState<{ label: string; top: number } | null>(null);

  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const isActiveAdmin = Boolean(adminRecord && adminRecord.status === 'active');
  const { showInstallEntry, iosModalOpen, setIosModalOpen, promptInstall } = usePWAInstall();

  useEffect(() => {
    if (!profileMenuOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileMenuOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [profileMenuOpen]);

  // Clear collapsed tooltip whenever sidebar expands or route changes
  useEffect(() => {
    setHoveredTooltip(null);
    setProfileMenuOpen(false);
  }, [collapsed, pathname]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  };

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchText.trim();
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/search');
  };

  const handleConfirmedAdminSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      setLogoutConfirmOpen(false);
      setMobileDrawerOpen(false);
      setProfileMenuOpen(false);
      navigate('/admin/login', { replace: true });
    } finally {
      setSigningOut(false);
    }
  };

  const showFloatingTip = (el: HTMLElement, label: string) => {
    if (!collapsed) return;
    const rect = el.getBoundingClientRect();
    setHoveredTooltip({ label, top: rect.top + rect.height / 2 });
  };

  const renderNavLink = (item: NavItem, showLabel = true) => {
    const active = pathname === item.to || (item.to !== '/home' && pathname.startsWith(item.to));
    const isCollapsedDesktop = !showLabel;
    return (
      <Link
        key={item.to}
        to={item.to}
        title={isCollapsedDesktop ? item.label : undefined}
        ariaLabel={item.label}
        onClick={() => {
          setMobileDrawerOpen(false);
          setHoveredTooltip(null);
        }}
        onMouseEnter={(e) => isCollapsedDesktop && showFloatingTip(e.currentTarget, item.label)}
        onMouseLeave={() => isCollapsedDesktop && setHoveredTooltip(null)}
        onFocus={(e) => isCollapsedDesktop && showFloatingTip(e.currentTarget, item.label)}
        onBlur={() => isCollapsedDesktop && setHoveredTooltip(null)}
        className={`relative flex items-center ${
          isCollapsedDesktop ? 'justify-center px-2.5' : 'gap-3 px-3'
        } py-2.5 rounded-lg text-sm whitespace-nowrap shrink-0 xoan-transition ${
          active
            ? 'bg-[#1D232B] text-[#F5F5F2] font-semibold border border-[#2B323C]'
            : 'text-[#A0A7B1] hover:text-[#F5F5F2] hover:bg-[#1D232B]/65 border border-transparent'
        }`}
      >
        <span className={`shrink-0 ${active ? 'text-[#F07845]' : 'text-[#A0A7B1]'}`}>
          {item.icon}
        </span>
        {showLabel && <span className="truncate">{item.label}</span>}
        {item.to === '/notifications' && unreadNotifications > 0 && (
          showLabel ? (
            <span className="ml-auto text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-[#F07845]/15 text-[#F07845]">
              {unreadNotifications}
            </span>
          ) : (
            <span
              className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#F07845]"
              aria-hidden="true"
            />
          )
        )}
      </Link>
    );
  };

  const allMobileNav = [
    ...DISCOVERY_NAV,
    ...CREATE_NAV,
    ...LIBRARY_NAV,
    ...PERSONAL_NAV,
  ];

  return (
    <div className="min-h-screen bg-[#0D0F12] text-[#F5F5F2] flex">
      {/* Desktop & Tablet Sidebar */}
      <aside
        className={`hidden md:flex flex-col shrink-0 border-r border-[#2B323C] bg-[#0D0F12] sticky top-0 h-screen xoan-transition ${
          collapsed ? 'w-[80px]' : 'w-[244px]'
        }`}
      >
        {/* Brand + Collapse Toggle Row */}
        <div
          className={`h-[68px] flex items-center border-b border-[#2B323C] shrink-0 ${
            collapsed ? 'px-2.5 justify-between gap-1' : 'px-4 justify-between gap-2'
          }`}
        >
          <Link
            to="/home"
            ariaLabel="xoan Home"
            className={`flex items-center justify-center shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F07845] ${
              collapsed ? 'w-8 h-8' : ''
            }`}
          >
            {collapsed ? <BrandMarkIcon height={28} /> : <BrandWordmark height={24} />}
          </Link>
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#A0A7B1] hover:text-[#F5F5F2] hover:bg-[#1D232B] xoan-transition cursor-pointer shrink-0"
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        {/* Grouped Navigation */}
        <nav
          aria-label="Main navigation"
          className="flex-1 overflow-y-auto overflow-x-hidden xoan-sidebar-scroll px-3 py-4 space-y-5"
        >
          <div className="space-y-1">
            {!collapsed && (
              <p className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wider text-[#A0A7B1]/75">
                Discovery
              </p>
            )}
            {DISCOVERY_NAV.map((item) => renderNavLink(item, !collapsed))}
          </div>

          <div className="space-y-1 pt-3 border-t border-[#2B323C]/80">
            {!collapsed && (
              <p className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wider text-[#A0A7B1]/75">
                Create
              </p>
            )}
            {CREATE_NAV.map((item) => renderNavLink(item, !collapsed))}
          </div>

          <div className="space-y-1 pt-3 border-t border-[#2B323C]/80">
            {!collapsed && (
              <p className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wider text-[#A0A7B1]/75">
                Personal Library
              </p>
            )}
            {LIBRARY_NAV.map((item) => renderNavLink(item, !collapsed))}
          </div>

          <div className="space-y-1 pt-3 border-t border-[#2B323C]/80">
            {!collapsed && (
              <p className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wider text-[#A0A7B1]/75">
                Personal
              </p>
            )}
            {PERSONAL_NAV.map((item) => renderNavLink(item, !collapsed))}
          </div>

          {isActiveAdmin && (
            <div className="space-y-1 pt-3 border-t border-[#2B323C]/80">
              {!collapsed && (
                <p className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wider text-[#A0A7B1]/75">
                  Admin
                </p>
              )}
              {renderNavLink(
                { to: '/admin/dashboard', label: 'Admin Console', icon: <Shield className="w-[19px] h-[19px]" /> },
                !collapsed
              )}
            </div>
          )}
        </nav>

        {/* Logout is strictly reserved for authenticated Administrators (confirmed via modal) */}
        {isActiveAdmin && (
          <div className="p-3 border-t border-[#2B323C] shrink-0">
            <button
              type="button"
              title={collapsed ? 'Sign Out' : undefined}
              aria-label="Sign Out"
              onClick={() => setLogoutConfirmOpen(true)}
              onMouseEnter={(e) => collapsed && showFloatingTip(e.currentTarget, 'Sign Out')}
              onMouseLeave={() => collapsed && setHoveredTooltip(null)}
              className={`w-full flex items-center ${
                collapsed ? 'justify-center px-2.5' : 'gap-3 px-3'
              } py-2.5 rounded-lg text-sm text-[#A0A7B1] hover:text-[#F5F5F2] hover:bg-[#1D232B] xoan-transition cursor-pointer`}
            >
              <LogOut className="w-[19px] h-[19px] shrink-0" />
              {!collapsed && <span>Sign Out</span>}
            </button>
          </div>
        )}
      </aside>

      {/* Unclipped floating tooltip for collapsed sidebar */}
      {collapsed && hoveredTooltip && (
        <div
          role="tooltip"
          style={{ top: hoveredTooltip.top }}
          className="hidden md:block fixed left-[88px] -translate-y-1/2 z-50 px-2.5 py-1.5 rounded-lg bg-[#1D232B] border border-[#2B323C] text-xs font-medium text-[#F5F5F2] shadow-xl pointer-events-none whitespace-nowrap"
        >
          {hoveredTooltip.label}
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header Bar (68px) */}
        <header className="h-[68px] sticky top-0 z-30 bg-[#0D0F12]/95 backdrop-blur-sm border-b border-[#2B323C] px-3 sm:px-4 md:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 md:hidden shrink-0">
            <Link to="/home" ariaLabel="xoan Home" className="flex items-center">
              <BrandMarkIcon height={26} className="sm:hidden" />
              <span className="hidden sm:inline-flex items-center">
                <BrandWordmark height={22} />
              </span>
            </Link>
          </div>

          <form onSubmit={handleGlobalSearch} className="flex-1 max-w-xl min-w-0">
            <label htmlFor="global-search-input" className="sr-only">
              Search videos, categories, or hashtags
            </label>
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-[#A0A7B1] absolute left-3.5 pointer-events-none" />
              <input
                id="global-search-input"
                type="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search videos, topics, or hashtags..."
                className="w-full h-10 pl-10 pr-3.5 rounded-lg bg-[#15191F] border border-[#2B323C] focus:border-[#F07845] text-sm text-[#F5F5F2] placeholder:text-[#A0A7B1]/70 focus:outline-none focus:ring-2 focus:ring-[#F07845]/30 xoan-transition"
              />
            </div>
          </form>

          {/* Integrated Right Header Actions */}
          <div className="flex items-center gap-2 shrink-0">
            <Link
              to="/share"
              className={`hidden sm:inline-flex ${buttonClasses({ variant: 'primary', size: 'md' })}`}
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Share</span>
            </Link>

            <Link
              to="/notifications"
              ariaLabel="Notifications"
              title="Notifications"
              className={`relative ${buttonClasses({ variant: 'ghost', size: 'icon' })} hover:bg-[#1D232B]`}
            >
              <Bell className="w-[18px] h-[18px]" />
              {unreadNotifications > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#F07845] text-[#0D0F12] text-[10px] font-mono font-bold flex items-center justify-center tabular-nums leading-none">
                  {unreadNotifications > 9 ? '9+' : unreadNotifications}
                </span>
              )}
            </Link>

            {/* Profile Dropdown Control */}
            <div ref={profileMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                aria-label="Open profile menu"
                aria-haspopup="menu"
                aria-expanded={profileMenuOpen}
                className={`h-10 pl-1.5 pr-2 sm:pr-2.5 rounded-lg border flex items-center gap-2 xoan-transition cursor-pointer ${
                  profileMenuOpen
                    ? 'bg-[#1D232B] border-[#3A4350]'
                    : 'bg-[#15191F] border-[#2B323C] hover:bg-[#1D232B] hover:border-[#3A4350]'
                }`}
              >
                <UserAvatar
                  src={profile?.avatarUrl}
                  name={profile?.displayName}
                  size="sm"
                />
                <span className="hidden lg:inline text-sm font-medium text-[#F5F5F2] max-w-[120px] truncate">
                  {profile?.displayName || 'Member'}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-[#A0A7B1] xoan-transition hidden sm:block ${
                    profileMenuOpen ? 'rotate-180 text-[#F07845]' : ''
                  }`}
                />
              </button>

              {profileMenuOpen && (
                <div
                  role="menu"
                  aria-label="Profile options"
                  className="absolute right-0 top-full mt-2 z-50 w-56 rounded-xl bg-[#1D232B] border border-[#2B323C] shadow-2xl py-1.5 xoan-dropdown-enter"
                >
                  <div className="px-3.5 py-2 border-b border-[#2B323C]/80">
                    <div className="text-sm font-semibold text-[#F5F5F2] truncate">
                      {profile?.displayName || 'Member'}
                    </div>
                    {profile?.username && (
                      <div className="text-xs font-mono text-[#A0A7B1] truncate">
                        @{profile.username}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      navigate('/profile');
                    }}
                    className="w-full px-3.5 py-2 text-left text-sm text-[#F5F5F2] hover:bg-[#252D37] flex items-center gap-2.5 cursor-pointer xoan-transition"
                  >
                    <User className="w-4 h-4 text-[#A0A7B1]" />
                    <span>My Profile</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      navigate('/statistics');
                    }}
                    className="w-full px-3.5 py-2 text-left text-sm text-[#F5F5F2] hover:bg-[#252D37] flex items-center gap-2.5 cursor-pointer xoan-transition"
                  >
                    <BarChart3 className="w-4 h-4 text-[#A0A7B1]" />
                    <span>Watch Analytics</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      navigate('/settings');
                    }}
                    className="w-full px-3.5 py-2 text-left text-sm text-[#F5F5F2] hover:bg-[#252D37] flex items-center gap-2.5 cursor-pointer xoan-transition"
                  >
                    <Settings className="w-4 h-4 text-[#A0A7B1]" />
                    <span>Settings</span>
                  </button>

                  {showInstallEntry && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        void promptInstall();
                      }}
                      className="w-full px-3.5 py-2 text-left text-sm text-[#F07845] hover:bg-[#252D37] flex items-center gap-2.5 cursor-pointer xoan-transition"
                    >
                      <Download className="w-4 h-4 shrink-0" />
                      <span>Install Xoan App</span>
                    </button>
                  )}

                  {isActiveAdmin && (
                    <>
                      <div className="my-1 border-t border-[#2B323C]/80" />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          navigate('/admin/dashboard');
                        }}
                        className="w-full px-3.5 py-2 text-left text-sm text-[#F5F5F2] hover:bg-[#252D37] flex items-center gap-2.5 cursor-pointer xoan-transition"
                      >
                        <Shield className="w-4 h-4 text-[#F07845]" />
                        <span>Admin Console</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          setLogoutConfirmOpen(true);
                        }}
                        className="w-full px-3.5 py-2 text-left text-sm text-[#E16A6A] hover:bg-[#E16A6A]/10 flex items-center gap-2.5 cursor-pointer xoan-transition"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Sign Out</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Viewport */}
        <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 md:px-8 py-6 pb-8 min-w-0">
          {children}
        </main>

        {/* Subtle Legal & Copyright Footer */}
        <footer className="w-full max-w-[1400px] mx-auto px-4 md:px-8 py-4 pb-24 md:pb-6 border-t border-[#2B323C]/60 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#A0A7B1]">
          <span>© 2026. All rights reserved.</span>
          <div className="flex items-center gap-4">
            <a
              href="/legal/terms"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#F5F5F2] xoan-transition"
            >
              Terms
            </a>
            <a
              href="/legal/privacy"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#F5F5F2] xoan-transition"
            >
              Privacy
            </a>
            <a
              href="/legal/copyright"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#F5F5F2] xoan-transition"
            >
              Copyright
            </a>
          </div>
        </footer>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-[#0D0F12]/95 backdrop-blur-sm border-t border-[#2B323C] grid grid-cols-5 items-center px-1"
      >
        {[
          { to: '/home', label: 'Home', icon: <Home className="w-5 h-5" /> },
          { to: '/explore', label: 'Explore', icon: <Compass className="w-5 h-5" /> },
          { to: '/share', label: 'Share', icon: <Plus className="w-5 h-5" /> },
          { to: '/saved', label: 'Saved', icon: <Bookmark className="w-5 h-5" /> },
        ].map((item) => {
          const active = pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] ${
                active ? 'text-[#F07845] font-medium' : 'text-[#A0A7B1]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] text-[#A0A7B1] cursor-pointer"
        >
          <Menu className="w-5 h-5" />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile More Drawer */}
      {mobileDrawerOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/75 flex justify-end"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            className="w-72 max-w-[85vw] h-full bg-[#15191F] border-l border-[#2B323C] p-5 flex flex-col justify-between overflow-y-auto xoan-sidebar-scroll"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <BrandWordmark height={22} />
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-1.5 rounded-lg text-[#A0A7B1] hover:text-[#F5F5F2] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="space-y-1">
                {allMobileNav.map((item) => renderNavLink(item, true))}
                {isActiveAdmin &&
                  renderNavLink(
                    { to: '/admin/dashboard', label: 'Admin Console', icon: <Shield className="w-[19px] h-[19px]" /> },
                    true
                  )}
              </div>
            </div>
            {isActiveAdmin && (
              <button
                type="button"
                onClick={() => setLogoutConfirmOpen(true)}
                className="mt-6 w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-[#E16A6A] hover:bg-[#E16A6A]/10 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={logoutConfirmOpen}
        onClose={() => setLogoutConfirmOpen(false)}
        onConfirm={() => void handleConfirmedAdminSignOut()}
        title="Sign out of XOAN?"
        message="Are you sure you want to sign out of your administrator account?"
        confirmLabel="Sign Out"
        danger
        loading={signingOut}
      />
      <IOSInstallModal open={iosModalOpen} onClose={() => setIosModalOpen(false)} />
    </div>
  );
}
