/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import dns from 'node:dns/promises';
import net from 'node:net';
import { isSafeExternalHttpUrl } from '../../src/lib/domain/videoProviders.ts';

const OEMBED_HOST_ALLOWLIST = new Set([
  'www.youtube.com',
  'youtube.com',
  'vimeo.com',
  'www.tiktok.com',
]);

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const norm = ip.toLowerCase();
    return (
      norm === '::1' ||
      norm === '::' ||
      norm.startsWith('fe80:') ||
      norm.startsWith('fc') ||
      norm.startsWith('fd') ||
      norm.startsWith('::ffff:127.') ||
      norm.startsWith('::ffff:10.') ||
      norm.startsWith('::ffff:192.168.') ||
      norm.startsWith('::ffff:169.254.')
    );
  }
  return true;
}

export async function safeFetchOembedJson(endpointUrl: string): Promise<Record<string, unknown> | null> {
  const check = isSafeExternalHttpUrl(endpointUrl);
  if (!check.safe || !check.url) return null;

  const host = check.url.hostname.toLowerCase();
  if (!OEMBED_HOST_ALLOWLIST.has(host)) return null;

  try {
    const resolved = await dns.lookup(host, { all: true });
    if (resolved.length === 0 || resolved.some((entry) => isPrivateIp(entry.address))) {
      return null;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    try {
      const response = await fetch(check.url.toString(), {
        method: 'GET',
        redirect: 'error',
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'User-Agent': 'xoan-oembed-metadata/1.0',
        },
      });
      if (!response.ok) return null;
      const text = await response.text();
      if (text.length > 65_536) return null;
      return JSON.parse(text) as Record<string, unknown>;
    } finally {
      clearTimeout(timeout);
    }
  } catch {
    return null;
  }
}
