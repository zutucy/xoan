/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { Button, EmptyState } from '../components/ui/Primitives';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { markAllNotificationsRead, markNotificationRead } from '../lib/firebase/dbService';
import { formatShortDateTime } from '../lib/formatters';

export function NotificationsPage() {
  const { firebaseUser, notifications, refreshSession } = useAuth();
  const { showToast } = useToast();
  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleMarkOne = async (id: string) => {
    if (!firebaseUser) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      showToast("You're offline. Reconnect to update notifications.", 'error');
      return;
    }
    try {
      await markNotificationRead(firebaseUser.uid, id);
      await refreshSession();
    } catch {
      showToast('Could not mark notification as read.', 'error');
    }
  };

  const handleMarkAll = async () => {
    if (!firebaseUser) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      showToast("You're offline. Reconnect to update notifications.", 'error');
      return;
    }
    try {
      await markAllNotificationsRead(firebaseUser.uid, notifications);
      await refreshSession();
    } catch {
      showToast('Could not mark notifications as read.', 'error');
    }
  };

  return (
    <AppShell>
      <div className="max-w-3xl space-y-6 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold text-[#F5F5F2] tracking-tight">Notifications</h1>
            <p className="text-sm text-[#A0A7B1]">
              Milestones, security alerts, and platform updates.
            </p>
          </div>
          {unreadCount > 0 && (
            <Button variant="secondary" size="sm" onClick={() => void handleMarkAll()} className="self-start sm:self-auto">
              <CheckCheck className="w-4 h-4" />
              <span>Mark All Read</span>
            </Button>
          )}
        </div>

        {notifications.length === 0 ? (
          <EmptyState
            icon={<Bell className="w-6 h-6" />}
            title="You are all caught up"
            description="Notifications about monthly personal records, invitations, and account security will appear here."
          />
        ) : (
          <div className="space-y-3">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4 xoan-transition ${
                  n.read
                    ? 'bg-[#15191F] border-[#2B323C] text-[#A0A7B1]'
                    : 'bg-[#1D232B] border-[#F07845]/50 text-[#F5F5F2]'
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-[#F5F5F2]">
                    <span>{n.title}</span>
                    {!n.read && <span className="text-[11px] font-mono text-[#F07845]">New</span>}
                  </div>
                  <p className="text-sm text-[#A0A7B1] leading-relaxed break-words">{n.message}</p>
                  <div className="text-xs font-mono tabular-nums text-[#A0A7B1]">
                    {formatShortDateTime(n.createdAt)}
                  </div>
                </div>
                {!n.read && (
                  <Button size="sm" variant="ghost" onClick={() => void handleMarkOne(n.id)} className="self-start shrink-0">
                    Mark read
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
