import React, { useState } from 'react';
import { signInWithPopup, signOut, type User } from 'firebase/auth';
import { AlertCircle, ArrowLeft, LogOut, ShieldCheck } from 'lucide-react';
import { auth, googleProvider } from '../../lib/firebase';
import { OFFICIAL_LOGO_IMAGE } from '../../types/festival';

interface AdminLoginPageProps {
  user: User | null;
  isAdmin: boolean | null;
  authLoading: boolean;
  onSuccess: () => void;
  onNavigatePublic: () => void;
}

export const AdminLoginPage: React.FC<AdminLoginPageProps> = ({
  user,
  isAdmin,
  authLoading,
  onSuccess,
  onNavigatePublic,
}) => {
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
      // Auth listener in App.tsx will verify admin role and redirect
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setError(msg);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setError(null);
  };

  return (
    <div className="min-h-screen bg-neutral-50 flex flex-col justify-between">
      <div className="h-1.5 w-full fankeenna-ribbon" />

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-neutral-200 rounded-2xl p-8">
          <div className="flex items-center justify-between mb-6">
            <img
              src={OFFICIAL_LOGO_IMAGE}
              alt="Fankeenna Film Fest logo"
              referrerPolicy="no-referrer"
              className="h-10 sm:h-12 w-auto max-w-full object-contain rounded-lg"
            />
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600">
              <ShieldCheck className="w-4 h-4 text-orange-500" />
              Admin Portal
            </span>
          </div>

          <h1 className="font-display text-3xl font-extrabold text-neutral-950 tracking-tight">
            Administrator Sign-In
          </h1>
          <p className="mt-2.5 text-[16px] font-medium text-neutral-700 leading-relaxed">
            Restricted access for authorized Fankeenna Film Festival organizers. Sign in with your
            verified administrator Google account.
          </p>

          {authLoading ? (
            <div className="mt-8 py-6 text-center text-sm text-neutral-500">
              Verifying session...
            </div>
          ) : user && isAdmin === true ? (
            <div className="mt-8 space-y-4">
              <div className="p-4 rounded-xl bg-green-50 border border-green-200 text-sm text-green-900">
                Signed in as <span className="font-semibold">{user.email}</span>
              </div>
              <button
                type="button"
                onClick={onSuccess}
                className="w-full py-3 px-5 rounded-lg bg-orange-500 text-white text-sm font-semibold hover:bg-orange-600 transition-colors"
              >
                Open Admin Dashboard
              </button>
            </div>
          ) : user && isAdmin === false ? (
            <div className="mt-6 space-y-4">
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-900 flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Access Denied</p>
                  <p className="mt-1 text-xs text-red-800">
                    The account <span className="font-mono">{user.email}</span> is not authorized
                    for Fankeenna Film Festival administration.
                  </p>
                  <p className="mt-2 text-xs text-red-700 font-mono break-all">
                    UID: {user.uid}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg border border-neutral-300 text-sm font-semibold text-neutral-800 hover:bg-neutral-50 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                Sign Out &amp; Try Another Account
              </button>
            </div>
          ) : (
            <div className="mt-8 space-y-4">
              {error && (
                <div
                  role="alert"
                  className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={signingIn}
                className="w-full inline-flex items-center justify-center gap-3 py-3 px-5 rounded-lg bg-neutral-950 text-white text-sm font-semibold hover:bg-neutral-800 disabled:opacity-50 transition-colors"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                  />
                </svg>
                {signingIn ? 'Signing In...' : 'Sign In with Google'}
              </button>
            </div>
          )}

          <div className="mt-8 pt-6 border-t border-neutral-100 text-center">
            <button
              type="button"
              onClick={onNavigatePublic}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 hover:text-neutral-900 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Public Festival Website
            </button>
          </div>
        </div>
      </main>

      <footer className="py-5 text-center text-xs text-neutral-400">
        Fankeenna Film Festival · Private Administration
      </footer>
    </div>
  );
};
