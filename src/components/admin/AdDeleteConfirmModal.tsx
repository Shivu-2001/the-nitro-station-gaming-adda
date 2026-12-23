import React, { useEffect } from 'react';
import { AlertTriangle, Pause, Trash2, X } from 'lucide-react';
import { AdCampaign } from '../../../shared/types';
import { formatDateIN } from '../../utils/financeExport';
import { HoldToConfirmButton } from '../ui/hold-to-confirm-button';

export type DeleteModalTarget =
  | { mode: 'single'; campaign: AdCampaign }
  | { mode: 'bulk'; campaigns: AdCampaign[] };

interface AdDeleteConfirmModalProps {
  target: DeleteModalTarget | null;
  todayIso: string;
  placementLabels: Record<string, string>;
  busy: boolean;
  onClose: () => void;
  onConfirmDelete: () => void;
  onPauseInstead: (liveCampaigns: AdCampaign[]) => void;
}

function getDaysRemaining(endDate: string, todayIso: string): number {
  const endMs = Date.parse(`${endDate}T00:00:00Z`);
  const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
  if (!Number.isFinite(endMs) || !Number.isFinite(todayMs)) return 0;
  return Math.max(0, Math.round((endMs - todayMs) / 86400000));
}

function isCampaignCurrentlyLive(c: AdCampaign, todayIso: string): boolean {
  return Boolean(c.isActive) && c.startDate <= todayIso && c.endDate >= todayIso;
}

function formatInr(amount: number): string {
  return `₹${Math.round(Number(amount || 0)).toLocaleString('en-IN')}`;
}

export const AdDeleteConfirmModal: React.FC<AdDeleteConfirmModalProps> = ({
  target,
  todayIso,
  placementLabels,
  busy,
  onClose,
  onConfirmDelete,
  onPauseInstead
}) => {
  useEffect(() => {
    if (!target) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [target, busy, onClose]);

  if (!target) return null;

  const campaigns = target.mode === 'single' ? [target.campaign] : target.campaigns;
  const liveOnes = campaigns.filter((c) => isCampaignCurrentlyLive(c, todayIso));
  const totalImpressions = campaigns.reduce((sum, c) => sum + (c.impressions || 0), 0);
  const totalClicks = campaigns.reduce((sum, c) => sum + (c.clicks || 0), 0);
  const totalRevenue = campaigns.reduce((sum, c) => sum + Number(c.revenueAmount || 0), 0);
  const isSingle = target.mode === 'single';
  const single = isSingle ? target.campaign : null;
  const singleLive = single ? isCampaignCurrentlyLive(single, todayIso) : false;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ad-delete-modal-title"
      className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white font-sans text-[#0F172A] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-rose-200 bg-rose-50 px-6 py-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-rose-700">
                {liveOnes.length > 0 ? 'Live Advertisement Removal Warning' : 'Confirm Permanent Deletion'}
              </p>
              <h3 id="ad-delete-modal-title" className="mt-0.5 font-display text-lg font-bold text-[#0F172A]">
                {isSingle
                  ? `Delete "${single?.sponsorName}"?`
                  : `Delete ${campaigns.length} Selected Campaigns?`}
              </h3>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-white text-slate-500 transition-colors hover:border-rose-300 hover:text-slate-900 disabled:opacity-50 cursor-pointer"
            aria-label="Close delete confirmation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 p-6">
          {liveOnes.length > 0 && (
            <div className="rounded-xl border border-rose-200 bg-rose-50/70 px-4 py-3 text-xs leading-relaxed text-rose-900">
              <p className="font-semibold text-rose-800">
                {isSingle
                  ? 'This advertisement is currently live on THE NITRO STATION website.'
                  : `${liveOnes.length} of the ${campaigns.length} selected advertisements are currently live on the website.`}
              </p>
              <p className="mt-1 text-rose-700">
                Deleting permanently removes the ad creative and campaign record. If you want to
                take it offline while keeping impressions, clicks, and billing history intact, pause
                it instead.
              </p>
            </div>
          )}

          {isSingle && single ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                <span className={singleLive ? 'font-bold uppercase text-emerald-700' : 'uppercase text-slate-500'}>
                  {singleLive ? 'Live Now' : single.isActive ? 'Scheduled / Ended' : 'Paused'}
                </span>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span className="font-medium text-amber-700">
                  {placementLabels[single.placement] || single.placement}
                </span>
                {singleLive && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="font-semibold text-amber-700 tabular-nums">
                      {getDaysRemaining(single.endDate, todayIso)}d remaining
                    </span>
                  </>
                )}
              </div>
              <p className="mt-1.5 font-display text-base font-bold text-[#0F172A]">
                {single.sponsorName} — <span className="font-medium text-slate-600">{single.title}</span>
              </p>
              <p className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">
                Schedule: {formatDateIN(single.startDate)} → {formatDateIN(single.endDate)}
              </p>
            </div>
          ) : (
            <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 divide-y divide-slate-200">
              {campaigns.map((c) => {
                const live = isCampaignCurrentlyLive(c, todayIso);
                return (
                  <div key={c.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#0F172A]">
                        {c.sponsorName} — <span className="font-normal text-slate-600">{c.title}</span>
                      </p>
                      <p className="font-mono text-[10px] text-slate-500">
                        {placementLabels[c.placement] || c.placement} · {formatDateIN(c.startDate)} → {formatDateIN(c.endDate)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 font-mono text-[10px] font-bold uppercase ${
                        live ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                    >
                      {live ? 'Live' : c.isActive ? 'Scheduled' : 'Paused'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Impact Metrics */}
          <div className="grid grid-cols-3 gap-3 rounded-xl border border-slate-200 bg-[#F8F9FB] p-3.5 text-center tabular-nums">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-slate-500">
                Impressions
              </p>
              <p className="mt-1 font-mono text-sm font-bold text-[#0F172A]">
                {totalImpressions.toLocaleString('en-IN')}
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-slate-500">
                Clicks
              </p>
              <p className="mt-1 font-mono text-sm font-bold text-[#0F172A]">
                {totalClicks.toLocaleString('en-IN')}
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-slate-500">
                Contracted
              </p>
              <p className="mt-1 font-mono text-sm font-bold text-amber-700">
                {formatInr(totalRevenue)}
              </p>
            </div>
          </div>

          <p className="text-xs text-slate-500">
            This action cannot be undone. Existing entries in the Sponsorship Revenue Ledger are
            preserved for accounting records.
          </p>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 bg-[#F8F9FB] px-6 py-4">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="inline-flex h-9 items-center rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            Cancel
          </button>

          {liveOnes.length > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onPauseInstead(liveOnes)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#FACC15] px-4 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#EAB308] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Pause className="h-3.5 w-3.5" />
              {busy ? 'Working…' : liveOnes.length === 1 ? 'Pause Instead' : `Pause ${liveOnes.length} Live Instead`}
            </button>
          )}

          <HoldToConfirmButton
            size="sm"
            variant="danger"
            durationMs={1150}
            isSubmitting={busy}
            submittingLabel="Deleting…"
            label={isSingle ? 'Hold to delete' : `Hold to delete ${campaigns.length}`}
            holdingLabel="Keep holding…"
            earlyReleaseLabel="Hold longer"
            icon={<Trash2 className="h-3 w-3" aria-hidden="true" />}
            onConfirm={onConfirmDelete}
            className="shrink-0 whitespace-nowrap"
          />
        </div>
      </div>
    </div>
  );
};
