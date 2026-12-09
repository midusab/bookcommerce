import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { cert, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import type { Request } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function readFirebaseProjectId(): string | undefined {
  const envProjectId =
    process.env.FIREBASE_PROJECT_ID?.trim() || process.env.GOOGLE_CLOUD_PROJECT?.trim();
  if (envProjectId) {
    return envProjectId;
  }
  try {
    const configPath = path.resolve(__dirname, '..', 'config', 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: unknown };
      if (typeof parsed.projectId === 'string' && parsed.projectId.trim()) {
        return parsed.projectId.trim();
      }
    }
  } catch {
    // Fallback when config file is absent
  }
  return undefined;
}

const projectId = readFirebaseProjectId();
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
const rawPrivateKey = process.env.FIREBASE_PRIVATE_KEY?.trim();
const privateKey = rawPrivateKey ? rawPrivateKey.replace(/\\n/g, '\n') : undefined;
const hasServiceAccount = Boolean(
  projectId &&
    clientEmail &&
    clientEmail.includes('gserviceaccount.com') &&
    privateKey &&
    privateKey.includes('BEGIN PRIVATE KEY')
);

const adminApp = getApps().length
  ? getApp()
  : hasServiceAccount
    ? initializeApp({
        credential: cert({
          projectId: projectId!,
          clientEmail: clientEmail!,
          privateKey: privateKey!,
        }),
        projectId,
      })
    : initializeApp(projectId ? { projectId } : undefined);

const adminAuth = getAuth(adminApp);

const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();

export interface AuthenticatedUser {
  uid: string;
  email: string;
  name: string;
  emailVerified: boolean;
  isAdmin: boolean;
}

export async function verifyBearerFirebaseUser(req: Request): Promise<AuthenticatedUser | null> {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string' || !header.startsWith('Bearer ')) {
    return null;
  }
  const token = header.slice('Bearer '.length).trim();
  if (!token || token.length > 4096) {
    return null;
  }

  try {
    // Check token revocation when full Service Account credentials are configured
    const decoded = await adminAuth.verifyIdToken(token, hasServiceAccount);

    if (!decoded.uid || typeof decoded.uid !== 'string') {
      return null;
    }
    if (projectId) {
      if (decoded.aud !== projectId) {
        return null;
      }
      if (decoded.iss !== `https://securetoken.google.com/${projectId}`) {
        return null;
      }
    }
    if (typeof decoded.exp === 'number' && decoded.exp * 1000 <= Date.now()) {
      return null;
    }

    const email = typeof decoded.email === 'string' ? decoded.email : '';
    const emailVerified = Boolean(decoded.email_verified);
    const isAdmin = Boolean(
      adminEmail && emailVerified && email.trim().toLowerCase() === adminEmail
    );

    return {
      uid: decoded.uid,
      email,
      name: typeof decoded.name === 'string' ? decoded.name : 'Reader',
      emailVerified,
      isAdmin,
    };
  } catch {
    return null;
  }
}
