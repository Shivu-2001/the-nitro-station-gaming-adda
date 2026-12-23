import React, { useState } from 'react';
import { Plus, Edit, CheckCircle2, AlertCircle, Clock, Users, Percent, Shield } from 'lucide-react';
import { PricingTier } from '../../../shared/types';
import { adminApi } from '../../services/api';

interface AdminPricingProps {
  pricingTiers: PricingTier[];
  onRefresh: () => void;
}

export const AdminPricing: React.FC<AdminPricingProps> = ({ pricingTiers, onRefresh }) => {
  const [editingTier, setEditingTier] = useState<PricingTier | null>(null);

  // Form states
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [price, setPrice] = useState(150);
  const [savingsText, setSavingsText] = useState('');
  const [isPopular, setIsPopular] = useState(false);
  const [twoPlayerPrice, setTwoPlayerPrice] = useState(200);
  const [multiplayerSupport, setMultiplayerSupport] = useState(true);

  const [isLoading, setIsLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const openEdit = (tier: PricingTier) => {
    setEditingTier(tier);
    setDurationMinutes(tier.durationMinutes);
    setPrice(tier.price ?? tier.ratePerUnit);
    setSavingsText(tier.savingsText || '');
    setIsPopular(Boolean(tier.isPopular));
    setTwoPlayerPrice(tier.twoPlayerPrice || Math.round((tier.price ?? tier.ratePerUnit) * 1.33));
    setMultiplayerSupport(tier.twoPlayerPrice !== undefined);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTier) return;

    try {
      setIsLoading(true);
      setFeedback(null);

      const payload = {
        durationMinutes: Number(durationMinutes),
        price: Number(price),
        savingsText: savingsText.trim() || undefined,
        isPopular: Boolean(isPopular),
        twoPlayerPrice: multiplayerSupport ? Number(twoPlayerPrice) : undefined
      };

      await adminApi.updatePricing(editingTier.id, payload);
      setFeedback({ type: 'success', text: `Pricing tier "${editingTier.label || editingTier.title || `${durationMinutes} Mins`}" updated successfully.` });
      setEditingTier(null);
      onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to update pricing tier' });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="font-display text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight">
          Pricing & Duration Management
        </h1>
        <p className="text-xs text-slate-500">
          Set hourly rates, multi-player add-ons, weekend surges, and discount badges reflected in customer booking cards.
        </p>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between text-xs animate-in fade-in duration-200 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-400 hover:text-slate-600 font-bold ml-3"
          >
            ✕
          </button>
        </div>
      )}

      {/* Pricing Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {pricingTiers.map((tier) => (
          <div
            key={tier.id}
            className={`bg-white rounded-2xl border p-5 shadow-xs relative flex flex-col justify-between transition-colors ${
              tier.isPopular ? 'border-[#EAB308] ring-2 ring-[#FACC15]/25 shadow-md' : 'border-slate-200'
            }`}
          >
            {tier.isPopular && (
              <span className="absolute -top-2.5 right-4 text-[10px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-md bg-[#FACC15] text-[#0F172A] border border-[#EAB308]/50 shadow-xs">
                Popular Choice
              </span>
            )}

            <div>
              <div className="flex items-center justify-between text-slate-500 text-xs mb-1">
                <span className="font-bold uppercase tracking-wider text-[11px] text-slate-400">
                  {tier.experienceId ? tier.experienceId.replace('exp_', '').toUpperCase() : 'PS5 / SIM'}
                </span>
                <Clock className="w-3.5 h-3.5 text-[#b45309]" />
              </div>

              <h3 className="text-lg font-bold text-slate-900 tracking-tight">
                {tier.label || tier.title || `${tier.durationMinutes} Minutes`}
              </h3>

              <div className="mt-3 flex items-baseline gap-1">
                <span className="text-2xl font-semibold text-slate-900">₹{tier.price ?? tier.ratePerUnit}</span>
                <span className="text-xs text-slate-500">/ 1 Player</span>
              </div>

              {tier.twoPlayerPrice && (
                <div className="mt-1 text-xs text-slate-600 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>2 Players: <strong className="text-slate-800 font-bold">₹{tier.twoPlayerPrice}</strong></span>
                </div>
              )}

              {tier.savingsText && (
                <div className="mt-2.5">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {tier.savingsText}
                  </span>
                </div>
              )}
            </div>

            <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-end">
              <button
                type="button"
                onClick={() => openEdit(tier)}
                className="w-full text-xs font-bold py-2 rounded-xl bg-slate-50 hover:bg-[#f4f4f5] text-slate-700 hover:text-[#171717] border border-slate-200 hover:border-neutral-900/[0.20] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Edit className="w-3.5 h-3.5" />
                <span>Edit Price Tier</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Edit Tier Modal */}
      {editingTier && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setEditingTier(null)}
        >
          <div
            className="relative w-full max-w-md bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-2xl p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Edit Pricing: {editingTier.label || editingTier.title || `${editingTier.durationMinutes} Minutes`}
                </h3>
                <p className="text-xs text-slate-500">Configure single & multiplayer rate cards.</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingTier(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Duration (Minutes)</label>
                <input
                  type="number"
                  min="15"
                  step="15"
                  required
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-800 text-xs focus:ring-1 focus:ring-neutral-900/15 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">1 Player Rate (₹)</label>
                  <input
                    type="number"
                    min="10"
                    required
                    value={price}
                    onChange={(e) => setPrice(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-800 text-xs focus:ring-1 focus:ring-neutral-900/15 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">2 Players Rate (₹)</label>
                  <input
                    type="number"
                    min="10"
                    value={twoPlayerPrice}
                    onChange={(e) => setTwoPlayerPrice(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-800 text-xs focus:ring-1 focus:ring-neutral-900/15 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Savings Badge Text (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Save ₹50 or Best Value"
                  value={savingsText}
                  onChange={(e) => setSavingsText(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-800 text-xs focus:ring-1 focus:ring-neutral-900/15 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="popularCheck"
                  checked={isPopular}
                  onChange={(e) => setIsPopular(e.target.checked)}
                  className="w-4 h-4 text-[#b45309] rounded-md border-slate-300 focus:ring-neutral-900/15"
                />
                <label htmlFor="popularCheck" className="font-semibold text-slate-700 cursor-pointer">
                  Highlight as "Popular Choice" badge in customer booking modal
                </label>
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingTier(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 border border-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="px-5 py-2 rounded-xl text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] shadow-md disabled:opacity-50 cursor-pointer"
                >
                  {isLoading ? 'Saving...' : 'Update Price'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
