/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

export type LegalDocumentSlug = 'terms' | 'privacy' | 'copyright';

export interface LegalSection {
  id: string;
  title: string;
  body: string[];
  bullets?: string[];
}

export interface LegalDocumentDefinition {
  slug: LegalDocumentSlug;
  title: string;
  subtitle: string;
  version: string;
  effectiveDate: string;
  lastUpdated: string;
  summary: string;
  sections: LegalSection[];
}

export const LEGAL_EFFECTIVE_DATE = '2026-12-03';
export const LEGAL_VERSION = '1.0.0';

/**
 * Unconfigured legal deployment metadata placeholders.
 * Intentionally explicit rather than fabricated so the platform owner fills
 * real operator details before public or external production distribution.
 */
export const LEGAL_CONFIGURATION_REQUIREMENTS = [
  'Operator / Legal Entity Name (currently unassigned — fill before production)',
  'Official Legal / Privacy / Copyright Contact Email or Grievance Channel (currently unassigned — configure before external launch)',
  'Registered Jurisdiction / Governing Courts City (currently marked as India / Owner-selected jurisdiction pending completion)',
  'Defined Log & Deleted-Account Retention Duration (currently bounded to active lifecycle until configured by administrator)',
];

export const LEGAL_DOCUMENTS: Record<LegalDocumentSlug, LegalDocumentDefinition> = {
  terms: {
    slug: 'terms',
    title: 'Terms of Service',
    subtitle: 'Access rules, invitation integrity, acceptable conduct, and platform responsibilities for XOAN.',
    version: LEGAL_VERSION,
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    lastUpdated: LEGAL_EFFECTIVE_DATE,
    summary:
      'XOAN is a private, invitation-only video discovery, sharing, and watching platform operated for a small circle of invited friends. These Terms govern access, content submissions, account security, and moderation.',
    sections: [
      {
        id: 'private-invitation-access',
        title: '1. Private Invitation-Only Access',
        body: [
          'XOAN is not a public social network and does not offer open registration. Access is granted strictly through single-use, seven-digit onboarding or recovery codes issued by authorized platform administrators, or via authorized administrator authentication.',
          'Each onboarding or recovery code expires automatically after seven (7) minutes and may only be redeemed once. Sharing, reselling, or attempting to brute-force invitation codes is prohibited and may result in immediate revocation or account suspension.',
        ],
      },
      {
        id: 'eligibility-and-accounts',
        title: '2. Account Responsibility & Sessions',
        body: [
          'During onboarding you choose a display name and unique username. You are responsible for safeguarding the device and browser session used to access your account.',
          'If you lose access to your device or clear browser storage, you must request a one-time recovery code from a platform administrator rather than creating duplicate member profiles. Administrators manage up to two (2) authorized administrative seats maximum.',
        ],
      },
      {
        id: 'acceptable-use',
        title: '3. Acceptable Content & Conduct',
        body: [
          'Members may share links to external videos or upload authorized video files strictly in accordance with applicable law and third-party rights.',
        ],
        bullets: [
          'Do not submit or upload unlawful, non-consensual, abusive, harassing, defamatory, or malicious content.',
          'Do not share infringing media or bypass technical protection measures.',
          'Do not attempt to access private user subcollections, administrative panels, or unpublished moderation queues without authorization.',
          'Do not automate scraping, artificial view inflation, or abusive interaction spam.',
        ],
      },
      {
        id: 'external-sources-and-uploads',
        title: '4. External Links & Uploaded Videos',
        body: [
          'External video links resolve to third-party providers (such as YouTube, Vimeo, or direct media hosts) and remain subject to those third parties’ terms, availability, and embed permissions. When embedded playback is unsupported, XOAN opens the external link only after explicit confirmation.',
          'Uploaded files depend on configured object storage and transcoding capabilities. You confirm that you hold the necessary rights or permissions for any file you upload.',
        ],
      },
      {
        id: 'moderation-and-suspension',
        title: '5. Moderation, Suspension & Termination',
        body: [
          'Members may report broken links, misleading posts, inappropriate material, or copyright concerns directly from any video card or watch page. Platform administrators review reports and may unlist, remove content, or suspend/revoke accounts that violate these Terms or threaten member safety.',
        ],
      },
      {
        id: 'disclaimers-and-changes',
        title: '6. Service Availability, Legal Gaps & Updates',
        body: [
          'XOAN is provided on an "as is" and "as available" basis for a private circle of invited members. Unconfigured operator contact details, registered entity particulars, and jurisdiction venue designations must be populated by the platform owner prior to broader production deployment.',
          'Material updates to these Terms update the active version identifier and effective date stored with the platform legal registry.',
        ],
      },
    ],
  },
  privacy: {
    slug: 'privacy',
    title: 'Privacy Policy',
    subtitle: 'Transparent summary of what XOAN collects, why it is processed, and the controls available to members.',
    version: LEGAL_VERSION,
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    lastUpdated: LEGAL_EFFECTIVE_DATE,
    summary:
      'XOAN collects only the information needed to operate a private invitation-only video platform: your profile preferences, watch progress, saved library, private search history, and active-time statistics. We do not run third-party advertising trackers or sell personal data.',
    sections: [
      {
        id: 'data-we-collect',
        title: '1. Data Actually Processed by XOAN',
        body: [
          'Based strictly on XOAN’s implemented database schema and runtime behavior, the following categories of records are processed:',
        ],
        bullets: [
          'Profile & Preference Data: Display name, username, optional bio, avatar URL, theme/playback/privacy preferences, and legal acceptance version timestamps.',
          'Authentication & Access Data: Firebase Authentication UID (anonymous member UID or administrator email/UID), HMAC-SHA-256 digested invitation/recovery redemption linkage, and role/status.',
          'Video Submissions & Library: Submitted video links/metadata, likes, saved videos, Watch Later items, private collections, and pinned videos.',
          'Watch & Activity Statistics: Per-video resume position, progress percentage, verified watch seconds, 24-hour deduplicated qualified views, daily active/watch seconds, monthly active-time milestones, and optional private search history.',
          'Moderation & Security Logs: Submitted content reports and administrative audit entries recording actions taken.',
        ],
      },
      {
        id: 'what-is-private',
        title: '2. Data Separation & Submitter Privacy',
        body: [
          'Your Watch History, Continue Watching queue, Saved Videos, Watch Later items, Search History, Daily Statistics, and Personal Collections are isolated to your account scope via Firestore Security Rules and are never exposed to other members.',
          'When you share a video, submitter attribution on public discovery cards defaults to hidden unless you choose otherwise in Privacy settings or per post.',
        ],
      },
      {
        id: 'legal-framework-note',
        title: '3. Regulatory Context (India DPDP Act 2023 & Rules 2025 Note)',
        body: [
          'Where operated within India, digital personal data governance aligns conceptually with the Digital Personal Data Protection Act, 2023 and the Digital Personal Data Protection Rules, 2025 (notified on a phased commencement schedule starting November 2025, with core Data Fiduciary notice, consent, and grievance timelines phased through May 2027).',
          'Product safeguards implemented here—such as strict default-private library isolation, explicit un-checked consent acceptance during onboarding, search/watch history deletion, and zero ad tracking—support privacy-by-design, while formal Data Fiduciary contact details, designated grievance officer routing, and exact statutory retention schedules must be configured by the platform owner prior to commercial/public scale.',
        ],
      },
      {
        id: 'infrastructure-processors',
        title: '4. Infrastructure & Third-Party Video Providers',
        body: [
          'XOAN stores application records in Google Cloud Firestore and authenticates users through Firebase Authentication. If media upload buckets or Google Cloud Transcoder are configured by the owner, uploaded media passes through Google Cloud Storage.',
          'When you play an embedded third-party video (such as YouTube or Vimeo) or open an external source URL, that third-party provider receives standard network/playback requests under its own privacy policy. Link previews shared outside XOAN use a generic XOAN brand card and never expose private video titles or member metadata.',
        ],
      },
      {
        id: 'user-controls',
        title: '5. Member Controls, Export & Deletion',
        body: [
          'Inside Settings, History, and Search, members can clear individual or full watch history, delete search history terms, toggle activity tracking or history recording, reset personalization signals, and hide submitter names.',
          'Administrator contact channels for formal data export, correction, or account erasure requests should be published by the platform owner in the Legal Configuration section before non-private deployment.',
        ],
      },
    ],
  },
  copyright: {
    slug: 'copyright',
    title: 'Copyright & Content Policy',
    subtitle: 'Intellectual property rules, external link embedding policy, and takedown reporting on XOAN.',
    version: LEGAL_VERSION,
    effectiveDate: LEGAL_EFFECTIVE_DATE,
    lastUpdated: LEGAL_EFFECTIVE_DATE,
    summary:
      'Members must respect creator rights and copyright law (including the Copyright Act, 1957 in India and applicable international protections). XOAN hosts private link references and authorized uploads only.',
    sections: [
      {
        id: 'ownership-and-license',
        title: '1. Rights & Ownership of Submitted Content',
        body: [
          'External video URLs shared on XOAN remain hosted by and owned by their respective creators and platforms. XOAN displays normalized link metadata and permitted embeds without claiming ownership over third-party videos.',
          'For direct device uploads, the uploading member represents that they own the video or hold written permission/license to share it privately within the invited XOAN circle.',
        ],
      },
      {
        id: 'prohibited-infringement',
        title: '2. Prohibited Infringing Activity',
        body: [
          'Members must not upload copyrighted films, commercial broadcasts, music videos, or proprietary works without authorization, nor strip watermarks or misrepresent authorship.',
        ],
      },
      {
        id: 'reporting-copyright',
        title: '3. Reporting Copyright or Content Issues',
        body: [
          'Any invited member can report a post for copyright infringement from the video card menu or watch page by selecting "Copyright" as the report reason and providing context.',
          'Reports enter the administrator moderation queue immediately. Administrators may unlist or remove reported content and revoke uploader access for repeat infringement. Formal designated copyright agent contact details for external rights-holders must be configured by the platform owner before public exposure.',
        ],
      },
      {
        id: 'platform-proprietary-notice',
        title: '4. XOAN Platform Intellectual Property',
        body: [
          'The XOAN application software, architecture, custom components, and supplied visual brand marks are private and proprietary works. Unauthorized reproduction, scraping, reverse redistribution, or commercial reuse is prohibited.',
        ],
      },
    ],
  },
};

export const LEGAL_DOC_LIST: LegalDocumentDefinition[] = [
  LEGAL_DOCUMENTS.terms,
  LEGAL_DOCUMENTS.privacy,
  LEGAL_DOCUMENTS.copyright,
];
