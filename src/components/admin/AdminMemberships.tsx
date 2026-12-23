import React, { useState, useEffect } from 'react';
import {
  Search,
  Plus,
  Edit2,
  RefreshCw,
  CheckCircle2,
  Eye,
  EyeOff,
  Archive,
  X,
} from 'lucide-react';
import { api } from '../../services/api';
import { MembershipPlan, CustomerMembership, MembershipTransaction } from '../../../shared/types';
import { formatDateIN } from '../../utils/financeExport';
import { AdminTableSkeleton } from '../ui/skeleton';

export const AdminMemberships: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [dashboardData, setDashboardData] = useState<{
    totalMembers: number;
    activeMembersCount: number;
    pendingRequestsCount?: number;
    expiringMembersCount: number;
    expiredMembersCount: number;
    totalMembershipRevenue: number;
    plans: MembershipPlan[];
    pendingRequestsList?: CustomerMembership[];
    activeMembersList: CustomerMembership[];
    transactions: MembershipTransaction[];
  } | null>(null);

  const [editingPlan, setEditingPlan] = useState<Partial<MembershipPlan> | null>(null);
  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);
  const [isSavingPlan, setIsSavingPlan] = useState(false);

  const [memberSearch, setMemberSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [planSortBy, setPlanSortBy] = useState<'order' | 'name' | 'price_asc' | 'price_desc' | 'duration'>('order');
  const [confirmArchivePlanId, setConfirmArchivePlanId] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.adminGetMembershipDashboard();
      setDashboardData(data);
    } catch (err: any) {
      setError(err.message || 'Failed to load membership dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleOpenNewPlanModal = () => {
    setEditingPlan({
      name: '',
      tagline: '',
      badgeColor: '#d97706',
      durationDays: 30,
      price: 499,
      gamingDiscountPercent: 10,
      snackDiscountPercent: 5,
      bonusCreditsMultiplier: 1.1,
      benefits: ['Priority Station Reservation', 'Member Discount'],
      isActive: true,
      sortOrder: (dashboardData?.plans.length || 0) + 1,
    });
    setIsPlanModalOpen(true);
  };

  const handleOpenEditPlanModal = (plan: MembershipPlan) => {
    setEditingPlan({ ...plan });
    setIsPlanModalOpen(true);
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlan || !editingPlan.name?.trim()) return;
    setIsSavingPlan(true);
    setError(null);
    try {
      await api.adminSaveMembershipPlan(editingPlan);
      setSuccessMsg('Membership plan saved.');
      setTimeout(() => setSuccessMsg(null), 4000);
      setIsPlanModalOpen(false);
      setEditingPlan(null);
      loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to save plan.');
    } finally {
      setIsSavingPlan(false);
    }
  };

  const [processingMembershipId, setProcessingMembershipId] = useState<string | null>(null);

  const handleUpdateMemberStatus = async (
    membershipId: string,
    newStatus: 'Pending' | 'Active' | 'Expired' | 'Cancelled' | 'Rejected'
  ) => {
    setProcessingMembershipId(membershipId);
    setError(null);
    try {
      await api.adminUpdateCustomerMembership(membershipId, { status: newStatus });
      const msg =
        newStatus === 'Active'
          ? 'Membership approved and activated.'
          : newStatus === 'Rejected'
          ? 'Membership request declined.'
          : `Membership status updated to ${newStatus}.`;
      setSuccessMsg(msg);
      setTimeout(() => setSuccessMsg(null), 4000);
      loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to update member status.');
    } finally {
      setProcessingMembershipId(null);
    }
  };

  const handleTogglePlanVisibility = async (plan: MembershipPlan) => {
    try {
      const nextHidden = !plan.isHidden;
      await api.adminSaveMembershipPlan({
        ...plan,
        isHidden: nextHidden,
        isArchived: false,
        hiddenReason: nextHidden ? 'Hidden from public storefront' : undefined
      });
      setSuccessMsg(`Plan "${plan.name}" ${nextHidden ? 'hidden from website' : 'shown on website'}.`);
      setTimeout(() => setSuccessMsg(null), 4000);
      loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to update plan visibility.');
    }
  };

  const handleArchivePlan = async (planId: string) => {
    try {
      await api.adminArchiveMembershipPlan(planId, 'Archived from admin panel');
      setConfirmArchivePlanId(null);
      setSuccessMsg('Membership plan archived safely. Historical member passes remain preserved.');
      setTimeout(() => setSuccessMsg(null), 4000);
      loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to archive membership plan.');
    }
  };

  const filteredMembers = (dashboardData?.activeMembersList || []).filter((m) => {
    const matchesSearch =
      m.customerName.toLowerCase().includes(memberSearch.toLowerCase()) ||
      m.customerPhone.includes(memberSearch) ||
      m.planName.toLowerCase().includes(memberSearch.toLowerCase());

    const matchesStatus = statusFilter === 'all' || m.status.toLowerCase() === statusFilter.toLowerCase();
    return matchesSearch && matchesStatus;
  });

  if (loading && !dashboardData) {
    return <AdminTableSkeleton />;
  }

  const inputClass =
    'w-full h-9 bg-[#fafafa] border border-neutral-900/[0.12] rounded-lg px-3 text-[13px] text-[#171717] placeholder:text-[#737373] focus:outline-none focus:border-[#EAB308]/40 focus:bg-white transition-colors';

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[20px] font-semibold text-[#171717] tracking-[-0.02em]">
            Memberships
          </h1>
          <p className="text-[13px] text-[#737373] mt-0.5">
            Tier plans, automatic booking discounts, active passes, and subscription revenue.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadData}
            aria-label="Refresh memberships"
            className="h-9 px-3 rounded-lg text-[13px] font-medium text-[#525252] bg-white hover:bg-[#f4f4f5] border border-neutral-900/[0.10] flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleOpenNewPlanModal}
            className="h-9 px-3.5 rounded-lg text-[13px] font-medium text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2} />
            <span>New plan</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-lg bg-[#dc2626]/[0.06] border border-[#dc2626]/20 text-[#b91c1c] text-[13px]">
          {error}
        </div>
      )}

      {successMsg && (
        <div className="px-4 py-3 rounded-lg bg-[#16a34a]/[0.07] border border-[#16a34a]/20 text-[#15803d] text-[13px] font-medium">
          {successMsg}
        </div>
      )}

      {/* Metrics Strip */}
      <div className="bg-white rounded-xl border border-neutral-900/[0.08] grid grid-cols-2 md:grid-cols-5 divide-y md:divide-y-0 md:divide-x divide-neutral-900/[0.07]">
        <div className="p-4">
          <span className="text-[12px] text-[#737373] block">Pending requests</span>
          <div className="text-[22px] font-semibold text-[#b45309] tabular-nums tracking-[-0.02em] mt-1">
            {dashboardData?.pendingRequestsCount ?? 0}
          </div>
          <span className="text-[11px] text-[#737373]">Needs approval</span>
        </div>

        <div className="p-4">
          <span className="text-[12px] text-[#737373] block">Active passes</span>
          <div className="text-[22px] font-semibold text-[#16a34a] tabular-nums tracking-[-0.02em] mt-1">
            {dashboardData?.activeMembersCount || 0}
          </div>
          <span className="text-[11px] text-[#737373]">Approved &amp; valid</span>
        </div>

        <div className="p-4">
          <span className="text-[12px] text-[#737373] block">Expiring soon</span>
          <div className="text-[22px] font-semibold text-[#b45309] tabular-nums tracking-[-0.02em] mt-1">
            {dashboardData?.expiringMembersCount || 0}
          </div>
          <span className="text-[11px] text-[#737373]">Next 7 days</span>
        </div>

        <div className="p-4">
          <span className="text-[12px] text-[#737373] block">Expired</span>
          <div className="text-[22px] font-semibold text-[#525252] tabular-nums tracking-[-0.02em] mt-1">
            {dashboardData?.expiredMembersCount || 0}
          </div>
          <span className="text-[11px] text-[#737373]">Passes lapsed</span>
        </div>

        <div className="p-4 col-span-2 md:col-span-1">
          <span className="text-[12px] text-[#737373] block">Pass revenue</span>
          <div className="text-[22px] font-semibold text-[#171717] tabular-nums tracking-[-0.02em] mt-1">
            ₹{(dashboardData?.totalMembershipRevenue || 0).toLocaleString('en-IN')}
          </div>
          <span className="text-[11px] text-[#737373]">Approved pass sales</span>
        </div>
      </div>

      {/* Pending Pass Requests Queue */}
      <section className="bg-white rounded-xl border border-neutral-900/[0.08] overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-neutral-900/[0.08] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-[14px] font-semibold text-[#171717]">
              Pending pass requests
            </h2>
            <p className="text-[12px] text-[#737373]">
              Booking discounts stay disabled until you approve each customer&apos;s pass request.
            </p>
          </div>
          <span className="text-[12px] tabular-nums font-medium text-[#b45309]">
            {dashboardData?.pendingRequestsList?.length || 0} waiting
          </span>
        </div>

        {!dashboardData?.pendingRequestsList || dashboardData.pendingRequestsList.length === 0 ? (
          <div className="px-5 py-6 text-center text-[13px] text-[#737373]">
            No pending pass requests right now.
          </div>
        ) : (
          <div className="divide-y divide-neutral-900/[0.07]">
            {dashboardData.pendingRequestsList.map((req) => {
              const isBusy = processingMembershipId === req.id;
              return (
                <div
                  key={req.id}
                  className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-[13px] font-semibold text-[#171717]">
                        {req.customerName}
                      </span>
                      <span className="text-[12px] font-mono tabular-nums text-[#737373]">
                        {req.customerPhone}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-[#525252] tabular-nums">
                      <span className="font-medium text-[#171717]">{req.planName}</span>
                      <span>₹{(req.requestedPrice ?? req.pricePaid ?? 0).toLocaleString('en-IN')}</span>
                      <span>
                        {req.gamingDiscountPercent}% gaming / {req.snackDiscountPercent}% snacks
                      </span>
                      {(req.requestedAt || req.createdAt) && (
                        <span className="text-[#737373]">
                          Requested {formatDateIN((req.requestedAt || req.createdAt).slice(0, 10))}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleUpdateMemberStatus(req.id, 'Rejected')}
                      className="flex-1 sm:flex-none h-8 px-3 rounded-lg text-[12px] font-medium text-[#b91c1c] bg-white border border-[#dc2626]/25 hover:bg-[#dc2626]/[0.06] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleUpdateMemberStatus(req.id, 'Active')}
                      className="flex-1 sm:flex-none h-8 px-3.5 rounded-lg text-[12px] font-semibold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {isBusy ? 'Saving...' : 'Approve pass'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Configured Membership Plans */}
      <section className="bg-white rounded-xl border border-neutral-900/[0.08] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-[14px] font-semibold text-[#171717]">Tier plans</h2>
            <p className="text-[12px] text-[#737373]">Discounts apply automatically in the booking engine. Archived plans preserve past passes.</p>
          </div>
          <select
            aria-label="Sort plans"
            value={planSortBy}
            onChange={(e) => setPlanSortBy(e.target.value as any)}
            className="h-8 bg-[#fafafa] border border-neutral-900/[0.10] rounded-lg px-2.5 text-[12px] text-[#171717] focus:outline-none"
          >
            <option value="order">Sort: Display order</option>
            <option value="name">Sort: Name</option>
            <option value="price_asc">Sort: Price (low to high)</option>
            <option value="price_desc">Sort: Price (high to low)</option>
            <option value="duration">Sort: Duration</option>
          </select>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[...(dashboardData?.plans || [])]
            .sort((a, b) => {
              if (planSortBy === 'name') return a.name.localeCompare(b.name);
              if (planSortBy === 'price_asc') return a.price - b.price;
              if (planSortBy === 'price_desc') return b.price - a.price;
              if (planSortBy === 'duration') return a.durationDays - b.durationDays;
              return (a.sortOrder || 0) - (b.sortOrder || 0);
            })
            .map((plan) => (
            <div
              key={plan.id}
              className={`p-4 rounded-xl border flex flex-col justify-between gap-3 transition-colors ${
                plan.isActive && !plan.isHidden && !plan.isArchived
                  ? 'bg-[#fafafa] border-neutral-900/[0.08]'
                  : 'bg-[#fafafa]/60 border-neutral-900/[0.06] opacity-70'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-mono text-[#b45309] block">
                      {plan.name}
                    </span>
                    <h3 className="text-[14px] font-semibold text-[#171717] mt-0.5">
                      {plan.tagline || plan.name}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleOpenEditPlanModal(plan)}
                      aria-label={`Edit ${plan.name}`}
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-[#525252] hover:text-[#171717] bg-white border border-neutral-900/[0.08] hover:border-neutral-900/[0.16] transition-colors cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTogglePlanVisibility(plan)}
                      aria-label={plan.isHidden ? `Show ${plan.name}` : `Hide ${plan.name}`}
                      title={plan.isHidden ? 'Show on website' : 'Hide from website'}
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-[#525252] hover:text-amber-700 bg-white border border-neutral-900/[0.08] cursor-pointer"
                    >
                      {plan.isHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-baseline gap-1">
                  <span className="text-[22px] font-semibold text-[#171717] tabular-nums tracking-[-0.02em]">
                    ₹{plan.price.toLocaleString('en-IN')}
                  </span>
                  <span className="text-[12px] text-[#737373]">/ {plan.durationDays} days</span>
                </div>

                <div className="flex flex-wrap gap-1.5 text-[11px] font-medium text-[#525252] tabular-nums">
                  <span className="px-2 py-0.5 rounded bg-white border border-neutral-900/[0.08]">
                    Gaming -{plan.gamingDiscountPercent}%
                  </span>
                  <span className="px-2 py-0.5 rounded bg-white border border-neutral-900/[0.08]">
                    Snacks -{plan.snackDiscountPercent}%
                  </span>
                  <span className="px-2 py-0.5 rounded bg-white border border-neutral-900/[0.08]">
                    Credits {plan.bonusCreditsMultiplier}×
                  </span>
                </div>

                <ul className="space-y-1.5 text-[12px] text-[#525252] pt-2.5 border-t border-neutral-900/[0.07]">
                  {plan.benefits.map((b, idx) => (
                    <li key={idx} className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#16a34a] shrink-0" strokeWidth={1.75} />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-2 border-t border-neutral-900/[0.06] flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1.5 font-medium text-[#525252]">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      plan.isArchived
                        ? 'bg-rose-500'
                        : plan.isHidden
                        ? 'bg-amber-500'
                        : plan.isActive
                        ? 'bg-[#16a34a]'
                        : 'bg-[#a3a3a3]'
                    }`}
                  />
                  {plan.isArchived
                    ? 'Archived'
                    : plan.isHidden
                    ? 'Hidden from customers'
                    : plan.isActive
                    ? 'Live on website'
                    : 'Inactive'}
                </span>

                {!plan.isArchived && (
                  confirmArchivePlanId === plan.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleArchivePlan(plan.id)}
                        className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                      >
                        Archive
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmArchivePlanId(null)}
                        className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmArchivePlanId(plan.id)}
                      className="text-slate-400 hover:text-rose-600 flex items-center gap-1 cursor-pointer"
                      title="Archive plan"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>Archive</span>
                    </button>
                  )
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Member Directory */}
      <section className="bg-white rounded-xl border border-neutral-900/[0.08] overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-900/[0.08] flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-[14px] font-semibold text-[#171717]">Member directory</h2>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:flex-none min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-[#737373] absolute left-2.5 top-1/2 -translate-y-1/2" strokeWidth={1.75} />
              <input
                type="text"
                placeholder="Search name or phone…"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                className="w-full sm:w-52 h-8 bg-[#fafafa] border border-neutral-900/[0.10] rounded-lg pl-8 pr-3 text-[12px] text-[#171717] placeholder:text-[#737373] focus:outline-none focus:border-[#EAB308]/40 focus:bg-white"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-8 bg-[#fafafa] border border-neutral-900/[0.10] rounded-lg px-2.5 text-[12px] text-[#171717] focus:outline-none focus:border-[#EAB308]/40"
            >
              <option value="all">All statuses</option>
              <option value="pending">Pending</option>
              <option value="active">Active</option>
              <option value="expired">Expired</option>
              <option value="cancelled">Cancelled</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead className="bg-[#fafafa] border-b border-neutral-900/[0.07] text-[#737373] text-[11px] font-medium">
              <tr>
                <th className="px-5 py-2.5 font-medium">Customer</th>
                <th className="px-4 py-2.5 font-medium">Plan</th>
                <th className="px-4 py-2.5 font-medium">Start</th>
                <th className="px-4 py-2.5 font-medium">Expiry</th>
                <th className="px-4 py-2.5 font-medium">Paid</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-5 py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-900/[0.06]">
              {filteredMembers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-[#737373]">
                    No member records match the current filter.
                  </td>
                </tr>
              ) : (
                filteredMembers.map((m) => (
                  <tr key={m.id} className="hover:bg-[#fafafa] transition-colors">
                    <td className="px-5 py-3">
                      <span className="font-medium text-[#171717] block">{m.customerName}</span>
                      <span className="text-[11px] font-mono text-[#737373]">{m.customerPhone}</span>
                    </td>

                    <td className="px-4 py-3">
                      <span className="font-medium text-[#171717] block">{m.planName}</span>
                      <span className="text-[11px] text-[#737373] tabular-nums">
                        {m.gamingDiscountPercent}% gaming · {m.snackDiscountPercent}% snacks
                      </span>
                    </td>

                    <td className="px-4 py-3 font-mono text-[11px] text-[#737373] tabular-nums">
                      {m.startDate ? formatDateIN(m.startDate) : '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[#171717] font-medium tabular-nums">
                      {m.expiryDate ? formatDateIN(m.expiryDate) : '—'}
                    </td>

                    <td className="px-4 py-3 font-mono font-medium text-[#171717] tabular-nums">
                      ₹{(m.pricePaid || 0).toLocaleString('en-IN')}
                    </td>

                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#171717]">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            m.status === 'Active'
                              ? 'bg-[#16a34a]'
                              : m.status === 'Pending'
                              ? 'bg-amber-500'
                              : m.status === 'Rejected'
                              ? 'bg-[#dc2626]'
                              : 'bg-[#737373]'
                          }`}
                        />
                        {m.status}
                      </span>
                    </td>

                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      {m.status === 'Pending' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={processingMembershipId === m.id}
                            onClick={() => handleUpdateMemberStatus(m.id, 'Active')}
                            className="px-2.5 py-1 rounded-md text-[11px] font-semibold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] transition-colors cursor-pointer disabled:opacity-50"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={processingMembershipId === m.id}
                            onClick={() => handleUpdateMemberStatus(m.id, 'Rejected')}
                            className="px-2.5 py-1 rounded-md text-[11px] font-medium text-[#b91c1c] bg-white border border-[#dc2626]/25 hover:bg-[#dc2626]/[0.06] transition-colors cursor-pointer disabled:opacity-50"
                          >
                            Reject
                          </button>
                        </div>
                      ) : m.status === 'Active' ? (
                        <button
                          type="button"
                          disabled={processingMembershipId === m.id}
                          onClick={() => handleUpdateMemberStatus(m.id, 'Cancelled')}
                          className="px-2.5 py-1 rounded-md text-[11px] font-medium text-[#b91c1c] bg-white border border-[#dc2626]/25 hover:bg-[#dc2626]/[0.06] transition-colors cursor-pointer disabled:opacity-50"
                        >
                          Cancel pass
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={processingMembershipId === m.id}
                          onClick={() => handleUpdateMemberStatus(m.id, 'Active')}
                          className="px-2.5 py-1 rounded-md text-[11px] font-medium text-[#15803d] bg-white border border-[#16a34a]/25 hover:bg-[#16a34a]/[0.06] transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {m.status === 'Rejected' ? 'Approve' : 'Reactivate'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal for Creating / Editing Plan */}
      {isPlanModalOpen && editingPlan && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/45 backdrop-blur-[2px]"
          onClick={() => setIsPlanModalOpen(false)}
        >
          <div
            className="bg-white border border-neutral-900/[0.10] w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-xl p-5 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-neutral-900/[0.08] pb-3">
              <h3 className="text-[15px] font-semibold text-[#171717]">
                {editingPlan.id ? 'Edit membership plan' : 'Create membership plan'}
              </h3>
              <button
                type="button"
                onClick={() => setIsPlanModalOpen(false)}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[#737373] hover:text-[#171717] hover:bg-[#f4f4f5] cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>

            <form onSubmit={handleSavePlan} className="space-y-3.5 text-[12px]">
              <div>
                <label className="block text-[#525252] font-medium mb-1">Plan name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Gold VIP Pass"
                  value={editingPlan.name || ''}
                  onChange={(e) => setEditingPlan({ ...editingPlan, name: e.target.value })}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-[#525252] font-medium mb-1">Tagline</label>
                <input
                  type="text"
                  placeholder="e.g. Priority bookings and member rates"
                  value={editingPlan.tagline || ''}
                  onChange={(e) => setEditingPlan({ ...editingPlan, tagline: e.target.value })}
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#525252] font-medium mb-1">Price (₹)</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={editingPlan.price ?? 499}
                    onChange={(e) => setEditingPlan({ ...editingPlan, price: Number(e.target.value) })}
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>

                <div>
                  <label className="block text-[#525252] font-medium mb-1">Duration (days)</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={editingPlan.durationDays ?? 30}
                    onChange={(e) => setEditingPlan({ ...editingPlan, durationDays: Number(e.target.value) })}
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[#525252] font-medium mb-1">Gaming disc %</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={editingPlan.gamingDiscountPercent ?? 10}
                    onChange={(e) => setEditingPlan({ ...editingPlan, gamingDiscountPercent: Number(e.target.value) })}
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>

                <div>
                  <label className="block text-[#525252] font-medium mb-1">Snack disc %</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={editingPlan.snackDiscountPercent ?? 5}
                    onChange={(e) => setEditingPlan({ ...editingPlan, snackDiscountPercent: Number(e.target.value) })}
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>

                <div>
                  <label className="block text-[#525252] font-medium mb-1">Credits mult.</label>
                  <input
                    type="number"
                    step="0.05"
                    min="1"
                    value={editingPlan.bonusCreditsMultiplier ?? 1.1}
                    onChange={(e) => setEditingPlan({ ...editingPlan, bonusCreditsMultiplier: Number(e.target.value) })}
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[#525252] font-medium mb-1">Benefits (one per line)</label>
                <textarea
                  rows={3}
                  placeholder="10% Gaming Discount&#10;5% Snack Discount&#10;Priority Booking"
                  value={(editingPlan.benefits || []).join('\n')}
                  onChange={(e) =>
                    setEditingPlan({
                      ...editingPlan,
                      benefits: e.target.value.split('\n').filter((b) => b.trim().length > 0),
                    })
                  }
                  className="w-full bg-[#fafafa] border border-neutral-900/[0.12] rounded-lg p-3 text-[13px] text-[#171717] focus:outline-none focus:border-[#EAB308]/40 focus:bg-white"
                />
              </div>

              <label className="flex items-center justify-between p-3 rounded-lg bg-[#fafafa] border border-neutral-900/[0.08] cursor-pointer">
                <span className="font-medium text-[#171717]">Plan active</span>
                <input
                  type="checkbox"
                  checked={editingPlan.isActive ?? true}
                  onChange={(e) => setEditingPlan({ ...editingPlan, isActive: e.target.checked })}
                  className="w-4 h-4 accent-[#171717] cursor-pointer"
                />
              </label>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-900/[0.08]">
                <button
                  type="button"
                  onClick={() => setIsPlanModalOpen(false)}
                  className="h-9 px-4 rounded-lg text-[13px] font-medium text-[#525252] hover:text-[#171717] hover:bg-[#f4f4f5] border border-neutral-900/[0.10] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingPlan}
                  className="h-9 px-4 rounded-lg text-[13px] font-medium text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isSavingPlan ? 'Saving…' : 'Save plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
