/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React from 'react';
import { CheckCircle2, Download, MonitorSmartphone, PlusSquare, Share, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { Button, Modal } from '../ui/Primitives';
import { useToast } from '../../contexts/ToastContext';

export function IOSInstallModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Install Xoan on iPhone or iPad"
      description="Safari does not show a direct browser install popup. Follow these quick steps to add Xoan to your Home Screen:"
      maxWidthClass="max-w-md"
    >
      <ol className="space-y-3 text-sm text-[#F5F5F2]">
        <li className="flex items-start gap-3 rounded-xl bg-[#0D0F12] border border-[#2B323C] p-3">
          <span className="w-6 h-6 rounded-full bg-[#F07845]/15 text-[#F07845] font-mono text-xs flex items-center justify-center shrink-0">
            1
          </span>
          <div className="space-y-0.5">
            <div className="font-medium flex items-center gap-1.5">
              <span>Tap the Share button</span>
              <Share className="w-3.5 h-3.5 text-[#F07845]" />
            </div>
            <p className="text-xs text-[#A0A7B1]">
              Located in Safari&apos;s bottom toolbar on iPhone or top toolbar on iPad.
            </p>
          </div>
        </li>
        <li className="flex items-start gap-3 rounded-xl bg-[#0D0F12] border border-[#2B323C] p-3">
          <span className="w-6 h-6 rounded-full bg-[#F07845]/15 text-[#F07845] font-mono text-xs flex items-center justify-center shrink-0">
            2
          </span>
          <div className="space-y-0.5">
            <div className="font-medium flex items-center gap-1.5">
              <span>Select &ldquo;Add to Home Screen&rdquo;</span>
              <PlusSquare className="w-3.5 h-3.5 text-[#F07845]" />
            </div>
            <p className="text-xs text-[#A0A7B1]">
              Scroll down the share sheet until you see Add to Home Screen.
            </p>
          </div>
        </li>
        <li className="flex items-start gap-3 rounded-xl bg-[#0D0F12] border border-[#2B323C] p-3">
          <span className="w-6 h-6 rounded-full bg-[#F07845]/15 text-[#F07845] font-mono text-xs flex items-center justify-center shrink-0">
            3
          </span>
          <div className="space-y-0.5">
            <div className="font-medium">Tap &ldquo;Add&rdquo;</div>
            <p className="text-xs text-[#A0A7B1]">
              Xoan will launch cleanly in full standalone mode from your Home Screen.
            </p>
          </div>
        </li>
      </ol>
      <div className="flex justify-end pt-4">
        <Button onClick={onClose}>Got it</Button>
      </div>
    </Modal>
  );
}

/**
 * Dedicated Settings section for viewing installation status & triggering app installation.
 */
export function PWAInstallSettingsSection() {
  const { showToast } = useToast();
  const {
    isStandalone,
    isInstalled,
    isIOSSafari,
    isEmbeddedFrame,
    canPromptNative,
    installing,
    iosModalOpen,
    setIosModalOpen,
    promptInstall,
  } = usePWAInstall();

  const handleInstall = async () => {
    const outcome = await promptInstall();
    if (outcome === 'accepted') {
      showToast('Xoan installation started.', 'success');
    } else if (outcome === 'unavailable') {
      showToast(
        isEmbeddedFrame
          ? 'Open Xoan directly in a standalone browser tab to install it.'
          : 'Use your browser menu (Install App / Add to Home Screen) to install Xoan.',
        'info'
      );
    }
  };

  return (
    <section className="rounded-xl bg-[#15191F] border border-[#2B323C] p-6 space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <MonitorSmartphone className="w-4 h-4 text-[#F07845]" />
          <h2 className="text-base font-semibold text-[#F5F5F2]">App & Installation (PWA)</h2>
        </div>
        {isStandalone || isInstalled ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#55B88A]">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Installed App Mode</span>
          </span>
        ) : null}
      </div>

      <p className="text-xs text-[#A0A7B1] leading-relaxed">
        {isStandalone
          ? 'You are running Xoan as an installed standalone app. Static shell assets load fast while your private video library always syncs securely.'
          : isIOSSafari
          ? 'Install Xoan on your iPhone or iPad Home Screen for a dedicated full-screen app experience.'
          : canPromptNative
          ? 'Install Xoan directly onto your desktop or Android device for standalone window launch and offline shell resilience.'
          : isEmbeddedFrame
          ? 'Browser app installation is unavailable inside an embedded frame. Open Xoan in a direct browser tab on Chrome, Edge, or Safari to install.'
          : 'When supported by Chrome, Edge, or Android, you can install Xoan from here or your browser address bar menu.'}
      </p>

      {!isStandalone && (
        <div className="flex flex-wrap items-center gap-3">
          {canPromptNative ? (
            <Button type="button" size="sm" loading={installing} onClick={() => void handleInstall()}>
              <Download className="w-3.5 h-3.5" />
              <span>Install Xoan App</span>
            </Button>
          ) : isIOSSafari ? (
            <Button type="button" size="sm" variant="secondary" onClick={() => setIosModalOpen(true)}>
              <Smartphone className="w-3.5 h-3.5" />
              <span>Add to Home Screen Guide</span>
            </Button>
          ) : null}
        </div>
      )}

      <IOSInstallModal open={iosModalOpen} onClose={() => setIosModalOpen(false)} />
    </section>
  );
}
