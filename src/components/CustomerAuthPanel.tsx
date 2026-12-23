import React, { useState } from 'react';
import {
  Lock,
  Eye,
  EyeOff,
  User,
  ShieldCheck,
  KeyRound,
  HelpCircle,
  Search,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  Sparkles,
  MessageCircle,
  Phone
} from 'lucide-react';
import {
  BusinessSettings,
  Customer,
  CustomerAuthResult,
  CUSTOMER_SECURITY_QUESTIONS
} from '../../shared/types';
import { api } from '../services/api';

export type CustomerAuthView = 'signin' | 'signup' | 'claim' | 'forgot' | 'code';

interface CustomerAuthPanelProps {
  initialView?: CustomerAuthView;
  initialPhone?: string;
  initialBookingCode?: string;
  settings?: BusinessSettings | null;
  onAuthSuccess: (result: CustomerAuthResult) => void;
  onLookupBookingCode: (code: string) => Promise<void>;
}

function getPasswordStrength(password: string): { label: string; color: string; score: number } {
  if (!password) return { label: '', color: 'bg-white/10', score: 0 };
  let score = 0;
  if (password.length >= 6) score += 1;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1;

  if (score <= 1) return { label: 'Weak', color: 'bg-red-500', score: 1 };
  if (score === 2) return { label: 'Fair', color: 'bg-amber-400', score: 2 };
  if (score === 3) return { label: 'Good', color: 'bg-cyan-400', score: 3 };
  return { label: 'Strong', color: 'bg-emerald-400', score: 4 };
}

function getPersonalDetailPasswordWarning(
  password: string,
  phone: string,
  email?: string
): string | null {
  const lower = String(password || '').trim().toLowerCase();
  if (!lower) return null;

  const phoneDigits = String(phone || '').replace(/\D/g, '');
  const passwordDigits = lower.replace(/\D/g, '');
  if (
    phoneDigits.length >= 4 &&
    (lower.includes(phoneDigits) || passwordDigits.includes(phoneDigits))
  ) {
    return 'Your password should not contain your mobile number.';
  }

  const emailPrefix = String(email || '').trim().toLowerCase().split('@')[0];
  if (emailPrefix && emailPrefix.length >= 4 && lower.includes(emailPrefix)) {
    return 'Your password should not contain your email prefix.';
  }

  return null;
}

