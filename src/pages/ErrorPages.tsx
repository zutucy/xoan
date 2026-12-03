/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React from 'react';
import { ShieldOff, SearchX } from 'lucide-react';
import { Link } from '../lib/router';

export function NotFoundPage() {
  return (
    <div className="min-h-screen bg-[#0D0F12] text-[#F5F5F2] flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-2xl bg-[#15191F] border border-[#2B323C] p-8 text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-xl bg-[#1D232B] border border-[#2B323C] flex items-center justify-center text-[#F07845]">
          <SearchX className="w-6 h-6" />
        </div>
        <div className="text-xs font-mono text-[#A0A7B1]">404</div>
        <h1 className="text-xl font-semibold">Page not found</h1>
        <p className="text-sm text-[#A0A7B1]">
          The page you requested does not exist or has been moved.
        </p>
        <div className="pt-2">
          <Link
            to="/home"
            className="inline-flex items-center px-4 py-2.5 rounded-lg bg-[#F07845] hover:bg-[#DC6336] text-[#0D0F12] text-sm font-semibold"
          >
            Return to xoan
          </Link>
        </div>
      </div>
    </div>
  );
}

export function ForbiddenPage() {
  return (
    <div className="min-h-screen bg-[#0D0F12] text-[#F5F5F2] flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-2xl bg-[#15191F] border border-[#2B323C] p-8 text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-xl bg-[#E16A6A]/10 border border-[#E16A6A]/35 flex items-center justify-center text-[#E16A6A]">
          <ShieldOff className="w-6 h-6" />
        </div>
        <div className="text-xs font-mono text-[#E16A6A]">403</div>
        <h1 className="text-xl font-semibold">Access Restricted</h1>
        <p className="text-sm text-[#A0A7B1]">
          This area requires active administrator permissions.
        </p>
        <div className="pt-2 flex justify-center gap-3">
          <Link
            to="/home"
            className="inline-flex items-center px-4 py-2.5 rounded-lg bg-[#1D232B] border border-[#2B323C] text-[#F5F5F2] text-sm font-medium"
          >
            Back to Home
          </Link>
          <Link
            to="/admin/login"
            className="inline-flex items-center px-4 py-2.5 rounded-lg bg-[#F07845] text-[#0D0F12] text-sm font-semibold"
          >
            Admin Sign-In
          </Link>
        </div>
      </div>
    </div>
  );
}
