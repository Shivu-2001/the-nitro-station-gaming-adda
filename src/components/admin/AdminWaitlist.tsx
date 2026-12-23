import React, { useState, useEffect } from 'react';
import {
  Users,
  Bell,
  CheckCircle2,
  Plus,
  MessageCircle,
  Search,
  X,
  Trash2,
  ArrowRightCircle
} from 'lucide-react';
import { WaitlistEntry } from '../../../shared/types';
import { adminApi } from '../../services/api';
import { formatDateIN } from '../../utils/financeExport';
import { HoldToConfirmButton } from '../ui/hold-to-confirm-button';

interface AdminWaitlistProps {
  userPermissions: string[];
  onRefreshData: () => void;
}

export const AdminWaitlist: React.FC<AdminWaitlistProps> = ({
  onRefreshData
}) => {
  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddModal, setShowShowAddModal] = useState(false);

  // Form states
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [experienceId, setExperienceId] = useState('exp_ps5');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [preferredTime, setPreferredTime] = useState('17:00');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [playersCount, setPlayersCount] = useState(1);
  const [notes, setNotes] = useState('');

  const [actionLoading, setActionLoading] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadWaitlist = async () => {
    try {
      setIsLoading(true);
      const data = await adminApi.getWaitlist();
      setWaitlist(Array.isArray(data) ? data : []);
    } catch (err: any) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadWaitlist();
  }, []);

  const handleAddWaitlist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || customerPhone.replace(/\D/g, '').length !== 10) return;

    try {
      setActionLoading(true);
      setActionFeedback(null);
      await adminApi.addWaitlistEntry?.({
        customerName: customerName.trim(),
        customerPhone: customerPhone.replace(/\D/g, ''),
        experienceId,
        date,
        preferredTime,
        durationMinutes,
        playersCount,
        notes: notes.trim()
      });
      setActionFeedback({ type: 'success', text: 'Customer added to waitlist queue.' });
      setShowShowAddModal(false);
      setCustomerName('');
      setCustomerPhone('');
      setNotes('');
      await loadWaitlist();
    } catch (err: any) {
      setActionFeedback({ type: 'error', text: err.message || 'Failed to add waitlist entry' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleNotifyCustomer = async (id: string, name: string) => {
    try {
      setActionLoading(true);
      setActionFeedback(null);
      await adminApi.notifyWaitlist(id);
      setActionFeedback({ type: 'success', text: `Marked ${name} as Notified. Use the WhatsApp link to message them directly.` });
      await loadWaitlist();
    } catch (err: any) {
      setActionFeedback({ type: 'error', text: err.message || 'Failed to notify customer' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleConvertToBooking = async (entry: WaitlistEntry) => {
    try {
      setActionLoading(true);
      setActionFeedback(null);
      const res = await adminApi.convertWaitlistToBooking(entry.id);
      const code = res?.booking?.bookingCode || 'confirmed';
      setActionFeedback({
        type: 'success',
        text: `Converted ${entry.customerName} to confirmed booking (${code})!`
      });
      await loadWaitlist();
      onRefreshData();
    } catch (err: any) {
      setActionFeedback({ type: 'error', text: err.message || 'No free station at preferred time — try another slot.' });
    } finally {
      setActionLoading(false);
    }
  };

  const handlePurgeExpired = async () => {
    try {
      setActionLoading(true);
      setActionFeedback(null);
      const res = await adminApi.purgeExpiredWaitlist();
      const count = res?.removedCount ?? 0;
      setActionFeedback({
        type: 'success',
        text: count > 0 ? `Cleared ${count} expired waitlist entr${count === 1 ? 'y' : 'ies'}.` : 'No expired entries found.'
      });
      await loadWaitlist();
    } catch (err: any) {
      setActionFeedback({ type: 'error', text: err.message || 'Failed to clear expired entries' });
    } finally {
      setActionLoading(false);
    }
  };

  const filtered = waitlist.filter((w) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      w.customerName.toLowerCase().includes(q) ||
      w.customerPhone.includes(q) ||
      w.experienceName.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      {/* Title Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight">
            Customer Waitlist &amp; Slot Queue
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Track queue position, notify guests when slots open, convert directly to confirmed bookings, and purge expired entries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <HoldToConfirmButton
            size="sm"
            variant="danger"
            durationMs={1150}
            isSubmitting={actionLoading}
            submittingLabel="Clearing…"
            label="Hold to clear expired"
            holdingLabel="Keep holding…"
            earlyReleaseLabel="Hold longer"
            icon={<Trash2 className="w-3 h-3" aria-hidden="true" />}
            onConfirm={handlePurgeExpired}
            className="shrink-0 whitespace-nowrap"
          />
          <button
            type="button"
            onClick={() => setShowShowAddModal(true)}
            className="px-4 py-2.5 rounded-xl text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] shadow-sm flex items-center gap-2 cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add Waitlist Request</span>
          </button>
        </div>
      </div>

      {actionFeedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between ${
            actionFeedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{actionFeedback.text}</span>
          <button onClick={() => setActionFeedback(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter & List */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
          <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
            Waitlist Queue ({filtered.length})
          </span>

          <div className="relative max-w-xs w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search customer, phone..."
              className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#EAB308]/40"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading waitlist...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-xs space-y-2">
            <Users className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="font-bold text-slate-700">No waitlist entries found.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((w, index) => {
              const isWaiting = w.status === 'WAITING';
              const isNotified = w.status === 'NOTIFIED';
              const isConverted = w.status === 'BOOKED';
              const waText = encodeURIComponent(
                `Hello ${w.customerName}, your requested ${w.experienceName} slot (${formatDateIN(w.date)} at ${w.preferredTime}) at The Nitro Station is now available! Reply to confirm.`
              );
              const waHref = `https://wa.me/91${w.customerPhone.replace(/\D/g, '').slice(-10)}?text=${waText}`;

              return (
                <div key={w.id} className="p-4 hover:bg-slate-50/80 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-[#f4f4f5] text-[#171717] font-mono font-bold text-xs flex items-center justify-center shrink-0">
                      #{index + 1}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-900 text-sm">{w.customerName}</span>
                        <span className="text-xs text-slate-500 font-mono">({w.customerPhone})</span>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase ${
                            isWaiting
                              ? 'bg-amber-100 text-amber-900'
                              : isNotified
                              ? 'bg-cyan-100 text-cyan-900'
                              : 'bg-emerald-100 text-emerald-900'
                          }`}
                        >
                          {w.status}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 text-xs text-slate-500 flex-wrap">
                        <span>Exp: <strong className="text-slate-800">{w.experienceName}</strong></span>
                        <span>•</span>
                        <span>Date: <strong className="text-slate-800">{formatDateIN(w.date)}</strong></span>
                        <span>•</span>
                        <span>Time: <strong className="text-[#171717]">{w.preferredTime}</strong> ({w.durationMinutes}m)</span>
                        <span>•</span>
                        <span>Players: <strong>{w.playersCount}P</strong></span>
                      </div>

                      {w.notes && (
                        <p className="text-[11px] text-slate-400 italic">Notes: &ldquo;{w.notes}&rdquo;</p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0 self-end lg:self-auto">
                    {!isConverted && (
                      <>
                        {isWaiting && (
                          <button
                            type="button"
                            disabled={actionLoading}
                            onClick={() => handleNotifyCustomer(w.id, w.customerName)}
                            className="px-3 py-1.5 rounded-xl text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] flex items-center gap-1.5 cursor-pointer"
                          >
                            <Bell className="w-3.5 h-3.5" />
                            <span>Mark Notified</span>
                          </button>
                        )}
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-xl text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 flex items-center gap-1.5"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </a>
                        <button
                          type="button"
                          disabled={actionLoading}
                          onClick={() => handleConvertToBooking(w)}
                          className="px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
                        >
                          <ArrowRightCircle className="w-3.5 h-3.5 text-[#FACC15]" />
                          <span>Convert to Booking</span>
                        </button>
                      </>
                    )}

                    {isConverted && (
                      <span className="inline-flex items-center gap-1 text-xs text-emerald-700 font-bold bg-emerald-50 px-3 py-1 rounded-xl border border-emerald-200">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Converted
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ADD WAITLIST ENTRY MODAL */}
      {showAddModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md"
          onClick={() => setShowShowAddModal(false)}
        >
          <form
            onSubmit={handleAddWaitlist}
            className="w-full max-w-md bg-white rounded-2xl p-6 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Add Customer to Waitlist</h3>
              <button
                type="button"
                onClick={() => setShowShowAddModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Customer Name <span className="text-rose-500">*</span></label>
              <input
                type="text"
                required
                placeholder="Full name"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Mobile Number <span className="text-rose-500">*</span></label>
              <input
                type="tel"
                required
                maxLength={10}
                placeholder="10-digit mobile"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value.replace(/\D/g, ''))}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Experience</label>
                <select
                  value={experienceId}
                  onChange={(e) => setExperienceId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs text-slate-800"
                >
                  <option value="exp_ps5">PS5 Gaming</option>
                  <option value="exp_racing_sim">Racing Simulator</option>
                  <option value="exp_vr">VR Gaming</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Requested Date</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs text-slate-800"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Start Time</label>
                <input
                  type="time"
                  value={preferredTime}
                  onChange={(e) => setPreferredTime(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Duration</label>
                <select
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs text-slate-800"
                >
                  <option value={60}>1 Hour</option>
                  <option value={120}>2 Hours</option>
                  <option value={180}>3 Hours</option>
                  <option value={30}>30 Mins (VR)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Players</label>
                <select
                  value={playersCount}
                  onChange={(e) => setPlayersCount(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs text-slate-800"
                >
                  <option value={1}>1P</option>
                  <option value={2}>2P</option>
                  <option value={3}>3P</option>
                  <option value={4}>4P</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Notes / Preferences</label>
              <input
                type="text"
                placeholder="Specific game or controller requests..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowShowAddModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionLoading}
                className="px-5 py-2 rounded-xl text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] cursor-pointer shadow-sm"
              >
                {actionLoading ? 'Saving...' : 'Add to Waitlist'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
