/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

export type VideoProviderId =
  | 'youtube'
  | 'vimeo'
  | 'tiktok'
  | 'instagram'
  | 'facebook'
  | 'direct'
  | 'gcs_transcoder'
  | 'generic';

export interface VideoCapabilities {
  embeddable: boolean;
  reliableDuration: boolean;
  playbackProgress: boolean;
  reliableWatchTime: boolean;
  playbackSpeed: boolean;
  captions: boolean;
  pictureInPicture: boolean;
  fullscreen: boolean;
  resumable: boolean;
}

export interface ParsedVideoUrl {
  valid: boolean;
  provider: VideoProviderId;
  providerLabel: string;
  normalizedUrl: string;
  externalVideoId: string | null;
  embedUrl: string | null;
  thumbnailUrl: string | null;
  domain: string;
  capabilities: VideoCapabilities;
  error?: string;
}

const PRIVATE_HOSTNAME_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^169\.254\./,
  /^0\.0\.0\.0$/,
  /^::1$/,
  /^\[::1\]$/,
  /^fe80:/i,
  /^fc00:/i,
  /^fd[0-9a-f]{2}:/i,
  /\.local$/i,
  /\.internal$/i,
];

export function isSafeExternalHttpUrl(rawUrl: string): { safe: boolean; url?: URL; error?: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { safe: false, error: 'Please enter a video URL.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { safe: false, error: 'Please enter a valid URL starting with https:// or http://.' };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { safe: false, error: 'Only HTTP and HTTPS URLs are permitted.' };
  }
  if (parsed.username || parsed.password) {
    return { safe: false, error: 'URLs with embedded credentials are not allowed.' };
  }
  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || PRIVATE_HOSTNAME_PATTERNS.some((rx) => rx.test(hostname))) {
    return { safe: false, error: 'Local or private network addresses are not permitted.' };
  }
  return { safe: true, url: parsed };
}

export function getProviderCapabilities(provider: VideoProviderId): VideoCapabilities {
  switch (provider) {
    case 'gcs_transcoder':
    case 'direct':
      return {
        embeddable: true,
        reliableDuration: true,
        playbackProgress: true,
        reliableWatchTime: true,
        playbackSpeed: true,
        captions: true,
        pictureInPicture: true,
        fullscreen: true,
        resumable: true,
      };
    case 'youtube':
      return {
        embeddable: true,
        reliableDuration: true,
        playbackProgress: true,
        reliableWatchTime: true,
        playbackSpeed: true,
        captions: true,
        pictureInPicture: false,
        fullscreen: true,
        resumable: true,
      };
    case 'vimeo':
      return {
        embeddable: true,
        reliableDuration: true,
        playbackProgress: true,
        reliableWatchTime: true,
        playbackSpeed: true,
        captions: true,
        pictureInPicture: true,
        fullscreen: true,
        resumable: true,
      };
    case 'tiktok':
      return {
        embeddable: true,
        reliableDuration: false,
        playbackProgress: false,
        reliableWatchTime: false,
        playbackSpeed: false,
        captions: false,
        pictureInPicture: false,
        fullscreen: true,
        resumable: false,
      };
    case 'instagram':
    case 'facebook':
    case 'generic':
    default:
      return {
        embeddable: false,
        reliableDuration: false,
        playbackProgress: false,
        reliableWatchTime: false,
        playbackSpeed: false,
        captions: false,
        pictureInPicture: false,
        fullscreen: false,
        resumable: false,
      };
  }
}

export function extractYouTubeId(url: URL): string | null {
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'youtu.be') {
    const id = url.pathname.split('/').filter(Boolean)[0];
    return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
  }
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') {
      const id = url.searchParams.get('v');
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    const match = url.pathname.match(/^\/(embed|shorts|live)\/([a-zA-Z0-9_-]{11})/);
    if (match) return match[2];
  }
  return null;
}

export function extractVimeoId(url: URL): string | null {
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const match = url.pathname.match(/\/(?:video\/)?(\d{5,12})/);
    return match ? match[1] : null;
  }
  return null;
}

