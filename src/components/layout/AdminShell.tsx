/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ClipboardList,
  Film,
  Flag,
  FolderTree,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { Link, navigate, useLocationState } from '../../lib/router';
import { useAuth } from '../../contexts/AuthContext';
import { BrandWordmark } from '../ui/BrandLogo';
import { ConfirmDialog, buttonClasses } from '../ui/Primitives';

const ADMIN_NAV = [
  { to: '/admin/dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-[18px] h-[18px]" /> },
  { to: '/admin/invitations', label: 'Invitations', icon: <KeyRound className="w-[18px] h-[18px]" /> },
  { to: '/admin/users', label: 'Users', icon: <Users className="w-[18px] h-[18px]" /> },
  { to: '/admin/videos', label: 'Videos', icon: <Film className="w-[18px] h-[18px]" /> },
  { to: '/admin/categories', label: 'Categories', icon: <FolderTree className="w-[18px] h-[18px]" /> },
  { to: '/admin/reports', label: 'Reports', icon: <Flag className="w-[18px] h-[18px]" /> },
  { to: '/admin/audit-logs', label: 'Audit Logs', icon: <ClipboardList className="w-[18px] h-[18px]" /> },
  { to: '/admin/settings', label: 'Admin Settings', icon: <Settings className="w-[18px] h-[18px]" /> },
  { to: '/admin/system', label: 'System Status', icon: <Activity className="w-[18px] h-[18px]" /> },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocationState();
  const { adminRecord, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const handleConfirmedSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      setLogoutConfirmOpen(false);
      setMobileOpen(false);
      navigate('/admin/login', { replace: true });
    } finally {
      setSigningOut(false);
    }
  };

  const navList = (
    <nav aria-label="Admin navigation" className="space-y-1">
      {ADMIN_NAV.map((item) => {
        const active = pathname === item.to;
        return (
          <Link
            key={item.to}
            to={item.to}
            onClick={() => setMobileOpen(false)}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm whitespace-nowrap xoan-transition ${
              active
                ? 'bg-[#1D232B] text-[#F5F5F2] font-semibold border border-[#2B323C]'
                : 'text-[#A0A7B1] hover:text-[#F5F5F2] hover:bg-[#1D232B]/65 border border-transparent'
            }`}
          >
            <span className={active ? 'text-[#F07845]' : 'text-[#A0A7B1]'}>{item.icon}</span>
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#0D0F12] text-[#F5F5F2] flex">
      <aside className="hidden md:flex flex-col w-[244px] shrink-0 border-r border-[#2B323C] bg-[#0D0F12] sticky top-0 h-screen">
        <div className="h-[68px] px-5 flex items-center justify-between border-b border-[#2B323C] shrink-0">
          <Link to="/admin/dashboard" className="flex items-center gap-2">
            <BrandWordmark height={22} />
          </Link>
          <span className="text-[11px] font-mono text-[#F07845]">
            {adminRecord?.role === 'owner' ? 'Owner' : 'Admin'}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto xoan-sidebar-scroll px-3 py-4">{navList}</div>

        <div className="p-3 border-t border-[#2B323C] space-y-1 shrink-0">
          <Link
            to="/home"
            className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-[#A0A7B1] hover:text-[#F5F5F2] hover:bg-[#1D232B] xoan-transition"
          >
            <ArrowLeft className="w-[18px] h-[18px]" />
            <span>Back to Platform</span>
          </Link>
          <button
            type="button"
            onClick={() => setLogoutConfirmOpen(true)}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-[#A0A7B1] hover:text-[#E16A6A] hover:bg-[#1D232B] cursor-pointer xoan-transition"
          >
            <LogOut className="w-[18px] h-[18px]" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-[68px] sticky top-0 z-20 bg-[#0D0F12]/95 backdrop-blur-sm border-b border-[#2B323C] px-4 md:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open admin menu"
              className={`md:hidden ${buttonClasses({ variant: 'icon', size: 'icon' })}`}
            >
              <Menu className="w-4 h-4" />
            </button>
            <span className="text-sm font-medium text-[#A0A7B1] truncate">Administration Console</span>
          </div>
          <div className="text-xs font-mono text-[#A0A7B1] truncate max-w-[180px] sm:max-w-[240px]">
            {adminRecord?.email}
          </div>
        </header>

        <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 md:px-8 py-6 min-w-0">
          {adminRecord?.mustChangePassword && pathname !== '/admin/settings' && (
            <div className="mb-6 rounded-xl bg-[#E8B65A]/10 border border-[#E8B65A]/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-sm text-[#F5F5F2]">
                Security requirement: Please replace your temporary password before continuing routine admin tasks.
              </p>
              <Link
                to="/admin/settings"
                className={buttonClasses({ variant: 'primary', size: 'sm' })}
              >
                Update Password
              </Link>
            </div>
          )}
          {children}
        </main>
      </div>

      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-black/75 flex" onClick={() => setMobileOpen(false)}>
          <div
            className="w-72 max-w-[85vw] bg-[#15191F] border-r border-[#2B323C] p-5 flex flex-col justify-between overflow-y-auto xoan-sidebar-scroll"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <BrandWordmark height={22} />
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close admin menu"
                  className="p-1.5 rounded-lg text-[#A0A7B1] hover:text-[#F5F5F2] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {navList}
            </div>
            <div className="space-y-2 pt-4 border-t border-[#2B323C]">
              <Link to="/home" className="text-sm text-[#A0A7B1] hover:text-[#F5F5F2] flex items-center gap-2 py-2">
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Platform</span>
              </Link>
              <button
                type="button"
                onClick={() => setLogoutConfirmOpen(true)}
                className="w-full text-left text-sm text-[#E16A6A] hover:bg-[#E16A6A]/10 rounded-lg px-2 py-2 flex items-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={logoutConfirmOpen}
        onClose={() => setLogoutConfirmOpen(false)}
        onConfirm={() => void handleConfirmedSignOut()}
        title="Sign out of XOAN?"
        message="Are you sure you want to sign out of your administrator account?"
        confirmLabel="Sign Out"
        danger
        loading={signingOut}
      />
    </div>
  );
}
