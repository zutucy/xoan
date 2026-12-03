/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowLeft, Printer, ShieldCheck } from 'lucide-react';
import {
  LEGAL_CONFIGURATION_REQUIREMENTS,
  LEGAL_DOC_LIST,
  LEGAL_DOCUMENTS,
  type LegalDocumentSlug,
} from '../lib/legal/legalContent';
import { getLegalDocumentsRegistry } from '../lib/firebase/dbService';
import { Link } from '../lib/router';
import { BrandMarkIcon, BrandWordmark } from '../components/ui/BrandLogo';
import { Button, buttonClasses } from '../components/ui/Primitives';
import type { LegalDocumentRecord } from '../types/xoan';

export function LegalDocumentPage({ slug }: { slug: LegalDocumentSlug }) {
  const docDef = LEGAL_DOCUMENTS[slug];
  const [registryDocs, setRegistryDocs] = useState<LegalDocumentRecord[]>([]);

  useEffect(() => {
    getLegalDocumentsRegistry()
      .then(setRegistryDocs)
      .catch(() => setRegistryDocs([]));
  }, []);

  const liveRecord = registryDocs.find((r) => r.docType === slug);
  const activeVersion = liveRecord?.version || docDef.version;
  const effectiveDate = liveRecord?.effectiveDate || docDef.effectiveDate;
  const lastUpdated = liveRecord?.updatedAt ? liveRecord.updatedAt.slice(0, 10) : docDef.lastUpdated;

  return (
    <div className="min-h-screen bg-[#0D0F12] text-[#F5F5F2] flex flex-col">
      {/* Top Bar */}
      <header className="h-[68px] border-b border-[#2B323C] bg-[#0D0F12]/95 sticky top-0 z-20 px-4 md:px-8 flex items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <Link to="/invite" className="flex items-center gap-2 shrink-0">
            <span className="sm:hidden">
              <BrandMarkIcon height={22} />
            </span>
            <span className="hidden sm:block">
              <BrandWordmark height={22} />
            </span>
          </Link>
          <span className="hidden md:inline text-xs text-[#A0A7B1]">Legal & Platform Policies</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => window.print()}
          >
            <Printer className="w-3.5 h-3.5" />
            <span className="sm:hidden">Print</span>
            <span className="hidden sm:inline">Print / Save PDF</span>
          </Button>
          <Link
            to="/invite"
            className={buttonClasses({ variant: 'secondary', size: 'sm' })}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="sm:hidden">Back</span>
            <span className="hidden sm:inline">Back to Platform</span>
          </Link>
        </div>
      </header>

      {/* Switcher Bar */}
      <div className="border-b border-[#2B323C] bg-[#15191F]/60 px-4 md:px-8 py-3 print:hidden">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center gap-2">
          {LEGAL_DOC_LIST.map((item) => {
            const active = item.slug === slug;
            return (
              <Link
                key={item.slug}
                to={`/legal/${item.slug}`}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border xoan-transition ${
                  active
                    ? 'bg-[#F07845] border-[#F07845] text-[#0D0F12]'
                    : 'bg-[#15191F] border-[#2B323C] text-[#A0A7B1] hover:text-[#F5F5F2]'
                }`}
              >
                {item.title}
              </Link>
            );
          })}
        </div>
      </div>

      {/* Main Layout */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 md:px-8 py-8 grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-8">
        {/* Sticky Table of Contents */}
        <aside className="lg:sticky lg:top-24 self-start space-y-4 print:hidden">
          <div className="rounded-xl bg-[#15191F] border border-[#2B323C] p-4 space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#A0A7B1]">Contents</p>
            <nav aria-label="Document sections" className="space-y-1.5">
              {docDef.sections.map((section) => (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  className="block text-xs text-[#A0A7B1] hover:text-[#F07845] leading-snug py-0.5"
                >
                  {section.title}
                </a>
              ))}
            </nav>
          </div>

          <div className="rounded-xl bg-[#15191F] border border-[#2B323C] p-4 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-[#A0A7B1]">
              <span>Version</span>
              <span className="font-mono text-[#F5F5F2]">v{activeVersion}</span>
            </div>
            <div className="flex items-center justify-between text-[#A0A7B1]">
              <span>Effective</span>
              <span className="font-mono text-[#F5F5F2]">{effectiveDate}</span>
            </div>
            <div className="flex items-center justify-between text-[#A0A7B1]">
              <span>Updated</span>
              <span className="font-mono text-[#F5F5F2]">{lastUpdated}</span>
            </div>
          </div>
        </aside>

        {/* Document Body */}
        <article className="space-y-8">
          <header className="rounded-2xl bg-[#15191F] border border-[#2B323C] p-6 sm:p-8 space-y-3">
            <div className="inline-flex items-center gap-1.5 text-xs font-mono text-[#F07845]">
              <ShieldCheck className="w-4 h-4" />
              <span>XOAN LEGAL DOCUMENT · v{activeVersion}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-semibold text-[#F5F5F2] tracking-tight">
              {docDef.title}
            </h1>
            <p className="text-sm text-[#A0A7B1] leading-relaxed">{docDef.subtitle}</p>
            <div className="pt-2 border-t border-[#2B323C] text-xs text-[#A0A7B1] leading-relaxed">
              {docDef.summary}
            </div>
          </header>

          <div className="space-y-6">
            {docDef.sections.map((section) => (
              <section
                key={section.id}
                id={section.id}
                className="rounded-xl bg-[#15191F] border border-[#2B323C] p-6 space-y-3 scroll-mt-24"
              >
                <h2 className="text-base sm:text-lg font-semibold text-[#F5F5F2]">
                  {section.title}
                </h2>
                <div className="space-y-2.5 text-sm text-[#A0A7B1] leading-relaxed">
                  {section.body.map((paragraph, idx) => (
                    <p key={idx}>{paragraph}</p>
                  ))}
                </div>
                {section.bullets && section.bullets.length > 0 && (
                  <ul className="list-disc pl-5 space-y-1.5 text-sm text-[#A0A7B1] leading-relaxed">
                    {section.bullets.map((bullet, idx) => (
                      <li key={idx}>{bullet}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>

          {/* Explicit Configuration Requirements Disclosure */}
          <section className="rounded-xl bg-[#E8B65A]/10 border border-[#E8B65A]/35 p-5 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F5F2]">
              <AlertTriangle className="w-4 h-4 text-[#E8B65A] shrink-0" />
              <span>Operator Configuration Notice (Before Public or External Production)</span>
            </div>
            <p className="text-xs text-[#A0A7B1] leading-relaxed">
              No synthetic contact details or fabricated corporate names are published here. The platform owner should populate the items below before expanding access beyond a private circle:
            </p>
            <ul className="list-disc pl-5 space-y-1 text-xs text-[#F5F5F2]/90">
              {LEGAL_CONFIGURATION_REQUIREMENTS.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        </article>
      </main>

      <footer className="border-t border-[#2B323C] px-4 md:px-8 py-5 text-xs text-[#A0A7B1]">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>© 2026. All rights reserved.</span>
          <div className="flex items-center gap-4">
            <Link to="/legal/terms" className="hover:text-[#F5F5F2]">Terms</Link>
            <Link to="/legal/privacy" className="hover:text-[#F5F5F2]">Privacy</Link>
            <Link to="/legal/copyright" className="hover:text-[#F5F5F2]">Copyright</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
