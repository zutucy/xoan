/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useState } from 'react';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
} from 'firebase/auth';
import { ArrowLeft, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { auth } from '../../lib/firebase/client';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { OWNER_EMAIL } from '../../lib/domain/permissions';
import { Link, navigate, useLocationState } from '../../lib/router';
import { sanitizeNextPath } from '../../lib/domain/redirects';
import { BrandCircularMark, BrandWordmark } from '../../components/ui/BrandLogo';
import { Button, Input } from '../../components/ui/Primitives';

export function AdminLoginPage() {
  const { refreshSession, signOut } = useAuth();
  const { showToast } = useToast();
  const { searchParams } = useLocationState();
  const safeNext = sanitizeNextPath(searchParams.get('next'), '/admin/dashboard');

  const [mode, setMode] = useState<'signin' | 'owner_init'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const finalizeAdminLogin = async (signedInEmail?: string | null) => {
    const session = await refreshSession();
    if (session.admin && session.admin.status === 'active') {
      showToast('Signed in to xoan Admin Console.', 'success');
      navigate(safeNext, { replace: true });
      return;
    }
    await signOut();
    setError(
      `Access denied. ${signedInEmail ? `${signedInEmail} is not` : 'This account is not'} an authorized xoan administrator.`
    );
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setNotice(null);
    setGoogleLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const cred = await signInWithPopup(auth, provider);
      await finalizeAdminLogin(cred.user.email);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('popup-closed-by-user')) {
        setError('Google sign-in was cancelled before completion.');
      } else if (msg.includes('popup-blocked')) {
        setError('Popup was blocked by your browser. Please allow popups for this site and try again.');
      } else if (msg.includes('operation-not-allowed')) {
        setError('Google sign-in is disabled in Firebase Authentication settings.');
      } else {
        setError('Could not complete Google administrator sign-in. Please try again.');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !password) {
      setError('Please enter your administrator email and password.');
      return;
    }

    if (mode === 'owner_init' && trimmedEmail !== OWNER_EMAIL) {
      setError(`First-time setup is restricted exclusively to the Owner email (${OWNER_EMAIL}).`);
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'owner_init') {
        try {
          const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
          await finalizeAdminLogin(cred.user.email);
        } catch (createErr) {
          const createMsg = createErr instanceof Error ? createErr.message : String(createErr);
          if (createMsg.includes('email-already-in-use')) {
            // If Owner account already exists from an earlier step, sign straight in
            try {
              const cred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
              await finalizeAdminLogin(cred.user.email);
            } catch {
              setError(
                'This owner account already exists. Switch to Sign In with your existing password or use Continue with Google.'
              );
            }
          } else {
            throw createErr;
          }
        }
      } else {
        const cred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
        await finalizeAdminLogin(cred.user.email);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('operation-not-allowed')) {
        setError(
          'Email/Password sign-in is disabled in Firebase Console. Use Continue with Google below or enable Email/Password under Firebase Auth.'
        );
      } else if (msg.includes('invalid-credential') || msg.includes('wrong-password') || msg.includes('user-not-found')) {
        setError('Invalid email or password.');
      } else {
        setError('Authentication failed. Please check your credentials or use Google sign-in.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordReset = async () => {
    setError(null);
    setNotice(null);
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) {
      setError('Enter your administrator email first to receive a password reset link.');
      return;
    }
    try {
      await sendPasswordResetEmail(auth, trimmedEmail);
      setNotice(`Password reset email sent to ${trimmedEmail} if an Email/Password account exists.`);
    } catch {
      setError('Could not send password reset email. You can also sign in with Google if this is the Owner account.');
    }
  };

  return (
    <div className="min-h-screen bg-[#0D0F12] text-[#F5F5F2] flex flex-col justify-between p-4 sm:p-6">
      <div className="max-w-md w-full mx-auto pt-8 sm:pt-14 flex flex-col items-center">
        <div className="flex flex-col items-center gap-3 mb-7 text-center">
          <BrandCircularMark size={60} />
          <BrandWordmark height={24} />
          <h1 className="text-xl font-semibold">Administrator Access</h1>
          <p className="text-xs text-[#A0A7B1]">
            Authorized platform administrators only. Restricted to maximum 2 active admins.
          </p>
        </div>

        <div className="w-full rounded-2xl bg-[#15191F] border border-[#2B323C] p-5 sm:p-6 space-y-5">
          <Button
            type="button"
            variant="secondary"
            size="lg"
            className="w-full bg-[#1D232B] hover:bg-[#242B35] border-[#2B323C]"
            loading={googleLoading}
            disabled={submitting}
            onClick={() => void handleGoogleSignIn()}
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.5 14.6 2.6 12 2.6 6.8 2.6 2.6 6.8 2.6 12s4.2 9.4 9.4 9.4c5.4 0 9-3.8 9-9.1 0-.6-.1-1.1-.2-1.6H12z"
              />
            </svg>
            <span>
              {googleLoading ? (
                'Connecting Google...'
              ) : (
                <>
                  <span className="sm:hidden">Continue with Google</span>
                  <span className="hidden sm:inline">Continue with Google (Owner / Admin)</span>
                </>
              )}
            </span>
          </Button>

          <div className="relative flex items-center py-0.5">
            <div className="flex-grow border-t border-[#2B323C]" />
            <span className="shrink mx-3 text-[11px] uppercase tracking-wider text-[#A0A7B1]">
              or email & password
            </span>
            <div className="flex-grow border-t border-[#2B323C]" />
          </div>

          <div className="inline-flex w-full p-1 rounded-xl bg-[#0D0F12] border border-[#2B323C]">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError(null);
                setNotice(null);
              }}
              className={`flex-1 py-2 rounded-lg text-xs font-medium cursor-pointer xoan-transition ${
                mode === 'signin' ? 'bg-[#1D232B] text-[#F5F5F2]' : 'text-[#A0A7B1]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('owner_init');
                setEmail(OWNER_EMAIL);
                setError(null);
                setNotice(null);
              }}
              className={`flex-1 py-2 rounded-lg text-xs font-medium cursor-pointer xoan-transition ${
                mode === 'owner_init' ? 'bg-[#1D232B] text-[#F5F5F2]' : 'text-[#A0A7B1]'
              }`}
            >
              Owner First-Run Setup
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Administrator Email"
              type="email"
              required
              autoComplete="email"
              placeholder="admin@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="admin-password-input" className="block text-sm font-medium text-[#F5F5F2]">
                  Password
                </label>
                {mode === 'signin' && (
                  <button
                    type="button"
                    onClick={() => void handlePasswordReset()}
                    className="text-xs text-[#F07845] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  id="admin-password-input"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full pl-3.5 pr-11 py-2.5 rounded-lg bg-[#0D0F12] border border-[#2B323C] focus:border-[#F07845] text-sm text-[#F5F5F2] focus:outline-none focus:ring-2 focus:ring-[#F07845]/30 min-h-[42px]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-2 p-1.5 text-[#A0A7B1] hover:text-[#F5F5F2] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div role="alert" className="rounded-lg bg-[#E16A6A]/10 border border-[#E16A6A]/35 p-3 text-xs text-[#F5F5F2] leading-relaxed">
                {error}
              </div>
            )}

            {notice && (
              <div role="status" className="rounded-lg bg-[#55B88A]/10 border border-[#55B88A]/35 p-3 text-xs text-[#F5F5F2] leading-relaxed">
                {notice}
              </div>
            )}

            <Button type="submit" size="lg" className="w-full" loading={submitting} disabled={googleLoading}>
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                {submitting
                  ? 'Authenticating...'
                  : mode === 'owner_init'
                  ? 'Initialize Owner Account'
                  : 'Sign In to Admin Console'}
              </span>
            </Button>
          </form>
        </div>
      </div>

      <footer className="max-w-md w-full mx-auto pt-8 pb-2 flex flex-col gap-3 text-xs text-[#A0A7B1]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link to="/invite" className="inline-flex items-center gap-1.5 hover:text-[#F5F5F2]">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Member Invitation Entry</span>
          </Link>
          <span>xoan security</span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#2B323C]/50">
          <span>© 2026. All rights reserved.</span>
          <div className="flex items-center gap-3">
            <a href="/legal/terms" target="_blank" rel="noopener noreferrer" className="hover:text-[#F5F5F2]">
              Terms
            </a>
            <a href="/legal/privacy" target="_blank" rel="noopener noreferrer" className="hover:text-[#F5F5F2]">
              Privacy
            </a>
            <a href="/legal/copyright" target="_blank" rel="noopener noreferrer" className="hover:text-[#F5F5F2]">
              Copyright
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
