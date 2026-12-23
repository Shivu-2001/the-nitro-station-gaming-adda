import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { adminApi } from '../../services/api';

interface AdminLoginProps {
  onLoginSuccess: (user: any, isFirstLogin?: boolean) => void;
  onBackToWebsite: () => void;
}

function evaluatePasswordStrength(pw: string) {
  return {
    minLength: pw.length >= 8,
    hasUpper: /[A-Z]/.test(pw),
    hasLower: /[a-z]/.test(pw),
    hasDigit: /[0-9]/.test(pw),
    hasSymbol: /[^A-Za-z0-9]/.test(pw),
  };
}

export const AdminLogin: React.FC<AdminLoginProps> = ({ onLoginSuccess, onBackToWebsite }) => {
  const [bootstrapLoading, setBootstrapLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [bootstrapUsername, setBootstrapUsername] = useState('admin');

  // First-run setup state
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');
  const [showSetupPassword, setShowSetupPassword] = useState(false);

  // Standard sign-in state (never pre-filled with secrets)
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // MFA challenge state
  const [mfaChallenge, setMfaChallenge] = useState<{
    mfaToken: string;
    user: { fullName?: string; username?: string };
  } | null>(null);
  const [mfaCode, setMfaCode] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    adminApi
      .getBootstrapStatus()
      .then((status) => {
        if (!active) return;
        setNeedsSetup(Boolean(status?.needsSetup));
        if (status?.username) setBootstrapUsername(status.username);
      })
      .catch(() => {
        if (active) setNeedsSetup(false);
      })
      .finally(() => {
        if (active) setBootstrapLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const strength = evaluatePasswordStrength(setupPassword);
  const isStrongPassword =
    strength.minLength &&
    strength.hasUpper &&
    strength.hasLower &&
    strength.hasDigit &&
    strength.hasSymbol;

  const handleBootstrapClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isStrongPassword) {
      setError('Password must meet every security requirement below.');
      return;
    }
    if (setupPassword !== setupConfirm) {
      setError('Passwords do not match.');
      return;
    }

    try {
      setIsLoading(true);
      setError(null);
      const data = await adminApi.claimInitialAdmin(setupPassword);
      onLoginSuccess(data.user, true);
    } catch (err: any) {
      setError(err.message || 'Unable to complete initial Super Admin setup.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      setError('Enter your username, email or mobile number, and password.');
      return;
    }

    try {
      setIsLoading(true);
      setError(null);
      const data = await adminApi.login(identifier.trim(), password, true);
      if (data?.mfaRequired && data?.mfaToken) {
        setMfaChallenge({ mfaToken: data.mfaToken, user: data.user || {} });
        setMfaCode('');
        return;
      }
      onLoginSuccess(data.user, Boolean(data?.isFirstLogin));
    } catch (err: any) {
      setError(err.message || 'Invalid credentials. Check your details and try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaChallenge || !mfaCode.trim()) {
      setError('Enter the 6-digit code from your authenticator app or a recovery code.');
      return;
    }

    try {
      setIsLoading(true);
      setError(null);
      const data = await adminApi.verifyMfaLogin(mfaChallenge.mfaToken, mfaCode.trim());
      onLoginSuccess(data.user, Boolean(data?.isFirstLogin));
    } catch (err: any) {
      setError(err.message || 'Invalid verification code. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FB] font-sans text-[#0F172A] flex flex-col justify-between px-6 py-8 selection:bg-[#FACC15]/40 selection:text-[#0F172A]">
      {/* Quiet top bar */}
      <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between">
        <button
          type="button"
          onClick={onBackToWebsite}
          className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-700 transition-colors duration-150 hover:border-slate-400 hover:bg-slate-50 hover:text-slate-900 cursor-pointer whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          <span>Return to website</span>
        </button>

        <span className="font-mono text-xs text-slate-500">
          Vidya Nagar · Staff desk
        </span>
      </div>

      {/* Centered auth panel */}
      <div className="mx-auto my-12 w-full max-w-[440px]">
        <div className="mb-7">
          <div className="flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#EAB308]" aria-hidden="true" />
            <span className="font-display text-sm font-semibold tracking-tight text-slate-700">
              The Nitro Station
            </span>
          </div>
          <h1 className="mt-3 font-display text-[30px] font-bold leading-[1.15] tracking-[-0.025em] text-[#0F172A]">
            {needsSetup
              ? 'Set Super Admin password'
              : mfaChallenge
              ? 'Two-step verification'
              : 'Staff sign in'}
          </h1>
          <p className="mt-2 text-sm leading-5 text-slate-600">
            {needsSetup
              ? 'First-run security setup: create a strong private password for the Super Admin account to unlock the dashboard.'
              : mfaChallenge
              ? `Enter the 6-digit authenticator code or an 8-character recovery code for ${mfaChallenge.user.fullName || mfaChallenge.user.username || 'your account'}.`
              : 'Sign in with your administrator or staff credentials to access bookings, finances, and security controls.'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          {bootstrapLoading ? (
            <div className="py-10 text-center text-sm text-slate-500">
              Verifying workspace security configuration...
            </div>
          ) : needsSetup ? (
            <form onSubmit={handleBootstrapClaim} className="space-y-4">
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" strokeWidth={1.75} />
                  <span>{error}</span>
                </div>
              )}

              <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-3 text-xs text-amber-900">
                <div className="flex items-center gap-2 font-semibold">
                  <ShieldCheck className="h-4 w-4 text-amber-700 shrink-0" />
                  <span>One-time secure initialization</span>
                </div>
                <p className="mt-1 leading-relaxed text-amber-800">
                  No default password is active. Choose a private password for username{' '}
                  <strong className="font-mono">{bootstrapUsername}</strong>. You can enable
                  Authenticator App MFA right after sign-in.
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="setup-password"
                  className="block text-[13px] font-semibold text-slate-700"
                >
                  New Super Admin password
                </label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <input
                    id="setup-password"
                    type={showSetupPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={setupPassword}
                    onChange={(e) => setSetupPassword(e.target.value)}
                    placeholder="Create a strong password"
                    className="h-10 w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-10 text-sm text-[#0F172A] placeholder:text-slate-400 transition-colors duration-150 focus:border-[#EAB308] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FACC15]/30"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSetupPassword((prev) => !prev)}
                    aria-label={showSetupPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 transition-colors hover:text-slate-700 cursor-pointer"
                  >
                    {showSetupPassword ? (
                      <EyeOff className="h-4 w-4" strokeWidth={1.75} />
                    ) : (
                      <Eye className="h-4 w-4" strokeWidth={1.75} />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="setup-confirm"
                  className="block text-[13px] font-semibold text-slate-700"
                >
                  Confirm password
                </label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <input
                    id="setup-confirm"
                    type={showSetupPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={setupConfirm}
                    onChange={(e) => setSetupConfirm(e.target.value)}
                    placeholder="Re-enter password"
                    className="h-10 w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-3 text-sm text-[#0F172A] placeholder:text-slate-400 transition-colors duration-150 focus:border-[#EAB308] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FACC15]/30"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-50 p-3 text-xs">
                {[
                  { ok: strength.minLength, label: '8+ characters' },
                  { ok: strength.hasUpper, label: 'Uppercase letter' },
                  { ok: strength.hasLower, label: 'Lowercase letter' },
                  { ok: strength.hasDigit, label: 'At least 1 number' },
                  { ok: strength.hasSymbol, label: 'Special symbol' },
                ].map((rule) => (
                  <div
                    key={rule.label}
                    className={`flex items-center gap-1.5 ${
                      rule.ok ? 'text-emerald-700 font-medium' : 'text-slate-500'
                    }`}
                  >
                    <Check
                      className={`h-3.5 w-3.5 shrink-0 ${
                        rule.ok ? 'text-emerald-600' : 'text-slate-300'
                      }`}
                    />
                    <span>{rule.label}</span>
                  </div>
                ))}
              </div>

              <button
                type="submit"
                disabled={isLoading || !isStrongPassword || setupPassword !== setupConfirm}
                className="mt-2 inline-flex h-10 w-full items-center justify-center rounded-lg bg-[#FACC15] px-4 text-sm font-semibold text-[#0F172A] shadow-xs transition-[background-color,transform] duration-150 hover:bg-[#EAB308] active:scale-[0.98] disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {isLoading ? 'Securing account...' : 'Save password & enter Admin'}
              </button>
            </form>
          ) : mfaChallenge ? (
            <form onSubmit={handleVerifyMfa} className="space-y-4">
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" strokeWidth={1.75} />
                  <span>{error}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="admin-mfa-code"
                  className="block text-[13px] font-semibold text-slate-700"
                >
                  Authenticator or recovery code
                </label>
                <div className="relative">
                  <KeyRound
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <input
                    id="admin-mfa-code"
                    type="text"
                    required
                    autoFocus
                    autoComplete="one-time-code"
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    placeholder="123456 or XXXX-XXXX"
                    className="h-10 w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-3 font-mono text-sm tracking-wider text-[#0F172A] placeholder:text-slate-400 transition-colors duration-150 focus:border-[#EAB308] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FACC15]/30"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-[#FACC15] px-4 text-sm font-semibold text-[#0F172A] shadow-xs transition-[background-color,transform] duration-150 hover:bg-[#EAB308] active:scale-[0.98] disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {isLoading ? 'Verifying code...' : 'Verify & sign in'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMfaChallenge(null);
                  setMfaCode('');
                  setError(null);
                }}
                className="w-full text-center text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Use a different account
              </button>
            </form>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" strokeWidth={1.75} />
                  <span>{error}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="admin-identifier"
                  className="block text-[13px] font-semibold text-slate-700"
                >
                  Username, email, or mobile
                </label>
                <div className="relative">
                  <UserIcon
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <input
                    id="admin-identifier"
                    type="text"
                    required
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Enter username, email, or mobile"
                    className="h-10 w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-3 text-sm text-[#0F172A] placeholder:text-slate-400 transition-colors duration-150 focus:border-[#EAB308] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FACC15]/30"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="admin-password"
                  className="block text-[13px] font-semibold text-slate-700"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="h-10 w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-10 text-sm text-[#0F172A] placeholder:text-slate-400 transition-colors duration-150 focus:border-[#EAB308] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FACC15]/30"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 transition-colors hover:text-slate-700 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" strokeWidth={1.75} />
                    ) : (
                      <Eye className="h-4 w-4" strokeWidth={1.75} />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="mt-2 inline-flex h-10 w-full items-center justify-center rounded-lg bg-[#FACC15] px-4 text-sm font-semibold text-[#0F172A] shadow-xs transition-[background-color,transform] duration-150 hover:bg-[#EAB308] active:scale-[0.98] disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {isLoading ? 'Signing in...' : 'Sign in to Admin'}
              </button>
            </form>
          )}

          <div className="mt-6 border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                Protected by rate limiting & HttpOnly sessions
              </span>
              <span className="font-mono text-[11px] text-slate-400">MFA Ready</span>
            </div>
          </div>
        </div>
      </div>

      {/* Quiet footer */}
      <div className="mx-auto w-full max-w-[1440px] text-center text-xs text-slate-500">
        Authorized personnel only · All sign-in attempts and device activity are monitored in the security log
      </div>
    </div>
  );
};

