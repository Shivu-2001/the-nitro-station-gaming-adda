import React, { useState, useEffect } from 'react';
import { X, User, Phone, CheckCircle2, AlertCircle, Plus, Minus } from 'lucide-react';
import { adminApi, api } from '../../services/api';
import { GamingExperience, GameItem, SnackBeverageItem, AvailableTimeSlot } from '../../../shared/types';
import { ANY_GAME_OPTION_LABEL } from '../../../shared/gameChoice';

interface AdminWalkInModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (booking: any) => void;
  experiences: GamingExperience[];
  games: GameItem[];
  snacks: SnackBeverageItem[];
}

export const AdminWalkInModal: React.FC<AdminWalkInModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  experiences,
  games,
  snacks,
}) => {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [experienceId, setExperienceId] = useState(experiences[0]?.id || 'exp_ps5');
  const [gameId, setGameId] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [playersCount, setPlayersCount] = useState(1);
  const [selectedSlot, setSelectedSlot] = useState<string>('');
  const [selectedSnacks, setSelectedSnacks] = useState<Record<string, number>>({});
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'upi'>('cash');
  const [paymentStatus, setPaymentStatus] = useState<'paid' | 'unpaid'>('paid');
  const [notes, setNotes] = useState('');

  const [availableSlots, setAvailableSlots] = useState<AvailableTimeSlot[]>([]);
  const [isLoadingSlots, setIsLoadingSlots] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentExperience = experiences.find((e) => e.id === experienceId);
  const availableGames = games.filter((g) => {
    if (experienceId === 'exp_ps5') return g.experience === 'ps5';
    if (experienceId === 'exp_racing_sim') return g.experience === 'racing';
    if (experienceId === 'exp_vr') return g.experience === 'vr';
    return true;
  });

  useEffect(() => {
    if (!isOpen || !experienceId || !date) return;

    let isMounted = true;
    async function fetchSlots() {
      try {
        setIsLoadingSlots(true);
        setError(null);
        const slots = await api.getAvailability(experienceId, date, durationMinutes, playersCount);
        if (isMounted) {
          setAvailableSlots(slots);
          const firstAvailable = slots.find((s) => s.isAvailable);
          setSelectedSlot(firstAvailable ? firstAvailable.startTime : '');
        }
      } catch (err: any) {
        if (isMounted) setError(err.message || 'Failed to load available slots.');
      } finally {
        if (isMounted) setIsLoadingSlots(false);
      }
    }

    fetchSlots();
    return () => {
      isMounted = false;
    };
  }, [isOpen, experienceId, date, durationMinutes, playersCount]);

  if (!isOpen) return null;

  const ratePerUnit = currentExperience?.pricingReference.amount || 100;
  const unitMinutes = experienceId === 'exp_vr' ? 30 : 60;
  const unitsBilled = Math.ceil(durationMinutes / unitMinutes);
  const gamingTotal = ratePerUnit * unitsBilled * playersCount;

  let snacksTotal = 0;
  const bookedSnacksPayload: Array<{ id: string; quantity: number }> = [];
  Object.entries(selectedSnacks).forEach(([sId, qty]) => {
    if (qty > 0) {
      const item = snacks.find((s) => s.id === sId);
      if (item) {
        snacksTotal += item.price * qty;
        bookedSnacksPayload.push({ id: sId, quantity: qty });
      }
    }
  });

  const grandTotal = gamingTotal + snacksTotal;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || customerName.trim().length < 2) {
      setError('Enter a valid customer name.');
      return;
    }
    const cleanPhone = customerPhone.replace(/\D/g, '');
    if (cleanPhone.length !== 10) {
      setError('Enter a valid 10-digit customer mobile number.');
      return;
    }
    if (!selectedSlot) {
      setError('Select an available start slot.');
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);
      const booking = await adminApi.createWalkIn({
        customerName: customerName.trim(),
        customerPhone: cleanPhone,
        experienceId,
        gameId: gameId || undefined,
        date,
        startTime: selectedSlot,
        durationMinutes,
        playersCount,
        snacks: bookedSnacksPayload,
        paymentMethod,
        paymentStatus,
        notes: notes.trim() || undefined,
      });
      onSuccess(booking);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to create walk-in booking.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputClass =
    'w-full h-9 bg-[#fafafa] border border-neutral-900/[0.12] rounded-lg px-3 text-[13px] text-[#171717] placeholder:text-[#737373] focus:outline-none focus:border-[#EAB308]/40 focus:bg-white transition-colors';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="New walk-in booking"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-neutral-950/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl bg-white rounded-xl border border-neutral-900/[0.10] shadow-xl flex flex-col max-h-[90vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-neutral-900/[0.08] flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-[15px] font-semibold text-[#171717] tracking-[-0.01em]">
              New walk-in booking
            </h3>
            <p className="text-[12px] text-[#737373] mt-0.5">
              Front desk instant slot confirmation
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close walk-in modal"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#737373] hover:text-[#171717] hover:bg-[#f4f4f5] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {error && (
            <div className="px-3.5 py-2.5 rounded-lg bg-[#dc2626]/[0.06] border border-[#dc2626]/20 flex items-center gap-2 text-[12px] text-[#b91c1c]">
              <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>{error}</span>
            </div>
          )}

          {/* Customer Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#525252] mb-1.5">
                Customer name <span className="text-[#dc2626]">*</span>
              </label>
              <div className="relative">
                <User className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#737373]" strokeWidth={1.5} />
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Aditya Patil"
                  className={`${inputClass} pl-8`}
                />
              </div>
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#525252] mb-1.5">
                Mobile number <span className="text-[#dc2626]">*</span>
              </label>
              <div className="relative">
                <Phone className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#737373]" strokeWidth={1.5} />
                <input
                  type="tel"
                  required
                  maxLength={10}
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value.replace(/\D/g, ''))}
                  placeholder="10-digit mobile"
                  className={`${inputClass} pl-8 font-mono tabular-nums`}
                />
              </div>
            </div>
          </div>

          {/* Experience & Game Selection */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#525252] mb-1.5">
                Experience <span className="text-[#dc2626]">*</span>
              </label>
              <select
                value={experienceId}
                onChange={(e) => {
                  setExperienceId(e.target.value);
                  setGameId('');
                  if (e.target.value === 'exp_vr') {
                    setDurationMinutes(30);
                  }
                }}
                className={inputClass}
              >
                {experiences.map((exp) => (
                  <option key={exp.id} value={exp.id}>
                    {exp.name} ({exp.pricingReference.formatted})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#525252] mb-1.5">
                Game title <span className="text-[#737373] font-normal">(optional)</span>
              </label>
              <select
                value={gameId}
                onChange={(e) => setGameId(e.target.value)}
                className={inputClass}
              >
                <option value="">{ANY_GAME_OPTION_LABEL}</option>
                {availableGames.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.platform})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Date, Duration & Players */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#525252] mb-1.5">Date</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={`${inputClass} tabular-nums`}
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#525252] mb-1.5">Duration</label>
              <select
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className={inputClass}
              >
                {experienceId === 'exp_vr' ? (
                  <>
                    <option value={30}>30 minutes</option>
                    <option value={60}>60 minutes (1 hr)</option>
                  </>
                ) : (
                  <>
                    <option value={60}>1 hour</option>
                    <option value={120}>2 hours</option>
                    <option value={180}>3 hours</option>
                  </>
                )}
              </select>
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#525252] mb-1.5">Players</label>
              <select
                value={playersCount}
                onChange={(e) => setPlayersCount(Number(e.target.value))}
                className={inputClass}
              >
                <option value={1}>1 player</option>
                <option value={2}>2 players</option>
                <option value={3}>3 players</option>
                <option value={4}>4 players</option>
              </select>
            </div>
          </div>

          {/* Slot Selection Grid */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[12px] font-medium text-[#525252]">
                Start slot <span className="text-[#dc2626]">*</span>
              </label>
              {isLoadingSlots && (
                <span className="text-[11px] text-[#737373]">Checking floor availability…</span>
              )}
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5 max-h-36 overflow-y-auto p-1.5 border border-neutral-900/[0.08] rounded-lg bg-[#fafafa]">
              {availableSlots.map((slot) => (
                <button
                  type="button"
                  key={slot.startTime}
                  disabled={!slot.isAvailable}
                  onClick={() => setSelectedSlot(slot.startTime)}
                  className={`py-1.5 px-2 rounded-md text-center text-[11px] font-medium tabular-nums transition-colors cursor-pointer ${
                    selectedSlot === slot.startTime
                      ? 'bg-[#FACC15] text-[#0F172A] font-semibold'
                      : slot.isAvailable
                        ? 'bg-white text-[#171717] hover:bg-[#f4f4f5] border border-neutral-900/[0.08]'
                        : 'bg-transparent text-[#a3a3a3] border border-neutral-900/[0.05] cursor-not-allowed line-through'
                  }`}
                >
                  {slot.startDisplay}
                </button>
              ))}
            </div>
          </div>

          {/* Add Snacks & Beverages */}
          <div>
            <label className="block text-[12px] font-medium text-[#525252] mb-1.5">
              Snacks & refreshments <span className="text-[#737373] font-normal">(optional)</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-28 overflow-y-auto">
              {snacks.map((snk) => {
                const qty = selectedSnacks[snk.id] || 0;
                return (
                  <div
                    key={snk.id}
                    className={`p-2 rounded-lg border flex items-center justify-between text-xs transition-colors ${
                      qty > 0
                        ? 'bg-[#f4f4f5] border-neutral-900/[0.16]'
                        : 'bg-[#fafafa] border-neutral-900/[0.08]'
                    }`}
                  >
                    <div className="min-w-0 pr-1.5">
                      <p className="font-medium text-[#171717] truncate text-[11px]">{snk.name}</p>
                      <p className="text-[10px] text-[#737373] tabular-nums">₹{snk.price}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {qty > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedSnacks({ ...selectedSnacks, [snk.id]: Math.max(0, qty - 1) })}
                          className="w-5 h-5 rounded bg-white border border-neutral-900/[0.10] hover:bg-[#e5e5e5] flex items-center justify-center text-[#171717] cursor-pointer"
                        >
                          <Minus className="w-3 h-3" strokeWidth={1.75} />
                        </button>
                      )}
                      <span className="text-[11px] font-medium text-[#171717] w-3.5 text-center tabular-nums">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedSnacks({ ...selectedSnacks, [snk.id]: qty + 1 })}
                        className="w-5 h-5 rounded bg-[#FACC15] hover:bg-[#EAB308] flex items-center justify-center text-[#0F172A] cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3 h-3" strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Payment & Billing */}
          <div className="p-3.5 rounded-lg bg-[#fafafa] border border-neutral-900/[0.08] grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
            <div>
              <label className="block text-[11px] font-medium text-[#525252] mb-1">Payment method</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as 'cash' | 'upi')}
                className="w-full h-8 bg-white border border-neutral-900/[0.12] rounded-md px-2 text-[12px] text-[#171717] focus:outline-none focus:border-[#EAB308]/40"
              >
                <option value="cash">Cash (counter)</option>
                <option value="upi">UPI (QR / app)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#525252] mb-1">Payment status</label>
              <select
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as 'paid' | 'unpaid')}
                className="w-full h-8 bg-white border border-neutral-900/[0.12] rounded-md px-2 text-[12px] text-[#171717] focus:outline-none focus:border-[#EAB308]/40"
              >
                <option value="paid">Paid (collected)</option>
                <option value="unpaid">Unpaid (post-session)</option>
              </select>
            </div>

            <div className="text-right sm:border-l border-neutral-900/[0.08] sm:pl-3">
              <span className="text-[11px] text-[#737373] block">Total due</span>
              <span className="text-[20px] font-semibold text-[#171717] tabular-nums tracking-[-0.02em]">
                ₹{grandTotal.toLocaleString('en-IN')}
              </span>
              <span className="text-[11px] text-[#737373] block tabular-nums">
                Gaming ₹{gamingTotal} · Snacks ₹{snacksTotal}
              </span>
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#525252] mb-1.5">
              Staff notes <span className="text-[#737373] font-normal">(optional)</span>
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Regular weekend group"
              className={inputClass}
            />
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-neutral-900/[0.08] flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-lg text-[13px] font-medium text-[#525252] hover:text-[#171717] hover:bg-[#f4f4f5] border border-neutral-900/[0.10] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !selectedSlot}
              className="h-9 px-4 rounded-lg text-[13px] font-medium text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed tabular-nums"
            >
              {isSubmitting ? (
                <span>Confirming…</span>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Confirm walk-in · ₹{grandTotal.toLocaleString('en-IN')}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
