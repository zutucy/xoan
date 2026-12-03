/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, BarChart3, Clock, Eye, Film, Share2, X } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { EmptyState, ErrorBanner } from '../components/ui/Primitives';
import { useAuth } from '../contexts/AuthContext';
import {
  dismissPersonalRecord,
  listCategories,
  listDailyStats,
  listPublishedVideos,
  listWatchHistory,
  syncCurrentMonthPersonalRecord,
} from '../lib/firebase/dbService';
import {
  computeMostWatchedVideos,
  getAnalyticsWindowKeys,
  type AnalyticsRangeKey,
} from '../lib/domain/analytics';
import { formatHumanDuration } from '../lib/formatters';
import { Link } from '../lib/router';
import type {
  CategoryRecord,
  DailyStatRecord,
  PersonalRecordEntry,
  VideoPost,
  WatchHistoryRecord,
} from '../types/xoan';

export function StatisticsPage() {
  const { firebaseUser, profile } = useAuth();
  const [range, setRange] = useState<AnalyticsRangeKey>('30d');
  const [stats, setStats] = useState<DailyStatRecord[]>([]);
  const [history, setHistory] = useState<WatchHistoryRecord[]>([]);
  const [videos, setVideos] = useState<VideoPost[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [recordBanner, setRecordBanner] = useState<PersonalRecordEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStats = async () => {
    if (!firebaseUser) return;
    setLoading(true);
    setError(null);
    try {
      const [daily, hist, vids, cats] = await Promise.all([
        listDailyStats(firebaseUser.uid),
        listWatchHistory(firebaseUser.uid),
        listPublishedVideos(150),
        listCategories(true),
      ]);
      setStats(daily);
      setHistory(hist);
      setVideos(vids);
      setCategories(cats);

      if (profile?.preferences?.notifyMilestones !== false) {
        const rec = await syncCurrentMonthPersonalRecord(firebaseUser.uid, daily);
        if (rec && !rec.dismissed) {
          setRecordBanner(rec);
        }
      }
    } catch {
      setError('Could not load personal analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStats();
  }, [firebaseUser]);

  const windowBounds = useMemo(() => getAnalyticsWindowKeys(range), [range]);

  const filteredStats = useMemo(() => {
    if (windowBounds.mode === 'all') return stats;
    if (windowBounds.mode === 'exact_day' && windowBounds.targetKey) {
      return stats.filter((s) => s.dateKey === windowBounds.targetKey);
    }
    if (windowBounds.mode === 'min_day' && windowBounds.minDateKey) {
      return stats.filter((s) => s.dateKey >= windowBounds.minDateKey!);
    }
    return stats;
  }, [stats, windowBounds]);

  const filteredHistory = useMemo(() => {
    if (windowBounds.mode === 'all') return history;
    if (windowBounds.mode === 'exact_day' && windowBounds.targetKey) {
      return history.filter((h) => h.lastWatchedAt.slice(0, 10) === windowBounds.targetKey);
    }
    if (windowBounds.mode === 'min_day' && windowBounds.minDateKey) {
      return history.filter((h) => h.lastWatchedAt.slice(0, 10) >= windowBounds.minDateKey!);
    }
    return history;
  }, [history, windowBounds]);

  const totals = useMemo(() => {
    const activeSeconds = filteredStats.reduce((s, d) => s + (d.activeSeconds || 0), 0);
    const watchSeconds = filteredStats.reduce((s, d) => s + (d.watchSeconds || 0), 0);
    const qualifiedViews = filteredStats.reduce((s, d) => s + (d.qualifiedViews || 0), 0);
    const shared = filteredStats.reduce((s, d) => s + (d.videosShared || 0), 0);
    const completedCount = filteredHistory.filter((h) => h.completed).length;
    return { activeSeconds, watchSeconds, qualifiedViews, shared, completedCount };
  }, [filteredStats, filteredHistory]);

  const chartSeries = useMemo(() => {
    return filteredStats.map((d) => ({
      date: d.dateKey.slice(5),
      activeMinutes: Math.round((d.activeSeconds || 0) / 60),
      watchMinutes: Math.round((d.watchSeconds || 0) / 60),
    }));
  }, [filteredStats]);

  const categoryNamesById = useMemo(() => {
    const map: Record<string, string> = {};
    categories.forEach((c) => {
      map[c.id] = c.name;
    });
    return map;
  }, [categories]);

  const categorySeries = useMemo(() => {
    const videoMap = new Map(videos.map((v) => [v.id, v]));
    const minutesByCat = new Map<string, number>();

    filteredHistory.forEach((h) => {
      const vid = videoMap.get(h.videoId);
      if (!vid) return;
      const name = categoryNamesById[vid.categoryId] || 'Other';
      minutesByCat.set(name, (minutesByCat.get(name) || 0) + Math.round((h.verifiedWatchSeconds || 0) / 60));
    });

    return Array.from(minutesByCat.entries())
      .map(([name, minutes]) => ({ name, minutes }))
      .sort((a, b) => b.minutes - a.minutes)
      .slice(0, 6);
  }, [filteredHistory, videos, categoryNamesById]);

  const mostWatchedVideos = useMemo(
    () => computeMostWatchedVideos(filteredHistory, videos, categoryNamesById, { limit: 6 }),
    [filteredHistory, videos, categoryNamesById]
  );

  const handleDismissRecord = async () => {
    if (!firebaseUser || !recordBanner) return;
    await dismissPersonalRecord(firebaseUser.uid, recordBanner.id);
    setRecordBanner(null);
  };

  return (
    <AppShell>
      <div className="space-y-6 min-w-0">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold text-[#F5F5F2] tracking-tight">Watch Analytics</h1>
            <p className="text-sm text-[#A0A7B1]">
              Private personal insights separating verified video watch time from active platform time.
            </p>
          </div>

          <div className="inline-flex flex-wrap p-1 rounded-xl bg-[#15191F] border border-[#2B323C] self-start gap-0.5 max-w-full">
            {(
              [
                ['today', 'Today'],
                ['yesterday', 'Yesterday'],
                ['7d', '7 Days'],
                ['30d', '30 Days'],
                ['12m', 'Yearly'],
                ['all', 'All Time'],
              ] as Array<[AnalyticsRangeKey, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setRange(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer xoan-transition ${
                  range === key ? 'bg-[#F07845] text-[#0D0F12]' : 'text-[#A0A7B1] hover:text-[#F5F5F2]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Dismissible Monthly Personal Record Card */}
        {recordBanner && profile?.preferences?.notifyMilestones !== false && (
          <div className="rounded-2xl bg-[#1D232B] border border-[#F07845]/60 p-5 flex items-start justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[#F07845]/15 border border-[#F07845]/40 flex items-center justify-center shrink-0">
                <Award className="w-5 h-5 text-[#F07845]" />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-[#F5F5F2]">
                  New Monthly Personal Record ({recordBanner.monthKey})
                </h2>
                <p className="text-xs text-[#A0A7B1] leading-relaxed">
                  You reached <span className="text-[#F5F5F2] font-mono tabular-nums">{formatHumanDuration(recordBanner.activeSeconds)}</span> of active time this month
                  {recordBanner.previousRecordSeconds
                    ? `, surpassing your previous best of ${formatHumanDuration(recordBanner.previousRecordSeconds)} (${recordBanner.previousRecordMonth}).`
                    : '.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleDismissRecord()}
              aria-label="Dismiss monthly personal record celebration"
              className="p-1.5 rounded-lg text-[#A0A7B1] hover:text-[#F5F5F2] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {error && <ErrorBanner message={error} onRetry={() => void loadStats()} />}

        {/* KPI Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[
            {
              label: 'Verified Watch Time',
              value: formatHumanDuration(totals.watchSeconds),
              icon: <Film className="w-4 h-4 text-[#F07845]" />,
            },
            {
              label: 'Platform Active Time',
              value: formatHumanDuration(totals.activeSeconds),
              icon: <Clock className="w-4 h-4 text-[#55B88A]" />,
            },
            {
              label: 'Qualified Views',
              value: String(totals.qualifiedViews),
              icon: <Eye className="w-4 h-4 text-[#A0A7B1]" />,
            },
            {
              label: 'Completed Videos',
              value: String(totals.completedCount),
              icon: <BarChart3 className="w-4 h-4 text-[#E8B65A]" />,
            },
            {
              label: 'Videos Shared',
              value: String(totals.shared),
              icon: <Share2 className="w-4 h-4 text-[#A0A7B1]" />,
            },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="rounded-xl bg-[#15191F] border border-[#2B323C] p-3.5 sm:p-4 space-y-2 min-w-0"
            >
              <div className="flex items-center justify-between gap-1 text-xs text-[#A0A7B1]">
                <span className="truncate">{kpi.label}</span>
                <span className="shrink-0">{kpi.icon}</span>
              </div>
              <div className="text-xl sm:text-2xl font-semibold font-mono tabular-nums text-[#F5F5F2] truncate">
                {kpi.value}
              </div>
            </div>
          ))}
        </div>

        {!loading && chartSeries.length === 0 && categorySeries.length === 0 ? (
          <EmptyState
            icon={<BarChart3 className="w-6 h-6" />}
            title="No verified activity for this period"
            description="Watch supported videos (at least 7% unique timeline coverage) and explore xoan to populate your charts."
          />
        ) : (
          <div className="space-y-6 min-w-0">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Activity Timeline Chart */}
              <div className="lg:col-span-7 min-w-0 rounded-2xl bg-[#15191F] border border-[#2B323C] p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-[#F5F5F2]">
                    Watch Time vs. Platform Active Time (min)
                  </h2>
                </div>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartSeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#2B323C" />
                      <XAxis dataKey="date" stroke="#A0A7B1" fontSize={12} />
                      <YAxis stroke="#A0A7B1" fontSize={12} />
                      <Tooltip
                        cursor={{ stroke: '#F07845', strokeWidth: 1, strokeOpacity: 0.4 }}
                        contentStyle={{
                          backgroundColor: '#1D232B',
                          borderColor: '#2B323C',
                          borderRadius: '10px',
                          color: '#F5F5F2',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="watchMinutes"
                        name="Verified Watch (m)"
                        stroke="#F07845"
                        fill="#F07845"
                        fillOpacity={0.22}
                      />
                      <Area
                        type="monotone"
                        dataKey="activeMinutes"
                        name="Active Platform (m)"
                        stroke="#55B88A"
                        fill="#55B88A"
                        fillOpacity={0.14}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Category Breakdown */}
              <div className="lg:col-span-5 min-w-0 rounded-2xl bg-[#15191F] border border-[#2B323C] p-4 sm:p-5 space-y-4">
                <h2 className="text-base font-semibold text-[#F5F5F2]">Most Watched Categories (min)</h2>
                {categorySeries.length === 0 ? (
                  <p className="text-sm text-[#A0A7B1] pt-6">
                    Category breakdown appears once you watch videos across categories.
                  </p>
                ) : (
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={categorySeries} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" stroke="#2B323C" />
                        <XAxis type="number" stroke="#A0A7B1" fontSize={12} />
                        <YAxis type="category" dataKey="name" stroke="#A0A7B1" fontSize={12} width={110} />
                        <Tooltip
                          cursor={{ fill: 'rgba(240, 120, 69, 0.08)' }}
                          contentStyle={{
                            backgroundColor: '#1D232B',
                            borderColor: '#2B323C',
                            borderRadius: '10px',
                            color: '#F5F5F2',
                          }}
                        />
                        <Bar dataKey="minutes" name="Watch Minutes" fill="#F07845" maxBarSize={36} radius={[0, 6, 6, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </div>

            {/* Most Watched Videos Section */}
            <div className="rounded-2xl bg-[#15191F] border border-[#2B323C] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-[#F5F5F2]">Most Watched Videos</h2>
                <span className="text-xs text-[#A0A7B1]">Ranked by verified playback duration</span>
              </div>
              {mostWatchedVideos.length === 0 ? (
                <p className="text-sm text-[#A0A7B1]">
                  No watched videos recorded in this timeframe.
                </p>
              ) : (
                <div className="divide-y divide-[#2B323C]">
                  {mostWatchedVideos.map((item, idx) => (
                    <Link
                      key={item.videoId}
                      to={`/videos/${item.videoId}`}
                      className="py-3 flex items-center justify-between gap-4 hover:bg-[#1D232B]/60 px-2 rounded-lg xoan-transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-xs font-mono tabular-nums text-[#A0A7B1] w-5">
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[#F5F5F2] truncate">{item.title}</div>
                          <div className="text-xs text-[#A0A7B1] flex items-center gap-1.5">
                            <span>{item.categoryName}</span>
                            <span aria-hidden="true">·</span>
                            <span>{item.progressPercent}% watched</span>
                          </div>
                        </div>
                      </div>
                      <span className="text-xs font-mono tabular-nums text-[#F07845] shrink-0">
                        {formatHumanDuration(item.verifiedWatchSeconds)}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
