/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { VideoCard } from '../components/cards/VideoCard';
import { Button, EmptyState, ErrorBanner, Select, SkeletonCard } from '../components/ui/Primitives';
import { useDiscoveryData } from '../hooks/useDiscoveryData';
import { useAuth } from '../contexts/AuthContext';
import { useLocationState } from '../lib/router';
import { calculateTrendingScore } from '../lib/domain/analytics';
import {
  addSearchHistoryTerm,
  clearSearchHistory,
  deleteSearchHistoryTerm,
  listSearchHistory,
} from '../lib/firebase/dbService';
import type { SearchHistoryRecord } from '../types/xoan';

type SearchSortOption = 'newest' | 'oldest' | 'most_relevant' | 'most_viewed' | 'most_liked' | 'most_saved';
type SearchDatePreset = 'all' | 'today' | '7d' | '30d';
type SearchDurationFilter = 'all' | 'short' | 'medium' | 'long';

const PAGE_SIZE = 12;

export function SearchPage() {
  const { searchParams } = useLocationState();
  const { firebaseUser, profile } = useAuth();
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

  const [queryText, setQueryText] = useState(searchParams.get('q') || '');
  const [debouncedQuery, setDebouncedQuery] = useState(searchParams.get('q') || '');
  const [history, setHistory] = useState<SearchHistoryRecord[]>([]);
  const [categoryFilter, setCategoryFilter] = useState(searchParams.get('cat') || 'all');
  const [sourceFilter, setSourceFilter] = useState(searchParams.get('source') || 'all');
  const [sortBy, setSortBy] = useState<SearchSortOption>(
    (searchParams.get('sort') as SearchSortOption) || 'newest'
  );
  const [dateFilter, setDateFilter] = useState<SearchDatePreset>(
    (searchParams.get('date') as SearchDatePreset) || 'all'
  );
  const [durationFilter, setDurationFilter] = useState<SearchDurationFilter>(
    (searchParams.get('dur') as SearchDurationFilter) || 'all'
  );
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Autocomplete dropdown keyboard navigation state
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const paramQ = searchParams.get('q') || '';
    if (paramQ !== queryText) {
      setQueryText(paramQ);
      setDebouncedQuery(paramQ);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(queryText), 200);
    return () => window.clearTimeout(t);
  }, [queryText]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [debouncedQuery, categoryFilter, sourceFilter, sortBy, dateFilter, durationFilter]);

  // Keep URL query params cleanly synchronized without adding history entries per keystroke
  useEffect(() => {
    const params = new URLSearchParams();
    if (debouncedQuery.trim()) params.set('q', debouncedQuery.trim());
    if (categoryFilter !== 'all') params.set('cat', categoryFilter);
    if (sourceFilter !== 'all') params.set('source', sourceFilter);
    if (sortBy !== 'newest') params.set('sort', sortBy);
    if (dateFilter !== 'all') params.set('date', dateFilter);
    if (durationFilter !== 'all') params.set('dur', durationFilter);
    const qs = params.toString();
    const nextUrl = qs ? `/search?${qs}` : '/search';
    if (window.location.pathname === '/search' && `${window.location.pathname}${window.location.search}` !== nextUrl) {
      window.history.replaceState(null, '', nextUrl);
    }
  }, [debouncedQuery, categoryFilter, sourceFilter, sortBy, dateFilter, durationFilter]);

  useEffect(() => {
    const handleOutside = (e: PointerEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSuggestionsOpen(false);
        setHighlightedIndex(-1);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, []);

  useEffect(() => {
    if (!firebaseUser) return;
    listSearchHistory(firebaseUser.uid)
      .then(setHistory)
      .catch(() => setHistory([]));
  }, [firebaseUser]);

  const popularTags = useMemo(() => {
    const counts = new Map<string, number>();
    videos.forEach((v) => {
      (v.tags || []).forEach((t) => counts.set(t.toLowerCase(), (counts.get(t.toLowerCase()) || 0) + 1));
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([tag]) => tag);
  }, [videos]);

  const suggestions = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (q.length < 2) return [];
    const matches = new Set<string>();
    videos.forEach((v) => {
      if (v.title.toLowerCase().includes(q)) matches.add(v.title);
      (v.tags || []).forEach((t) => {
        if (t.toLowerCase().includes(q)) matches.add(`#${t}`);
      });
    });
    return Array.from(matches).slice(0, 6);
  }, [queryText, videos]);

  const hasActiveFilters =
    Boolean(queryText.trim()) ||
    categoryFilter !== 'all' ||
    sourceFilter !== 'all' ||
    sortBy !== 'newest' ||
    dateFilter !== 'all' ||
    durationFilter !== 'all';

  const resetFilters = () => {
    setQueryText('');
    setDebouncedQuery('');
    setCategoryFilter('all');
    setSourceFilter('all');
    setSortBy('newest');
    setDateFilter('all');
    setDurationFilter('all');
    setSuggestionsOpen(false);
    setHighlightedIndex(-1);
  };

  const results = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase().replace(/^#/, '');
    const now = Date.now();

    const filtered = videos.filter((v) => {
      if (categoryFilter !== 'all' && v.categoryId !== categoryFilter) return false;
      if (sourceFilter !== 'all' && v.provider !== sourceFilter) return false;

      if (durationFilter !== 'all') {
        const d = v.durationSeconds || 0;
        if (durationFilter === 'short' && (d <= 0 || d >= 300)) return false;
        if (durationFilter === 'medium' && (d < 300 || d > 1200)) return false;
        if (durationFilter === 'long' && d <= 1200) return false;
      }

      if (dateFilter !== 'all') {
        const ts = Date.parse(v.publishedAt || v.createdAt);
        if (dateFilter === 'today' && now - ts > 86_400_000) return false;
        if (dateFilter === '7d' && now - ts > 7 * 86_400_000) return false;
        if (dateFilter === '30d' && now - ts > 30 * 86_400_000) return false;
      }

      if (!q) return true;
      const catName = categories.find((c) => c.id === v.categoryId)?.name.toLowerCase() || '';
      const haystack = [
        v.title,
        v.description || '',
        catName,
        v.subcategory || '',
        v.provider,
        ...(v.tags || []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });

    return filtered.sort((a, b) => {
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
  }, [videos, categories, debouncedQuery, categoryFilter, sourceFilter, durationFilter, dateFilter, sortBy]);

  const visibleResults = useMemo(() => results.slice(0, visibleCount), [results, visibleCount]);

  const commitSearchTerm = async (term: string) => {
    const clean = term.trim();
    setQueryText(clean);
    setDebouncedQuery(clean);
    setSuggestionsOpen(false);
    setHighlightedIndex(-1);
    if (!firebaseUser || !clean || profile?.privacy?.retainSearchHistory === false) return;
    await addSearchHistoryTerm(firebaseUser.uid, clean).catch(() => undefined);
    const updated = await listSearchHistory(firebaseUser.uid).catch(() => history);
    setHistory(updated);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!suggestionsOpen || suggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === 'Escape') {
      setSuggestionsOpen(false);
      setHighlightedIndex(-1);
    } else if (e.key === 'Enter' && highlightedIndex >= 0 && suggestions[highlightedIndex]) {
      e.preventDefault();
      void commitSearchTerm(suggestions[highlightedIndex]);
    }
  };

  return (
    <AppShell>
      <div className="space-y-6 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold text-[#F5F5F2] tracking-tight">Search</h1>
            <p className="text-sm text-[#A0A7B1]">
              Search across titles, descriptions, categories, hashtags, and video sources.
            </p>
          </div>
          {hasActiveFilters && (
            <Button type="button" variant="secondary" size="sm" className="self-start sm:self-auto" onClick={resetFilters}>
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </Button>
          )}
        </div>

        {/* Search Input + Autocomplete */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void commitSearchTerm(queryText);
          }}
          className="flex flex-col sm:flex-row gap-3"
        >
          <div ref={searchBoxRef} className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#A0A7B1] absolute left-3.5 top-3.5 pointer-events-none" />
            <input
              type="text"
              value={queryText}
              onFocus={() => setSuggestionsOpen(true)}
              onChange={(e) => {
                setQueryText(e.target.value);
                setSuggestionsOpen(true);
                setHighlightedIndex(-1);
              }}
              onKeyDown={handleInputKeyDown}
              placeholder="Search videos, #hashtags, or sources..."
              aria-label="Search catalog"
              aria-autocomplete="list"
              aria-expanded={suggestionsOpen && suggestions.length > 0}
              className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-[#15191F] border border-[#2B323C] focus:border-[#F07845] text-sm text-[#F5F5F2] focus:outline-none focus:ring-2 focus:ring-[#F07845]/30"
            />
            {queryText && (
              <button
                type="button"
                aria-label="Clear search query"
                onClick={() => {
                  setQueryText('');
                  setDebouncedQuery('');
                  setHighlightedIndex(-1);
                }}
                className="absolute right-3 top-3 text-[#A0A7B1] hover:text-[#F5F5F2] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}

            {suggestionsOpen && suggestions.length > 0 && (
              <ul
                role="listbox"
                aria-label="Search suggestions"
                className="absolute left-0 right-0 top-full mt-1.5 z-40 rounded-xl bg-[#1D232B] border border-[#2B323C] shadow-xl py-1 overflow-hidden"
              >
                {suggestions.map((s, idx) => (
                  <li key={s}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={highlightedIndex === idx}
                      onClick={() => void commitSearchTerm(s)}
                      className={`w-full text-left px-3.5 py-2 text-xs flex items-center gap-2 cursor-pointer ${
                        highlightedIndex === idx
                          ? 'bg-[#F07845]/20 text-[#F07845]'
                          : 'text-[#F5F5F2] hover:bg-[#15191F]'
                      }`}
                    >
                      <Search className="w-3.5 h-3.5 text-[#A0A7B1] shrink-0" />
                      <span className="truncate">{s}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Button type="submit">Search</Button>
        </form>

        {/* Structured Search Filters */}
        <div className="rounded-xl bg-[#15191F] border border-[#2B323C] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <Select label="Sort by" value={sortBy} onChange={(e) => setSortBy(e.target.value as SearchSortOption)}>
            <option value="newest">Newest</option>
            <option value="oldest">Oldest</option>
            <option value="most_relevant">Most Relevant</option>
            <option value="most_viewed">Most Viewed</option>
            <option value="most_liked">Most Liked</option>
            <option value="most_saved">Most Saved</option>
          </Select>

          <Select label="Category" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
            <option value="all">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>

          <Select label="Source" value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)}>
            <option value="all">All sources</option>
            <option value="youtube">YouTube</option>
            <option value="vimeo">Vimeo</option>
            <option value="tiktok">TikTok</option>
            <option value="instagram">Instagram</option>
            <option value="facebook">Facebook</option>
            <option value="direct">Direct Video</option>
            <option value="gcs_transcoder">Uploaded Video</option>
          </Select>

          <Select label="Date range" value={dateFilter} onChange={(e) => setDateFilter(e.target.value as SearchDatePreset)}>
            <option value="all">All time</option>
            <option value="today">Today</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
          </Select>

          <Select label="Duration" value={durationFilter} onChange={(e) => setDurationFilter(e.target.value as SearchDurationFilter)}>
            <option value="all">Any duration</option>
            <option value="short">Short (&lt; 5 min)</option>
            <option value="medium">Medium (5–20 min)</option>
            <option value="long">Long (&gt; 20 min)</option>
          </Select>
        </div>

        {/* Recent Searches & Popular Hashtags */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {history.length > 0 && (
            <div className="rounded-xl bg-[#15191F] border border-[#2B323C] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#A0A7B1] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  Recent Searches
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    if (!firebaseUser) return;
                    await clearSearchHistory(firebaseUser.uid);
                    setHistory([]);
                  }}
                  className="text-xs text-[#A0A7B1] hover:text-[#E16A6A] flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear all
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {history.map((item) => (
                  <div
                    key={item.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0D0F12] border border-[#2B323C] text-xs text-[#F5F5F2] max-w-full min-w-0"
                  >
                    <button
                      type="button"
                      onClick={() => void commitSearchTerm(item.query)}
                      className="hover:text-[#F07845] cursor-pointer truncate min-w-0"
                    >
                      {item.query}
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove "${item.query}" from search history`}
                      onClick={async () => {
                        if (!firebaseUser) return;
                        await deleteSearchHistoryTerm(firebaseUser.uid, item.id);
                        setHistory((prev) => prev.filter((x) => x.id !== item.id));
                      }}
                      className="text-[#A0A7B1] hover:text-[#E16A6A] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {popularTags.length > 0 && (
            <div className="rounded-xl bg-[#15191F] border border-[#2B323C] p-4 space-y-3">
              <span className="text-xs font-medium text-[#A0A7B1] block">Popular Hashtags</span>
              <div className="flex flex-wrap gap-2">
                {popularTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => void commitSearchTerm(`#${tag}`)}
                    className="px-2.5 py-1 rounded-lg bg-[#0D0F12] border border-[#2B323C] hover:border-[#F07845] text-xs text-[#F5F5F2] cursor-pointer"
                  >
                    #{tag}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {error && <ErrorBanner message={error} onRetry={() => void reload()} />}

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <SkeletonCard key={idx} />
            ))}
          </div>
        ) : results.length === 0 ? (
          <EmptyState
            icon={<Search className="w-6 h-6" />}
            title="No matching results"
            description="No shared videos match your active search query or filters. Try clearing filters or exploring popular hashtags."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button type="button" variant="secondary" onClick={resetFilters}>
                  Reset All Filters
                </Button>
                {popularTags.slice(0, 3).map((tag) => (
                  <Button
                    key={tag}
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      resetFilters();
                      void commitSearchTerm(`#${tag}`);
                    }}
                  >
                    #{tag}
                  </Button>
                ))}
              </div>
            }
          />
        ) : (
          <div className="space-y-5">
            <p className="text-xs text-[#A0A7B1] tabular-nums">
              Showing {visibleResults.length} of {results.length} {results.length === 1 ? 'result' : 'results'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {visibleResults.map((video) => (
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
            {results.length > visibleResults.length && (
              <div className="pt-2 flex justify-center">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                >
                  Load More ({results.length - visibleResults.length} remaining)
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
