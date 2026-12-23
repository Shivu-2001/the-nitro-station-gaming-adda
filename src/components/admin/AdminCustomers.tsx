import React, { useState, useEffect } from 'react';
import {
  Search,
  User,
  X,
  KeyRound,
  Copy,
  Check,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  ShieldOff,
  ShieldCheck,
} from 'lucide-react';
import { Customer, Booking } from '../../../shared/types';
import { adminApi } from '../../services/api';
import { useRealtimeAvailability } from '../../services/realtime';
import { formatDateIN } from '../../utils/financeExport';

const UNBLOCK_PRESETS = [
  'Spoke with customer at desk',
  'Personal / medical emergency',
  'Staff forgot to check in',
];

function generateReadableTempPassword(): string {
  const digits = Math.floor(1000 + Math.random() * 9000);
  return `NITRO-${digits}`;
}

interface AdminCustomersProps {
  canUnblock?: boolean;
}

export const AdminCustomers: React.FC<AdminCustomersProps> = ({ canUnblock = true }) => {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'blocked' | 'active'>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerBookings, setCustomerBookings] = useState<Booking[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  // Staff Desk Password Reset Modal State
  const [resetTarget, setResetTarget] = useState<Customer | null>(null);
  const [tempPassword, setTempPassword] = useState('');
  const [requireChangeOnNextLogin, setRequireChangeOnNextLogin] = useState(true);
  const [isResetting, setIsResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetDoneInfo, setResetDoneInfo] = useState<{
    customerName: string;
    phone: string;
    tempPassword: string;
  } | null>(null);
  const [copiedTemp, setCopiedTemp] = useState(false);

  // Unblock Modal State (Required Explanation)
  const [unblockTarget, setUnblockTarget] = useState<Customer | null>(null);
  const [unblockReason, setUnblockReason] = useState('');
  const [isUnblocking, setIsUnblocking] = useState(false);
  const [unblockError, setUnblockError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  const loadCustomers = async () => {
    try {
      setIsLoading(true);
      const data = await adminApi.getCustomers(search);
      setCustomers(data);
      setSelectedCustomer((prev) => {
        if (!prev) return null;
        return data.find((c: Customer) => c.phone === prev.phone || c.id === prev.id) || prev;
      });
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const delay = setTimeout(loadCustomers, 250);
    return () => clearTimeout(delay);
  }, [search]);

  useRealtimeAvailability((event) => {
    if (
      event.type === 'CREDIT_EARNED' ||
      event.type === 'REWARDS_UPDATED' ||
      event.type === 'BOOKING_STATUS_CHANGED' ||
      event.type === 'CUSTOMER_UNBLOCKED'
    ) {
      loadCustomers();
    }
  });

  const handleSelectCustomer = async (cust: Customer) => {
    setSelectedCustomer(cust);
    try {
      setIsLoadingHistory(true);
      const history = await adminApi.getCustomerHistory(cust.phone || cust.id);
      setCustomerBookings(history);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  const openResetModal = (cust: Customer) => {
    setResetTarget(cust);
    setTempPassword(generateReadableTempPassword());
    setRequireChangeOnNextLogin(true);
    setResetError(null);
    setResetDoneInfo(null);
    setCopiedTemp(false);
  };

  const openUnblockModal = (cust: Customer) => {
    setUnblockTarget(cust);
    setUnblockReason('');
    setUnblockError(null);
  };

  const handleCopyTempPassword = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedTemp(true);
      setTimeout(() => setCopiedTemp(false), 2500);
    } catch {
      // Clipboard blocked in restricted browser contexts
    }
  };

  const handleConfirmDeskReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    const trimmed = tempPassword.trim();
    if (trimmed.length < 6) {
      setResetError('Temporary password must be at least 6 characters.');
      return;
    }

    setIsResetting(true);
    setResetError(null);
    try {
      await adminApi.resetCustomerPassword(
        resetTarget.phone || resetTarget.id,
        trimmed,
        requireChangeOnNextLogin
      );
      setResetDoneInfo({
        customerName: resetTarget.name,
        phone: resetTarget.phone,
        tempPassword: trimmed,
      });
      await loadCustomers();
    } catch (err: any) {
      setResetError(err.message || 'Could not reset customer password.');
    } finally {
      setIsResetting(false);
    }
  };

  const handleConfirmUnblock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unblockTarget) return;
    const trimmed = unblockReason.trim();
    if (trimmed.length < 5) {
      setUnblockError('Please enter an explanation of at least 5 characters.');
      return;
    }

    setIsUnblocking(true);
    setUnblockError(null);
    try {
      await adminApi.unblockCustomer(unblockTarget.phone || unblockTarget.id, trimmed);
      setBannerSuccess(`Unblocked ${unblockTarget.name} (+91 ${unblockTarget.phone}). Missed count reset to 0.`);
      setTimeout(() => setBannerSuccess(null), 5000);
      setUnblockTarget(null);
      setUnblockReason('');
      await loadCustomers();
    } catch (err: any) {
      setUnblockError(err.message || 'Could not unblock customer.');
    } finally {
      setIsUnblocking(false);
    }
  };

  const blockedCount = customers.filter((c) => c.bookingBlocked).length;
  const activeCount = customers.length - blockedCount;
  const visibleCustomers =
    statusFilter === 'blocked'
      ? customers.filter((c) => c.bookingBlocked)
      : statusFilter === 'active'
      ? customers.filter((c) => !c.bookingBlocked)
      : customers;

  return (
    <div className="space-y-5 font-sans">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-semibold text-[#0F172A] tracking-tight">
            Customers
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Track visits, missed booking streaks, auto-blocked numbers, and desk password resets.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <div className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-600 font-medium">
            Total <span className="font-mono tabular-nums font-bold text-[#0F172A]">{customers.length}</span>
          </div>
          {blockedCount > 0 && (
            <div className="px-3 py-1.5 rounded-xl bg-red-50 border border-red-200 text-red-700 font-medium">
              Blocked <span className="font-mono tabular-nums font-bold">{blockedCount}</span>
            </div>
          )}
        </div>
      </div>

      {bannerSuccess && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{bannerSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerSuccess(null)}
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {blockedCount > 0 && statusFilter !== 'blocked' && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldOff className="w-4 h-4 text-red-600 shrink-0" />
            <span>
              <strong className="font-mono tabular-nums">{blockedCount}</strong> customer{' '}
              {blockedCount === 1 ? 'number is' : 'numbers are'} currently blocked from new bookings after 3 consecutive missed slots.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setStatusFilter('blocked')}
            className="rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 transition-colors cursor-pointer shrink-0"
          >
            Show blocked only
          </button>
        </div>
      )}

      {/* Search + Filter */}
      <div className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-xs flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or phone number..."
            className="w-full h-10 bg-[#F8F9FB] border border-slate-200 rounded-xl pl-10 pr-4 text-xs text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#EAB308] focus:bg-white"
          />
        </div>
        <div className="inline-flex p-1 rounded-xl bg-[#F8F9FB] border border-slate-200 text-xs font-medium shrink-0">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
              statusFilter === 'all'
                ? 'bg-white text-[#0F172A] shadow-xs font-semibold'
                : 'text-slate-600 hover:text-[#0F172A]'
            }`}
          >
            All ({customers.length})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('blocked')}
            className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
              statusFilter === 'blocked'
                ? 'bg-red-600 text-white shadow-xs font-semibold'
                : 'text-slate-600 hover:text-[#0F172A]'
            }`}
          >
            Blocked ({blockedCount})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('active')}
            className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
              statusFilter === 'active'
                ? 'bg-emerald-600 text-white shadow-xs font-semibold'
                : 'text-slate-600 hover:text-[#0F172A]'
            }`}
          >
            Active ({activeCount})
          </button>
        </div>
      </div>

      {/* Directory Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {isLoading && visibleCustomers.length === 0 ? (
          <div className="py-14 text-center text-slate-400 text-xs">Loading customers...</div>
        ) : visibleCustomers.length === 0 ? (
          <div className="py-14 text-center text-slate-400 text-xs">
            <User className="w-9 h-9 text-slate-300 mx-auto mb-2" />
            <p className="font-semibold text-slate-700">
              {statusFilter === 'blocked' ? 'No blocked numbers' : 'No customers found'}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              {statusFilter === 'blocked'
                ? 'Numbers auto-blocked after 3 consecutive missed bookings will appear here.'
                : 'Customer profiles appear here automatically after signups or bookings.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F8F9FB] border-b border-slate-200 text-slate-500 font-semibold text-[11px]">
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Booking status</th>
                  <th className="py-3 px-4">Visits</th>
                  <th className="py-3 px-4">Total spent</th>
                  <th className="py-3 px-4">Credits</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleCustomers.map((c) => {
                  const streak = c.consecutiveNoShows || 0;
                  return (
                    <tr key={c.phone || c.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#0F172A] text-sm">{c.name}</div>
                        <div className="font-mono tabular-nums text-[11px] text-slate-500 mt-0.5">
                          +91 {c.phone}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        {c.bookingBlocked ? (
                          <div className="space-y-0.5 max-w-[230px]">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
                              <ShieldOff className="w-3.5 h-3.5 shrink-0" />
                              <span>Blocked ({Math.max(streak, 3)}/3 missed)</span>
                            </span>
                            {c.bookingBlockedAt && (
                              <p className="text-[10px] font-mono tabular-nums text-slate-500">
                                {new Date(c.bookingBlockedAt).toLocaleString('en-IN')}
                              </p>
                            )}
                            {c.bookingBlockedReason && (
                              <p className="text-[11px] text-red-700/90 truncate" title={c.bookingBlockedReason}>
                                {c.bookingBlockedReason}
                              </p>
                            )}
                          </div>
                        ) : streak > 0 ? (
                          <span className="text-xs font-medium text-amber-700 tabular-nums whitespace-nowrap">
                            {streak}/3 missed
                          </span>
                        ) : (
                          <span className="text-xs text-slate-500 whitespace-nowrap">Active</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums font-semibold text-slate-800">
                        {c.totalBookings ?? 0}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums font-semibold text-[#0F172A]">
                        ₹{(c.totalSpent ?? 0).toLocaleString('en-IN')}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums font-semibold text-amber-700">
                        {c.nitroCredits ?? 0}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleSelectCustomer(c)}
                            className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 hover:text-[#0F172A] bg-white hover:bg-slate-100 border border-slate-200 cursor-pointer transition-colors"
                          >
                            View
                          </button>
                          {c.bookingBlocked && canUnblock && (
                            <button
                              type="button"
                              onClick={() => openUnblockModal(c)}
                              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 inline-flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>Unblock</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openResetModal(c)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] inline-flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            <span>Reset password</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Unblock Customer Modal (Requires Written Explanation) */}
      {unblockTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => !isUnblocking && setUnblockTarget(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 sm:px-6 bg-[#F8F9FB] border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-display text-sm sm:text-base font-bold text-[#0F172A]">
                  Unblock booking access
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                  {unblockTarget.name} · +91 {unblockTarget.phone}
                </p>
              </div>
              <button
                type="button"
                disabled={isUnblocking}
                onClick={() => setUnblockTarget(null)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmUnblock} className="p-5 space-y-4">
              {unblockTarget.bookingBlockedReason && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 space-y-1">
                  <p className="font-semibold">Why this number was blocked</p>
                  <p>{unblockTarget.bookingBlockedReason}</p>
                </div>
              )}

              {unblockError && (
                <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{unblockError}</span>
                </div>
              )}

              <div className="space-y-2">
                <label htmlFor="unblock-reason" className="block text-xs font-semibold text-slate-700">
                  Explanation for unblocking (required)
                </label>
                <textarea
                  id="unblock-reason"
                  rows={3}
                  maxLength={500}
                  value={unblockReason}
                  onChange={(e) => {
                    setUnblockReason(e.target.value);
                    setUnblockError(null);
                  }}
                  placeholder="Write why you are restoring booking access for this customer..."
                  className="w-full bg-[#F8F9FB] border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-[#0F172A] focus:outline-none focus:border-emerald-600 focus:bg-white resize-none"
                />
                <div className="flex flex-wrap gap-1.5">
                  {UNBLOCK_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setUnblockReason(preset);
                        setUnblockError(null);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] text-slate-700 font-medium cursor-pointer transition-colors"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed">
                Unblocking resets the missed booking streak to 0 and saves your explanation in the audit log.
              </p>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={isUnblocking}
                  onClick={() => setUnblockTarget(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUnblocking || unblockReason.trim().length < 5}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isUnblocking ? (
                    <RefreshCw className="w-3.5 h-3.5 motion-safe:animate-spin" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  )}
                  <span>{isUnblocking ? 'Unblocking...' : 'Unblock & reset count'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Staff Desk Password Reset Modal (Zero-OTP) */}
      {resetTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => !isResetting && setResetTarget(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 sm:px-6 bg-[#F8F9FB] border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#FEF9C3] border border-[#FACC15] flex items-center justify-center text-[#0F172A]">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-display text-sm sm:text-base font-bold text-[#0F172A]">
                    Reset Customer Password
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {resetTarget.name} · +91 {resetTarget.phone}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isResetting}
                onClick={() => setResetTarget(null)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {resetDoneInfo ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2.5">
                    <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Temporary Password Ready</span>
                    </div>
                    <p className="text-xs text-emerald-800/90 leading-relaxed">
                      Share this temporary password with{' '}
                      <strong>{resetDoneInfo.customerName}</strong> ({resetDoneInfo.phone}).
                    </p>
                    <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-white border border-emerald-200">
                      <span className="font-mono text-sm font-bold text-[#0F172A] tracking-wider">
                        {resetDoneInfo.tempPassword}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyTempPassword(resetDoneInfo.tempPassword)}
                        className="px-2.5 py-1 rounded-lg bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedTemp ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedTemp ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setResetTarget(null)}
                      className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] cursor-pointer"
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleConfirmDeskReset} className="space-y-4">
                  {resetError && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <span>{resetError}</span>
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-slate-700">
                        Temporary Password
                      </label>
                      <button
                        type="button"
                        onClick={() => setTempPassword(generateReadableTempPassword())}
                        className="text-[11px] font-semibold text-amber-700 hover:text-[#0F172A] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Generate</span>
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={tempPassword}
                        onChange={(e) => {
                          setTempPassword(e.target.value);
                          setResetError(null);
                        }}
                        placeholder="Min 6 characters"
                        className="flex-1 bg-[#F8F9FB] border border-slate-200 rounded-xl px-3.5 py-2 font-mono text-sm text-[#0F172A] focus:outline-none focus:border-[#EAB308] focus:bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => handleCopyTempPassword(tempPassword)}
                        className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedTemp ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedTemp ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>

                  <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#F8F9FB] border border-slate-200 cursor-pointer text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={requireChangeOnNextLogin}
                      onChange={(e) => setRequireChangeOnNextLogin(e.target.checked)}
                      className="rounded border-slate-300 text-amber-500 focus:ring-[#FACC15]"
                    />
                    <span>Ask customer to set a new personal password on next login</span>
                  </label>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      disabled={isResetting}
                      onClick={() => setResetTarget(null)}
                      className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isResetting || tempPassword.trim().length < 6}
                      className="px-4 py-2 rounded-xl text-xs font-semibold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {isResetting ? (
                        <RefreshCw className="w-3.5 h-3.5 motion-safe:animate-spin" />
                      ) : (
                        <KeyRound className="w-3.5 h-3.5" />
                      )}
                      <span>Save Password</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Customer Details, Block History & Bookings Modal */}
      {selectedCustomer && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => setSelectedCustomer(null)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[88vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 sm:px-5 bg-[#F8F9FB] border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold text-[#0F172A] truncate">
                  {selectedCustomer.name}
                </h3>
                <span className="text-xs font-mono tabular-nums text-slate-500">+91 {selectedCustomer.phone}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {selectedCustomer.bookingBlocked && canUnblock && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedCustomer;
                      openUnblockModal(target);
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Unblock</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedCustomer;
                    setSelectedCustomer(null);
                    openResetModal(target);
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedCustomer(null)}
                  className="p-1 rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-[#0F172A] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-4 bg-white border-b border-slate-200 grid grid-cols-4 text-center">
              <div>
                <span className="text-[11px] text-slate-500 block">Visits</span>
                <span className="text-base font-mono tabular-nums font-bold text-[#0F172A]">
                  {selectedCustomer.totalBookings ?? 0}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block">Spent</span>
                <span className="text-base font-mono tabular-nums font-bold text-[#0F172A]">
                  ₹{(selectedCustomer.totalSpent ?? 0).toLocaleString('en-IN')}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block">Credits</span>
                <span className="text-base font-mono tabular-nums font-bold text-amber-700">
                  {selectedCustomer.nitroCredits ?? 0}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block">Missed</span>
                <span
                  className={`text-base font-mono tabular-nums font-bold ${
                    selectedCustomer.bookingBlocked
                      ? 'text-red-700'
                      : (selectedCustomer.consecutiveNoShows || 0) > 0
                      ? 'text-amber-700'
                      : 'text-slate-700'
                  }`}
                >
                  {selectedCustomer.consecutiveNoShows ?? 0}/3
                </span>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {selectedCustomer.bookingBlocked && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold flex items-center gap-1.5">
                      <ShieldOff className="w-3.5 h-3.5 shrink-0" />
                      <span>New bookings currently blocked ({Math.max(selectedCustomer.consecutiveNoShows ?? 0, 3)}/3 missed)</span>
                    </p>
                    {selectedCustomer.bookingBlockedAt && (
                      <span className="font-mono tabular-nums text-[10px] text-red-700/80">
                        {new Date(selectedCustomer.bookingBlockedAt).toLocaleString('en-IN')}
                      </span>
                    )}
                  </div>
                  {selectedCustomer.bookingBlockedReason && <p>{selectedCustomer.bookingBlockedReason}</p>}
                  {!canUnblock && (
                    <p className="text-[11px] text-red-700/80 pt-0.5">
                      Only managers or admins with booking-edit permission can unblock this number.
                    </p>
                  )}
                </div>
              )}

              {selectedCustomer.bookingBlockHistory && selectedCustomer.bookingBlockHistory.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-[11px] font-semibold text-slate-500">
                    Block & unblock history
                  </h4>
                  {[...selectedCustomer.bookingBlockHistory].reverse().map((ev, idx) => (
                    <div
                      key={`${ev.at}-${idx}`}
                      className={`p-3 rounded-xl border text-xs space-y-1 ${
                        ev.action === 'unblocked'
                          ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                          : 'bg-red-50/70 border-red-200 text-red-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 font-semibold">
                        <span>{ev.action === 'unblocked' ? 'Unblocked' : 'Auto-blocked'}</span>
                        <span className="font-mono tabular-nums text-[11px] font-normal opacity-80">
                          {new Date(ev.at).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <p className="leading-relaxed">{ev.reason}</p>
                      {ev.staffName && (
                        <p className="text-[11px] opacity-75">By {ev.staffName}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2.5">
                <h4 className="text-[11px] font-semibold text-slate-500">
                  Booking history
                </h4>

                {isLoadingHistory ? (
                  <div className="py-8 text-center text-slate-400 text-xs">Loading bookings...</div>
                ) : customerBookings.length === 0 ? (
                  <div className="py-8 text-center text-slate-400 text-xs">
                    No bookings recorded yet.
                  </div>
                ) : (
                  customerBookings.map((b) => (
                    <div
                      key={b.id}
                      className="p-3 rounded-xl border border-slate-200 bg-[#F8F9FB] text-xs flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[#0F172A] truncate">
                          {b.experienceName} {b.gameName ? `· ${b.gameName}` : ''}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                          {formatDateIN(b.date)} · {b.displayTimeRange}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono tabular-nums font-bold text-[#0F172A]">
                          ₹{b.pricing?.grandTotal ?? 0}
                        </div>
                        <span
                          className={`text-[10px] font-semibold ${
                            b.status === 'No-show' ? 'text-red-700' : 'text-slate-500'
                          }`}
                        >
                          {b.status}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="p-3.5 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
