import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  Cookie,
  FileText,
  MapPin,
  Phone,
  RotateCcw,
  ShieldCheck,
  Trash2,
  X,
  AlertCircle,
} from 'lucide-react';
import { BusinessSettings } from '../../shared/types';
import { STORE_INFO } from '../gaming/catalog';
import { HoldToConfirmButton } from './ui/hold-to-confirm-button';

export type InfoPageId =
  | 'about'
  | 'contact'
  | 'privacy'
  | 'terms'
  | 'refund'
  | 'cookies'
  | 'data-deletion';

interface InfoPagesModalProps {
  activePage: InfoPageId | null;
  settings: BusinessSettings | null;
  onSelectPage: (page: InfoPageId) => void;
  onClose: () => void;
  onOpenCookiePreferences: () => void;
}

const PAGE_TABS: Array<{ id: InfoPageId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'about', label: 'About us', icon: Building2 },
  { id: 'contact', label: 'Contact', icon: Phone },
  { id: 'privacy', label: 'Privacy policy', icon: ShieldCheck },
  { id: 'terms', label: 'Terms & conditions', icon: FileText },
  { id: 'refund', label: 'Refund policy', icon: RotateCcw },
  { id: 'cookies', label: 'Cookie policy', icon: Cookie },
  { id: 'data-deletion', label: 'Data deletion', icon: Trash2 },
];

const POLICY_UPDATED_DATE = '20 December 2026';

