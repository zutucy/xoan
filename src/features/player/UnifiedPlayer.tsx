/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ExternalLink,
  Maximize2,
  Minimize2,
  PanelBottomOpen,
  Pause,
  PictureInPicture2,
  Play,
  ShieldAlert,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { VideoPost } from '../../types/xoan';
import { evaluateQualifiedView, type WatchSegment } from '../../lib/domain/analytics';
import { apiClient } from '../../lib/api/client';
import {
  incrementExternalOpen,
  recordQualifiedViewIfEligible,
  upsertWatchProgress,
} from '../../lib/firebase/dbService';
import { useAuth } from '../../contexts/AuthContext';
import { usePlayer } from '../../contexts/PlayerContext';
import { formatDuration, formatProviderName } from '../../lib/formatters';
import { navigate } from '../../lib/router';
import { Button, Modal, buttonClasses } from '../../components/ui/Primitives';
import {
  MediaErrorBoundary,
  VideoPlaybackErrorOverlay,
  VideoPoster,
  isValidMediaSrc,
} from '../../components/media';

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement | string,
        opts: {
          videoId: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (e: { target: YTPlayerInstance }) => void;
            onStateChange?: (e: { data: number; target: YTPlayerInstance }) => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState?: {
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  setVolume: (vol: number) => void;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  setPlaybackRate: (rate: number) => void;
  destroy: () => void;
}

interface UnifiedPlayerProps {
  video: VideoPost;
  initialPositionSeconds?: number;
  theaterMode: boolean;
  onToggleTheater: () => void;
  onVideoEnded?: () => void;
}

export function UnifiedPlayer({
  video,
  initialPositionSeconds = 0,
  theaterMode,
  onToggleTheater,
  onVideoEnded,
}: UnifiedPlayerProps) {
  const { firebaseUser, profile } = useAuth();
  const { dockVideoToMiniPlayer } = usePlayer();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const htmlVideoRef = useRef<HTMLVideoElement | null>(null);
  const ytContainerRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const speedMenuRef = useRef<HTMLDivElement | null>(null);

  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [currentTime, setCurrentTime] = useState(initialPositionSeconds);
  const [duration, setDuration] = useState(video.durationSeconds || 0);
  const [speed, setSpeed] = useState(profile?.preferences?.defaultPlaybackSpeed || 1);
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);
  const [externalModalOpen, setExternalModalOpen] = useState(false);
  const [qualifiedBadge, setQualifiedBadge] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  // Verified non-overlapping playback segment tracking + closure-safe refs
  const segmentsRef = useRef<WatchSegment[]>([]);
  const activeSegmentStartRef = useRef<number | null>(null);
  const lastReportedTimeRef = useRef<number>(initialPositionSeconds);
  const qualifiedSentRef = useRef<boolean>(false);
  const verifiedDeltaAccumulatorRef = useRef<number>(0);

  const videoRef = useRef(video);
  videoRef.current = video;
  const firebaseUserRef = useRef(firebaseUser);
  firebaseUserRef.current = firebaseUser;
  const durationRef = useRef<number>(duration || video.durationSeconds || 0);
  if (duration > 0) durationRef.current = duration;
  const playingRef = useRef<boolean>(playing);
  playingRef.current = playing;

  const reliableTelemetry = Boolean(
    video.capabilities?.reliableWatchTime &&
      (video.provider === 'youtube' ||
        video.provider === 'direct' ||
        video.provider === 'gcs_transcoder')
  );
  const reliableTelemetryRef = useRef(reliableTelemetry);
  reliableTelemetryRef.current = reliableTelemetry;

  const flushWatchTelemetry = async (force = false) => {
    const user = firebaseUserRef.current;
    const currentVideo = videoRef.current;
    if (!user) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    const dur = durationRef.current || currentVideo.durationSeconds || 0;

    // Close active segment up to last known continuous position
    if (activeSegmentStartRef.current !== null && lastReportedTimeRef.current > activeSegmentStartRef.current) {
      const segLen = lastReportedTimeRef.current - activeSegmentStartRef.current;
      // Reject jump artifacts (> 5s gap between 1s ticks)
      if (segLen > 0 && segLen <= 5) {
        segmentsRef.current.push({
          start: activeSegmentStartRef.current,
          end: lastReportedTimeRef.current,
        });
        verifiedDeltaAccumulatorRef.current += segLen;
      }
      activeSegmentStartRef.current = playingRef.current ? lastReportedTimeRef.current : null;
    }

    const delta = Math.round(verifiedDeltaAccumulatorRef.current);
    const evalResPre = evaluateQualifiedView({
      segments: segmentsRef.current,
      durationSeconds: dur,
      reliableTelemetry: reliableTelemetryRef.current,
    });
    const newlyQualified = !qualifiedSentRef.current && evalResPre.qualified;

    if (!force && !newlyQualified && delta < 5) return;
    verifiedDeltaAccumulatorRef.current = 0;

    const progressPercent = dur > 0 ? Math.min(100, Math.round((lastReportedTimeRef.current / dur) * 100)) : 0;

    let evalRes = evalResPre;

    if (
      reliableTelemetryRef.current &&
      dur > 0 &&
      segmentsRef.current.length > 0 &&
      !qualifiedSentRef.current
    ) {
      const serverEval = await apiClient
        .evaluatePlaybackSegments({
          segments: segmentsRef.current,
          durationSeconds: dur,
          reliableTelemetry: reliableTelemetryRef.current,
        })
        .catch(() => evalResPre);
      evalRes = serverEval;
    }

    await upsertWatchProgress({
      uid: user.uid,
      videoId: currentVideo.id,
      lastPositionSeconds: lastReportedTimeRef.current,
      durationSeconds: dur > 0 ? dur : undefined,
      progressPercent,
      verifiedWatchDeltaSeconds: delta,
      completed: evalRes.completed,
    }).catch(() => undefined);

    if (evalRes.qualified && !qualifiedSentRef.current) {
      qualifiedSentRef.current = true;
      try {
        await recordQualifiedViewIfEligible({
          uid: user.uid,
          videoId: currentVideo.id,
          coverageRatio: evalRes.coverageRatio,
          verifiedSeconds: evalRes.uniqueSeconds,
        });
        setQualifiedBadge(true);
      } catch {
        // Allow retry on subsequent flush if write failed transiently
        qualifiedSentRef.current = false;
      }
    }
  };

  const flushWatchTelemetryRef = useRef(flushWatchTelemetry);
  flushWatchTelemetryRef.current = flushWatchTelemetry;

  // Reset per-video playback telemetry refs when switching videos
  useEffect(() => {
    segmentsRef.current = [];
    activeSegmentStartRef.current = null;
    lastReportedTimeRef.current = initialPositionSeconds;
    qualifiedSentRef.current = false;
    verifiedDeltaAccumulatorRef.current = 0;
    durationRef.current = video.durationSeconds || 0;
    playingRef.current = false;
    setPlaying(false);
    setCurrentTime(initialPositionSeconds);
    setDuration(video.durationSeconds || 0);
    setQualifiedBadge(false);
    setPlaybackError(null);
  }, [video.id]);

  // YouTube IFrame Player API integration
  useEffect(() => {
    if (video.provider !== 'youtube' || !video.externalVideoId || !ytContainerRef.current) return;

    let destroyed = false;
    let pollId: number | null = null;

    const initYt = () => {
      if (destroyed || !window.YT?.Player || !ytContainerRef.current) return;
      ytContainerRef.current.innerHTML = '';
      const mountEl = document.createElement('div');
      ytContainerRef.current.appendChild(mountEl);

      ytPlayerRef.current = new window.YT.Player(mountEl, {
        videoId: video.externalVideoId!,
        playerVars: {
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          start:
            profile?.preferences?.resumePlayback !== false && initialPositionSeconds > 3
              ? Math.floor(initialPositionSeconds)
              : 0,
        },
        events: {
          onReady: (e) => {
            const dur = e.target.getDuration();
            if (dur > 0) {
              durationRef.current = dur;
              setDuration(dur);
            }
            if (speed !== 1) e.target.setPlaybackRate(speed);
          },
          onStateChange: (e) => {
            const YTState = window.YT?.PlayerState;
            if (!YTState) return;
            if (e.data === YTState.PLAYING) {
              playingRef.current = true;
              setPlaying(true);
              const pos = e.target.getCurrentTime();
              lastReportedTimeRef.current = pos;
              activeSegmentStartRef.current = pos;
            } else if (e.data === YTState.PAUSED) {
              playingRef.current = false;
              setPlaying(false);
              void flushWatchTelemetryRef.current(true);
            } else if (e.data === YTState.ENDED) {
              playingRef.current = false;
              setPlaying(false);
              void flushWatchTelemetryRef.current(true);
              onVideoEnded?.();
            }
          },
        },
      });

      pollId = window.setInterval(() => {
        const player = ytPlayerRef.current;
        if (!player || typeof player.getCurrentTime !== 'function') return;
        const t = player.getCurrentTime();
        const dur = player.getDuration();
        if (dur > 0) {
          durationRef.current = dur;
          setDuration(dur);
        }
        setCurrentTime(t);

        if (document.visibilityState === 'visible' && activeSegmentStartRef.current !== null) {
          const diff = t - lastReportedTimeRef.current;
          // Detect continuous playback vs user seeking forward/backward
          if (diff >= 0 && diff <= 3.5) {
            segmentsRef.current.push({ start: lastReportedTimeRef.current, end: t });
            verifiedDeltaAccumulatorRef.current += diff;
          }
          activeSegmentStartRef.current = t;
        }
        lastReportedTimeRef.current = t;

        const durNow = durationRef.current;
        const quickEval = evaluateQualifiedView({
          segments: segmentsRef.current,
          durationSeconds: durNow,
          reliableTelemetry: reliableTelemetryRef.current,
        });
        if ((!qualifiedSentRef.current && quickEval.qualified) || verifiedDeltaAccumulatorRef.current >= 8) {
          void flushWatchTelemetryRef.current(!qualifiedSentRef.current && quickEval.qualified);
        }
      }, 1000);
    };

    if (window.YT?.Player) {
      initYt();
    } else {
      const existingScript = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
      const prevCallback = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prevCallback?.();
        initYt();
      };
      if (!existingScript) {
        const tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        tag.async = true;
        document.head.appendChild(tag);
      }
    }

    return () => {
      destroyed = true;
      if (pollId) window.clearInterval(pollId);
      void flushWatchTelemetryRef.current(true);
      ytPlayerRef.current?.destroy();
      ytPlayerRef.current = null;
    };
  }, [video.id, video.provider, video.externalVideoId]);

  // Direct / Uploaded HTML5 Video tracking
  useEffect(() => {
    const el = htmlVideoRef.current;
    if (!el) return;
    if (profile?.preferences?.resumePlayback !== false && initialPositionSeconds > 3) {
      el.currentTime = initialPositionSeconds;
    }
    el.playbackRate = speed;

    const interval = window.setInterval(() => {
      if (!el.paused && !el.ended && document.visibilityState === 'visible') {
        const t = el.currentTime;
        if (el.duration && Number.isFinite(el.duration) && el.duration > 0) {
          durationRef.current = el.duration;
          setDuration(el.duration);
        }
        const diff = t - lastReportedTimeRef.current;
        if (diff > 0 && diff <= 3) {
          segmentsRef.current.push({ start: lastReportedTimeRef.current, end: t });
          verifiedDeltaAccumulatorRef.current += diff;
        }
        lastReportedTimeRef.current = t;
        setCurrentTime(t);

        const quickEval = evaluateQualifiedView({
          segments: segmentsRef.current,
          durationSeconds: durationRef.current,
          reliableTelemetry: reliableTelemetryRef.current,
        });
        if ((!qualifiedSentRef.current && quickEval.qualified) || verifiedDeltaAccumulatorRef.current >= 8) {
          void flushWatchTelemetryRef.current(!qualifiedSentRef.current && quickEval.qualified);
        }
      }
    }, 1000);

    return () => {
      window.clearInterval(interval);
      void flushWatchTelemetryRef.current(true);
    };
  }, [video.id]);

  // Pause tracking immediately when tab becomes hidden
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState !== 'visible') {
        activeSegmentStartRef.current = null;
        void flushWatchTelemetryRef.current(true);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // Dismiss custom playback speed menu on outside click or Escape
  useEffect(() => {
    if (!speedMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (speedMenuRef.current && !speedMenuRef.current.contains(e.target as Node)) {
        setSpeedMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSpeedMenuOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [speedMenuOpen]);

  const togglePlay = () => {
    if (video.provider === 'youtube' && ytPlayerRef.current) {
      if (playing) ytPlayerRef.current.pauseVideo();
      else ytPlayerRef.current.playVideo();
      return;
    }
    const el = htmlVideoRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play();
      setPlaying(true);
    } else {
      el.pause();
      setPlaying(false);
    }
  };

  const handleSeek = (nextTime: number) => {
    setCurrentTime(nextTime);
    lastReportedTimeRef.current = nextTime;
    activeSegmentStartRef.current = playing ? nextTime : null;
    if (video.provider === 'youtube' && ytPlayerRef.current) {
      ytPlayerRef.current.seekTo(nextTime, true);
    } else if (htmlVideoRef.current) {
      htmlVideoRef.current.currentTime = nextTime;
    }
  };

  const toggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    if (video.provider === 'youtube' && ytPlayerRef.current) {
      if (nextMuted) ytPlayerRef.current.mute();
      else ytPlayerRef.current.unMute();
    } else if (htmlVideoRef.current) {
      htmlVideoRef.current.muted = nextMuted;
    }
  };

  const handleVolumeChange = (val: number) => {
    setVolume(val);
    setMuted(val === 0);
    if (video.provider === 'youtube' && ytPlayerRef.current) {
      ytPlayerRef.current.setVolume(Math.round(val * 100));
      if (val === 0) ytPlayerRef.current.mute();
      else ytPlayerRef.current.unMute();
    } else if (htmlVideoRef.current) {
      htmlVideoRef.current.volume = val;
      htmlVideoRef.current.muted = val === 0;
    }
  };

  const handleSpeedChange = (nextRate: number) => {
    setSpeed(nextRate);
    if (video.provider === 'youtube' && ytPlayerRef.current) {
      ytPlayerRef.current.setPlaybackRate(nextRate);
    } else if (htmlVideoRef.current) {
      htmlVideoRef.current.playbackRate = nextRate;
    }
  };

  const handleFullscreen = () => {
    const target = containerRef.current;
    if (!target) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void target.requestFullscreen?.();
    }
  };

  const handlePiP = async () => {
    const el = htmlVideoRef.current;
    if (!el || !document.pictureInPictureEnabled) return;
    if (document.pictureInPictureElement) {
      await document.exitPictureInPicture();
    } else {
      await el.requestPictureInPicture();
    }
  };

  const handleDockMiniPlayer = () => {
    void flushWatchTelemetry(true);
    htmlVideoRef.current?.pause();
    ytPlayerRef.current?.pauseVideo();
    dockVideoToMiniPlayer(video, currentTime, duration);
    navigate('/home');
  };

  const isHtmlVideo =
    video.provider === 'direct' || video.provider === 'gcs_transcoder' || video.sourceType === 'upload';
  const isExternalOnly = video.capabilities?.embeddable === false || (!video.embedUrl && !isHtmlVideo);
  const supportsCustomBar = (video.provider === 'youtube' || isHtmlVideo) && !isExternalOnly;

  const seekPercent = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;
  const volPercent = (muted ? 0 : volume) * 100;

  return (
    <div ref={containerRef} className="rounded-2xl bg-[#0D0F12] border border-[#2B323C] overflow-hidden">
      {/* Media Viewport */}
      <MediaErrorBoundary>
        <div className={`relative w-full bg-black ${theaterMode ? 'aspect-[21/9] max-h-[75vh]' : 'aspect-video'}`}>
          {playbackError ? (
            <VideoPlaybackErrorOverlay
              message={playbackError}
              providerLabel={formatProviderName(video.provider)}
              onRetry={() => {
                setPlaybackError(null);
                htmlVideoRef.current?.load();
              }}
              onOpenExternal={video.originalUrl ? () => setExternalModalOpen(true) : undefined}
            />
          ) : isExternalOnly ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#0D0F12]">
              <VideoPoster
                posterUrl={video.thumbnailUrl}
                title={video.title}
                providerLabel={formatProviderName(video.provider)}
              />
              <div className="max-w-md space-y-3">
                <div className="inline-flex items-center gap-2 text-xs font-medium text-[#E8B65A]">
                  <ShieldAlert className="w-4 h-4" />
                  <span>In-platform playback unavailable for {formatProviderName(video.provider)}</span>
                </div>
                <p className="text-sm text-[#A0A7B1]">
                  This video does not support official embedded playback inside xoan. You can open it safely on its original website.
                </p>
                <Button onClick={() => setExternalModalOpen(true)}>
                  <ExternalLink className="w-4 h-4" />
                  <span>Open on {formatProviderName(video.provider)}</span>
                </Button>
              </div>
            </div>
          ) : video.provider === 'youtube' && video.externalVideoId ? (
            <div ref={ytContainerRef} className="w-full h-full [&>div]:w-full [&>div]:h-full [&_iframe]:w-full [&_iframe]:h-full" />
          ) : isHtmlVideo && video.embedUrl ? (
            <video
              ref={htmlVideoRef}
              src={video.embedUrl}
              poster={isValidMediaSrc(video.thumbnailUrl) ? video.thumbnailUrl : undefined}
              playsInline
              controlsList="nodownload"
              onContextMenu={(e) => e.preventDefault()}
              onPlay={() => {
                playingRef.current = true;
                setPlaying(true);
                activeSegmentStartRef.current = htmlVideoRef.current?.currentTime ?? 0;
              }}
              onPause={() => {
                playingRef.current = false;
                setPlaying(false);
                void flushWatchTelemetryRef.current(true);
              }}
              onLoadedMetadata={() => {
                if (htmlVideoRef.current?.duration) {
                  durationRef.current = htmlVideoRef.current.duration;
                  setDuration(htmlVideoRef.current.duration);
                }
              }}
              onError={() => {
                setPlaying(false);
                playingRef.current = false;
                setPlaybackError('This uploaded video stream failed to load or is unavailable offline.');
              }}
              onEnded={() => {
                playingRef.current = false;
                setPlaying(false);
                void flushWatchTelemetryRef.current(true);
                onVideoEnded?.();
              }}
              className="w-full h-full object-contain"
            />
          ) : video.embedUrl ? (
            <iframe
              src={video.embedUrl}
              title={video.title}
              allow="autoplay; fullscreen; picture-in-picture"
              allowFullScreen
              className="w-full h-full border-0"
            />
          ) : null}
        </div>
      </MediaErrorBoundary>

      {/* Consistent Unified Controls Bar */}
      <div className="px-4 py-3 bg-[#15191F] border-t border-[#2B323C] space-y-2.5">
        {supportsCustomBar && duration > 0 && (
          <div className="flex items-center gap-3">
            <span className="text-xs font-mono tabular-nums text-[#A0A7B1] w-11 shrink-0">
              {formatDuration(currentTime)}
            </span>
            <input
              type="range"
              aria-label="Seek video position"
              min={0}
              max={duration}
              step={1}
              value={Math.min(currentTime, duration)}
              onChange={(e) => handleSeek(Number(e.target.value))}
              style={{
                background: `linear-gradient(to right, #F07845 ${seekPercent}%, #2B323C ${seekPercent}%)`,
              }}
              className="flex-1 xoan-range"
            />
            <span className="text-xs font-mono tabular-nums text-[#A0A7B1] w-11 text-right shrink-0">
              {formatDuration(duration)}
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5">
            {supportsCustomBar && (
              <>
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={playing ? 'Pause' : 'Play'}
                  className="w-9 h-9 rounded-lg bg-[#1D232B] hover:bg-[#252D37] border border-[#2B323C] text-[#F5F5F2] flex items-center justify-center cursor-pointer xoan-transition"
                >
                  {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                </button>

                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={muted ? 'Unmute' : 'Mute'}
                  className="w-9 h-9 rounded-lg hover:bg-[#1D232B] text-[#A0A7B1] hover:text-[#F5F5F2] flex items-center justify-center cursor-pointer xoan-transition"
                >
                  {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>

                <input
                  type="range"
                  aria-label="Volume"
                  min={0}
                  max={1}
                  step={0.05}
                  value={muted ? 0 : volume}
                  onChange={(e) => handleVolumeChange(Number(e.target.value))}
                  style={{
                    background: `linear-gradient(to right, #F07845 ${volPercent}%, #2B323C ${volPercent}%)`,
                  }}
                  className="w-20 xoan-range hidden sm:block mr-1"
                />
              </>
            )}

            {qualifiedBadge && (
              <span className="text-xs text-[#55B88A] font-medium pl-1.5">
                Qualified view recorded
              </span>
            )}
            {!reliableTelemetry && !isExternalOnly && (
              <span className="text-xs text-[#A0A7B1]">
                Limited provider telemetry
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {video.capabilities?.playbackSpeed && (
              <div ref={speedMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setSpeedMenuOpen((open) => !open)}
                  aria-label="Playback speed"
                  aria-haspopup="listbox"
                  aria-expanded={speedMenuOpen}
                  className={`h-9 inline-flex items-center gap-1.5 px-3 rounded-lg border text-xs font-mono cursor-pointer xoan-transition ${
                    speedMenuOpen
                      ? 'bg-[#252D37] border-[#F07845] text-[#F5F5F2]'
                      : 'bg-[#1D232B] hover:bg-[#252D37] border-[#2B323C] text-[#F5F5F2]'
                  }`}
                >
                  <span>{speed.toFixed(speed % 1 === 0 ? 1 : 2)}x</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 xoan-transition ${
                      speedMenuOpen ? 'rotate-180 text-[#F07845]' : 'text-[#A0A7B1]'
                    }`}
                  />
                </button>
                {speedMenuOpen && (
                  <div
                    role="listbox"
                    aria-label="Select playback speed"
                    className="absolute right-0 bottom-full mb-1.5 z-40 w-24 rounded-xl bg-[#1D232B] border border-[#2B323C] shadow-2xl py-1 xoan-dropdown-enter"
                  >
                    {[0.5, 0.75, 1, 1.25, 1.5, 2].map((rate) => {
                      const active = speed === rate;
                      return (
                        <button
                          key={rate}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onClick={() => {
                            handleSpeedChange(rate);
                            setSpeedMenuOpen(false);
                          }}
                          className={`w-full px-3 py-1.5 text-left text-xs font-mono cursor-pointer xoan-transition ${
                            active
                              ? 'bg-[#F07845]/15 text-[#F07845] font-semibold'
                              : 'text-[#F5F5F2] hover:bg-[#252D37]'
                          }`}
                        >
                          {rate.toFixed(rate % 1 === 0 ? 1 : 2)}x
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {supportsCustomBar && (
              <button
                type="button"
                onClick={handleDockMiniPlayer}
                aria-label="Open floating mini player"
                title="Floating Mini Player"
                className="w-9 h-9 rounded-lg hover:bg-[#1D232B] text-[#A0A7B1] hover:text-[#F5F5F2] flex items-center justify-center cursor-pointer xoan-transition"
              >
                <PanelBottomOpen className="w-4 h-4" />
              </button>
            )}

            {isHtmlVideo && document.pictureInPictureEnabled && (
              <button
                type="button"
                onClick={() => void handlePiP()}
                aria-label="Picture in Picture"
                title="Browser Picture-in-Picture"
                className="w-9 h-9 rounded-lg hover:bg-[#1D232B] text-[#A0A7B1] hover:text-[#F5F5F2] flex items-center justify-center cursor-pointer xoan-transition"
              >
                <PictureInPicture2 className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onToggleTheater}
              aria-label={theaterMode ? 'Exit theater mode' : 'Theater mode'}
              title={theaterMode ? 'Exit theater mode' : 'Theater mode'}
              className="w-9 h-9 rounded-lg hover:bg-[#1D232B] text-[#A0A7B1] hover:text-[#F5F5F2] flex items-center justify-center cursor-pointer xoan-transition"
            >
              {theaterMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            {video.originalUrl && (
              <Button size="sm" variant="secondary" onClick={() => setExternalModalOpen(true)}>
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Source</span>
              </Button>
            )}

            <Button size="sm" variant="secondary" onClick={handleFullscreen} aria-label="Fullscreen">
              Fullscreen
            </Button>
          </div>
        </div>
      </div>

      {/* External Opening Confirmation Dialog */}
      <Modal
        open={externalModalOpen}
        onClose={() => setExternalModalOpen(false)}
        title="Open Original Video"
        description={`You are leaving xoan to open this video on ${formatProviderName(video.provider)}.`}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div className="rounded-xl bg-[#0D0F12] border border-[#2B323C] p-3.5 text-xs text-[#A0A7B1] break-all">
            {video.originalUrl}
          </div>
          <p className="text-xs text-[#A0A7B1] leading-relaxed">
            External opens are recorded separately from verified in-platform qualified views.
          </p>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setExternalModalOpen(false)}>
              Stay Here
            </Button>
            {video.originalUrl && (
              <a
                href={video.originalUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  void incrementExternalOpen(video.id).catch(() => undefined);
                  setExternalModalOpen(false);
                }}
                className={buttonClasses({ variant: 'primary', size: 'md' })}
              >
                <ExternalLink className="w-4 h-4" />
                <span>Open Original Website</span>
              </a>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
