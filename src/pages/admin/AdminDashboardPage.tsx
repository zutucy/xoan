/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Film, Flag, KeyRound, Users } from 'lucide-react';
import { AdminShell } from '../../components/layout/AdminShell';
import { ErrorBanner } from '../../components/ui/Primitives';
import {
  listAllUsersAdmin,
  listAllVideosAdmin,
  listCategories,
  listInvitationsAdmin,
  listReportsAdmin,
} from '../../lib/firebase/dbService';
import { formatHumanDuration } from '../../lib/formatters';
import type { CategoryRecord, InvitationRecord, ReportRecord, UserProfile, VideoPost } from '../../types/xoan';

export function AdminDashboardPage() {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [videos, setVideos] = useState<VideoPost[]>([]);
  const [invitations, setInvitations] = useState<InvitationRecord[]>([]);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setError(null);
    try {
      const [u, v, inv, rep, cats] = await Promise.all([
        listAllUsersAdmin(),
        listAllVideosAdmin(),
        listInvitationsAdmin(),
        listReportsAdmin(),
        listCategories(true),
      ]);
      setUsers(u);
      setVideos(v);
      setInvitations(inv);
      setReports(rep);
      setCategories(cats);
    } catch {
      setError('Could not load administrator metrics.');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const totalQualifiedViews = useMemo(
    () => videos.reduce((sum, v) => sum + (v.qualifiedViewsCount || 0), 0),
    [videos]
  );
  const totalWatchSeconds = useMemo(
    () => videos.reduce((sum, v) => sum + (v.totalWatchSeconds || 0), 0),
    [videos]
  );
  const openReports = reports.filter((r) => r.status === 'open' || r.status === 'reviewing').length;
  const activeInvites = invitations.filter((i) => i.status === 'active' && Date.parse(i.expiresAt) > Date.now()).length;

  const categoryChart = useMemo(() => {
    const counts = new Map<string, number>();
    videos.forEach((v) => {
      const name = categories.find((c) => c.id === v.categoryId)?.name || 'Other';
      counts.set(name, (counts.get(name) || 0) + 1);
    });
    return Array.from(counts.entries()).map(([name, count]) => ({ name, count }));
  }, [videos, categories]);

  return (
    <AdminShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-[#F5F5F2] tracking-tight">Admin Dashboard</h1>
          <p className="text-sm text-[#A0A7B1]">
            Platform overview across members, videos, invitations, and moderation queue.
          </p>
        </div>

        {error && <ErrorBanner message={error} onRetry={() => void load()} />}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Active Members', value: users.filter((u) => u.status === 'active').length, icon: <Users className="w-4 h-4 text-[#F07845]" /> },
            { label: 'Shared Videos', value: videos.filter((v) => v.visibility !== 'removed').length, icon: <Film className="w-4 h-4 text-[#55B88A]" /> },
            { label: 'Active Invitations', value: activeInvites, icon: <KeyRound className="w-4 h-4 text-[#E8B65A]" /> },
            { label: 'Open Reports', value: openReports, icon: <Flag className="w-4 h-4 text-[#E16A6A]" /> },
          ].map((item) => (
            <div key={item.label} className="rounded-xl bg-[#15191F] border border-[#2B323C] p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-[#A0A7B1]">
                <span>{item.label}</span>
                {item.icon}
              </div>
              <div className="text-2xl font-semibold font-mono tabular-nums text-[#F5F5F2]">
                {item.value}
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 rounded-2xl bg-[#15191F] border border-[#2B323C] p-5 space-y-4">
            <h2 className="text-base font-semibold text-[#F5F5F2]">Videos by Category</h2>
            {categoryChart.length === 0 ? (
              <p className="text-sm text-[#A0A7B1]">No shared videos yet.</p>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categoryChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#2B323C" />
                    <XAxis dataKey="name" stroke="#A0A7B1" fontSize={12} />
                    <YAxis stroke="#A0A7B1" fontSize={12} allowDecimals={false} />
                    <Tooltip
                      cursor={{ fill: 'rgba(240, 120, 69, 0.08)' }}
                      contentStyle={{
                        backgroundColor: '#1D232B',
                        borderColor: '#2B323C',
                        borderRadius: '10px',
                        color: '#F5F5F2',
                      }}
                    />
                    <Bar dataKey="count" name="Videos" fill="#F07845" maxBarSize={72} radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="lg:col-span-4 rounded-2xl bg-[#15191F] border border-[#2B323C] p-5 space-y-4">
            <h2 className="text-base font-semibold text-[#F5F5F2]">Aggregate Activity</h2>
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between py-2 border-b border-[#2B323C]">
                <span className="text-[#A0A7B1]">Total Qualified Views</span>
                <span className="font-mono tabular-nums font-semibold">{totalQualifiedViews}</span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-[#2B323C]">
                <span className="text-[#A0A7B1]">Total Verified Watch Time</span>
                <span className="font-mono tabular-nums font-semibold">{formatHumanDuration(totalWatchSeconds)}</span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-[#2B323C]">
                <span className="text-[#A0A7B1]">Total Invitations Issued</span>
                <span className="font-mono tabular-nums font-semibold">{invitations.length}</span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="text-[#A0A7B1]">Suspended Accounts</span>
                <span className="font-mono tabular-nums font-semibold">
                  {users.filter((u) => u.status === 'suspended').length}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