export const CustomerAuthPanel: React.FC<CustomerAuthPanelProps> = ({
  initialView = 'signin',
  initialPhone = '',
  initialBookingCode = '',
  settings,
  onAuthSuccess,
  onLookupBookingCode
}) => {
  const [view, setView] = useState<CustomerAuthView>(initialView);
  const [phone, setPhone] = useState(initialPhone.replace(/\D/g, '').slice(-10));
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [securityQuestion, setSecurityQuestion] = useState<string>(CUSTOMER_SECURITY_QUESTIONS[0]);
  const [securityAnswer, setSecurityAnswer] = useState('');
  const [ageConsent, setAgeConsent] = useState(false);

  // Forgot password multi-step
  const [forgotStep, setForgotStep] = useState<'phone' | 'question' | 'desk_help'>('phone');
  const [fetchedQuestion, setFetchedQuestion] = useState<string>('');
  const [deskHelpReason, setDeskHelpReason] = useState<string>('');

  // Single booking ticket lookup
  const [bookingCode, setBookingCode] = useState(initialBookingCode);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoNote, setInfoNote] = useState<string | null>(null);

  const strength = getPasswordStrength(password);
  const personalDetailWarning =
    view === 'signup' || view === 'claim'
      ? getPersonalDetailPasswordWarning(password, phone, email)
      : null;

  const switchView = (next: CustomerAuthView, note?: string | null) => {
    setView(next);
    setError(null);
    setInfoNote(note || null);
    setPassword('');
    setConfirmPassword('');
    setSecurityAnswer('');
    if (next === 'forgot') {
      setForgotStep('phone');
      setFetchedQuestion('');
      setDeskHelpReason('');
    }
  };

  const handlePhoneChange = (val: string) => {
    setPhone(val.replace(/\D/g, '').slice(0, 10));
    setError(null);
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (phone.length !== 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      const result = await api.customerLogin(phone, password);
      onAuthSuccess(result);
    } catch (err: any) {
      if (err?.code === 'ACCOUNT_UNCLAIMED') {
        switchView(
          'claim',
          'We found your earlier Nitro Station bookings/bonuses! Set a password below to claim and protect your full history.'
        );
      } else {
        setError(err.message || 'Invalid mobile number or password.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegisterOrClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (phone.length !== 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (name.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (personalDetailWarning) {
      setError(personalDetailWarning);
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match. Please re-enter.');
      return;
    }
    if (securityAnswer.trim().length < 2) {
      setError('Please enter an answer (at least 2 characters) for your recovery security question.');
      return;
    }
    if (!ageConsent) {
      setError('Please confirm you are 18 years or older, or have parent/guardian consent to create an account.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const result = await api.customerRegisterOrClaim({
        phone,
        name: name.trim(),
        email: email.trim() || undefined,
        password,
        securityQuestion,
        securityAnswer: securityAnswer.trim()
      });
      onAuthSuccess(result);
    } catch (err: any) {
      setError(err.message || 'Unable to complete registration.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCheckPhoneForSignup = async () => {
    if (phone.length !== 10) return;
    try {
      const st = await api.customerCheckPhoneStatus(phone);
      if (st.status === 'password_protected') {
        setInfoNote('This mobile number already has a password-protected account. Sign in instead.');
      } else if (st.status === 'guest_unclaimed') {
        setView('claim');
        setInfoNote('Earlier bookings/bonuses found for this number! Enter your name and set a password to keep everything protected.');
      } else {
        setInfoNote(null);
      }
    } catch {
      // Ignore passive status check errors
    }
  };

  const handleForgotLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (phone.length !== 10) {
      setError('Please enter your registered 10-digit mobile number.');
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      const res = await api.customerGetSecurityQuestion(phone);
      if (res.status === 'ready' && res.securityQuestion) {
        setFetchedQuestion(res.securityQuestion);
        setForgotStep('question');
      } else if (res.status === 'unclaimed') {
        switchView(
          'claim',
          'This number does not have a password yet! Claim your account below to set your first password and keep all bookings and bonuses.'
        );
      } else if (res.status === 'no_security_question') {
        setDeskHelpReason('No personal security question was configured on this account.');
        setForgotStep('desk_help');
      } else {
        setError('No account found for this mobile number. You can create a new account instead.');
      }
    } catch (err: any) {
      setError(err.message || 'Unable to verify mobile number.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!securityAnswer.trim()) {
      setError('Please answer your security question.');
      return;
    }
    if (password.length < 6) {
      setError('New password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      const result = await api.customerResetPasswordWithSecurityAnswer(
        phone,
        securityAnswer.trim(),
        password
      );
      onAuthSuccess(result);
    } catch (err: any) {
      setError(err.message || 'Security answer did not match.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingCode.trim()) {
      setError('Please enter your Booking ID (e.g. NS-20261004-0001).');
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      await onLookupBookingCode(bookingCode.trim());
    } catch (err: any) {
      setError(err.message || 'Booking not found.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const storePhoneDigits = (settings?.phone || '7406704000').replace(/\D/g, '').slice(-10);

  return (
    <div className="max-w-sm mx-auto py-3 sm:py-5 space-y-5">
      {/* Minimal Header */}
      <div className="text-center space-y-1">
        <h3 className="text-lg font-semibold tracking-tight text-[var(--color-ink)]">
          {view === 'signin' && 'Sign in'}
          {view === 'signup' && 'Create account'}
          {view === 'claim' && 'Claim your account'}
          {view === 'forgot' && 'Reset password'}
          {view === 'code' && 'Track a booking'}
        </h3>
        <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
          {view === 'signin' && 'Use your mobile number and password.'}
          {view === 'signup' && 'Set a password and recovery question.'}
          {view === 'claim' && 'Protect your past bookings and credits with a password.'}
          {view === 'forgot' && 'Answer your recovery question or ask at the desk.'}
          {view === 'code' && 'Check a booking receipt with its ID.'}
        </p>
      </div>

      {/* Quiet Mode Switcher */}
      {view !== 'forgot' && (
        <div className="grid grid-cols-3 p-1 rounded-xl bg-[var(--color-paper-2)] border border-white/[0.08] text-xs font-medium gap-1">
          <button
            type="button"
            onClick={() => switchView('signin')}
            className={`min-h-[38px] px-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              view === 'signin'
                ? 'bg-[var(--color-accent)] text-[var(--color-accent-ink)] font-semibold'
                : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => switchView('signup')}
            className={`min-h-[38px] px-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              view === 'signup' || view === 'claim'
                ? 'bg-[var(--color-accent)] text-[var(--color-accent-ink)] font-semibold'
                : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
            }`}
          >
            {view === 'claim' ? 'Claim' : 'Register'}
          </button>
          <button
            type="button"
            onClick={() => switchView('code')}
            className={`min-h-[38px] px-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              view === 'code'
                ? 'bg-[var(--color-accent)] text-[var(--color-accent-ink)] font-semibold'
                : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
            }`}
          >
            Track ID
          </button>
        </div>
      )}

      {/* Contextual Info / Error Banner */}
      {infoNote && (
        <div className="p-3 rounded-xl bg-[var(--color-cyan)]/10 border border-[var(--color-cyan)]/25 flex items-start gap-2.5 text-xs text-[var(--color-ink-2)]">
          <Sparkles className="w-4 h-4 text-[var(--color-cyan)] shrink-0 mt-0.5" aria-hidden="true" />
          <span>{infoNote}</span>
        </div>
      )}

      {error && (
        <div role="alert" className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-start gap-2.5 text-xs text-red-200">
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* VIEW 1: SIGN IN */}
      {view === 'signin' && (
        <form onSubmit={handleSignIn} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[var(--color-ink-2)] mb-1.5">
              Mobile number
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-mono tabular-nums text-[var(--color-muted)]">
                +91
              </span>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={phone}
                onChange={(e) => handlePhoneChange(e.target.value)}
                placeholder="9876543210"
                autoComplete="tel"
                className="w-full min-h-[44px] bg-[var(--color-paper-2)] border border-white/[0.10] rounded-xl pl-12 pr-3.5 py-2.5 text-sm text-[var(--color-ink)] placeholder-[var(--color-muted)]/60 focus:outline-none focus:border-[var(--color-accent)] font-mono tabular-nums transition-colors"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-medium text-[var(--color-ink-2)]">
                Password
              </label>
              <button
                type="button"
                onClick={() => switchView('forgot')}
                className="text-xs font-medium text-[var(--color-accent)] hover:text-[var(--color-accent-bright)] cursor-pointer transition-colors"
              >
                Forgot password?
              </button>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-[var(--color-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError(null);
                }}
                placeholder="Enter password"
                autoComplete="current-password"
                className="w-full min-h-[44px] bg-[var(--color-paper-2)] border border-white/[0.10] rounded-xl pl-10 pr-11 py-2.5 text-sm text-[var(--color-ink)] placeholder-[var(--color-muted)]/60 focus:outline-none focus:border-[var(--color-accent)] transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[var(--color-muted)] hover:text-[var(--color-ink)] cursor-pointer transition-colors"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting || phone.length !== 10 || !password}
            className="w-full min-h-[46px] py-2.5 rounded-xl text-sm font-semibold text-[var(--color-accent-ink)] bg-[var(--color-accent)] hover:bg-[var(--color-accent-bright)] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors"
          >
            {isSubmitting && <RefreshCw className="w-4 h-4 motion-safe:animate-spin" aria-hidden="true" />}
            <span>{isSubmitting ? 'Signing in…' : 'Sign in'}</span>
          </button>

          <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between gap-2 text-xs text-[var(--color-muted)]">
            <span>Booked before without a password?</span>
            <button
              type="button"
              onClick={() =>
                switchView(
                  'claim',
                  'Enter your mobile number, name, and a new password to link your past bookings.'
                )
              }
              className="font-medium text-[var(--color-accent)] hover:text-[var(--color-accent-bright)] cursor-pointer whitespace-nowrap transition-colors"
            >
              Claim account
            </button>
          </div>
        </form>
      )}

      {/* VIEW 2 & 3: SIGN UP OR CLAIM EXISTING ACCOUNT */}
      {(view === 'signup' || view === 'claim') && (
        <form onSubmit={handleRegisterOrClaim} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-[var(--color-ink-2)] mb-1">
              Mobile number
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-mono tabular-nums text-[var(--color-muted)]">
                +91
              </span>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={phone}
                onChange={(e) => handlePhoneChange(e.target.value)}
                onBlur={handleCheckPhoneForSignup}
                placeholder="9876543210"
                className="w-full min-h-[44px] bg-[var(--color-paper-2)] border border-white/[0.10] rounded-xl pl-12 pr-3.5 py-2.5 text-sm text-[var(--color-ink)] placeholder-[var(--color-muted)]/60 focus:outline-none focus:border-[var(--color-accent)] font-mono tabular-nums transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--color-ink-2)] mb-1">
              Full name
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-[var(--color-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError(null);
                }}
                placeholder="Rahul Kumar"
                className="w-full min-h-[44px] bg-[var(--color-paper-2)] border border-white/[0.10] rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-[var(--color-ink)] placeholder-[var(--color-muted)]/60 focus:outline-none focus:border-[var(--color-accent)] transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--color-ink-2)] mb-1">
              Email <span className="text-[var(--color-muted)] font-normal">(optional)</span>
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full min-h-[44px] bg-[var(--color-paper-2)] border border-white/[0.10] rounded-xl px-3.5 py-2.5 text-sm text-[var(--color-ink)] placeholder-[var(--color-muted)]/60 focus:outline-none focus:border-[var(--color-accent)] transition-colors"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--color-ink-2)] mb-1">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError(null);
                  }}
                  placeholder="Min 6 chars"
                  autoComplete="new-password"
                  className="w-full min-h-[44px] bg-[var(--color-paper-2)] border border-white/[0.10] rounded-xl px-3.5 pr-10 py-2.5 text-sm text-[var(--color-ink)] placeholder-[var(--color-muted)]/60 focus:outline-none focus:border-[var(--color-accent)] transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[var(--color-muted)] hover:text-[var(--color-ink)] cursor-pointer transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--color-ink-2)] mb-1">
                Confirm password
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  setError(null);
                }}
                placeholder="Re-enter"
                autoComplete="new-password"
                className="w-full min-h-[44px] bg-[var(--color-paper-2)] border border-white/[0.10] rounded-xl px-3.5 py-2.5 text-sm text-[var(--color-ink)] placeholder-[var(--color-muted)]/60 focus:outline-none focus:border-[var(--color-accent)] transition-colors"
              />
            </div>
          </div>

          {password.length > 0 && (
            <div className="space-y-1">
              <div className="flex gap-1 h-1.5">
                {[1, 2, 3, 4].map((step) => (
                  <div
                    key={step}
                    className={`flex-1 rounded-full transition-colors ${
                      strength.score >= step ? strength.color : 'bg-white/10'
                    }`}
                  />
                ))}
              </div>
              <p className="text-[11px] text-[var(--color-muted)]">
                Strength: <span className="font-medium text-[var(--color-ink)]">{strength.label}</span>
              </p>
            </div>
          )}

          {personalDetailWarning ? (
            <p className="text-[11px] text-amber-300 leading-snug" role="alert">
              {personalDetailWarning}
            </p>
          ) : (
            <p className="text-[11px] text-[var(--color-muted)] leading-snug">
              Avoid using your mobile number or email prefix (your first name is allowed).
            </p>
          )}

          {/* Zero-OTP Recovery Security Question */}
          <div className="pt-3 border-t border-white/[0.08] space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--color-ink-2)]">
              <HelpCircle className="w-3.5 h-3.5 text-[var(--color-accent)] shrink-0" aria-hidden="true" />
              <span>Recovery question</span>
            </div>
            <select
              value={securityQuestion}
              onChange={(e) => setSecurityQuestion(e.target.value)}
              className="w-full min-h-[42px] bg-[var(--color-paper-2)] border border-white/[0.10] rounded-xl px-3 py-2 text-xs text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-accent)] transition-colors"
            >
              {CUSTOMER_SECURITY_QUESTIONS.map((q) => (
                <option key={q} value={q}>
                  {q}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={securityAnswer}
              onChange={(e) => {
                setSecurityAnswer(e.target.value);
                setError(null);
              }}
              placeholder="Your answer"
              className="w-full min-h-[44px] bg-[var(--color-paper-2)] border border-white/[0.10] rounded-xl px-3.5 py-2 text-sm text-[var(--color-ink)] placeholder-[var(--color-muted)]/60 focus:outline-none focus:border-[var(--color-accent)] transition-colors"
            />
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 py-1 text-xs leading-relaxed text-[var(--color-muted)]">
            <input
              type="checkbox"
              checked={ageConsent}
              onChange={(e) => {
                setAgeConsent(e.target.checked);
                setError(null);
              }}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-accent)]"
            />
            <span>
              I am 18 or older, or have parent/guardian consent to create this account.
            </span>
          </label>

          <button
            type="submit"
            disabled={isSubmitting || phone.length !== 10 || !name.trim() || password.length < 6 || !ageConsent}
            className="w-full min-h-[46px] py-2.5 rounded-xl text-sm font-semibold text-[var(--color-accent-ink)] bg-[var(--color-accent)] hover:bg-[var(--color-accent-bright)] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors"
          >
            {isSubmitting ? <RefreshCw className="w-4 h-4 motion-safe:animate-spin" aria-hidden="true" /> : <CheckCircle2 className="w-4 h-4" aria-hidden="true" />}
            <span>{view === 'claim' ? 'Claim account' : 'Create account'}</span>
          </button>
        </form>
      )}

      {/* VIEW 4: FORGOT PASSWORD */}
      {view === 'forgot' && (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => switchView('signin')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-muted)] hover:text-[var(--color-ink)] cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to sign in</span>
          </button>

          {forgotStep === 'phone' && (
            <form onSubmit={handleForgotLookup} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--color-ink-2)] mb-1.5">
                  Registered mobile number
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-mono tabular-nums text-[var(--color-muted)]">
                    +91
                  </span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={phone}
                    onChange={(e) => handlePhoneChange(e.target.value)}
                    placeholder="9876543210"
                    className="w-full min-h-[44px] bg-[var(--color-paper-2)] border border-white/[0.10] rounded-xl pl-12 pr-3.5 py-2.5 text-sm text-[var(--color-ink)] placeholder-[var(--color-muted)]/60 focus:outline-none focus:border-[var(--color-accent)] font-mono tabular-nums transition-colors"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting || phone.length !== 10}
                className="w-full min-h-[46px] py-2.5 rounded-xl text-sm font-semibold text-[var(--color-accent-ink)] bg-[var(--color-accent)] hover:bg-[var(--color-accent-bright)] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors"
              >
                {isSubmitting ? <RefreshCw className="w-4 h-4 motion-safe:animate-spin" aria-hidden="true" /> : <KeyRound className="w-4 h-4" aria-hidden="true" />}
                <span>Continue</span>
              </button>
            </form>
          )}

          {forgotStep === 'question' && (
            <form onSubmit={handleForgotReset} className="space-y-3.5">
              <div className="py-2.5 border-b border-white/[0.08] space-y-1">
                <span className="text-xs text-[var(--color-muted)] block">Recovery question</span>
                <p className="text-sm font-medium text-[var(--color-ink)]">{fetchedQuestion}</p>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--color-ink-2)] mb-1">
                  Your answer
                </label>
                <input
                  type="text"
                  value={securityAnswer}
                  onChange={(e) => {
                    setSecurityAnswer(e.target.value);
                    setError(null);
                  }}
                  placeholder="Enter answer"
                  className="w-full min-h-[44px] bg-[var(--color-paper-2)] border border-white/[0.10] rounded-xl px-3.5 py-2.5 text-sm text-[var(--color-ink)] placeholder-[var(--color-muted)]/60 focus:outline-none focus:border-[var(--color-accent)] transition-colors"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--color-ink-2)] mb-1">
                    New password
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 6 chars"
                    className="w-full min-h-[44px] bg-[var(--color-paper-2)] border border-white/[0.10] rounded-xl px-3.5 py-2.5 text-sm text-[var(--color-ink)] placeholder-[var(--color-muted)]/60 focus:outline-none focus:border-[var(--color-accent)] transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--color-ink-2)] mb-1">
                    Confirm password
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter"
                    className="w-full min-h-[44px] bg-[var(--color-paper-2)] border border-white/[0.10] rounded-xl px-3.5 py-2.5 text-sm text-[var(--color-ink)] placeholder-[var(--color-muted)]/60 focus:outline-none focus:border-[var(--color-accent)] transition-colors"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting || !securityAnswer.trim() || password.length < 6}
                className="w-full min-h-[46px] py-2.5 rounded-xl text-sm font-semibold text-[var(--color-accent-ink)] bg-[var(--color-accent)] hover:bg-[var(--color-accent-bright)] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors"
              >
                {isSubmitting ? <RefreshCw className="w-4 h-4 motion-safe:animate-spin" aria-hidden="true" /> : <CheckCircle2 className="w-4 h-4" aria-hidden="true" />}
                <span>Reset and sign in</span>
              </button>
            </form>
          )}

          {/* Staff Desk Reset option */}
          <div className="pt-3 border-t border-white/[0.08] space-y-2 text-xs text-[var(--color-muted)]">
            <div className="flex items-center gap-1.5 font-medium text-[var(--color-ink-2)]">
              <Phone className="w-3.5 h-3.5 text-[var(--color-accent)]" aria-hidden="true" />
              <span>Need help from the desk?</span>
            </div>
            {deskHelpReason && <p className="text-amber-300">{deskHelpReason}</p>}
            <p className="leading-relaxed">
              Message us on WhatsApp or ask at the counter for a quick temporary password reset.
            </p>
            <a
              href={`https://wa.me/91${storePhoneDigits}?text=${encodeURIComponent(
                `Hi Nitro Station! Please help me reset my customer account password for mobile number ${phone || '[my number]'}.`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-[var(--color-paper-2)] hover:bg-[var(--color-paper-3)] border border-white/[0.08] text-[var(--color-ink)] font-medium transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5 text-[var(--color-accent)]" aria-hidden="true" />
              <span>WhatsApp desk reset</span>
            </a>
          </div>
        </div>
      )}

      {/* VIEW 5: SINGLE TICKET LOOKUP BY BOOKING CODE */}
      {view === 'code' && (
        <form onSubmit={handleCodeSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[var(--color-ink-2)] mb-1.5">
              Booking ID
            </label>
            <input
              type="text"
              value={bookingCode}
              onChange={(e) => {
                setBookingCode(e.target.value);
                setError(null);
              }}
              placeholder="TNS-20261221-0001"
              className="w-full min-h-[44px] bg-[var(--color-paper-2)] border border-white/[0.10] rounded-xl px-3.5 py-2.5 text-sm text-[var(--color-ink)] placeholder-[var(--color-muted)]/60 focus:outline-none focus:border-[var(--color-accent)] font-mono tabular-nums transition-colors"
            />
          </div>
          <button
            type="submit"
            disabled={isSubmitting || !bookingCode.trim()}
            className="w-full min-h-[46px] py-2.5 rounded-xl text-sm font-semibold text-[var(--color-accent-ink)] bg-[var(--color-accent)] hover:bg-[var(--color-accent-bright)] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors"
          >
            {isSubmitting ? <RefreshCw className="w-4 h-4 motion-safe:animate-spin" aria-hidden="true" /> : <Search className="w-4 h-4" aria-hidden="true" />}
            <span>Look up booking</span>
          </button>
        </form>
      )}
    </div>
  );
};

interface ForcePasswordChangeCardProps {
  customer: Customer;
  onUpdated: (result: CustomerAuthResult) => void;
  onSignOut: () => void;
}

export const ForcePasswordChangeCard: React.FC<ForcePasswordChangeCardProps> = ({
  customer,
  onUpdated,
  onSignOut
}) => {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [securityQuestion, setSecurityQuestion] = useState<string>(
    customer.securityQuestion || CUSTOMER_SECURITY_QUESTIONS[0]
  );
  const [securityAnswer, setSecurityAnswer] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      const res = await api.customerChangePassword({
        newPassword,
        securityQuestion: securityAnswer.trim().length >= 2 ? securityQuestion : undefined,
        securityAnswer: securityAnswer.trim().length >= 2 ? securityAnswer.trim() : undefined
      });
      onUpdated(res);
    } catch (err: any) {
      setError(err.message || 'Could not update password.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-sm mx-auto py-4 space-y-5">
      <div className="text-center space-y-1">
        <h3 className="text-lg font-semibold tracking-tight text-[var(--color-ink)]">Set a new password</h3>
        <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
          Hi {customer.name}, replace your temporary password to continue.
        </p>
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-start gap-2 text-xs text-red-200">
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="block text-xs font-medium text-[var(--color-ink-2)] mb-1">
            New password
          </label>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="w-full min-h-[44px] bg-[var(--color-paper-2)] border border-white/[0.10] rounded-xl px-3.5 pr-11 py-2.5 text-sm text-[var(--color-ink)] placeholder-[var(--color-muted)]/60 focus:outline-none focus:border-[var(--color-accent)] transition-colors"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[var(--color-muted)] hover:text-[var(--color-ink)] cursor-pointer transition-colors"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[var(--color-ink-2)] mb-1">
            Confirm password
          </label>
          <input
            type={showPassword ? 'text' : 'password'}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter password"
            className="w-full min-h-[44px] bg-[var(--color-paper-2)] border border-white/[0.10] rounded-xl px-3.5 py-2.5 text-sm text-[var(--color-ink)] placeholder-[var(--color-muted)]/60 focus:outline-none focus:border-[var(--color-accent)] transition-colors"
          />
        </div>

        <div className="pt-3 border-t border-white/[0.08] space-y-2">
          <label className="block text-xs font-medium text-[var(--color-ink-2)]">
            Recovery question <span className="text-[var(--color-muted)] font-normal">(optional)</span>
          </label>
          <select
            value={securityQuestion}
            onChange={(e) => setSecurityQuestion(e.target.value)}
            className="w-full min-h-[42px] bg-[var(--color-paper-2)] border border-white/[0.10] rounded-xl px-3 py-2 text-xs text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-accent)] transition-colors"
          >
            {CUSTOMER_SECURITY_QUESTIONS.map((q) => (
              <option key={q} value={q}>
                {q}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={securityAnswer}
            onChange={(e) => setSecurityAnswer(e.target.value)}
            placeholder="Leave blank to keep existing"
            className="w-full min-h-[44px] bg-[var(--color-paper-2)] border border-white/[0.10] rounded-xl px-3.5 py-2 text-sm text-[var(--color-ink)] placeholder-[var(--color-muted)]/60 focus:outline-none focus:border-[var(--color-accent)] transition-colors"
          />
        </div>

        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            onClick={onSignOut}
            className="min-h-[46px] px-4 py-2.5 rounded-xl text-xs font-medium text-[var(--color-ink-2)] bg-[var(--color-paper-2)] hover:bg-[var(--color-paper-3)] border border-white/[0.08] cursor-pointer transition-colors"
          >
            Sign out
          </button>
          <button
            type="submit"
            disabled={isSubmitting || newPassword.length < 6}
            className="flex-1 min-h-[46px] py-2.5 rounded-xl text-sm font-semibold text-[var(--color-accent-ink)] bg-[var(--color-accent)] hover:bg-[var(--color-accent-bright)] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors"
          >
            {isSubmitting ? <RefreshCw className="w-4 h-4 motion-safe:animate-spin" aria-hidden="true" /> : <ShieldCheck className="w-4 h-4" aria-hidden="true" />}
            <span>Save and continue</span>
          </button>
        </div>
      </form>
    </div>
  );
};
