/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();

export interface FirebaseAppletConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
  storageBucket: string;
  messagingSenderId: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig | null {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (!fs.existsSync(configPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(configPath, 'utf-8')) as FirebaseAppletConfig;
  } catch {
    return null;
  }
}

interface RuntimeSecrets {
  sessionSecret: string;
  invitationPepper: string;
}

function loadOrCreateRuntimeSecrets(): { secrets: RuntimeSecrets; persisted: boolean } {
  const candidatePaths = [
    path.resolve(process.cwd(), '.xoan-runtime-secrets.json'),
    path.join(os.tmpdir(), 'xoan-runtime-secrets.json'),
  ];

  for (const filePath of candidatePaths) {
    try {
      if (fs.existsSync(filePath)) {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as Partial<RuntimeSecrets>;
        if (
          typeof parsed.sessionSecret === 'string' &&
          parsed.sessionSecret.length >= 32 &&
          typeof parsed.invitationPepper === 'string' &&
          parsed.invitationPepper.length >= 32
        ) {
          return {
            secrets: {
              sessionSecret: parsed.sessionSecret,
              invitationPepper: parsed.invitationPepper,
            },
            persisted: true,
          };
        }
      }
    } catch {
      // Try next path or create fresh secrets
    }
  }

  const generated: RuntimeSecrets = {
    sessionSecret: crypto.randomBytes(32).toString('hex'),
    invitationPepper: crypto.randomBytes(32).toString('hex'),
  };

  for (const filePath of candidatePaths) {
    try {
      fs.writeFileSync(filePath, JSON.stringify(generated, null, 2), { encoding: 'utf-8', mode: 0o600 });
      return { secrets: generated, persisted: true };
    } catch {
      // Try tmpdir fallback if cwd is read-only
    }
  }

  return { secrets: generated, persisted: false };
}

const explicitSessionSecret = process.env.SESSION_SECRET?.trim() || '';
const explicitInvitePepper = process.env.INVITATION_CODE_PEPPER?.trim() || '';
const runtimeFallback = (!explicitSessionSecret || !explicitInvitePepper)
  ? loadOrCreateRuntimeSecrets()
  : { secrets: { sessionSecret: '', invitationPepper: '' }, persisted: true };

export const envConfig = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT || 3000),
  ownerEmail: (process.env.ADMIN_OWNER_EMAIL || 'zutucy@gmail.com').toLowerCase(),
  sessionSecret: explicitSessionSecret || runtimeFallback.secrets.sessionSecret,
  invitationPepper: explicitInvitePepper || runtimeFallback.secrets.invitationPepper,
  hasExplicitSessionSecret: Boolean(explicitSessionSecret),
  hasExplicitInvitePepper: Boolean(explicitInvitePepper),
  hasPersistentInvitePepper: Boolean(explicitInvitePepper) || runtimeFallback.persisted,
  firebase: loadFirebaseConfig(),
  gcp: {
    projectId: process.env.GCP_PROJECT_ID?.trim() || loadFirebaseConfig()?.projectId || '',
    location: process.env.GCP_LOCATION?.trim() || 'asia-east1',
    rawVideosBucket: process.env.GCS_RAW_VIDEOS_BUCKET?.trim() || '',
    processedVideosBucket: process.env.GCS_PROCESSED_VIDEOS_BUCKET?.trim() || '',
    imagesBucket: process.env.GCS_IMAGES_BUCKET?.trim() || '',
    transcoderPubsubTopic: process.env.TRANSCODER_PUBSUB_TOPIC?.trim() || '',
    cloudCdnKeyName: process.env.CLOUD_CDN_KEY_NAME?.trim() || '',
  },
  limits: {
    maxVideoBytes: Number(process.env.MAX_VIDEO_UPLOAD_BYTES || 524_288_000),
    maxImageBytes: Number(process.env.MAX_IMAGE_UPLOAD_BYTES || 15_728_640),
    maxVideoDurationSeconds: Number(process.env.MAX_VIDEO_DURATION_SECONDS || 7200),
    idleThresholdSeconds: Number(process.env.IDLE_THRESHOLD_SECONDS || 60),
    qualifiedViewRatio: Number(process.env.QUALIFIED_VIEW_RATIO || 0.07),
  },
};
