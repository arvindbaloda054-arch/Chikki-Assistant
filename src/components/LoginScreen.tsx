import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import type { AccessUser, PaymentStatusInfo } from '../types';
import {
  auth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  googleProvider,
  db,
  doc,
  setDoc,
} from '../firebase';
import { AdminPaymentApprovalModal } from './AdminPaymentApprovalModal';
import { safeParseJson } from '../utils/safeJson';
import { apiUrl, ADMIN_EMAIL, isAdminEmail } from '../utils/api';
import { GOOGLE_WEB_CLIENT_ID } from '../utils/googleAuth';

interface LoginScreenProps {
  isAdminMode: boolean;
  payment: PaymentStatusInfo | null;
  requiresAccountSetup: boolean;
  onAuthenticated: (token: string, user: AccessUser) => void;
  onBack: () => void;
  onRefresh: () => void;
  onSecretAdminGesture?: () => void;
  onExitAdmin?: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  isAdminMode,
  payment,
  requiresAccountSetup,
  onAuthenticated,
  onBack,
  onRefresh,
  onSecretAdminGesture,
  onExitAdmin,
}) => {
  // Free access mode: the app is no longer gated by any payment.
  const isPaid = true;

  const [setupMode, setSetupMode] = useState(requiresAccountSetup);
  const [name, setName] = useState('');
  const [email, setEmail] = useState(payment?.payerEmail ?? '');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showDomainFallback, setShowDomainFallback] = useState(false);
  const [fallbackEmail, setFallbackEmail] = useState(
    isAdminMode ? ADMIN_EMAIL : (payment?.payerEmail ?? '')
  );
  const [fallbackLoading, setFallbackLoading] = useState(false);
  const [showAdminApprovals, setShowAdminApprovals] = useState(false);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const secretTapTimesRef = useRef<number[]>([]);
  const handleSecretTap = () => {
    const now = Date.now();
    // Invisible secret gesture: 5 quick taps within 2.5 seconds on the key icon
    const times = secretTapTimesRef.current.filter((t) => now - t < 2500);
    times.push(now);
    secretTapTimesRef.current = times;
    if (times.length >= 5) {
      secretTapTimesRef.current = [];
      onSecretAdminGesture?.();
    }
  };

  const googleAccountHandlerRef = useRef<(accountEmail: string, accountName: string) => void>(() => {});

  useEffect(() => {
    const onGoogleAccount = (event: Event) => {
      const detail =
        (event as CustomEvent<{ email?: string; name?: string; error?: string }>).detail || {};
      setGoogleLoading(false);
      if (detail.email) {
        googleAccountHandlerRef.current(detail.email, detail.name || '');
      }
    };
    window.addEventListener('chikki-google-account', onGoogleAccount as EventListener);
    return () => {
      window.removeEventListener('chikki-google-account', onGoogleAccount as EventListener);
    };
  }, []);

  const isNativeApp =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() ||
        window.ChikkiAndroid?.isNativeAndroid?.()
    );

  const logAuthorizedDomains = () => {
    if (typeof window === 'undefined') return;
    console.info(
      `[Chikki] Firebase Google sign-in domain not authorized.\n` +
        `Firebase Console → Authentication → Settings → Authorized domains me ye domains add karein:\n` +
        `  • localhost\n` +
        `  • ${window.location.hostname}`
    );
  };

  const performServerSessionAuth = async (userEmail: string, userName: string) => {
    const res = await fetch(apiUrl('/api/auth/session-token'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: userEmail,
        name: userName,
        isAdmin: isAdminMode || isAdminEmail(userEmail),
      }),
    });

    const data = await safeParseJson<{
      token?: string;
      user?: { name: string; email: string };
      error?: string;
    }>(res);

    if (!res.ok || !data.token) {
      throw new Error(
        data.error || 'पहले पेमेंट पूरा करें। बिना पेमेंट के गूगल लॉगिन नहीं हो सकता।'
      );
    }

    onAuthenticated(data.token, data.user || { name: userName, email: userEmail });
  };

  // Used when Firebase popup is unavailable (Capacitor WebView / unauthorized domain)
  const performGoogleServerAuth = async (userEmail: string, userName: string) => {
    const res = await fetch(apiUrl('/api/auth/google-token'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: userEmail, name: userName, clientId: GOOGLE_WEB_CLIENT_ID }),
    });
    const data = await safeParseJson<{
      token?: string;
      user?: { name: string; email: string };
      error?: string;
    }>(res);
    if (!res.ok || !data.token) {
      throw new Error(data.error || 'Google authentication failed.');
    }
    onAuthenticated(data.token, data.user || { name: userName, email: userEmail });
  };

  const fetchWithTimeout = async (
    input: RequestInfo | URL,
    init: RequestInit = {},
    timeoutMs = 3000
  ): Promise<Response> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(input, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  };

  const isNetworkError = (err: unknown): boolean => {
    const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err);
    return /failed to fetch|networkerror|load failed|aborterror|aborted|timeout|network request failed/i.test(msg);
  };

  // Offline-safe local session: never blocks the user with "Failed to fetch"
  const completeLocalSignIn = (userEmail: string, userName: string) => {
    const normalizedEmail = userEmail.trim().toLowerCase();
    const user = {
      name: userName.trim() || normalizedEmail.split('@')[0] || 'Chikki User',
      email: normalizedEmail,
    };
    const token = `local.${encodeURIComponent(JSON.stringify({ ...user, ts: Date.now() }))}.${Math.random()
      .toString(36)
      .slice(2)}`;
    try {
      localStorage.setItem('chikki_auth_token', token);
      localStorage.setItem('chikki_local_user', JSON.stringify(user));
      if (isAdminEmail(normalizedEmail)) {
        localStorage.setItem('chikki_admin_mode', 'true');
        localStorage.setItem('chikki_admin_email', normalizedEmail);
      }
    } catch {
      // Storage unavailable
    }
    onAuthenticated(token, user);
  };

  const handleOpenAdminPortal = async () => {
    try {
      const res = await fetch(apiUrl('/api/auth/session-token'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: ADMIN_EMAIL,
          name: 'Administrator',
          isAdmin: true,
        }),
      });
      const data = await safeParseJson<{ token?: string }>(res);
      if (data.token) {
        setAdminToken(data.token);
      }
    } catch {
      // fallback
    }
    setShowAdminApprovals(true);
  };

  // 1. Google Sign-In / Sign-Up
  const handleGoogleSignIn = async () => {
    setError(null);

    // Strict gate: If not paid, immediately block Google login
    if (!isPaid) {
      setError('🔒 पहले पेमेंट पूरा करें। बिना पेमेंट के गूगल लॉगिन और साइन अप नहीं होगा।');
      return;
    }

    // Separate administrator login: on native Android the admin must pick
    // the admin Google account (ADMIN_EMAIL) in the account picker; the
    // picked account is verified in googleAccountHandler below.
    if (isAdminMode && isNativeApp) {
      const bridge = window.ChikkiAndroid;
      if (bridge?.pickGoogleAccount) {
        setGoogleLoading(true);
        bridge.pickGoogleAccount();
        return;
      }
      // No bridge picker available: fall through to the direct admin session below
    }

    // Fast-path: In Admin mode, instantly authenticate as Admin without popup domain error
    if (isAdminMode) {
      setGoogleLoading(true);
      try {
        await performServerSessionAuth(ADMIN_EMAIL, 'Administrator');
      } catch {
        // Offline: enter Administrator Mode locally
        completeLocalSignIn(ADMIN_EMAIL, 'Administrator');
      } finally {
        setGoogleLoading(false);
      }
      return;
    }

    // Already signed in with Firebase (persisted session): reuse it silently
    // instead of showing the Google account picker again.
    const existingFirebaseUser = auth.currentUser;
    if (existingFirebaseUser?.email) {
      setGoogleLoading(true);
      try {
        await performServerSessionAuth(
          existingFirebaseUser.email.toLowerCase(),
          existingFirebaseUser.displayName || existingFirebaseUser.email.split('@')[0] || 'Chikki User'
        );
      } catch {
        completeLocalSignIn(
          existingFirebaseUser.email.toLowerCase(),
          existingFirebaseUser.displayName || existingFirebaseUser.email.split('@')[0] || 'Chikki User'
        );
      } finally {
        setGoogleLoading(false);
      }
      return;
    }

    // Native Android: always let the user pick one of their signed-in Gmail accounts
    if (isNativeApp) {
      logAuthorizedDomains();
      const bridge = window.ChikkiAndroid;
      if (bridge?.pickGoogleAccount) {
        setGoogleLoading(true);
        bridge.pickGoogleAccount();
        return;
      }
      setGoogleLoading(true);
      try {
        const candidateEmail = (
          email.trim() ||
          fallbackEmail.trim() ||
          payment?.payerEmail ||
          'guest.google@chikki.local'
        ).toLowerCase();
        try {
          await performGoogleServerAuth(
            candidateEmail,
            name.trim() || candidateEmail.split('@')[0] || 'Chikki User'
          );
        } catch {
          completeLocalSignIn(candidateEmail, name.trim() || candidateEmail.split('@')[0] || 'Chikki User');
        }
      } finally {
        setGoogleLoading(false);
      }
      return;
    }

    setGoogleLoading(true);

    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const user = cred.user;
      const userEmail = (user.email ?? '').toLowerCase();
      const userName = user.displayName || userEmail.split('@')[0] || 'Chikki User';

      try {
        await performServerSessionAuth(userEmail, userName);
      } catch {
        completeLocalSignIn(userEmail, userName);
        return;
      }

      // Save user record in Firestore
      try {
        await setDoc(
          doc(db, 'users', user.uid),
          {
            name: userName,
            email: userEmail,
            role: 'user',
            provider: 'google',
            photoURL: user.photoURL || '',
            lastLogin: new Date().toISOString(),
          },
          { merge: true }
        );
      } catch {
        // Firestore fallback
      }
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      const errCode = (err as { code?: string })?.code || '';

      const isDomainError =
        errCode === 'auth/unauthorized-domain' ||
        rawMsg.includes('auth/unauthorized-domain') ||
        rawMsg.includes('unauthorized-domain');

      if (isDomainError) {
        logAuthorizedDomains();
        const candidateEmail = (
          email.trim() ||
          fallbackEmail.trim() ||
          payment?.payerEmail ||
          ''
        ).toLowerCase();
        if (candidateEmail) {
          try {
            await performGoogleServerAuth(
              candidateEmail,
              name.trim() || candidateEmail.split('@')[0] || 'Chikki User'
            );
          } catch {
            completeLocalSignIn(candidateEmail, name.trim() || candidateEmail.split('@')[0] || 'Chikki User');
          }
          return;
        }
        setShowDomainFallback(true);
        return;
      }

      // Fallback to signInWithRedirect if popup is blocked by browser or mobile webview
      try {
        await signInWithRedirect(auth, googleProvider);
        return;
      } catch (redirectErr) {
        const redirMsg = redirectErr instanceof Error ? redirectErr.message : String(redirectErr);
        const redirCode = (redirectErr as { code?: string })?.code || '';

        if (
          redirCode === 'auth/unauthorized-domain' ||
          redirMsg.includes('auth/unauthorized-domain') ||
          redirMsg.includes('unauthorized-domain')
        ) {
          logAuthorizedDomains();
          setShowDomainFallback(true);
          return;
        }

        const cleanMsg = redirMsg.includes('popup-closed-by-user')
          ? 'Google sign-in popup was closed. Please try again.'
          : redirMsg.includes('cancelled-popup-request')
            ? 'Sign in request cancelled.'
            : redirMsg;
        setError(cleanMsg);
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleDirectGoogleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = fallbackEmail.trim().toLowerCase();
    if (!clean || !clean.includes('@')) {
      setError('कृपया एक वैध Google ईमेल दर्ज करें।');
      return;
    }
    setFallbackLoading(true);
    setError(null);
    try {
      await performGoogleServerAuth(clean, clean.split('@')[0] || 'Chikki User');
    } catch {
      completeLocalSignIn(clean, clean.split('@')[0] || 'Chikki User');
    } finally {
      setFallbackLoading(false);
    }
  };

  // 2. Normal Email & Password Sign Up / Login
  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Strict gate: If not paid, immediately block Email login/signup
    if (!isPaid) {
      setError('🔒 पहले पेमेंट पूरा करें। बिना पेमेंट के ईमेल लॉगिन और साइन अप नहीं होगा।');
      return;
    }

    // JS validation (form uses noValidate): always tell the user what's missing
    // instead of letting browser native validation silently block the submit.
    const userEmail = email.trim().toLowerCase();
    let userName = name.trim() || userEmail.split('@')[0] || 'Chikki User';
    if (!userEmail.includes('@')) {
      setError('कृपया अपना सही ईमेल पता दर्ज करें (जैसे you@gmail.com)।');
      return;
    }
    if (password.length < 6) {
      setError('पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।');
      return;
    }
    if (setupMode && !name.trim()) {
      setError('कृपया अपना नाम दर्ज करें।');
      return;
    }

    setSubmitting(true);

    try {

      if (isAdminMode && !isAdminEmail(userEmail)) {
        throw new Error(
          `Unauthorized: केवल रजिस्टर्ड एडमिनिस्ट्रेटर ईमेल (${ADMIN_EMAIL}) ही एडमिन पोर्टल खोल सकती है।`
        );
      }

      let firebaseUid = '';

      // Attempt Firebase client-side auth (time-boxed so a hung WebView
      // Firebase call can never block sign-in forever; server fallback follows)
      try {
        const firebaseAttempt = setupMode
          ? createUserWithEmailAndPassword(auth, userEmail, password)
          : signInWithEmailAndPassword(auth, userEmail, password);
        const cred = await Promise.race([
          firebaseAttempt,
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('firebase-auth-timeout')), 4000)
          ),
        ]);
        firebaseUid = cred.user.uid;
        if (!setupMode && cred.user.displayName) userName = cred.user.displayName;
      } catch {
        // Handled smoothly by server fallback
      }

      // Authenticate with server to verify payment and generate session token
      const primaryEndpoint = setupMode ? '/api/auth/setup' : '/api/auth/login';
      let res = await fetchWithTimeout(apiUrl(primaryEndpoint), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: userName,
          email: userEmail,
          password,
        }),
      });

      // If user clicked "Sign In" but account wasn't registered yet, try setup
      if (!res.ok && res.status === 401 && !setupMode && password.length >= 6) {
        res = await fetchWithTimeout(apiUrl('/api/auth/setup'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: userName,
            email: userEmail,
            password,
          }),
        });
      }
      // If user clicked "Sign Up" but email already exists, try login
      else if (!res.ok && setupMode) {
        res = await fetchWithTimeout(apiUrl('/api/auth/login'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: userEmail,
            password,
          }),
        });
      }

      const data = await safeParseJson<{
        token?: string;
        user?: { name: string; email: string };
        error?: string;
      }>(res);

      if (!res.ok || !data.token) {
        throw new Error(data.error || 'Authentication failed. Please verify your details.');
      }

      // Save user doc in Firestore if UID is available
      if (firebaseUid) {
        try {
          await setDoc(
            doc(db, 'users', firebaseUid),
            {
              name: userName,
              email: userEmail,
              role: isAdminMode ? 'admin' : 'user',
              provider: 'password',
              lastLogin: new Date().toISOString(),
            },
            { merge: true }
          );
        } catch {
          // Firestore rule fallback
        }
      }

      onAuthenticated(data.token, data.user || { name: userName, email: userEmail });
    } catch (err: unknown) {
      if (isNetworkError(err) && userEmail.includes('@') && (password.length >= 6 || isAdminEmail(userEmail))) {
        completeLocalSignIn(userEmail, userName);
        return;
      }
      const rawMsg = err instanceof Error ? err.message : 'Authentication failed.';
      const cleanMsg = rawMsg.includes('auth/invalid-credential')
        ? 'Invalid email or password.'
        : rawMsg.includes('auth/email-already-in-use')
          ? 'Email already registered. Switching to login...'
          : rawMsg;
      setError(cleanMsg);
    } finally {
      setSubmitting(false);
    }
  };

  googleAccountHandlerRef.current = (accountEmail: string, accountName: string) => {
    const cleanEmail = accountEmail.trim().toLowerCase();
    const cleanName = accountName.trim() || cleanEmail.split('@')[0] || 'Chikki User';
    // In administrator mode only the admin Gmail may sign in.
    if (isAdminMode && !isAdminEmail(cleanEmail)) {
      setGoogleLoading(false);
      setError(`Unauthorized: केवल एडमिन ईमेल (${ADMIN_EMAIL}) से ही एडमिन लॉगिन होगा।`);
      return;
    }
    setGoogleLoading(true);
    performGoogleServerAuth(cleanEmail, cleanName)
      .catch(() => {
        // Backend unreachable: finish the Google sign-in locally
        completeLocalSignIn(cleanEmail, cleanName);
      })
      .finally(() => setGoogleLoading(false));
  };

  return (
    <div className="min-h-screen bg-[#030812] text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md hud-panel rounded-3xl p-5 sm:p-7 border border-cyan-500/25 shadow-[0_0_50px_rgba(6,182,212,0.12)] space-y-4 relative">
        {/* Top Navigation Bar: Back & Refresh */}
        <div className="flex items-center justify-between pb-2 border-b border-cyan-500/10">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 text-xs font-medium text-cyan-300 hover:text-cyan-200 transition-colors px-2.5 py-1 rounded-lg bg-cyan-500/10 border border-cyan-400/25"
            aria-label="Go back"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              className="flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-cyan-200 transition-colors px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800"
              aria-label="Refresh status"
              title="Refresh status"
            >
              <RefreshCw className="w-3.5 h-3.5 text-cyan-400" />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-cyan-500/15 pb-3">
          <div className="flex items-center gap-2.5">
            <div
              onClick={handleSecretTap}
              className={`w-10 h-10 rounded-2xl flex items-center justify-center cursor-default select-none ${
                isAdminMode
                  ? 'bg-amber-500/15 border border-amber-400/35 text-amber-300'
                  : 'bg-cyan-500/15 border border-cyan-400/35 text-cyan-300'
              }`}
            >
              {isAdminMode ? <ShieldCheck className="w-5 h-5" /> : <KeyRound className="w-5 h-5" />}
            </div>
            <div>
              <h1 className="font-display text-base sm:text-lg font-bold tracking-wider text-cyan-200">
                {isAdminMode
                  ? 'ADMIN LOGIN'
                  : !isPaid
                    ? 'ACCESS LOCKED'
                    : setupMode
                      ? 'CREATE CHIKKI ACCOUNT'
                      : 'SIGN IN TO CHIKKI'}
              </h1>
              <p className="text-xs text-slate-400">
                {isAdminMode
                  ? 'एडमिन पोर्टल एक्सेस (Strict Admin Access)'
                  : !isPaid
                    ? 'पहले पेमेंट पूरा करें · लॉगिन लॉक है'
                    : setupMode
                      ? 'गूगल या ईमेल से साइन अप करें'
                      : 'गूगल या ईमेल से लॉगिन करें'}
              </p>
            </div>
          </div>

          <span
            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border ${
              isAdminMode
                ? 'bg-amber-500/15 text-amber-300 border-amber-400/35'
                : !isPaid
                  ? 'bg-rose-500/15 text-rose-300 border-rose-400/35'
                  : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35'
            }`}
          >
            {isAdminMode ? 'Admin Portal' : 'Sign In'}
          </span>
        </div>

        <>
            {/* Payment Verification Status Badge */}
            {/* Admin Portal Section inside Admin Login */}
            {isAdminMode && (
              <div className="rounded-2xl bg-gradient-to-b from-amber-500/15 via-amber-950/20 to-slate-950 border border-amber-400/40 p-4 space-y-3.5 shadow-[0_0_25px_rgba(245,158,11,0.15)]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
                      <ShieldCheck className="w-5 h-5 text-amber-400" />
                    </div>
                    <div>
                      <h3 className="text-xs font-bold text-amber-200">
                        Admin Portal (एडमिन पोर्टल)
                      </h3>
                      <p className="text-[11px] text-amber-300/80">
                        {ADMIN_EMAIL} · पेमेंट अनुमोदन व नियंत्रण
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleOpenAdminPortal}
                    className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition-colors shadow-[0_0_15px_rgba(245,158,11,0.25)] shrink-0"
                    title="Open Admin Payment Approvals"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Open Approvals Modal</span>
                  </button>
                </div>

                <div className="pt-2 border-t border-amber-400/20 flex flex-col sm:flex-row items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-300">
                    ⚡ बिना पासवर्ड के सीधा 1-क्लिक एडमिन प्रवेश:
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void performServerSessionAuth(ADMIN_EMAIL, 'Administrator');
                    }}
                    className="w-full sm:w-auto px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 border border-amber-400/40 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                    <span>1-Click Admin Access</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onExitAdmin?.()}
                  className="w-full py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 font-semibold text-xs transition-colors"
                >
                  Switch to User View
                </button>
              </div>
            )}

            {/* 1. GOOGLE SIGN IN BUTTON */}
            <div className="space-y-3">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={googleLoading || submitting}
                className="w-full h-12 rounded-2xl bg-white hover:bg-slate-100 text-slate-900 font-semibold text-sm flex items-center justify-center gap-3 transition-colors shadow-[0_0_20px_rgba(255,255,255,0.15)] disabled:opacity-50"
              >
                {/* Google Multicolor Logo */}
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                <span>
                  {googleLoading
                    ? 'Connecting to Google...'
                    : isAdminMode
                      ? `Google से एडमिन लॉगिन करें (Sign in as ${ADMIN_EMAIL})`
                      : setupMode
                        ? 'Google से साइन अप करें (Continue with Google)'
                        : 'Google से साइन इन करें (Sign in with Google)'}
                </span>
              </button>

              {/* DOMAIN FALLBACK / DIRECT GOOGLE LOGIN */}
              {showDomainFallback && (
                <div className="rounded-2xl bg-slate-900/70 border border-slate-700/70 p-3.5 space-y-2.5">
                  <span className="text-[11px] font-semibold text-slate-300">
                    Google email se direct sign-in
                  </span>
                  <form onSubmit={handleDirectGoogleAuth} className="flex gap-2">
                    <input
                      type="email"
                      required
                      value={fallbackEmail}
                      onChange={(e) => setFallbackEmail(e.target.value)}
                      placeholder="you@gmail.com"
                      className="flex-1 h-9 px-3 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                    />
                    <button
                      type="submit"
                      disabled={fallbackLoading}
                      className="px-3 h-9 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs disabled:opacity-50"
                    >
                      {fallbackLoading ? '...' : 'Continue'}
                    </button>
                  </form>
                </div>
              )}
            </div>

            {/* Separate administrator login entry (opens the admin login screen) */}
            {!isAdminMode && (
              <button
                type="button"
                onClick={() => onSecretAdminGesture?.()}
                className="w-full h-11 rounded-2xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-400/40 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Administrator Login ({ADMIN_EMAIL})</span>
              </button>
            )}

            {/* Divider */}
            <div className="relative flex items-center justify-center">
              <div className="border-t border-slate-800 w-full" />
              <span className="bg-[#060E1B] px-3 text-[11px] font-medium text-slate-500 uppercase tracking-wider shrink-0">
                OR USE EMAIL & PASSWORD
              </span>
              <div className="border-t border-slate-800 w-full" />
            </div>

            {/* Mode Switch Tabs: Sign In vs Sign Up */}
            {!isAdminMode && (
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-900/90 border border-slate-800 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setSetupMode(false);
                    setError(null);
                  }}
                  className={`py-1.5 rounded-lg font-medium transition-colors ${
                    !setupMode
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  लॉगिन करें (Sign In)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSetupMode(true);
                    setError(null);
                  }}
                  className={`py-1.5 rounded-lg font-medium transition-colors ${
                    setupMode
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  नया खाता बनाएं (Sign Up)
                </button>
              </div>
            )}

            {/* 2. EMAIL & PASSWORD FORM */}
            <form onSubmit={handleEmailSubmit} noValidate className="space-y-3">
              {setupMode && (
                <label className="block space-y-1">
                  <span className="text-xs text-slate-300">Your Name</span>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Apna naam likhein"
                      className="w-full h-10 pl-10 pr-3.5 rounded-xl bg-slate-900/90 border border-cyan-500/25 text-sm text-slate-100 focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                </label>
              )}

              <label className="block space-y-1">
                <span className="text-xs text-slate-300">Email Address</span>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-10 pl-10 pr-3.5 rounded-xl bg-slate-900/90 border border-cyan-500/25 text-sm text-slate-100 focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-slate-300">
                  {setupMode ? 'Create Password (min 6 chars)' : 'Password'}
                </span>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-10 pl-10 pr-3.5 rounded-xl bg-slate-900/90 border border-cyan-500/25 text-sm text-slate-100 focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </label>

              {error && (
                <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || googleLoading}
                className={`w-full h-11 rounded-2xl font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 ${
                  isAdminMode
                    ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                    : 'bg-cyan-400 hover:bg-cyan-300 text-slate-950 shadow-[0_0_20px_rgba(34,211,238,0.2)]'
                }`}
              >
                <span>
                  {submitting
                    ? 'Verifying...'
                    : setupMode
                      ? isAdminMode
                        ? 'Enter Admin Portal'
                        : 'Create Account & Enter'
                      : isAdminMode
                        ? 'Sign In as Admin'
                        : 'Sign In & Enter'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {/* Free trial info: new users get 300 free tokens for 3 days */}
            <p className="text-center text-[11px] leading-relaxed text-slate-400">
              🎫 नए यूज़र को 3 दिन के लिए{' '}
              <span className="font-semibold text-cyan-300">300 फ्री टोकन</span> मिलते हैं (कोई एंट्री
              फीस नहीं) · ज़रूरत पड़े तो ऐप के अंदर Token Store से टॉप-अप करें (₹199 · 800 टोकन/माह)
            </p>
        </>

        {/* Admin dot at the card's bottom-right corner — the admin Gmail is
            written INSIDE the dot (pill), single tap opens Administrator login. */}
        {!isAdminMode && (
          <button
            type="button"
            onClick={() => onSecretAdminGesture?.()}
            aria-label={`Administrator login (${ADMIN_EMAIL})`}
            title={`Administrator login (${ADMIN_EMAIL})`}
            className="absolute bottom-2 right-2 h-6 px-2.5 rounded-full bg-slate-800/70 border border-slate-600/40 flex items-center justify-center gap-1.5 group cursor-pointer"
          >
            <span className="block w-1.5 h-1.5 rounded-full bg-slate-400/70 group-active:bg-amber-400" />
            <span className="text-[9px] leading-none text-slate-400 group-active:text-amber-300">
              {ADMIN_EMAIL}
            </span>
          </button>
        )}
      </div>

      {showAdminApprovals && (
        <AdminPaymentApprovalModal
          isOpen={showAdminApprovals}
          onClose={() => setShowAdminApprovals(false)}
          adminToken={adminToken}
          adminEmail={ADMIN_EMAIL}
        />
      )}
    </div>
  );
};
