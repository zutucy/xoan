/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  GripHorizontal,
  Maximize2,
  Pause,
  PictureInPicture2,
  Play,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { usePlayer } from '../../contexts/PlayerContext';
import { useAuth } from '../../contexts/AuthContext';
import { upsertWatchProgress } from '../../lib/firebase/dbService';
import { formatDuration, formatProviderName } from '../../lib/formatters';
import { navigate, useLocationState } from '../../lib/router';
import { isValidMediaSrc, VideoPlaybackErrorOverlay } from '../media';

interface YTPlayerMini {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  mute: () => void;
  unMute: () => void;
  destroy: () => void;
}

const MINI_WIDTH = 340;
const MINI_HEIGHT = 258;
const VIEWPORT_MARGIN = 14;

export function FloatingMiniPlayer() {
  const { miniPlayer, updateMiniPlayerPosition, closeMiniPlayer } = usePlayer();
  const { firebaseUser } = useAuth();
  const { pathname } = useLocationState();

  const video = miniPlayer.video;
  const isOnActiveWatchPage = Boolean(video && pathname === `/videos/${video.id}`);
  const visible = Boolean(miniPlayer.docked && video && !isOnActiveWatchPage);

  const [pos, setPos] = useState(() => ({
    x: typeof window !== 'undefined' ? Math.max(VIEWPORT_MARGIN, window.innerWidth - MINI_WIDTH - 24) : 24,
    y: typeof window !== 'undefined' ? Math.max(VIEWPORT_MARGIN, window.innerHeight - MINI_HEIGHT - 24) : 24,
  }));
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(miniPlayer.positionSeconds);
  const [duration, setDuration] = useState(miniPlayer.durationSeconds || video?.durationSeconds || 0);

  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const htmlVideoRef = useRef<HTMLVideoElement | null>(null);
  const ytContainerRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YTPlayerMini | null>(null);
  const currentTimeRef = useRef(currentTime);
  currentTimeRef.current = currentTime;

  const clampPos = (nextX: number, nextY: number) => {
    if (typeof window === 'undefined') return { x: nextX, y: nextY };
    const maxX = Math.max(VIEWPORT_MARGIN, window.innerWidth - Math.min(MINI_WIDTH, window.innerWidth - 24) - VIEWPORT_MARGIN);
    const maxY = Math.max(VIEWPORT_MARGIN, window.innerHeight - MINI_HEIGHT - VIEWPORT_MARGIN);
    return {
      x: Math.min(Math.max(VIEWPORT_MARGIN, nextX), maxX),
      y: Math.min(Math.max(VIEWPORT_MARGIN, nextY), maxY),
    };
  };

  useEffect(() => {
    const onResize = () => {
      setPos((prev) => clampPos(prev.x, prev.y));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!visible || !video) return;
    setCurrentTime(miniPlayer.positionSeconds);
    setDuration(miniPlayer.durationSeconds || video.durationSeconds || 0);
    setPlaying(true);
    setPlaybackError(null);

    if (video.provider === 'youtube' && video.externalVideoId && ytContainerRef.current) {
      let destroyed = false;
      let poll: number | null = null;

      const initMiniYt = () => {
        if (destroyed || !window.YT?.Player || !ytContainerRef.current) return;
        ytContainerRef.current.innerHTML = '';
        const mount = document.createElement('div');
        ytContainerRef.current.appendChild(mount);

        ytPlayerRef.current = new window.YT.Player(mount, {
          videoId: video.externalVideoId!,
          playerVars: {
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            autoplay: 1,
            start: Math.floor(miniPlayer.positionSeconds),
          },
          events: {
            onReady: (e) => {
              const dur = e.target.getDuration();
              if (dur > 0) setDuration(dur);
              e.target.playVideo();
            },
            onStateChange: (e) => {
              const YTState = window.YT?.PlayerState;
              if (!YTState) return;
              if (e.data === YTState.PLAYING) setPlaying(true);
              if (e.data === YTState.PAUSED || e.data === YTState.ENDED) setPlaying(false);
            },
          },
        }) as unknown as YTPlayerMini;

        poll = window.setInterval(() => {
          const p = ytPlayerRef.current;
          if (!p || typeof p.getCurrentTime !== 'function') return;
          const t = p.getCurrentTime();
          const d = p.getDuration();
          setCurrentTime(t);
          if (d > 0) setDuration(d);
          updateMiniPlayerPosition(t, d);
        }, 1000);
      };

      if (window.YT?.Player) {
        initMiniYt();
      } else {
        const prevCb = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = () => {
          prevCb?.();
          initMiniYt();
        };
      }

      return () => {
        destroyed = true;
        if (poll) window.clearInterval(poll);
        ytPlayerRef.current?.destroy();
        ytPlayerRef.current = null;
      };
    }

    const htmlEl = htmlVideoRef.current;
    if (htmlEl) {
      if (miniPlayer.positionSeconds > 2) {
        htmlEl.currentTime = miniPlayer.positionSeconds;
      }
      void htmlEl.play().catch(() => setPlaying(false));
      const iv = window.setInterval(() => {
        if (!htmlEl.paused && !htmlEl.ended) {
          setCurrentTime(htmlEl.currentTime);
          if (htmlEl.duration) setDuration(htmlEl.duration);
          updateMiniPlayerPosition(htmlEl.currentTime, htmlEl.duration);
        }
      }, 1000);
      return () => {
        window.clearInterval(iv);
        htmlEl.pause();
      };
    }
    return undefined;
  }, [visible, video?.id]);

  if (!visible || !video) return null;

  const isHtmlVideo =
    video.provider === 'direct' || video.provider === 'gcs_transcoder' || video.sourceType === 'upload';

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setPos(clampPos(dragRef.current.origX + dx, dragRef.current.origY + dy));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    dragRef.current = null;
  };

  const handleDragKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = 24;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setPos((p) => clampPos(p.x - step, p.y));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setPos((p) => clampPos(p.x + step, p.y));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setPos((p) => clampPos(p.x, p.y - step));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setPos((p) => clampPos(p.x, p.y + step));
    }
  };

  const flushAndClose = async () => {
    if (firebaseUser && duration > 0 && currentTimeRef.current > 0) {
      await upsertWatchProgress({
        uid: firebaseUser.uid,
        videoId: video.id,
        lastPositionSeconds: currentTimeRef.current,
        durationSeconds: duration,
        progressPercent: Math.min(100, Math.round((currentTimeRef.current / duration) * 100)),
        verifiedWatchDeltaSeconds: 0,
        completed: currentTimeRef.current / duration >= 0.9,
      }).catch(() => undefined);
    }
    htmlVideoRef.current?.pause();
    ytPlayerRef.current?.destroy();
    ytPlayerRef.current = null;
    closeMiniPlayer();
  };

  const handleRestore = () => {
    updateMiniPlayerPosition(currentTimeRef.current, duration);
    htmlVideoRef.current?.pause();
    ytPlayerRef.current?.destroy();
    ytPlayerRef.current = null;
    closeMiniPlayer();
    navigate(`/videos/${video.id}`);
  };

  const togglePlay = () => {
    if (video.provider === 'youtube' && ytPlayerRef.current) {
      if (playing) ytPlayerRef.current.pauseVideo();
      else ytPlayerRef.current.playVideo();
      setPlaying(!playing);
    } else if (htmlVideoRef.current) {
      if (htmlVideoRef.current.paused) {
        void htmlVideoRef.current.play();
        setPlaying(true);
      } else {
        htmlVideoRef.current.pause();
        setPlaying(false);
      }
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (video.provider === 'youtube' && ytPlayerRef.current) {
      if (next) ytPlayerRef.current.mute();
      else ytPlayerRef.current.unMute();
    } else if (htmlVideoRef.current) {
      htmlVideoRef.current.muted = next;
    }
  };

  const handleNativePiP = async () => {
    const el = htmlVideoRef.current;
    if (!el || !document.pictureInPictureEnabled) return;
    if (document.pictureInPictureElement) {
      await document.exitPictureInPicture();
    } else {
      await el.requestPictureInPicture();
    }
  };

  return (
    <aside
      aria-label={`Mini player for ${video.title}`}
      style={{
        transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
        width: 'min(340px, calc(100vw - 24px))',
      }}
      className="fixed top-0 left-0 z-50 rounded-2xl bg-[#15191F] border border-[#2B323C] shadow-2xl overflow-hidden select-none"
    >
      {/* Draggable header handle */}
      <div
        role="button"
        tabIndex={0}
        aria-label="Drag mini player (use mouse, touch, or arrow keys)"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onKeyDown={handleDragKeyDown}
        className="px-3 py-2 bg-[#1D232B] border-b border-[#2B323C] flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing touch-none"
      >
        <div className="flex items-center gap-2 min-w-0">
          <GripHorizontal className="w-4 h-4 text-[#A0A7B1] shrink-0" />
          <span className="text-xs font-medium text-[#F5F5F2] truncate">{video.title}</span>
        </div>
        <div className="flex items-center gap-1 shrink-0" onPointerDown={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={handleRestore}
            aria-label="Restore full player"
            title="Restore full player"
            className="p-1 rounded hover:bg-[#2B323C] text-[#A0A7B1] hover:text-[#F5F5F2] cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void flushAndClose()}
            aria-label="Close mini player"
            title="Close mini player"
            className="p-1 rounded hover:bg-[#2B323C] text-[#A0A7B1] hover:text-[#F5F5F2] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Media viewport */}
      <div className="aspect-video w-full bg-black relative">
        {playbackError ? (
          <VideoPlaybackErrorOverlay
            message={playbackError}
            onRetry={() => {
              setPlaybackError(null);
              htmlVideoRef.current?.load();
            }}
          />
        ) : video.provider === 'youtube' && video.externalVideoId ? (
          <div ref={ytContainerRef} className="w-full h-full [&>div]:w-full [&>div]:h-full [&_iframe]:w-full [&_iframe]:h-full" />
        ) : isHtmlVideo && video.embedUrl ? (
          <video
            ref={htmlVideoRef}
            src={video.embedUrl}
            poster={isValidMediaSrc(video.thumbnailUrl) ? video.thumbnailUrl : undefined}
            playsInline
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onError={() => setPlaybackError('Stream unavailable right now.')}
            className="w-full h-full object-contain"
          />
        ) : video.embedUrl ? (
          <iframe
            src={video.embedUrl}
            title={video.title}
            allow="autoplay; fullscreen; picture-in-picture"
            className="w-full h-full border-0"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-xs text-[#A0A7B1]">
            {formatProviderName(video.provider)}
          </div>
        )}
      </div>

      {/* Controls & progress */}
      <div className="px-3 py-2 bg-[#15191F] border-t border-[#2B323C] space-y-1.5">
        {duration > 0 && (
          <div className="w-full h-1 rounded-full bg-[#2B323C] overflow-hidden">
            <div
              className="h-full bg-[#F07845]"
              style={{ width: `${Math.min(100, Math.round((currentTime / duration) * 100))}%` }}
            />
          </div>
        )}
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            {(video.provider === 'youtube' || isHtmlVideo) && (
              <>
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={playing ? 'Pause mini player' : 'Play mini player'}
                  className="p-1.5 rounded-lg bg-[#1D232B] hover:bg-[#252D37] text-[#F5F5F2] cursor-pointer"
                >
                  {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={muted ? 'Unmute mini player' : 'Mute mini player'}
                  className="p-1.5 rounded-lg hover:bg-[#1D232B] text-[#A0A7B1] hover:text-[#F5F5F2] cursor-pointer"
                >
                  {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
              </>
            )}
            <span className="font-mono tabular-nums text-[11px] text-[#A0A7B1] pl-1">
              {formatDuration(currentTime)}
              {duration > 0 ? ` / ${formatDuration(duration)}` : ''}
            </span>
          </div>

          {isHtmlVideo && typeof document !== 'undefined' && document.pictureInPictureEnabled && (
            <button
              type="button"
              onClick={() => void handleNativePiP()}
              aria-label="Browser Picture in Picture"
              title="System Picture-in-Picture"
              className="p-1.5 rounded-lg hover:bg-[#1D232B] text-[#A0A7B1] hover:text-[#F5F5F2] cursor-pointer"
            >
              <PictureInPicture2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