export function extractTikTokId(url: URL): string | null {
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) {
    const match = url.pathname.match(/\/video\/(\d+)/);
    return match ? match[1] : null;
  }
  return null;
}

export function parseExternalVideoUrl(rawUrl: string): ParsedVideoUrl {
  const safety = isSafeExternalHttpUrl(rawUrl);
  if (!safety.safe || !safety.url) {
    return {
      valid: false,
      provider: 'generic',
      providerLabel: 'External Link',
      normalizedUrl: rawUrl.trim(),
      externalVideoId: null,
      embedUrl: null,
      thumbnailUrl: null,
      domain: '',
      capabilities: getProviderCapabilities('generic'),
      error: safety.error || 'Invalid URL',
    };
  }

  const url = safety.url;
  const host = url.hostname.toLowerCase().replace(/^www\./, '');

  const ytId = extractYouTubeId(url);
  if (ytId) {
    return {
      valid: true,
      provider: 'youtube',
      providerLabel: 'YouTube',
      normalizedUrl: `https://www.youtube.com/watch?v=${ytId}`,
      externalVideoId: ytId,
      embedUrl: `https://www.youtube-nocookie.com/embed/${ytId}?enablejsapi=1&rel=0`,
      thumbnailUrl: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
      domain: 'youtube.com',
      capabilities: getProviderCapabilities('youtube'),
    };
  }

  const vimeoId = extractVimeoId(url);
  if (vimeoId) {
    return {
      valid: true,
      provider: 'vimeo',
      providerLabel: 'Vimeo',
      normalizedUrl: `https://vimeo.com/${vimeoId}`,
      externalVideoId: vimeoId,
      embedUrl: `https://player.vimeo.com/video/${vimeoId}`,
      thumbnailUrl: null,
      domain: 'vimeo.com',
      capabilities: getProviderCapabilities('vimeo'),
    };
  }

  const tiktokId = extractTikTokId(url);
  if (tiktokId || host === 'tiktok.com' || host.endsWith('.tiktok.com')) {
    return {
      valid: true,
      provider: 'tiktok',
      providerLabel: 'TikTok',
      normalizedUrl: url.toString(),
      externalVideoId: tiktokId,
      embedUrl: tiktokId ? `https://www.tiktok.com/embed/v2/${tiktokId}` : null,
      thumbnailUrl: null,
      domain: host,
      capabilities: getProviderCapabilities('tiktok'),
    };
  }

  if (host === 'instagram.com' || host.endsWith('.instagram.com')) {
    return {
      valid: true,
      provider: 'instagram',
      providerLabel: 'Instagram',
      normalizedUrl: url.toString(),
      externalVideoId: null,
      embedUrl: null,
      thumbnailUrl: null,
      domain: 'instagram.com',
      capabilities: getProviderCapabilities('instagram'),
    };
  }

  if (host === 'facebook.com' || host === 'fb.watch' || host.endsWith('.facebook.com')) {
    return {
      valid: true,
      provider: 'facebook',
      providerLabel: 'Facebook',
      normalizedUrl: url.toString(),
      externalVideoId: null,
      embedUrl: null,
      thumbnailUrl: null,
      domain: host,
      capabilities: getProviderCapabilities('facebook'),
    };
  }

  if (/\.(mp4|webm)(\?.*)?$/i.test(url.pathname)) {
    return {
      valid: true,
      provider: 'direct',
      providerLabel: 'Direct Video',
      normalizedUrl: url.toString(),
      externalVideoId: null,
      embedUrl: url.toString(),
      thumbnailUrl: null,
      domain: host,
      capabilities: getProviderCapabilities('direct'),
    };
  }

  return {
    valid: true,
    provider: 'generic',
    providerLabel: host,
    normalizedUrl: url.toString(),
    externalVideoId: null,
    embedUrl: null,
    thumbnailUrl: null,
    domain: host,
    capabilities: getProviderCapabilities('generic'),
  };
}