export const InfoPagesModal: React.FC<InfoPagesModalProps> = ({
  activePage,
  settings,
  onSelectPage,
  onClose,
  onOpenCookiePreferences,
}) => {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  // Contact form state (minimal fields only)
  const [contactName, setContactName] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactAgeConsent, setContactAgeConsent] = useState(false);
  const [contactBusy, setContactBusy] = useState(false);
  const [contactResult, setContactResult] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Data deletion request state
  const [delName, setDelName] = useState('');
  const [delContact, setDelContact] = useState('');
  const [delReason, setDelReason] = useState('');
  const [delConfirm, setDelConfirm] = useState(false);
  const [delBusy, setDelBusy] = useState(false);
  const [delResult, setDelResult] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!activePage) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const previousFocus = document.activeElement as HTMLElement | null;
    closeButtonRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      previousFocus?.focus?.();
    };
  }, [activePage, onClose]);

  useEffect(() => {
    if (activePage) {
      contentRef.current?.scrollTo({ top: 0, behavior: 'auto' });
      setContactResult(null);
      setDelResult(null);
    }
  }, [activePage]);

  if (!activePage) return null;

  const brandName = settings?.businessName?.trim() || STORE_INFO.brandName;
  const fullAddress = settings?.address?.fullFormatted || STORE_INFO.fullAddress;
  const phoneDigits = (settings?.phone || STORE_INFO.defaultPhone).replace(/\D/g, '').slice(-10);
  const openingHours = settings?.openingTimeFormatted || STORE_INFO.openingHours;
  const instagramHandle = settings?.instagram || STORE_INFO.instagramHandle;
  const instagramUrl = settings?.instagramUrl || STORE_INFO.instagramUrl;
  const mapsUrl = settings?.googleMapsUrl || settings?.address?.googleMapsUrl || STORE_INFO.googleMapsUrl;

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactResult(null);
    if (!contactAgeConsent) {
      setContactResult({
        type: 'err',
        text: 'Please confirm you are 18 years or older, or have parent/guardian consent.',
      });
      return;
    }
    setContactBusy(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: contactName.trim(),
          contact: contactInfo.trim(),
          message: contactMessage.trim(),
          ageConsentConfirmed: contactAgeConsent,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Unable to send your message.');
      }
      setContactResult({ type: 'ok', text: json.message || 'Message sent successfully.' });
      setContactName('');
      setContactInfo('');
      setContactMessage('');
      setContactAgeConsent(false);
    } catch (err: any) {
      setContactResult({ type: 'err', text: err?.message || 'Unable to send your message.' });
    } finally {
      setContactBusy(false);
    }
  };

  const submitDeletionRequest = async () => {
    setDelResult(null);
    if (delName.trim().length < 2) {
      setDelResult({ type: 'err', text: 'Please enter your full name.' });
      return;
    }
    if (delContact.trim().length < 5) {
      setDelResult({
        type: 'err',
        text: 'Please enter the phone number or email associated with your data.',
      });
      return;
    }
    if (!delConfirm) {
      setDelResult({
        type: 'err',
        text: 'Please tick the confirmation box to submit a data deletion request.',
      });
      return;
    }
    setDelBusy(true);
    try {
      const res = await fetch('/api/privacy/data-deletion-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: delName.trim(),
          contact: delContact.trim(),
          reason: delReason.trim(),
          confirmErase: delConfirm,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Unable to submit request.');
      }
      setDelResult({ type: 'ok', text: json.message || 'Deletion request submitted.' });
      setDelName('');
      setDelContact('');
      setDelReason('');
      setDelConfirm(false);
    } catch (err: any) {
      setDelResult({ type: 'err', text: err?.message || 'Unable to submit request.' });
    } finally {
      setDelBusy(false);
    }
  };

  const handleDeletionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitDeletionRequest();
  };

  const sectionHeading = 'font-syne text-lg font-bold tracking-[-0.015em] text-ink';
  const subHeading = 'font-syne text-sm font-semibold text-ink pt-2';
  const bodyText = 'font-space text-sm leading-relaxed text-ink-2';
  const inputCls =
    'w-full rounded-xl border border-rule-strong bg-paper px-3.5 py-2.5 font-space text-sm text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-cyan';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="nitro-info-page-title"
      className="fixed inset-0 z-[115] flex items-center justify-center bg-paper/88 p-3 backdrop-blur-md sm:p-6"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-rule-strong bg-paper-2 text-ink shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-rule bg-paper-3 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="font-space text-xs font-medium text-accent-bright">
              {brandName}
            </p>
            <h2
              id="nitro-info-page-title"
              className="mt-0.5 font-syne text-xl font-bold tracking-[-0.02em] text-ink"
            >
              {PAGE_TABS.find((t) => t.id === activePage)?.label}
            </h2>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close page"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rule-strong bg-paper text-ink-2 transition-colors hover:border-cyan hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <nav
          aria-label="Information and legal pages"
          className="no-scrollbar flex gap-1.5 overflow-x-auto border-b border-rule bg-paper px-4 py-2.5 sm:px-6"
        >
          {PAGE_TABS.map((tab) => {
            const Icon = tab.icon;
            const selected = activePage === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectPage(tab.id)}
                aria-current={selected ? 'page' : undefined}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 font-space text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan cursor-pointer ${
                  selected
                    ? 'border-accent bg-accent/15 text-accent-bright'
                    : 'border-rule bg-paper-2 text-ink-2 hover:border-rule-strong hover:text-ink'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Scrollable Content */}
        <div
          ref={contentRef}
          data-lenis-prevent
          className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-6 sm:px-7"
        >
          {activePage === 'about' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-6 md:grid-cols-12 md:items-start">
                <div className="space-y-3.5 md:col-span-7">
                  <h3 className={sectionHeading}>About {brandName}</h3>
                  <p className={bodyText}>
                    {brandName} is an independent walk-in and pre-booked gaming lounge located at Channamma Arcade, Vidya Nagar, Hubballi, Karnataka. We run dedicated PlayStation 5 booths, a direct-drive racing simulator cockpit, and a room-scale VR station for solo players and local multiplayer groups.
                  </p>
                  <p className={bodyText}>
                    Every station is maintained by our on-site desk team with updated titles, sanitized controllers and headsets, and clear hourly pricing published before you reserve.
                  </p>
                </div>

                <div className="md:col-span-5">
                  <div className="rounded-xl border border-rule bg-paper p-4 sm:p-5 space-y-3.5">
                    <h4 className="font-syne text-sm font-semibold text-ink">Business details</h4>
                    <dl className="divide-y divide-rule text-sm">
                      <div className="pb-2.5">
                        <dt className="font-space text-xs text-muted">Trade name</dt>
                        <dd className="mt-0.5 font-space font-medium text-ink">{brandName}</dd>
                      </div>
                      <div className="py-2.5">
                        <dt className="font-space text-xs text-muted">Opening hours</dt>
                        <dd className="mt-0.5 font-space font-medium text-ink">{openingHours}</dd>
                      </div>
                      <div className="py-2.5">
                        <dt className="font-space text-xs text-muted">Registered premises</dt>
                        <dd className="mt-0.5 font-space leading-relaxed text-ink-2">{fullAddress}</dd>
                      </div>
                      <div className="py-2.5">
                        <dt className="font-space text-xs text-muted">Desk phone</dt>
                        <dd className="mt-0.5 font-mono-tabular text-ink">
                          <a
                            href={`tel:+91${phoneDigits}`}
                            className="hover:text-cyan underline decoration-rule-strong underline-offset-4"
                          >
                            +91 {phoneDigits}
                          </a>
                        </dd>
                      </div>
                      <div className="pt-2.5">
                        <dt className="font-space text-xs text-muted">Support &amp; privacy requests</dt>
                        <dd className="mt-0.5 font-space text-ink">
                          <button
                            type="button"
                            onClick={() => onSelectPage('contact')}
                            className="text-cyan underline underline-offset-4 hover:text-ink cursor-pointer"
                          >
                            Contact desk form
                          </button>
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-rule bg-paper/70 p-4 sm:p-5 space-y-2.5">
                <h4 className="font-syne text-sm font-semibold text-ink">Font, icon, and media licensing</h4>
                <ul className="list-disc space-y-1.5 pl-5 font-space text-sm leading-relaxed text-ink-2">
                  <li>Typography (Outfit, Plus Jakarta Sans, JetBrains Mono) is served via Google Fonts under the SIL Open Font License 1.1.</li>
                  <li>Interface line icons are provided by lucide-react under the ISC License.</li>
                  <li>Store photographs, social preview banner, and uploaded artwork are owned by or licensed for use by {brandName}. Game titles and cover artwork remain the trademarks of their respective publishers.</li>
                </ul>
              </div>
            </div>
          )}

          {activePage === 'contact' && (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
              <div className="space-y-4 md:col-span-5">
                <h3 className={sectionHeading}>Reach the Hubballi desk</h3>
                <p className={bodyText}>
                  Questions about bookings, group sessions, tournaments, or privacy requests? Call, visit, or send a short message below.
                </p>
                <div className="space-y-3 rounded-xl border border-rule bg-paper p-4 font-space text-sm text-ink-2">
                  <div className="flex items-start gap-2.5">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-ember" aria-hidden="true" />
                    <span>{fullAddress}</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Phone className="h-4 w-4 shrink-0 text-cyan" aria-hidden="true" />
                    <a href={`tel:+91${phoneDigits}`} className="font-mono-tabular text-ink underline decoration-rule-strong underline-offset-4 hover:text-cyan">
                      +91 {phoneDigits}
                    </a>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Clock className="h-4 w-4 shrink-0 text-accent-bright" aria-hidden="true" />
                    <span>{openingHours}</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center rounded-xl border border-rule-strong bg-paper px-3.5 py-2 font-space text-xs font-medium text-ink transition-colors hover:border-cyan hover:text-cyan"
                  >
                    Open in Google Maps
                  </a>
                  <a
                    href={instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center rounded-xl border border-rule-strong bg-paper px-3.5 py-2 font-space text-xs font-medium text-ink transition-colors hover:border-cyan hover:text-cyan"
                  >
                    {instagramHandle}
                  </a>
                </div>
              </div>

              <form onSubmit={handleContactSubmit} className="space-y-3.5 md:col-span-7">
                <h3 className={sectionHeading}>Send a message</h3>
                <p className="font-space text-xs text-muted">
                  We collect only the details needed to reply to your inquiry.
                </p>

                <div>
                  <label htmlFor="contact-name" className="mb-1 block font-space text-xs font-medium text-ink-2">
                    Name
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Your name"
                    className={inputCls}
                  />
                </div>

                <div>
                  <label htmlFor="contact-info" className="mb-1 block font-space text-xs font-medium text-ink-2">
                    Phone number or email
                  </label>
                  <input
                    id="contact-info"
                    type="text"
                    required
                    minLength={5}
                    maxLength={120}
                    value={contactInfo}
                    onChange={(e) => setContactInfo(e.target.value)}
                    placeholder="10-digit mobile or email"
                    className={inputCls}
                  />
                </div>

                <div>
                  <label htmlFor="contact-message" className="mb-1 block font-space text-xs font-medium text-ink-2">
                    Message
                  </label>
                  <textarea
                    id="contact-message"
                    required
                    minLength={5}
                    maxLength={1500}
                    rows={4}
                    value={contactMessage}
                    onChange={(e) => setContactMessage(e.target.value)}
                    placeholder="How can we help?"
                    className={inputCls}
                  />
                </div>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-rule bg-paper p-3 font-space text-xs leading-relaxed text-ink-2">
                  <input
                    type="checkbox"
                    checked={contactAgeConsent}
                    onChange={(e) => setContactAgeConsent(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-cyan"
                  />
                  <span>
                    I confirm I am 18 years or older, or I have my parent or guardian&apos;s consent to submit this inquiry.
                  </span>
                </label>

                {contactResult && (
                  <div
                    role={contactResult.type === 'err' ? 'alert' : 'status'}
                    className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 font-space text-xs ${
                      contactResult.type === 'ok'
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                        : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                    }`}
                  >
                    {contactResult.type === 'ok' ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
                    )}
                    <span>{contactResult.text}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={contactBusy}
                  className="inline-flex h-10 items-center justify-center rounded-xl bg-accent px-5 font-space text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-bright focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan disabled:opacity-50 cursor-pointer"
                >
                  {contactBusy ? 'Sending…' : 'Send message'}
                </button>
              </form>
            </div>
          )}

          {activePage === 'privacy' && (
            <div className="space-y-4">
              <p className="font-space text-xs text-muted">Last updated: {POLICY_UPDATED_DATE}</p>
              <h3 className={sectionHeading}>Privacy policy</h3>
              <p className={bodyText}>
                {brandName} collects only the minimum personal information necessary to reserve gaming stations, manage optional customer loyalty credits, answer inquiries, and keep the service secure. We do not sell personal data.
              </p>

              <h4 className={subHeading}>Data we collect</h4>
              <ul className="list-disc space-y-1.5 pl-5 font-space text-sm text-ink-2">
                <li><strong>Bookings &amp; accounts:</strong> Name, 10-digit mobile number, optional email address, chosen session details, and optional notes. We do not ask for government IDs, date of birth, or home addresses online.</li>
                <li><strong>Security &amp; sessions:</strong> Strictly necessary HttpOnly session cookies, rate-limiting metadata (hashed/IP-scoped), and audit records to prevent unauthorized access.</li>
                <li><strong>Preferences:</strong> Local browser storage for cookie consent choices, motion preference, and sound/haptic settings.</li>
              </ul>

              <h4 className={subHeading}>Third-party services</h4>
              <p className={bodyText}>
                We use Supabase for protected database storage, Google Fonts for typography, and an embedded Google Maps view in the Location section. Google AdSense scripts never load unless approved and explicitly permitted through your cookie preferences. We do not run hidden tracking pixels or session-recording scripts.
              </p>

              <h4 className={subHeading}>Children&apos;s privacy &amp; parental consent</h4>
              <p className={bodyText}>
                Players under 18 must have verifiable consent from a parent or legal guardian before creating an account, booking a slot online, or submitting a contact form.
              </p>

              <h4 className={subHeading}>Your rights, unsubscribe &amp; data deletion</h4>
              <p className={bodyText}>
                Any promotional email we send includes a signed one-click unsubscribe link and RFC 8058 headers. You can request correction or permanent deletion of your personal data anytime through our{' '}
                <button
                  type="button"
                  onClick={() => onSelectPage('data-deletion')}
                  className="text-cyan underline underline-offset-4 hover:text-ink cursor-pointer"
                >
                  Data deletion request form
                </button>{' '}
                or via our{' '}
                <button
                  type="button"
                  onClick={() => onSelectPage('contact')}
                  className="text-cyan underline underline-offset-4 hover:text-ink cursor-pointer"
                >
                  Contact desk form
                </button>.
              </p>

              <h4 className={subHeading}>Grievance officer contact</h4>
              <p className={bodyText}>
                {brandName}, {fullAddress}. Phone: +91 {phoneDigits}. Verified privacy requests are acknowledged promptly and handled within 7 business days.
              </p>
            </div>
          )}

          {activePage === 'terms' && (
            <div className="space-y-4">
              <p className="font-space text-xs text-muted">Last updated: {POLICY_UPDATED_DATE}</p>
              <h3 className={sectionHeading}>Terms &amp; conditions</h3>
              <ul className="list-disc space-y-2.5 pl-5 font-space text-sm leading-relaxed text-ink-2">
                <li><strong>Reservations:</strong> Slot holds expire after 5 minutes if unconfirmed. Confirmed bookings include a QR pass presented at the counter on arrival.</li>
                <li><strong>Transparent pricing:</strong> Rates displayed before confirmation show the full session total with no hidden booking or convenience fees. Any optional snacks or added players are itemized clearly prior to confirmation.</li>
                <li><strong>Equipment care:</strong> Players are expected to treat PS5 consoles, DualSense controllers, racing wheels, monitors, and VR headsets responsibly. Intentional damage may incur repair charges.</li>
                <li><strong>Conduct &amp; age:</strong> Respectful behavior is required inside the lounge. Guests under 18 require parent/guardian consent when submitting booking or account details online.</li>
                <li><strong>Account security:</strong> Keep your password private. Notify our desk if you suspect unauthorized access.</li>
                <li><strong>Governing law:</strong> These terms are governed by the laws of India, with jurisdiction in Hubballi, Karnataka.</li>
              </ul>
            </div>
          )}

          {activePage === 'refund' && (
            <div className="space-y-4">
              <p className="font-space text-xs text-muted">Last updated: {POLICY_UPDATED_DATE}</p>
              <h3 className={sectionHeading}>Refund &amp; cancellation policy</h3>
              <ul className="list-disc space-y-2.5 pl-5 font-space text-sm leading-relaxed text-ink-2">
                <li><strong>Pay-at-counter bookings:</strong> You may cancel or reschedule free of charge before your scheduled session begins via My Bookings or by contacting our desk.</li>
                <li><strong>Prepaid or UPI advances:</strong> Cancellations made at least 60 minutes before the slot start qualify for a full refund or free reschedule. Late cancellations or no-shows are reviewed fairly by our desk team.</li>
                <li><strong>Technical interruptions:</strong> If a hardware or power issue interrupts your paid session, we either move you to an equivalent station, extend your remaining time, or issue a proportional refund.</li>
                <li><strong>Refund timeline:</strong> Approved refunds are returned to the original payment method (or issued as counter credit if you prefer) within 5–7 business days.</li>
                <li><strong>Help with refunds:</strong> Call +91 {phoneDigits} or reach our desk via the Contact page with your Booking ID.</li>
              </ul>
            </div>
          )}

          {activePage === 'cookies' && (
            <div className="space-y-4">
              <p className="font-space text-xs text-muted">Last updated: {POLICY_UPDATED_DATE}</p>
              <h3 className={sectionHeading}>Cookie policy</h3>
              <p className={bodyText}>
                We use a small set of cookies and browser storage entries to keep sign-in sessions secure and remember your choices.
              </p>

              <div className="overflow-x-auto rounded-xl border border-rule">
                <table className="w-full min-w-[460px] text-left font-space text-xs sm:text-sm">
                  <thead className="border-b border-rule bg-paper-3 text-ink">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Category</th>
                      <th className="px-4 py-2.5 font-semibold">Purpose</th>
                      <th className="px-4 py-2.5 font-semibold">Required</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule bg-paper text-ink-2">
                    <tr>
                      <td className="px-4 py-3 font-medium text-ink">Strictly necessary</td>
                      <td className="px-4 py-3">HttpOnly session cookies for customer/staff login, plus saving your cookie consent decision.</td>
                      <td className="px-4 py-3">Always active</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-3 font-medium text-ink">Interface preferences</td>
                      <td className="px-4 py-3">Stores your optional motion, sound, and haptic feedback toggles locally on your device.</td>
                      <td className="px-4 py-3">Local only</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-3 font-medium text-ink">Advertising (optional)</td>
                      <td className="px-4 py-3">Google AdSense cookies load only when approved and explicitly enabled by your choice.</td>
                      <td className="px-4 py-3">Consent required</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <button
                type="button"
                onClick={onOpenCookiePreferences}
                className="inline-flex h-10 items-center rounded-xl border border-rule-strong bg-paper px-4 font-space text-sm font-medium text-ink transition-colors hover:border-cyan hover:text-cyan focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan cursor-pointer"
              >
                Manage cookie preferences
              </button>
            </div>
          )}

          {activePage === 'data-deletion' && (
            <form onSubmit={handleDeletionSubmit} className="max-w-xl space-y-4">
              <h3 className={sectionHeading}>Request personal data deletion</h3>
              <p className={bodyText}>
                You can request permanent removal of your customer account, contact inquiries, and stored personal details. Minimal anonymized accounting entries required by Indian tax law may be retained in ledger form only.
              </p>

              <div>
                <label htmlFor="del-name" className="mb-1 block font-space text-xs font-medium text-ink-2">
                  Full name
                </label>
                <input
                  id="del-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={delName}
                  onChange={(e) => setDelName(e.target.value)}
                  placeholder="Name on your account or booking"
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="del-contact" className="mb-1 block font-space text-xs font-medium text-ink-2">
                  Registered phone number or email
                </label>
                <input
                  id="del-contact"
                  type="text"
                  required
                  minLength={5}
                  maxLength={120}
                  value={delContact}
                  onChange={(e) => setDelContact(e.target.value)}
                  placeholder="10-digit mobile or email to erase"
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="del-reason" className="mb-1 block font-space text-xs font-medium text-ink-2">
                  Details or reason (optional)
                </label>
                <textarea
                  id="del-reason"
                  rows={3}
                  maxLength={1000}
                  value={delReason}
                  onChange={(e) => setDelReason(e.target.value)}
                  placeholder="Optional note for our privacy desk"
                  className={inputCls}
                />
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-rule bg-paper p-3 font-space text-xs leading-relaxed text-ink-2">
                <input
                  type="checkbox"
                  checked={delConfirm}
                  onChange={(e) => setDelConfirm(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-cyan"
                />
                <span>
                  I confirm I want {brandName} to verify and permanently erase my personal data associated with the contact details above.
                </span>
              </label>

              {delResult && (
                <div
                  role={delResult.type === 'err' ? 'alert' : 'status'}
                  className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 font-space text-xs ${
                    delResult.type === 'ok'
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                      : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                  }`}
                >
                  {delResult.type === 'ok' ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
                  )}
                  <span>{delResult.text}</span>
                </div>
              )}

              <HoldToConfirmButton
                disabled={delBusy || !delConfirm || delName.trim().length < 2 || delContact.trim().length < 5}
                isSubmitting={delBusy}
                durationMs={1200}
                variant="danger"
                label="Hold to submit deletion request"
                holdingLabel="Keep holding to erase…"
                earlyReleaseLabel="Hold longer to submit"
                submittingLabel="Submitting…"
                icon={<Trash2 className="h-3 w-3" aria-hidden="true" />}
                onConfirm={submitDeletionRequest}
                className="w-full sm:w-auto px-5 py-2.5"
              />
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
