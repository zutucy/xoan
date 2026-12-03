/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { createContext, useCallback, useContext, useState } from 'react';
import type { VideoPost } from '../types/xoan';

interface MiniPlayerState {
  video: VideoPost | null;
  positionSeconds: number;
  durationSeconds: number;
  docked: boolean;
}

interface PlayerContextValue {
  miniPlayer: MiniPlayerState;
  dockVideoToMiniPlayer: (video: VideoPost, positionSeconds?: number, durationSeconds?: number) => void;
  updateMiniPlayerPosition: (seconds: number, durationSeconds?: number) => void;
  closeMiniPlayer: () => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const [miniPlayer, setMiniPlayer] = useState<MiniPlayerState>({
    video: null,
    positionSeconds: 0,
    durationSeconds: 0,
    docked: false,
  });

  const dockVideoToMiniPlayer = useCallback(
    (video: VideoPost, positionSeconds = 0, durationSeconds = video.durationSeconds || 0) => {
      setMiniPlayer({
        video,
        positionSeconds: Math.max(0, Math.floor(positionSeconds)),
        durationSeconds,
        docked: true,
      });
    },
    []
  );

  const updateMiniPlayerPosition = useCallback((seconds: number, durationSeconds?: number) => {
    setMiniPlayer((prev) => ({
      ...prev,
      positionSeconds: Math.max(0, Math.floor(seconds)),
      durationSeconds: durationSeconds && durationSeconds > 0 ? durationSeconds : prev.durationSeconds,
    }));
  }, []);

  const closeMiniPlayer = useCallback(() => {
    setMiniPlayer({
      video: null,
      positionSeconds: 0,
      durationSeconds: 0,
      docked: false,
    });
  }, []);

  return (
    <PlayerContext.Provider
      value={{
        miniPlayer,
        dockVideoToMiniPlayer,
        updateMiniPlayerPosition,
        closeMiniPlayer,
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer must be used within PlayerProvider');
  return ctx;
}
