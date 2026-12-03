/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useMemo, useState } from 'react';
import { ChevronDown, Compass, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { VideoCard } from '../components/cards/VideoCard';
import { Button, EmptyState, ErrorBanner, Select, SkeletonCard } from '../components/ui/Primitives';
import { useDiscoveryData } from '../hooks/useDiscoveryData';
import { calculateTrendingScore } from '../lib/domain/analytics';
import { useLocationState } from '../lib/router';

type SortOption = 'newest' | 'oldest' | 'most_viewed' | 'most_liked' | 'most_saved' | 'most_relevant';
type DateRangePreset = 'all' | 'today' | '7d' | '30d' | 'custom';
type DurationFilter = 'all' | 'short' | 'medium' | 'long';
type TypeFilter = 'all' | 'external' | 'upload';

export function ExplorePage() {
  const { searchParams } = useLocationState();
  const initialTag = searchParams.get('tag') || '';

  const {
    videos,
    categories,
    savedIds,
    likedIds,
    pinnedIds,
    collections,
    loading,
    error,
    reload,
    handleToggleSave,
    handleWatchLater,
    handleToggleLike,
    handleTogglePin,
    handleDeletePost,
  } = useDiscoveryData();

  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [categoryId, setCategoryId] = useState('all');
  const [subcategory, setSubcategory] = useState('all');
  const [hashtag, setHashtag] = useState(initialTag);
  const [provider, setProvider] = useState('all');
  const [datePreset, setDatePreset] = useState<DateRangePreset>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [durationFilter, setDurationFilter] = useState<DurationFilter>('all');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  // Collapsible advanced filters — always starts closed, opens strictly on explicit click
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);

  const activeCategory = categories.find((c) => c.id === categoryId);
  const availableHashtags = useMemo(() => {
    const counts = new Map<string, number>();
    videos.forEach((v) => {
      (v.tags || []).forEach((tag) => {
        const clean = tag.toLowerCase();
        counts.set(clean, (counts.get(clean) || 0) + 1);
      });
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 16)
      .map(([tag]) => tag);
  }, [videos]);

  const activeAdvancedCount = useMemo(() => {
    let count = 0;
    if (subcategory !== 'all') count += 1;
    if (provider !== 'all') count += 1;
    if (durationFilter !== 'all') count += 1;
    if (datePreset !== 'all') count += 1;
    if (hashtag) count += 1;
    return count;
  }, [subcategory, provider, durationFilter, datePreset, hashtag]);

  const hasAnyActiveFilter =
    categoryId !== 'all' ||
    sortBy !== 'newest' ||
    typeFilter !== 'all' ||
    activeAdvancedCount > 0;

  const filtered = useMemo(() => {
    const now = Date.now();
    const result = videos.filter((v) => {
      if (categoryId !== 'all' && v.categoryId !== categoryId) return false;
      if (subcategory !== 'all' && v.subcategory !== subcategory) return false;
      if (hashtag && !(v.tags || []).some((t) => t.toLowerCase() === hashtag.toLowerCase())) return false;
      if (provider !== 'all' && v.provider !== provider) return false;
      if (typeFilter !== 'all' && v.sourceType !== typeFilter) return false;

      if (durationFilter !== 'all') {
        const d = v.durationSeconds || 0;
        if (durationFilter === 'short' && (d <= 0 || d >= 300)) return false;
        if (durationFilter === 'medium' && (d < 300 || d > 1200)) return false;
        if (durationFilter === 'long' && d <= 1200) return false;
      }

      if (datePreset !== 'all') {
        const ts = Date.parse(v.publishedAt || v.createdAt);
        if (datePreset === 'today' && now - ts > 86_400_000) return false;
        if (datePreset === '7d' && now - ts > 7 * 86_400_000) return false;
        if (datePreset === '30d' && now - ts > 30 * 86_400_000) return false;
        if (datePreset === 'custom') {
          if (customFrom && ts < Date.parse(customFrom)) return false;
          if (customTo && ts > Date.parse(customTo) + 86_399_999) return false;
        }
      }
      return true;
    });

    return result.sort((a, b) => {
      switch (sortBy) {
        case 'oldest':
          return (a.publishedAt || a.createdAt).localeCompare(b.publishedAt || b.createdAt);
        case 'most_viewed':
          return (b.qualifiedViewsCount || 0) - (a.qualifiedViewsCount || 0);
        case 'most_liked':
          return (b.likesCount || 0) - (a.likesCount || 0);
        case 'most_saved':
          return (b.savesCount || 0) - (a.savesCount || 0);
        case 'most_relevant':
          return (
            calculateTrendingScore({
              qualifiedViewsCount: b.qualifiedViewsCount || 0,
              totalWatchSeconds: b.totalWatchSeconds || 0,
              likesCount: b.likesCount || 0,
              savesCount: b.savesCount || 0,
              publishedAtIso: b.publishedAt || b.createdAt,
            }) -
            calculateTrendingScore({
              qualifiedViewsCount: a.qualifiedViewsCount || 0,
              totalWatchSeconds: a.totalWatchSeconds || 0,
              likesCount: a.likesCount || 0,
              savesCount: a.savesCount || 0,
              publishedAtIso: a.publishedAt || a.createdAt,
            })
          );
        case 'newest':
        default:
          return (b.publishedAt || b.createdAt).localeCompare(a.publishedAt || a.createdAt);
      }
    });
  }, [
    videos,
    categoryId,
    subcategory,
    hashtag,
    provider,
    typeFilter,
    durationFilter,
    datePreset,
    customFrom,
    customTo,
    sortBy,
  ]);

  const resetAll = () => {
    setSortBy('newest');
    setCategoryId('all');
    setSubcategory('all');
    setHashtag('');
    setProvider('all');
    setDatePreset('all');
    setCustomFrom('');
    setCustomTo('');
    setDurationFilter('all');
    setTypeFilter('all');
  };

  return (
    <AppShell>
      <div className="space-y-5 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-[#F5F5F2] tracking-tight">Explore</h1>
            <p className="text-sm text-[#A0A7B1]">
              Browse shared discoveries by category, source, duration, or tags.
            </p>
          </div>
          {hasAnyActiveFilter && (
            <Button variant="ghost" size="sm" onClick={resetAll} className="self-start sm:self-auto">
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </Button>
          )}
        </div>

        {/* Clean Horizontal Category Bar */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 xoan-sidebar-scroll">
          <button
            type="button"
            onClick={() => {
              setCategoryId('all');
              setSubcategory('all');
            }}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 min-h-[36px] xoan-transition cursor-pointer ${
              categoryId === 'all'
                ? 'bg-[#F07845] border-[#F07845] text-[#0D0F12] font-semibold'
                : 'bg-[#15191F] border-[#2B323C] text-[#A0A7B1] hover:text-[#F5F5F2] hover:border-[#3A4350]'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setCategoryId(cat.id);
                setSubcategory('all');
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 min-h-[36px] xoan-transition cursor-pointer ${
                categoryId === cat.id
                  ? 'bg-[#F07845] border-[#F07845] text-[#0D0F12] font-semibold'
                  : 'bg-[#15191F] border-[#2B323C] text-[#A0A7B1] hover:text-[#F5F5F2] hover:border-[#3A4350]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* Streamlined Primary Sort & Filter Toolbar */}
        <div className="rounded-xl bg-[#15191F] border border-[#2B323C] p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
            <div className="w-full sm:w-48">
              <Select
                aria-label="Sort videos by"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
              >
                <option value="newest">Sort: Newest</option>
                <option value="oldest">Sort: Oldest</option>
                <option value="most_relevant">Sort: Most Relevant</option>
                <option value="most_viewed">Sort: Most Viewed</option>
                <option value="most_liked">Sort: Most Liked</option>
                <option value="most_saved">Sort: Most Saved</option>
              </Select>
            </div>

            <div className="inline-flex p-1 rounded-lg bg-[#0D0F12] border border-[#2B323C] max-w-full overflow-x-auto">
              {(
                [
                  ['all', 'All Types'],
                  ['external', 'External'],
                  ['upload', 'Uploaded'],
                ] as Array<[TypeFilter, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTypeFilter(key)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap xoan-transition cursor-pointer ${
                    typeFilter === key
                      ? 'bg-[#1D232B] text-[#F5F5F2]'
                      : 'text-[#A0A7B1] hover:text-[#F5F5F2]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              size="md"
              variant={moreFiltersOpen || activeAdvancedCount > 0 ? 'soft' : 'secondary'}
              aria-expanded={moreFiltersOpen}
              onClick={() => setMoreFiltersOpen((open) => !open)}
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>More Filters</span>
              {activeAdvancedCount > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-[#F07845] text-[#0D0F12] text-[10px] font-mono font-bold tabular-nums leading-none">
                  {activeAdvancedCount}
                </span>
              )}
              <ChevronDown
                className={`w-3.5 h-3.5 xoan-transition ${moreFiltersOpen ? 'rotate-180' : ''}`}
              />
            </Button>
          </div>
        </div>

        {/* Collapsible Advanced Filter Panel */}
        {moreFiltersOpen && (
          <div className="rounded-xl bg-[#15191F] border border-[#2B323C] p-4 space-y-4 xoan-dropdown-enter">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <Select
                label="Subcategory"
                value={subcategory}
                onChange={(e) => setSubcategory(e.target.value)}
                disabled={!activeCategory || !(activeCategory.subcategories?.length)}
              >
                <option value="all">All subcategories</option>
                {(activeCategory?.subcategories || []).map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </Select>

              <Select label="Source" value={provider} onChange={(e) => setProvider(e.target.value)}>
                <option value="all">All sources</option>
                <option value="youtube">YouTube</option>
                <option value="vimeo">Vimeo</option>
                <option value="tiktok">TikTok</option>
                <option value="instagram">Instagram</option>
                <option value="facebook">Facebook</option>
                <option value="direct">Direct Video</option>
                <option value="gcs_transcoder">Uploaded Video</option>
              </Select>

              <Select
                label="Duration"
                value={durationFilter}
                onChange={(e) => setDurationFilter(e.target.value as DurationFilter)}
              >
                <option value="all">Any duration</option>
                <option value="short">Short (&lt; 5 min)</option>
                <option value="medium">Medium (5–20 min)</option>
                <option value="long">Long (&gt; 20 min)</option>
              </Select>

              <Select
                label="Date range"
                value={datePreset}
                onChange={(e) => setDatePreset(e.target.value as DateRangePreset)}
              >
                <option value="all">All time</option>
                <option value="today">Today</option>
                <option value="7d">Last 7 days</option>
                <option value="30d">Last 30 days</option>
                <option value="custom">Custom range</option>
              </Select>
            </div>

            {datePreset === 'custom' && (
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <label className="text-xs text-[#A0A7B1] flex items-center gap-2">
                  <span>From</span>
                  <input
                    type="date"
                    value={customFrom}
                    onChange={(e) => setCustomFrom(e.target.value)}
                    className="px-3 py-1.5 rounded-lg bg-[#0D0F12] border border-[#2B323C] text-sm text-[#F5F5F2] min-h-[38px]"
                  />
                </label>
                <label className="text-xs text-[#A0A7B1] flex items-center gap-2">
                  <span>To</span>
                  <input
                    type="date"
                    value={customTo}
                    onChange={(e) => setCustomTo(e.target.value)}
                    className="px-3 py-1.5 rounded-lg bg-[#0D0F12] border border-[#2B323C] text-sm text-[#F5F5F2] min-h-[38px]"
                  />
                </label>
              </div>
            )}

            {availableHashtags.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#2B323C]/80">
                <span className="text-xs text-[#A0A7B1] mr-1">Hashtags:</span>
                {availableHashtags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setHashtag((curr) => (curr === tag ? '' : tag))}
                    className={`px-2.5 py-1 rounded-md text-xs border xoan-transition cursor-pointer ${
                      hashtag === tag
                        ? 'bg-[#F07845]/15 border-[#F07845] text-[#F07845]'
                        : 'bg-[#0D0F12] border-[#2B323C] text-[#A0A7B1] hover:text-[#F5F5F2]'
                    }`}
                  >
                    #{tag}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Active Hashtag Pill Removal Hint if filtered via URL param while More Filters is closed */}
        {!moreFiltersOpen && hashtag && (
          <div className="flex items-center gap-2 text-xs text-[#A0A7B1]">
            <span>Active tag:</span>
            <button
              type="button"
              onClick={() => setHashtag('')}
              className="px-2.5 py-1 rounded-md bg-[#F07845]/15 border border-[#F07845] text-[#F07845] cursor-pointer"
            >
              #{hashtag} ×
            </button>
          </div>
        )}

        {error && <ErrorBanner message={error} onRetry={() => void reload()} />}

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 8 }).map((_, idx) => (
              <SkeletonCard key={idx} />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Compass className="w-6 h-6" />}
            title="No matching videos"
            description="No shared videos match your active filters. Try resetting filters or choosing another category."
            action={
              <Button variant="secondary" onClick={resetAll}>
                Reset Filters
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((video) => (
              <VideoCard
                key={video.id}
                video={video}
                categories={categories}
                isSaved={savedIds.has(video.id)}
                isLiked={likedIds.has(video.id)}
                isPinned={pinnedIds.has(video.id)}
                collections={collections}
                onToggleSave={handleToggleSave}
                onWatchLater={handleWatchLater}
                onToggleLike={handleToggleLike}
                onTogglePin={handleTogglePin}
                onDeletePost={handleDeletePost}
                onCollectionUpdated={() => void reload()}
              />
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
