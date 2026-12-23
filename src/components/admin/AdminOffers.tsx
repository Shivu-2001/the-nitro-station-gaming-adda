import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Tag,
  Plus,
  RefreshCw,
  Archive,
  CheckCircle2,
  PauseCircle,
  Edit,
  X,
  Percent,
  IndianRupee,
  RotateCcw
} from 'lucide-react';
import { OfferDiscount, GamingExperience } from '../../../shared/types';
import { adminApi, api } from '../../services/api';
import { useRealtimeAvailability } from '../../services/realtime';
import { formatINR, formatDateIN } from '../../utils/financeExport';
import { useVisualViewportOverlayStyle, useScrollFocusedInput } from '../../hooks/useMobileKeyboardScroll';

type OfferBucket = 'active' | 'scheduled' | 'inactive' | 'expired' | 'history';
type OfferSort = 'newest' | 'code' | 'value_desc' | 'expiry_asc' | 'usage_desc';

function getTodayIST(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

function classifyOffer(offer: OfferDiscount, today: string): OfferBucket {
  if (offer.isArchived) return 'history';
  if (offer.validUntil && today > offer.validUntil) return 'expired';
  if (!offer.isActive) return 'inactive';
  if (offer.validFrom && today < offer.validFrom) return 'scheduled';
  return 'active';
}

function roundTwo(n: number): number {
  return Math.round(n * 100) / 100;
}

function computeOfferPriceFromDiscount(
  originalPrice: number,
  type: 'percentage' | 'flat',
  value: number,
  maxCap?: number | null
): { finalPrice: number; savings: number; isCapped: boolean } | null {
  if (!Number.isFinite(originalPrice) || originalPrice <= 0) return null;
  if (!Number.isFinite(value) || value < 0) return { finalPrice: originalPrice, savings: 0, isCapped: false };
  let savings = 0;
  let isCapped = false;
  if (type === 'percentage') {
    savings = (originalPrice * value) / 100;
    if (maxCap && Number.isFinite(maxCap) && maxCap > 0 && savings > maxCap) {
      savings = maxCap;
      isCapped = true;
    }
  } else {
    savings = Math.min(originalPrice, value);
  }
  const roundedSavings = Math.min(originalPrice, Math.round(savings));
  return {
    finalPrice: Math.max(0, roundTwo(originalPrice - roundedSavings)),
    savings: roundedSavings,
    isCapped
  };
}

export const AdminOffers: React.FC = () => {
  const [offers, setOffers] = useState<OfferDiscount[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [editingOffer, setEditingOffer] = useState<OfferDiscount | null>(null);
  const [confirmArchiveId, setConfirmArchiveId] = useState<string | null>(null);
  const [activeBucket, setActiveBucket] = useState<OfferBucket>('active');
  const [sortBy, setSortBy] = useState<OfferSort>('newest');

  const today = getTodayIST();
  const nextMonth = new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];

  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [discountType, setDiscountType] = useState<'percentage' | 'flat'>('percentage');
  const [discountValue, setDiscountValue] = useState('10');
  const [calcOriginalPrice, setCalcOriginalPrice] = useState('300');
  const [calcOfferPrice, setCalcOfferPrice] = useState('270');
  const [minBookingAmount, setMinBookingAmount] = useState('300');
  const [maxDiscountAmount, setMaxDiscountAmount] = useState('250');
  const [validFrom, setValidFrom] = useState(today);
  const [validUntil, setValidUntil] = useState(nextMonth);
  const [usageLimit, setUsageLimit] = useState('100');
  const [applicableExperienceIds, setApplicableExperienceIds] = useState<string[]>([]);
  const [experiences, setExperiences] = useState<GamingExperience[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const overlayStyle = useVisualViewportOverlayStyle(showModal);
  const handleFormFocus = useScrollFocusedInput();

  const loadOffers = useCallback(async () => {
    try {
      setIsLoading(true);
      const data = await adminApi.getOffers();
      setOffers(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to load offers' });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOffers();
    api
      .getExperiences()
      .then((list) => {
        if (Array.isArray(list)) setExperiences(list.filter((e) => e.isActive !== false));
      })
      .catch(() => {});
  }, [loadOffers]);

  useRealtimeAvailability((event) => {
    if (event.type === 'OFFER_UPDATED') loadOffers();
  });

  const openCreateModal = () => {
    setEditingOffer(null);
    setCode('');
    setTitle('');
    setDescription('');
    setDiscountType('percentage');
    setDiscountValue('10');
    setCalcOriginalPrice('300');
    setCalcOfferPrice('270');
    setMinBookingAmount('300');
    setMaxDiscountAmount('250');
    setValidFrom(today);
    setValidUntil(nextMonth);
    setUsageLimit('100');
    setApplicableExperienceIds([]);
    setModalError(null);
    setShowModal(true);
  };

  const openEditModal = (offer: OfferDiscount) => {
    setEditingOffer(offer);
    setCode(offer.code);
    setTitle(offer.title);
    setDescription(offer.description || '');
    setDiscountType(offer.discountType);
    setDiscountValue(String(offer.discountValue));
    const base = offer.minBookingAmount && offer.minBookingAmount > 0 ? offer.minBookingAmount : 0;
    setCalcOriginalPrice(base > 0 ? String(base) : '');
    if (base > 0) {
      const calc = computeOfferPriceFromDiscount(
        base,
        offer.discountType,
        offer.discountValue,
        offer.maxDiscountAmount ?? null
      );
      setCalcOfferPrice(calc ? String(calc.finalPrice) : '');
    } else {
      setCalcOfferPrice('');
    }
    setMinBookingAmount(String(offer.minBookingAmount ?? 0));
    setMaxDiscountAmount(offer.maxDiscountAmount ? String(offer.maxDiscountAmount) : '');
    setValidFrom(offer.validFrom || today);
    setValidUntil(offer.validUntil || nextMonth);
    setUsageLimit(offer.usageLimit ? String(offer.usageLimit) : '');
    setApplicableExperienceIds(Array.isArray(offer.applicableExperienceIds) ? offer.applicableExperienceIds : []);
    setModalError(null);
    setShowModal(true);
  };

  const handleOriginalPriceChange = (raw: string) => {
    setCalcOriginalPrice(raw);
    const orig = Number(raw);
    const offer = Number(calcOfferPrice);
    if (raw !== '' && calcOfferPrice !== '' && Number.isFinite(orig) && orig > 0 && Number.isFinite(offer) && offer >= 0) {
      if (offer <= orig) {
        const pct = roundTwo(((orig - offer) / orig) * 100);
        setDiscountType('percentage');
        setDiscountValue(String(pct));
      }
    } else if (raw !== '' && Number.isFinite(orig) && orig > 0) {
      const calc = computeOfferPriceFromDiscount(
        orig,
        discountType,
        Number(discountValue),
        maxDiscountAmount ? Number(maxDiscountAmount) : null
      );
      if (calc) setCalcOfferPrice(String(calc.finalPrice));
    }
  };

  const handleOfferPriceChange = (raw: string) => {
    setCalcOfferPrice(raw);
    const orig = Number(calcOriginalPrice);
    const offer = Number(raw);
    if (raw !== '' && calcOriginalPrice !== '' && Number.isFinite(orig) && orig > 0 && Number.isFinite(offer) && offer >= 0 && offer <= orig) {
      const pct = roundTwo(((orig - offer) / orig) * 100);
      setDiscountType('percentage');
      setDiscountValue(String(pct));
    }
  };

  const handleDiscountTypeChange = (nextType: 'percentage' | 'flat') => {
    setDiscountType(nextType);
    const orig = Number(calcOriginalPrice);
    const offer = Number(calcOfferPrice);
    if (calcOriginalPrice !== '' && calcOfferPrice !== '' && Number.isFinite(orig) && orig > 0 && Number.isFinite(offer) && offer >= 0 && offer <= orig) {
      if (nextType === 'percentage') {
        setDiscountValue(String(roundTwo(((orig - offer) / orig) * 100)));
      } else {
        setDiscountValue(String(roundTwo(orig - offer)));
      }
    } else if (Number.isFinite(orig) && orig > 0) {
      const calc = computeOfferPriceFromDiscount(
        orig,
        nextType,
        Number(discountValue),
        nextType === 'percentage' && maxDiscountAmount ? Number(maxDiscountAmount) : null
      );
      if (calc) setCalcOfferPrice(String(calc.finalPrice));
    }
  };

  const handleDiscountValueChange = (raw: string) => {
    setDiscountValue(raw);
    const orig = Number(calcOriginalPrice);
    const val = Number(raw);
    if (calcOriginalPrice !== '' && Number.isFinite(orig) && orig > 0 && raw !== '' && Number.isFinite(val) && val >= 0) {
      const calc = computeOfferPriceFromDiscount(
        orig,
        discountType,
        val,
        discountType === 'percentage' && maxDiscountAmount ? Number(maxDiscountAmount) : null
      );
      if (calc) setCalcOfferPrice(String(calc.finalPrice));
    }
  };

  const handleMaxCapChange = (raw: string) => {
    setMaxDiscountAmount(raw);
    const orig = Number(calcOriginalPrice);
    const val = Number(discountValue);
    if (discountType === 'percentage' && calcOriginalPrice !== '' && Number.isFinite(orig) && orig > 0 && Number.isFinite(val) && val >= 0) {
      const calc = computeOfferPriceFromDiscount(orig, 'percentage', val, raw ? Number(raw) : null);
      if (calc) setCalcOfferPrice(String(calc.finalPrice));
    }
  };

  const priceCalcSummary = useMemo(() => {
    const orig = Number(calcOriginalPrice);
    const offer = Number(calcOfferPrice);
    const hasBoth = calcOriginalPrice !== '' && calcOfferPrice !== '' && Number.isFinite(orig) && orig > 0 && Number.isFinite(offer) && offer >= 0;
    if (!hasBoth) return null;
    if (offer > orig) {
      return { valid: false as const, message: 'Offer price must be lower than original price.' };
    }
    const rawSavings = roundTwo(orig - offer);
    const pct = roundTwo((rawSavings / orig) * 100);
    const cap = discountType === 'percentage' && maxDiscountAmount ? Number(maxDiscountAmount) : 0;
    const isCapped = cap > 0 && rawSavings > cap;
    const effectiveSavings = isCapped ? cap : rawSavings;
    return {
      valid: true as const,
      orig,
      offer,
      rawSavings,
      effectiveSavings,
      pct,
      isCapped,
      cap
    };
  }, [calcOriginalPrice, calcOfferPrice, discountType, maxDiscountAmount]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    if (priceCalcSummary && !priceCalcSummary.valid) {
      setModalError(priceCalcSummary.message);
      return;
    }
    const numericDiscount = Number(discountValue);
    if (!Number.isFinite(numericDiscount) || numericDiscount <= 0) {
      setModalError('Discount must be greater than zero. Enter a lower offer price or a valid discount value.');
      return;
    }
    if (discountType === 'percentage' && numericDiscount > 100) {
      setModalError('Percentage discount cannot exceed 100%.');
      return;
    }
    try {
      setIsSubmitting(true);
      setFeedback(null);
      if (editingOffer) {
        await adminApi.updateOffer(editingOffer.id, {
          code: code.trim().toUpperCase(),
          title: title.trim(),
          description: description.trim() || undefined,
          discountType,
          discountValue: Number(discountValue) || 0,
          minBookingAmount: minBookingAmount ? Number(minBookingAmount) : 0,
          maxDiscountAmount: discountType === 'percentage' && maxDiscountAmount ? Number(maxDiscountAmount) : null,
          applicableExperienceIds: applicableExperienceIds.length > 0 ? applicableExperienceIds : null,
          validFrom,
          validUntil,
          usageLimit: usageLimit ? Number(usageLimit) : null
        });
        setFeedback({ type: 'success', text: `Offer ${code.trim().toUpperCase()} updated. Past completed bookings remain unchanged.` });
      } else {
        await adminApi.createOffer({
          code: code.trim().toUpperCase(),
          title: title.trim(),
          description: description.trim() || undefined,
          discountType,
          discountValue: Number(discountValue) || 0,
          minBookingAmount: minBookingAmount ? Number(minBookingAmount) : undefined,
          maxDiscountAmount: discountType === 'percentage' && maxDiscountAmount ? Number(maxDiscountAmount) : undefined,
          applicableExperienceIds: applicableExperienceIds.length > 0 ? applicableExperienceIds : undefined,
          validFrom,
          validUntil,
          usageLimit: usageLimit ? Number(usageLimit) : undefined
        });
        setFeedback({ type: 'success', text: `Promo code ${code.trim().toUpperCase()} created successfully.` });
      }
      setShowModal(false);
      setEditingOffer(null);
      loadOffers();
    } catch (err: any) {
      setModalError(err.message || 'Failed to save promo code');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggle = async (offer: OfferDiscount) => {
    try {
      await adminApi.toggleOffer(offer.id, !offer.isActive);
      loadOffers();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to toggle offer' });
    }
  };

  const handleArchive = async (id: string) => {
    try {
      await adminApi.deleteOffer(id);
      setConfirmArchiveId(null);
      setFeedback({ type: 'success', text: 'Offer archived and moved to Old Offers / History.' });
      loadOffers();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to archive offer' });
    }
  };

  const handleRestore = async (offer: OfferDiscount) => {
    try {
      await adminApi.updateOffer(offer.id, { isArchived: false, isActive: false });
      setFeedback({ type: 'success', text: `Offer ${offer.code} restored as Inactive. Activate when ready.` });
      loadOffers();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to restore offer' });
    }
  };

  const buckets = useMemo(() => {
    const grouped: Record<OfferBucket, OfferDiscount[]> = {
      active: [],
      scheduled: [],
      inactive: [],
      expired: [],
      history: []
    };
    for (const o of offers) {
      grouped[classifyOffer(o, today)].push(o);
    }
    return grouped;
  }, [offers, today]);

  const displayedOffers = useMemo(() => {
    const list = [...buckets[activeBucket]];
    list.sort((a, b) => {
      if (sortBy === 'code') return a.code.localeCompare(b.code);
      if (sortBy === 'value_desc') return (b.discountValue || 0) - (a.discountValue || 0);
      if (sortBy === 'expiry_asc') return (a.validUntil || '').localeCompare(b.validUntil || '');
      if (sortBy === 'usage_desc') return (b.usedCount || 0) - (a.usedCount || 0);
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
    return list;
  }, [buckets, activeBucket, sortBy]);

  const totalUses = offers.reduce((sum, o) => sum + (o.usedCount || 0), 0);

  const tabs: Array<{ id: OfferBucket; label: string; count: number }> = [
    { id: 'active', label: 'Active', count: buckets.active.length },
    { id: 'scheduled', label: 'Scheduled', count: buckets.scheduled.length },
    { id: 'inactive', label: 'Inactive', count: buckets.inactive.length },
    { id: 'expired', label: 'Expired', count: buckets.expired.length },
    { id: 'history', label: 'Old Offers / History', count: buckets.history.length }
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Tag className="w-6 h-6 text-[#b45309]" />
            <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight font-display uppercase">
              Offers &amp; Promo Discounts
            </h1>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Create, edit, pause, sort, and archive promo codes without changing past completed bookings.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2 bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Promo Code
          </button>
          <button
            type="button"
            onClick={loadOffers}
            className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl border border-slate-200 cursor-pointer"
            aria-label="Refresh offers"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-[#b45309]' : ''}`} />
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500 uppercase">Active Offers</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1 font-mono">{buckets.active.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500 uppercase">Scheduled</p>
          <p className="text-2xl font-bold text-sky-700 mt-1 font-mono">{buckets.scheduled.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500 uppercase">Expired / Archived</p>
          <p className="text-2xl font-bold text-slate-700 mt-1 font-mono">{buckets.expired.length + buckets.history.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500 uppercase">Total Redemptions</p>
          <p className="text-2xl font-bold text-[#b45309] mt-1 font-mono">{totalUses}</p>
        </div>
      </div>

      {/* Category Tabs + Sort */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 bg-white border border-slate-200 rounded-xl p-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveBucket(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeBucket === tab.id
                  ? 'bg-[#FACC15] text-[#0F172A]'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab.label} <span className="font-mono opacity-80">({tab.count})</span>
            </button>
          ))}
        </div>

        <select
          aria-label="Sort offers"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as OfferSort)}
          className="h-9 bg-white border border-slate-200 rounded-xl px-3 text-xs font-semibold text-slate-700 focus:outline-none"
        >
          <option value="newest">Sort: Newest first</option>
          <option value="code">Sort: Code (A–Z)</option>
          <option value="value_desc">Sort: Highest discount</option>
          <option value="expiry_asc">Sort: Expiring soonest</option>
          <option value="usage_desc">Sort: Most redeemed</option>
        </select>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-xl border text-xs font-semibold flex items-center justify-between ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Offer Cards */}
      {isLoading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-500">
          Loading promo codes...
        </div>
      ) : displayedOffers.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-2">
          <Tag className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-900">
            No offers in {tabs.find((t) => t.id === activeBucket)?.label}
          </p>
          <p className="text-xs text-slate-500">
            {activeBucket === 'history'
              ? 'Archived offers appear here so historical redemptions remain intact.'
              : 'Switch tabs or create a new promo code above.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {displayedOffers.map((offer) => {
            const bucket = classifyOffer(offer, today);
            const badgeClass =
              bucket === 'active'
                ? 'bg-emerald-100 text-emerald-800'
                : bucket === 'scheduled'
                ? 'bg-sky-100 text-sky-800'
                : bucket === 'expired'
                ? 'bg-rose-100 text-rose-800'
                : 'bg-slate-100 text-slate-600';

            const badgeLabel =
              bucket === 'active'
                ? 'Active'
                : bucket === 'scheduled'
                ? 'Scheduled'
                : bucket === 'expired'
                ? 'Expired'
                : bucket === 'history'
                ? 'Archived'
                : 'Inactive';

            return (
              <div
                key={offer.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-sm px-3 py-1 rounded-lg bg-slate-900 text-[#FACC15] tracking-wider">
                        {offer.code}
                      </span>
                      <span className={`text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full ${badgeClass}`}>
                        {badgeLabel}
                      </span>
                    </div>
                    <span className="font-mono font-bold text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                      {offer.discountType === 'percentage'
                        ? `${roundTwo(Number(offer.discountValue))}% OFF`
                        : `${formatINR(offer.discountValue)} OFF`}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{offer.title}</h3>
                    {offer.description && <p className="text-xs text-slate-500 mt-0.5">{offer.description}</p>}
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-slate-600">
                    <div className="col-span-2">
                      Applies to:{' '}
                      <span className="font-semibold text-sky-700">
                        {offer.applicableExperienceIds && offer.applicableExperienceIds.length > 0
                          ? offer.applicableExperienceIds
                              .map((id) => experiences.find((e) => e.id === id)?.name || id)
                              .join(', ')
                          : 'All gaming zones'}
                      </span>
                    </div>
                    <div>
                      Valid: <span className="font-semibold text-slate-900">{formatDateIN(offer.validFrom)}</span> to{' '}
                      <span className="font-semibold text-slate-900">{formatDateIN(offer.validUntil)}</span>
                    </div>
                    <div className="text-right font-mono">
                      Used: <span className="font-bold text-slate-900">{offer.usedCount}</span>
                      {offer.usageLimit ? ` / ${offer.usageLimit}` : ' (Unlimited)'}
                    </div>
                    {offer.minBookingAmount ? (
                      <div>Min Spend: <span className="font-mono font-semibold">{formatINR(offer.minBookingAmount)}</span></div>
                    ) : <div />}
                    {offer.maxDiscountAmount ? (
                      <div className="text-right">Max Cap: <span className="font-mono font-semibold">{formatINR(offer.maxDiscountAmount)}</span></div>
                    ) : <div />}
                  </div>

                  {offer.archivedAt && (
                    <p className="text-[11px] text-slate-500 pt-1">
                      Archived {formatDateIN(offer.archivedAt.split('T')[0])}
                      {offer.archivedBy ? ` by ${offer.archivedBy}` : ''}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  {offer.isArchived ? (
                    <button
                      type="button"
                      onClick={() => handleRestore(offer)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Restore to Inactive
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggle(offer)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                          offer.isActive
                            ? 'bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200'
                            : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200'
                        }`}
                      >
                        {offer.isActive ? <PauseCircle className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                        {offer.isActive ? 'Pause' : 'Activate'}
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditModal(offer)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200 cursor-pointer"
                      >
                        <Edit className="w-3.5 h-3.5" />
                        Edit
                      </button>
                    </div>
                  )}

                  {!offer.isArchived && (
                    confirmArchiveId === offer.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleArchive(offer.id)}
                          className="px-2.5 py-1 bg-rose-600 text-white text-xs font-bold rounded-lg cursor-pointer"
                        >
                          Confirm Archive
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmArchiveId(null)}
                          className="px-2 py-1 bg-slate-100 text-slate-600 text-xs rounded-lg cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmArchiveId(offer.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                        title="Archive promo code (preserves history)"
                      >
                        <Archive className="w-4 h-4" />
                      </button>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Offer Modal */}
      {showModal && (
        <div
          role="dialog"
          aria-modal="true"
          style={overlayStyle}
          className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2.5 sm:p-4 bg-slate-900/60 backdrop-blur-sm overflow-hidden"
          onClick={() => setShowModal(false)}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full max-h-full sm:max-h-[90dvh] shadow-2xl flex flex-col overflow-hidden [color-scheme:light] caret-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 flex items-center justify-between border-b border-slate-200 px-4 sm:px-6 py-3.5 bg-white">
              <div className="min-w-0 pr-2">
                <h3 className="text-sm font-bold text-slate-900 uppercase font-display truncate">
                  {editingOffer ? `Edit Offer: ${editingOffer.code}` : 'Create New Promo Offer'}
                </h3>
                {editingOffer && (
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Changes apply only to future bookings; completed bookings stay unchanged.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close modal"
                className="shrink-0 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              id="admin-offer-form"
              onSubmit={handleSave}
              onFocusCapture={handleFormFocus}
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4 pb-24 sm:pb-5 scroll-pb-24 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1 min-w-0">
                  <label className="block text-xs font-semibold text-slate-700">Promo Code *</label>
                  <input
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
                    placeholder="e.g. NITRO15"
                    className="w-full h-10 min-w-0 bg-white border border-slate-300 rounded-xl px-3 text-xs font-mono uppercase text-slate-900 caret-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div className="space-y-1 min-w-0">
                  <label className="block text-xs font-semibold text-slate-700">Campaign Title *</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Weekend Squad Discount"
                    className="w-full h-10 min-w-0 bg-white border border-slate-300 rounded-xl px-3 text-xs text-slate-900 caret-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">Description (Optional)</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short note shown to staff and customers"
                  className="w-full h-10 bg-white border border-slate-300 rounded-xl px-3 text-xs text-slate-900 caret-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-amber-500"
                />
              </div>

              {/* Auto-calculate % from Price */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/90 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    Price to % auto-calculator
                  </span>
                  {priceCalcSummary && priceCalcSummary.valid && priceCalcSummary.rawSavings > 0 && (
                    <span className="text-xs font-mono font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                      {priceCalcSummary.pct}% off
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1 min-w-0">
                    <label htmlFor="offer-orig-price" className="block text-[11px] font-semibold text-slate-600">
                      Original Price (₹)
                    </label>
                    <input
                      id="offer-orig-price"
                      type="number"
                      min="0"
                      step="any"
                      value={calcOriginalPrice}
                      onChange={(e) => handleOriginalPriceChange(e.target.value)}
                      placeholder="e.g. 500"
                      className="w-full h-10 min-w-0 bg-white border border-slate-300 rounded-xl px-3 text-xs font-mono tabular-nums text-slate-900 caret-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <label htmlFor="offer-final-price" className="block text-[11px] font-semibold text-slate-600">
                      Offer Price (₹)
                    </label>
                    <input
                      id="offer-final-price"
                      type="number"
                      min="0"
                      step="any"
                      value={calcOfferPrice}
                      onChange={(e) => handleOfferPriceChange(e.target.value)}
                      placeholder="e.g. 400"
                      className="w-full h-10 min-w-0 bg-white border border-slate-300 rounded-xl px-3 text-xs font-mono tabular-nums text-slate-900 caret-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                {priceCalcSummary ? (
                  priceCalcSummary.valid ? (
                    <div className="space-y-1.5">
                      <p className="text-[11px] text-slate-600">
                        Customer saves{' '}
                        <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                          {formatINR(priceCalcSummary.rawSavings)}
                        </span>{' '}
                        ({formatINR(priceCalcSummary.orig)} to {formatINR(priceCalcSummary.offer)})
                      </p>
                      {priceCalcSummary.isCapped && (
                        <div className="flex items-center justify-between gap-2 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                          <span>
                            Max cap ({formatINR(priceCalcSummary.cap)}) limits savings below {formatINR(priceCalcSummary.rawSavings)}.
                          </span>
                          <button
                            type="button"
                            onClick={() => handleMaxCapChange('')}
                            className="font-semibold underline whitespace-nowrap cursor-pointer"
                          >
                            Remove cap
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-[11px] font-medium text-rose-700">{priceCalcSummary.message}</p>
                  )
                ) : (
                  <p className="text-[11px] text-slate-500">
                    Enter original price and offer price to calculate the discount percentage automatically.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div className="space-y-1 min-w-0">
                  <label className="block text-xs font-semibold text-slate-700 whitespace-nowrap">
                    Discount Type
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleDiscountTypeChange('percentage')}
                      className={`h-10 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap px-2 ${
                        discountType === 'percentage'
                          ? 'bg-slate-900 text-[#FACC15] border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <Percent className="w-3.5 h-3.5 shrink-0" />
                      <span>Percent</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDiscountTypeChange('flat')}
                      className={`h-10 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap px-2 ${
                        discountType === 'flat'
                          ? 'bg-slate-900 text-[#FACC15] border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <IndianRupee className="w-3.5 h-3.5 shrink-0" />
                      <span>Flat</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-1 min-w-0">
                  <label className="block text-xs font-semibold text-slate-700 whitespace-nowrap">
                    {discountType === 'percentage' ? 'Percentage (%) *' : 'Flat Amount (₹) *'}
                  </label>
                  <input
                    type="number"
                    required
                    step="any"
                    min="0.01"
                    max={discountType === 'percentage' ? '100' : '50000'}
                    value={discountValue}
                    onChange={(e) => handleDiscountValueChange(e.target.value)}
                    className="w-full h-10 min-w-0 bg-white border border-slate-300 rounded-xl px-3 text-xs font-mono tabular-nums text-slate-900 caret-slate-900 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                <div className="space-y-1 min-w-0">
                  <label className="block text-xs font-semibold text-slate-700 whitespace-nowrap">Min Bill (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={minBookingAmount}
                    onChange={(e) => setMinBookingAmount(e.target.value)}
                    className="w-full h-10 min-w-0 bg-white border border-slate-300 rounded-xl px-2.5 sm:px-3 text-xs font-mono tabular-nums text-slate-900 caret-slate-900 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div className="space-y-1 min-w-0">
                  <label className="block text-xs font-semibold text-slate-700 whitespace-nowrap">Max Cap (₹)</label>
                  <input
                    type="number"
                    min="0"
                    disabled={discountType === 'flat'}
                    value={maxDiscountAmount}
                    onChange={(e) => handleMaxCapChange(e.target.value)}
                    className="w-full h-10 min-w-0 bg-white border border-slate-300 rounded-xl px-2.5 sm:px-3 text-xs font-mono tabular-nums text-slate-900 caret-slate-900 disabled:opacity-50 disabled:bg-slate-100 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div className="space-y-1 min-w-0">
                  <label className="block text-xs font-semibold text-slate-700 whitespace-nowrap">Usage Limit</label>
                  <input
                    type="number"
                    min="1"
                    value={usageLimit}
                    onChange={(e) => setUsageLimit(e.target.value)}
                    className="w-full h-10 min-w-0 bg-white border border-slate-300 rounded-xl px-2.5 sm:px-3 text-xs font-mono tabular-nums text-slate-900 caret-slate-900 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1 min-w-0">
                  <label className="block text-xs font-semibold text-slate-700">Valid From *</label>
                  <input
                    type="date"
                    required
                    value={validFrom}
                    onChange={(e) => setValidFrom(e.target.value)}
                    className="w-full h-10 min-w-0 bg-white border border-slate-300 rounded-xl px-3 text-xs font-mono text-slate-900 caret-slate-900 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div className="space-y-1 min-w-0">
                  <label className="block text-xs font-semibold text-slate-700">Valid Until *</label>
                  <input
                    type="date"
                    required
                    value={validUntil}
                    onChange={(e) => setValidUntil(e.target.value)}
                    className="w-full h-10 min-w-0 bg-white border border-slate-300 rounded-xl px-3 text-xs font-mono text-slate-900 caret-slate-900 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              {experiences.length > 0 && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Applies to bookings
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setApplicableExperienceIds([])}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                        applicableExperienceIds.length === 0
                          ? 'bg-slate-900 text-[#FACC15] border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      All zones
                    </button>
                    {experiences.map((exp) => {
                      const active = applicableExperienceIds.includes(exp.id);
                      return (
                        <button
                          key={exp.id}
                          type="button"
                          onClick={() => {
                            setApplicableExperienceIds((prev) =>
                              prev.includes(exp.id) ? prev.filter((id) => id !== exp.id) : [...prev, exp.id]
                            );
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                            active
                              ? 'bg-slate-900 text-[#FACC15] border-slate-900'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {exp.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {modalError && (
                <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-xs font-medium text-rose-800">
                  {modalError}
                </div>
              )}
            </form>

            <div className="shrink-0 flex items-center justify-end gap-2 border-t border-slate-200 px-4 sm:px-6 py-3 bg-slate-50">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="admin-offer-form"
                disabled={isSubmitting || Boolean(priceCalcSummary && !priceCalcSummary.valid)}
                className="px-4 py-2 bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] text-xs font-bold rounded-xl cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? 'Saving...' : editingOffer ? 'Save Changes' : 'Create Promo Code'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
