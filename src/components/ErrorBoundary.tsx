/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): State {
    const raw = error instanceof Error ? error.message : String(error);
    let friendly = 'An unexpected interface error occurred.';
    try {
      const parsed = JSON.parse(raw) as { error?: string; operationType?: string };
      if (parsed.error?.includes('Missing or insufficient permissions')) {
        friendly = 'You do not have permission to access or modify this resource.';
      } else if (parsed.error) {
        friendly = parsed.error;
      }
    } catch {
      if (raw && raw.length < 220) friendly = raw;
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: unknown) {
    console.error('xoan ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0D0F12] text-[#F5F5F2] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-[#15191F] border border-[#2B323C] p-6 space-y-4 text-center">
            <div className="w-12 h-12 mx-auto rounded-xl bg-[#E16A6A]/10 border border-[#E16A6A]/30 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 text-[#E16A6A]" />
            </div>
            <h1 className="text-xl font-semibold">Something went wrong</h1>
            <p className="text-sm text-[#A0A7B1] leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#F07845] hover:bg-[#DC6336] text-[#0D0F12] font-medium text-sm xoan-transition cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
