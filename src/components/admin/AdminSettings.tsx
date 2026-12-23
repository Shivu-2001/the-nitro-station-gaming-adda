import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, Link2, Save, X } from 'lucide-react';
import { BusinessSettings } from '../../../shared/types';
import { adminApi } from '../../services/api';
import { AdminStoreStatusCard } from './AdminStoreStatusCard';

interface AdminSettingsProps {
  settings: BusinessSettings | null;
  onRefresh: () => void;
  canManageStore?: boolean;
  onNavigateBookings?: () => void;
}

export const AdminSettings: React.FC<AdminSettingsProps> = ({
  settings,
  onRefresh,
  canManageStore = true,
  onNavigateBookings,
}) => {
  const [businessName, setBusinessName] = useState(
    settings?.businessName || 'The Nitro Station – Gaming Adda'
  );
  const [tagline, setTagline] = useState(
    settings?.tagline || 'ENTER THE GAME. OWN THE VICTORY.'
  );
  const [phone, setPhone] = useState(settings?.phone || '8088147099');
  const [instagram, setInstagram] = useState(settings?.instagram || '@the_nitro_station');
  const [instagramUrl, setInstagramUrl] = useState(
    settings?.instagramUrl || 'https://instagram.com/the_nitro_station'
  );
  const [address, setAddress] = useState(
    settings?.address?.fullFormatted ||
      'Shop No. 6, Channamma Arcade, Prashant Layout, Vidyanagar, Hubli – 580031, Karnataka, India'
  );
  const [googleMapsUrl, setGoogleMapsUrl] = useState(
    settings?.googleMapsUrl ||
      settings?.address?.googleMapsUrl ||
      'https://maps.app.goo.gl/oNoAPxpcmVDkoER57'
  );
  const [openingTime, setOpeningTime] = useState(settings?.openingTime || '10:00');
  const [closingTime, setClosingTime] = useState(settings?.closingTime || '23:00');
  const [openDays, setOpenDays] = useState(
    settings?.openDays || 'Open Daily (Mon – Sun)'
  );
  const [slotHoldMinutes, setSlotHoldMinutes] = useState(
    settings?.slotHoldDurationMinutes || 5
  );
  const [minAdvanceHours, setMinAdvanceHours] = useState(
    settings?.bookingRules?.minAdvanceHours ?? 1
  );
  const [maxAdvanceDays, setMaxAdvanceDays] = useState(
    settings?.bookingRules?.maxAdvanceDays ?? 7
  );
  const [allowInstantHold, setAllowInstantHold] = useState(
    settings?.bookingRules?.allowInstantHold ?? true
  );
  const [websiteTitle, setWebsiteTitle] = useState(
    settings?.websiteTitle || 'The Nitro Station – Gaming Adda | Hubballi'
  );
  const [metaDescription, setMetaDescription] = useState(
    settings?.metaDescription ||
      'PS5 lounges, direct-drive racing simulator, and room-scale VR arena at Channamma Arcade, Vidya Nagar, Hubballi. Sessions from ₹120 an hour. Open daily from 11:00 AM.'
  );
  const [ogImageUrl, setOgImageUrl] = useState(settings?.ogImageUrl || '/og-preview.jpg');
  const [previewImgError, setPreviewImgError] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!settings) return;
    setBusinessName(settings.businessName || 'The Nitro Station – Gaming Adda');
    setTagline(settings.tagline || 'ENTER THE GAME. OWN THE VICTORY.');
    setPhone(settings.phone || '8088147099');
    setInstagram(settings.instagram || '@the_nitro_station');
    setInstagramUrl(settings.instagramUrl || 'https://instagram.com/the_nitro_station');
    setAddress(
      settings.address?.fullFormatted ||
        'Shop No. 6, Channamma Arcade, Prashant Layout, Vidyanagar, Hubli – 580031, Karnataka, India'
    );
    setGoogleMapsUrl(
      settings.googleMapsUrl ||
        settings.address?.googleMapsUrl ||
        'https://maps.app.goo.gl/oNoAPxpcmVDkoER57'
    );
    setOpeningTime(settings.openingTime || '10:00');
    setClosingTime(settings.closingTime || '23:00');
    setOpenDays(settings.openDays || 'Open Daily (Mon – Sun)');
    setSlotHoldMinutes(settings.slotHoldDurationMinutes || 5);
    setMinAdvanceHours(settings.bookingRules?.minAdvanceHours ?? 1);
    setMaxAdvanceDays(settings.bookingRules?.maxAdvanceDays ?? 7);
    setAllowInstantHold(settings.bookingRules?.allowInstantHold ?? true);
    setWebsiteTitle(settings.websiteTitle || 'The Nitro Station – Gaming Adda | Hubballi');
    setMetaDescription(
      settings.metaDescription ||
        'PS5 lounges, direct-drive racing simulator, and room-scale VR arena at Channamma Arcade, Vidya Nagar, Hubballi. Sessions from ₹120 an hour. Open daily from 11:00 AM.'
    );
    setOgImageUrl(settings.ogImageUrl || '/og-preview.jpg');
    setPreviewImgError(false);
  }, [settings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsLoading(true);
      setFeedback(null);

      const cleanOgUrl = ogImageUrl.trim() || '/og-preview.jpg';
      const isValidOgUrl =
        (cleanOgUrl.startsWith('/') && !cleanOgUrl.startsWith('//')) ||
        /^https?:\/\//i.test(cleanOgUrl);
      if (!isValidOgUrl) {
        setFeedback({
          type: 'error',
          text: 'Preview image URL must start with https://, http://, or /.',
        });
        setIsLoading(false);
        return;
      }

      const payload = {
        businessName,
        tagline,
        phone,
        instagram,
        instagramUrl,
        googleMapsUrl,
        openingTime,
        closingTime,
        openDays,
        websiteTitle: websiteTitle.trim(),
        metaDescription: metaDescription.trim(),
        ogImageUrl: cleanOgUrl,
        slotHoldDurationMinutes: Number(slotHoldMinutes),
        address: {
          ...settings?.address,
          fullFormatted: address,
          googleMapsUrl,
        },
        bookingRules: {
          ...settings?.bookingRules,
          minAdvanceHours: Number(minAdvanceHours),
          maxAdvanceDays: Number(maxAdvanceDays),
          allowInstantHold: Boolean(allowInstantHold),
        },
      };

      await adminApi.updateSettings(payload);
      setFeedback({
        type: 'success',
        text: 'Store settings and link preview tags saved and synced live.',
      });
      onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to update settings' });
    } finally {
      setIsLoading(false);
    }
  };

  const inputClass =
    'h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#0F172A] placeholder:text-slate-400 transition-colors duration-150 focus:border-[#EAB308] focus:ring-2 focus:ring-[#FACC15]/25 focus:outline-none';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-[28px] font-bold leading-[1.15] tracking-tight text-[#0F172A]">
          Store settings
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Business identity, operating hours, Vidya Nagar location links, and slot reservation rules — synced live to the public website
        </p>
      </div>

      {feedback && (
        <div
          className={`flex max-w-3xl items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" strokeWidth={1.75} />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" strokeWidth={1.75} />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss message"
            className="text-current opacity-60 hover:opacity-100 cursor-pointer"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>
      )}

      <div className="max-w-3xl">
        <AdminStoreStatusCard
          canManageStore={canManageStore}
          onNavigateBookings={onNavigateBookings}
          onRefreshData={onRefresh}
        />
      </div>

      <form onSubmit={handleSubmit} className="max-w-3xl space-y-6">
        {/* Section 1: Store Identity */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5 shadow-xs">
          <div className="border-b border-slate-200 pb-3">
            <h2 className="font-display text-base font-bold text-[#0F172A]">
              Store identity &amp; contact
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="settings-name"
                className="block text-[13px] font-medium text-slate-700"
              >
                Business name
              </label>
              <input
                id="settings-name"
                type="text"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className={inputClass}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="settings-phone"
                className="block text-[13px] font-medium text-slate-700"
              >
                Official mobile / WhatsApp
              </label>
              <input
                id="settings-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="settings-tagline"
              className="block text-[13px] font-medium text-slate-700"
            >
              Tagline
            </label>
            <input
              id="settings-tagline"
              type="text"
              required
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="settings-ig"
                className="block text-[13px] font-medium text-slate-700"
              >
                Instagram handle
              </label>
              <input
                id="settings-ig"
                type="text"
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
                className={inputClass}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="settings-ig-url"
                className="block text-[13px] font-medium text-slate-700"
              >
                Instagram URL
              </label>
              <input
                id="settings-ig-url"
                type="url"
                value={instagramUrl}
                onChange={(e) => setInstagramUrl(e.target.value)}
                className={`${inputClass} font-mono text-[13px]`}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="settings-address"
              className="block text-[13px] font-medium text-slate-700"
            >
              Full store address
            </label>
            <textarea
              id="settings-address"
              rows={2}
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm leading-relaxed text-[#0F172A] transition-colors duration-150 focus:border-[#EAB308] focus:ring-2 focus:ring-[#FACC15]/25 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="settings-maps"
              className="block text-[13px] font-medium text-slate-700"
            >
              Google Maps URL
            </label>
            <input
              id="settings-maps"
              type="url"
              value={googleMapsUrl}
              onChange={(e) => setGoogleMapsUrl(e.target.value)}
              className={`${inputClass} font-mono text-[13px]`}
            />
          </div>
        </section>

        {/* Section 2: Store Operating Hours */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5 shadow-xs">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
            <Clock className="h-4 w-4 text-amber-600" strokeWidth={1.75} />
            <h2 className="font-display text-base font-bold text-[#0F172A]">
              Operating hours &amp; schedule
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label
                htmlFor="settings-open-time"
                className="block text-[13px] font-medium text-slate-700"
              >
                Opening time
              </label>
              <input
                id="settings-open-time"
                type="time"
                required
                value={openingTime}
                onChange={(e) => setOpeningTime(e.target.value)}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="settings-close-time"
                className="block text-[13px] font-medium text-slate-700"
              >
                Closing time
              </label>
              <input
                id="settings-close-time"
                type="time"
                required
                value={closingTime}
                onChange={(e) => setClosingTime(e.target.value)}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="settings-open-days"
                className="block text-[13px] font-medium text-slate-700"
              >
                Open days label
              </label>
              <input
                id="settings-open-days"
                type="text"
                required
                value={openDays}
                onChange={(e) => setOpenDays(e.target.value)}
                placeholder="Open Daily (Mon – Sun)"
                className={inputClass}
              />
            </div>
          </div>
        </section>

        {/* Section 3: Booking & Hold Rules */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5 shadow-xs">
          <div className="border-b border-slate-200 pb-3">
            <h2 className="font-display text-base font-bold text-[#0F172A]">
              Booking rules &amp; slot holds
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label
                htmlFor="settings-hold"
                className="block text-[13px] font-medium text-slate-700"
              >
                Hold duration (minutes)
              </label>
              <input
                id="settings-hold"
                type="number"
                min="2"
                max="15"
                required
                value={slotHoldMinutes}
                onChange={(e) => setSlotHoldMinutes(Number(e.target.value))}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="settings-advance-min"
                className="block text-[13px] font-medium text-slate-700"
              >
                Minimum notice (hours)
              </label>
              <input
                id="settings-advance-min"
                type="number"
                min="0"
                max="24"
                required
                value={minAdvanceHours}
                onChange={(e) => setMinAdvanceHours(Number(e.target.value))}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="settings-advance-max"
                className="block text-[13px] font-medium text-slate-700"
              >
                Max booking window (days)
              </label>
              <input
                id="settings-advance-max"
                type="number"
                min="1"
                max="30"
                required
                value={maxAdvanceDays}
                onChange={(e) => setMaxAdvanceDays(Number(e.target.value))}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
          </div>

          <div className="pt-1">
            <label
              htmlFor="instantHold"
              className="inline-flex items-start gap-2.5 text-sm text-slate-600 cursor-pointer"
            >
              <input
                type="checkbox"
                id="instantHold"
                checked={allowInstantHold}
                onChange={(e) => setAllowInstantHold(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-[#EAB308]"
              />
              <span>
                Lock selected slots immediately while customers complete their booking details
              </span>
            </label>
          </div>
        </section>

        {/* Section 4: Link Preview & Social Share Card */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5 shadow-xs">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
            <Link2 className="h-4 w-4 text-amber-600" strokeWidth={1.75} />
            <h2 className="font-display text-base font-bold text-[#0F172A]">
              Link preview &amp; social share card
            </h2>
          </div>

          <p className="text-xs leading-relaxed text-slate-500">
            Controls the image, title, and description shown when someone shares your website link on WhatsApp, Instagram, Facebook, LinkedIn, or X/Twitter, as well as Google search snippets.
          </p>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="settings-og-title"
                className="block text-[13px] font-medium text-slate-700"
              >
                Preview title
              </label>
              <span className="font-mono text-[11px] tabular-nums text-slate-400">
                {websiteTitle.length}/60 recommended
              </span>
            </div>
            <input
              id="settings-og-title"
              type="text"
              maxLength={120}
              required
              value={websiteTitle}
              onChange={(e) => setWebsiteTitle(e.target.value)}
              placeholder="The Nitro Station – Gaming Adda | Hubballi"
              className={inputClass}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="settings-og-desc"
                className="block text-[13px] font-medium text-slate-700"
              >
                Preview description
              </label>
              <span className="font-mono text-[11px] tabular-nums text-slate-400">
                {metaDescription.length}/160 recommended
              </span>
            </div>
            <textarea
              id="settings-og-desc"
              rows={3}
              maxLength={320}
              required
              value={metaDescription}
              onChange={(e) => setMetaDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm leading-relaxed text-[#0F172A] transition-colors duration-150 focus:border-[#EAB308] focus:ring-2 focus:ring-[#FACC15]/25 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="settings-og-image"
              className="block text-[13px] font-medium text-slate-700"
            >
              Preview image URL (1200 × 630 recommended)
            </label>
            <input
              id="settings-og-image"
              type="text"
              value={ogImageUrl}
              onChange={(e) => {
                setOgImageUrl(e.target.value);
                setPreviewImgError(false);
              }}
              placeholder="/og-preview.jpg"
              className={`${inputClass} font-mono text-[13px]`}
            />
            <p className="text-[11px] text-slate-400">
              Use <span className="font-mono">/og-preview.jpg</span> for your built-in 1200 × 630 banner, or paste a full https:// image link.
            </p>
          </div>

          {/* Live Link Preview Card */}
          <div className="pt-1 space-y-2">
            <p className="text-xs font-medium text-slate-500">Live shared link preview</p>
            <div className="max-w-md overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
              <div className="relative aspect-[1200/630] w-full bg-[#050811]">
                {!previewImgError ? (
                  <img
                    src={ogImageUrl.trim() || '/og-preview.jpg'}
                    alt="Social link preview banner"
                    referrerPolicy="no-referrer"
                    onError={() => setPreviewImgError(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center px-4 text-center text-xs text-slate-400">
                    Preview image could not be loaded — check the URL above
                  </div>
                )}
              </div>
              <div className="space-y-1 border-t border-slate-200 bg-white px-3.5 py-3">
                <p className="truncate font-mono text-[11px] text-slate-400">
                  {typeof window !== 'undefined' ? window.location.host : 'nitrostation.in'}
                </p>
                <p className="truncate text-sm font-semibold text-[#0F172A]">
                  {websiteTitle || 'The Nitro Station – Gaming Adda | Hubballi'}
                </p>
                <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">
                  {metaDescription ||
                    'PS5 lounges, direct-drive racing simulator, and room-scale VR arena at Channamma Arcade, Vidya Nagar, Hubballi.'}
                </p>
              </div>
            </div>
          </div>
        </section>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isLoading}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#FACC15] px-5 text-sm font-semibold text-[#0F172A] shadow-xs transition-[background-color,transform] duration-150 hover:bg-[#EAB308] active:scale-[0.98] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Save className="h-4 w-4" strokeWidth={2} />
            <span>{isLoading ? 'Saving...' : 'Save settings'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
