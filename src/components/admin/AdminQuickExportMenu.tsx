import React, { useEffect, useRef, useState } from 'react';
import {
  CalendarRange,
  Check,
  ChevronDown,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  FileType,
  Loader2,
} from 'lucide-react';
import { adminApi } from '../../services/api';
import { getTodayIST } from '../../utils/financeExport';
import {
  downloadFullDataPayload,
  FULL_EXPORT_PRESETS,
  FullExportFormat,
  FullExportPreset,
  resolveFullExportRange,
} from '../../utils/fullDataExport';

interface AdminQuickExportMenuProps {
  currentUserName?: string;
  variant?: 'header' | 'banner';
}

export const AdminQuickExportMenu: React.FC<AdminQuickExportMenuProps> = ({
  currentUserName,
  variant = 'header',
}) => {
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<FullExportFormat>('excel');
  const [busyPreset, setBusyPreset] = useState<FullExportPreset | null>(null);
  const [showCustom, setShowCustom] = useState(false);
  const [customStart, setCustomStart] = useState(() => getTodayIST());
  const [customEnd, setCustomEnd] = useState(() => getTodayIST());
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const handleDownload = async (preset: FullExportPreset) => {
    setFeedback(null);
    setBusyPreset(preset);
    try {
      const range = resolveFullExportRange(preset, customStart, customEnd);
      const payload = await adminApi.exportAllData(range.startDate, range.endDate, range.label);
      downloadFullDataPayload(
        payload,
        format,
        range.slug,
        range.startDate,
        range.endDate,
        range.label,
        currentUserName || 'Administrator'
      );
      const formatName = format === 'excel' ? 'Excel' : format.toUpperCase();
      setFeedback({ type: 'ok', text: `Downloaded ${range.label} (${formatName})` });
      setTimeout(() => setFeedback(null), 4000);
    } catch (err: any) {
      setFeedback({
        type: 'err',
        text: err?.message || 'Failed to download data. Please try again.',
      });
    } finally {
      setBusyPreset(null);
    }
  };

  const buttonClasses =
    variant === 'banner'
      ? 'inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 text-xs font-bold text-white transition-colors duration-150 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F172A]'
      : `inline-flex h-9 w-9 md:w-auto md:px-3 items-center justify-center gap-1.5 rounded-lg border text-[13px] font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F172A] ${
          open
            ? 'border-[#EAB308] bg-[#FEF9C3] text-[#0F172A] font-semibold'
            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 hover:text-[#0F172A]'
        }`;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        title="Download all business data"
        aria-label="Download all business data"
        aria-expanded={open}
        aria-haspopup="menu"
        className={buttonClasses}
      >
        {busyPreset ? (
          <Loader2
            className={`h-4 w-4 animate-spin shrink-0 ${variant === 'banner' ? 'text-[#FACC15]' : 'text-[#b45309]'}`}
            aria-hidden="true"
          />
        ) : (
          <Download
            className={`h-4 w-4 shrink-0 ${variant === 'banner' ? 'text-[#FACC15]' : ''}`}
            strokeWidth={1.75}
            aria-hidden="true"
          />
        )}
        <span className={variant === 'banner' ? 'inline' : 'hidden md:inline'}>Download all</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
            variant === 'banner' ? 'inline text-slate-300' : 'hidden md:inline text-slate-400'
          } ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="menu"
          data-admin-ignore-lock="true"
          className="fixed left-3 right-3 top-16 sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 z-50 sm:w-[368px] rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-slate-100 bg-[#F8F9FB]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold text-[#0F172A]">One-click all data export</span>
              <span className="text-[11px] font-mono text-slate-500">IST</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
              Bookings, payments, offline sales, expenses, customers, closings, inventory, waitlist, referrals, maintenance &amp; audit logs.
            </p>
          </div>

          {/* Format Toggle */}
          <div className="px-3 pt-3 pb-2 grid grid-cols-4 gap-1.5">
            {(
              [
                { id: 'excel', label: 'Excel', icon: FileSpreadsheet },
                { id: 'pdf', label: 'PDF', icon: FileType },
                { id: 'csv', label: 'CSV', icon: FileText },
                { id: 'json', label: 'JSON', icon: FileJson },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = format === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFormat(id)}
                  className={`inline-flex items-center justify-center gap-1 h-8 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'border-[#0F172A] bg-[#0F172A] text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-[#0F172A]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* One-Click Period Grid */}
          <div className="px-3 py-2 grid grid-cols-2 gap-1.5 max-h-[300px] overflow-y-auto">
            {FULL_EXPORT_PRESETS.map((preset) => {
              const isBusy = busyPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  role="menuitem"
                  disabled={busyPreset !== null}
                  onClick={() => handleDownload(preset.id)}
                  className="flex flex-col items-start rounded-lg border border-slate-200 bg-white px-3 py-2 text-left transition-colors hover:border-[#EAB308] hover:bg-[#FEFCE8] disabled:opacity-60 cursor-pointer"
                >
                  <span className="flex w-full items-center justify-between gap-1 text-xs font-semibold text-[#0F172A]">
                    <span>{preset.label}</span>
                    {isBusy ? (
                      <Loader2 className="h-3 w-3 animate-spin text-[#b45309] shrink-0" />
                    ) : (
                      <Download className="h-3 w-3 text-slate-400 shrink-0" strokeWidth={1.75} />
                    )}
                  </span>
                  <span className="text-[11px] text-slate-500 mt-0.5">{preset.hint}</span>
                </button>
              );
            })}
          </div>

          {/* Custom Range Toggle */}
          <div className="px-3 pb-3 pt-1 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowCustom((prev) => !prev)}
              className="w-full inline-flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                <CalendarRange className="h-3.5 w-3.5 text-slate-500" strokeWidth={1.75} />
                <span>Custom date range</span>
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-150 ${
                  showCustom ? 'rotate-180' : ''
                }`}
              />
            </button>

            {showCustom && (
              <div className="mt-1.5 space-y-2 rounded-lg border border-slate-200 bg-[#F8F9FB] p-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-[11px] font-medium text-slate-600">
                    <span className="block mb-1">From</span>
                    <input
                      type="date"
                      value={customStart}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomStart(val);
                        if (customEnd < val) setCustomEnd(val);
                      }}
                      className="w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 font-mono text-xs text-[#0F172A] focus:border-[#EAB308] focus:outline-none"
                    />
                  </label>
                  <label className="text-[11px] font-medium text-slate-600">
                    <span className="block mb-1">To</span>
                    <input
                      type="date"
                      value={customEnd}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomEnd(val);
                        if (val < customStart) setCustomStart(val);
                      }}
                      className="w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 font-mono text-xs text-[#0F172A] focus:border-[#EAB308] focus:outline-none"
                    />
                  </label>
                </div>
                <button
                  type="button"
                  disabled={busyPreset !== null || !customStart || !customEnd}
                  onClick={() => handleDownload('custom')}
                  className="w-full inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-[#FACC15] text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#EAB308] disabled:opacity-60 cursor-pointer"
                >
                  {busyPreset === 'custom' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" strokeWidth={2} />
                  )}
                  <span>Download selected range</span>
                </button>
              </div>
            )}
          </div>

          {feedback && (
            <div
              className={`px-4 py-2 text-xs font-medium border-t flex items-center gap-1.5 ${
                feedback.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              {feedback.type === 'ok' && <Check className="h-3.5 w-3.5 shrink-0" />}
              <span className="truncate">{feedback.text}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
