/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useState } from 'react';
import { Check, Copy, ExternalLink, MessageCircle, Send, Share2 } from 'lucide-react';
import { Button, Modal } from '../ui/Primitives';
import { useToast } from '../../contexts/ToastContext';
import type { VideoPost } from '../../types/xoan';

interface ShareModalProps {
  open: boolean;
  onClose: () => void;
  video: VideoPost;
}

export function ShareModal({ open, onClose, video }: ShareModalProps) {
  const { showToast } = useToast();
  const [copied, setCopied] = useState(false);

  const canonicalUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/videos/${video.id}`
      : `/videos/${video.id}`;
  const shareText = `Watch "${video.title}" on XOAN`;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(`${shareText} ${canonicalUrl}`)}`;
  const telegramUrl = `https://t.me/share/url?url=${encodeURIComponent(canonicalUrl)}&text=${encodeURIComponent(shareText)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(canonicalUrl);
      setCopied(true);
      showToast('Share link copied.', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Could not copy link automatically.', 'error');
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return;
    try {
      await navigator.share({
        title: 'XOAN — A private place for videos.',
        text: shareText,
        url: canonicalUrl,
      });
    } catch {
      // Cancelled by user
    }
  };

  const supportsNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Share Video Link"
      description="Share this XOAN link with other invited members. External link previews keep your private video details hidden."
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2 rounded-xl bg-[#0D0F12] border border-[#2B323C] p-2.5">
          <input
            type="text"
            readOnly
            value={canonicalUrl}
            aria-label="Canonical XOAN video share URL"
            className="flex-1 bg-transparent text-xs font-mono text-[#F5F5F2] focus:outline-none truncate"
          />
          <Button size="sm" variant="secondary" onClick={() => void handleCopy()}>
            {copied ? <Check className="w-3.5 h-3.5 text-[#55B88A]" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg bg-[#1D232B] hover:bg-[#252D37] border border-[#2B323C] text-xs font-medium text-[#F5F5F2] xoan-transition"
          >
            <MessageCircle className="w-4 h-4 text-[#55B88A]" />
            <span>WhatsApp</span>
            <ExternalLink className="w-3 h-3 text-[#A0A7B1]" />
          </a>

          <a
            href={telegramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg bg-[#1D232B] hover:bg-[#252D37] border border-[#2B323C] text-xs font-medium text-[#F5F5F2] xoan-transition"
          >
            <Send className="w-4 h-4 text-[#F07845]" />
            <span>Telegram</span>
            <ExternalLink className="w-3 h-3 text-[#A0A7B1]" />
          </a>
        </div>

        {supportsNativeShare && (
          <Button
            type="button"
            variant="secondary"
            className="w-full"
            onClick={() => void handleNativeShare()}
          >
            <Share2 className="w-4 h-4" />
            <span>Share via Device Sheet</span>
          </Button>
        )}

        <p className="text-[11px] text-[#A0A7B1] leading-relaxed">
          Shared links show a generic XOAN preview card on WhatsApp, Telegram, and social apps—private titles, thumbnails, and uploaders are never exposed publicly.
        </p>
      </div>
    </Modal>
  );
}
