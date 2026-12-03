# XOAN Repair & Enhancement Report

## Fixed Defects & Runtime Hardening
1. **Vite Config ESM Path Fix (`vite.config.ts`):** Replaced `__dirname` with `import.meta.dirname` cleanly while preserving `DISABLE_HMR`.
2. **Firebase Auth Cross-Tab Stability (`src/lib/firebase/client.ts`):** Added HMR-safe singleton `initializeAuth` with explicit `[indexedDBLocalPersistence, browserLocalPersistence, inMemoryPersistence]` and `getAuth` fallback to prevent Firebase Auth `DB_TIMEOUT` polling errors.
3. **Chart Overlays & Theme Contrast (`src/index.css`, `AdminDashboardPage.tsx`, `StatisticsPage.tsx`):** Replaced Recharts default light gray bar hover cursor rectangle with a subtle transparent dark highlight (`rgba(240, 120, 69, 0.08)`), capped oversized bar widths, enforced `color-scheme: dark`, and styled focus-visible outlines.
4. **Playback Speed Menu (`src/features/player/UnifiedPlayer.tsx`):** Replaced native `<select>` dropdown (which rendered a stark white/blue browser popup over dark video controls) with a dark accessible custom listbox (`0.5x`–`2.0x`) supporting outside-click and Escape closure.
5. **Transaction Safety & Action Locking (`src/lib/firebase/dbService.ts`, `src/hooks/useDiscoveryData.ts`):** Converted `toggleSavedVideo` and `toggleVideoLike` to `runTransaction` with `Math.max(0, ...)` non-negative guards and added per-action deduplication locks.

## Implemented Enhancements
- **Personalized Recommendations (`src/lib/domain/recommendations.ts`, `HomePage.tsx`, `SettingsPage.tsx`):** Weighted scorer across category affinity, recency/tags, freshness, popularity, completion ratio, and saved relevance, with category diversity caps, completed/in-progress adjustments, per-card "Not Interested" dismissal, and Settings reset.
- **Expanded Personal Analytics (`src/lib/domain/analytics.ts`, `StatisticsPage.tsx`):** Added `Today`, `Yesterday`, `7 Days`, `30 Days`, `Yearly`, and `All Time` date windows plus a ranked Most Watched Videos section.
- **Structured Search (`src/pages/SearchPage.tsx`):** Added Sort, Category, Source, Date Range, and Duration filters, Reset Filters, URL query sync, keyboard-navigable autocomplete suggestions, empty-state fallback actions, and `Load More` pagination.
- **Persistent Mini Player (`src/contexts/PlayerContext.tsx`, `FloatingMiniPlayer.tsx`, `App.tsx`):** Viewport-clamped draggable mini player with YouTube/HTML5 playback, native Picture-in-Picture action, keyboard nudge support, and route persistence.
- **Privacy-Preserving Link Sharing (`src/components/modals/ShareModal.tsx`, `server.ts`, `public/og/xoan-share.png`):** Copy-link, WhatsApp, Telegram, and Web Share modal backed by a static `1200x630` XOAN brand OG card.
