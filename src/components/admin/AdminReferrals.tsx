import React, { useState, useEffect } from 'react';
import { Search, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { api } from '../../services/api';
import { ReferralSettings, ReferralRecord, AbuseFlagItem } from '../../../shared/types';
import { formatDateIN } from '../../utils/financeExport';
import { AdminTableSkeleton } from '../ui/skeleton';

export const AdminReferrals: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [dashboardData, setDashboardData] = useState<{
    totalReferrals: number;
    successfulReferrals: number;
    pendingReferrals: number;
    conversionRatePercent: number;
    totalCreditsIssued: number;
    topReferrers: Array<{
      rank: number;
      name: string;
      phone: string;
      code: string;
      successfulCount: number;
      creditsEarned: number;
    }>;
    referralsHistory: ReferralRecord[];
    settings: ReferralSettings;
    abuseFlags?: AbuseFlagItem[];
    flaggedCount?: number;
  } | null>(null);

  const [settingsForm, setSettingsForm] = useState<Partial<ReferralSettings>>({
    enabled: true,
    referrerCredits: 150,
    referredCredits: 100,
    monthlyLimitPerCustomer: 0,
    leaderboardEnabled: true,
    allowStackingWithMembership: false,
  });

  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [searchTerm, setSearchFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.adminGetReferralDashboard();
      setDashboardData(data);
      if (data?.settings) {
        setSettingsForm(data.settings);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load referral dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingSettings(true);
    setSuccessMsg(null);
    setError(null);
    try {
      const updated = await api.adminUpdateReferralSettings(settingsForm);
      setSettingsForm(updated);
      setSuccessMsg('Referral settings updated.');
      setTimeout(() => setSuccessMsg(null), 4000);
      loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to save settings.');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const filteredHistory = (dashboardData?.referralsHistory || []).filter((r) => {
    const matchesSearch =
      r.referredName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.referrerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.referrerCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.referredPhone.includes(searchTerm) ||
      r.referrerPhone.includes(searchTerm);

    const matchesStatus = statusFilter === 'all' || r.status.toLowerCase() === statusFilter.toLowerCase();
    return matchesSearch && matchesStatus;
  });

  if (loading && !dashboardData) {
    return <AdminTableSkeleton />;
  }

  const inputClass =
    'w-full h-9 bg-[#fafafa] border border-neutral-900/[0.12] rounded-lg px-3 text-[13px] text-[#171717] font-mono tabular-nums focus:outline-none focus:border-[#EAB308]/40 focus:bg-white transition-colors';

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[20px] font-semibold text-[#171717] tracking-[-0.02em]">
            Referrals
          </h1>
          <p className="text-[13px] text-[#737373] mt-0.5">
            Referral codes, credit rewards, anti-fraud limits, and conversion history.
          </p>
        </div>

        <button
          type="button"
          onClick={loadData}
          className="h-9 px-3.5 rounded-lg text-[13px] font-medium text-[#525252] bg-white hover:bg-[#f4f4f5] border border-neutral-900/[0.10] flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>Refresh</span>
        </button>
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
          <span className="text-[12px] text-[#737373] block">Total referrals</span>
          <div className="text-[22px] font-semibold text-[#171717] tabular-nums tracking-[-0.02em] mt-1">
            {dashboardData?.totalReferrals || 0}
          </div>
          <span className="text-[11px] text-[#737373]">Invitations linked</span>
        </div>

        <div className="p-4">
          <span className="text-[12px] text-[#737373] block">Successful</span>
          <div className="text-[22px] font-semibold text-[#16a34a] tabular-nums tracking-[-0.02em] mt-1">
            {dashboardData?.successfulReferrals || 0}
          </div>
          <span className="text-[11px] text-[#737373]">Completed 1st session</span>
        </div>

        <div className="p-4">
          <span className="text-[12px] text-[#737373] block">Pending</span>
          <div className="text-[22px] font-semibold text-[#b45309] tabular-nums tracking-[-0.02em] mt-1">
            {dashboardData?.pendingReferrals || 0}
          </div>
          <span className="text-[11px] text-[#737373]">Awaiting 1st booking</span>
        </div>

        <div className="p-4">
          <span className="text-[12px] text-[#737373] block">Conversion rate</span>
          <div className="text-[22px] font-semibold text-[#171717] tabular-nums tracking-[-0.02em] mt-1">
            {dashboardData?.conversionRatePercent || 0}%
          </div>
          <span className="text-[11px] text-[#737373]">Pending → paid session</span>
        </div>

        <div className="p-4 col-span-2 md:col-span-1">
          <span className="text-[12px] text-[#737373] block">Credits issued</span>
          <div className="text-[22px] font-semibold text-[#171717] tabular-nums tracking-[-0.02em] mt-1">
            {(dashboardData?.totalCreditsIssued || 0).toLocaleString('en-IN')}
          </div>
          <span className="text-[11px] text-[#737373]">Nitro credits awarded</span>
        </div>
      </div>

      {/* Program Configuration */}
      <section className="bg-white rounded-xl border border-neutral-900/[0.08] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-neutral-900/[0.07]">
          <h2 className="font-display text-[14px] font-semibold text-[#171717]">Program rules</h2>
          <span className="text-[12px] text-[#737373]">Server-enforced anti-fraud active</span>
        </div>

        <form onSubmit={handleSaveSettings} className="grid grid-cols-1 md:grid-cols-3 gap-4 text-[12px]">
          <label className="flex items-center justify-between p-3 rounded-lg bg-[#fafafa] border border-neutral-900/[0.08] cursor-pointer">
            <div>
              <span className="font-medium text-[#171717] block">Program active</span>
              <span className="text-[11px] text-[#737373]">Enable or pause referrals</span>
            </div>
            <input
              type="checkbox"
              checked={settingsForm.enabled ?? true}
              onChange={(e) => setSettingsForm({ ...settingsForm, enabled: e.target.checked })}
              className="w-4 h-4 accent-[#171717] cursor-pointer"
            />
          </label>

          <div>
            <label className="block text-[#525252] font-medium mb-1">Referrer reward (existing)</label>
            <div className="relative">
              <input
                type="number"
                min="0"
                value={settingsForm.referrerCredits ?? 150}
                onChange={(e) => setSettingsForm({ ...settingsForm, referrerCredits: Number(e.target.value) })}
                className={`${inputClass} pr-16`}
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-[#737373]">credits</span>
            </div>
          </div>

          <div>
            <label className="block text-[#525252] font-medium mb-1">Friend reward (new guest)</label>
            <div className="relative">
              <input
                type="number"
                min="0"
                value={settingsForm.referredCredits ?? 100}
                onChange={(e) => setSettingsForm({ ...settingsForm, referredCredits: Number(e.target.value) })}
                className={`${inputClass} pr-16`}
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-[#737373]">credits</span>
            </div>
          </div>

          <label className="flex items-center justify-between p-3 rounded-lg bg-[#fafafa] border border-neutral-900/[0.08] cursor-pointer">
            <div>
              <span className="font-medium text-[#171717] block">Public leaderboard</span>
              <span className="text-[11px] text-[#737373]">Show top referrers in My Account</span>
            </div>
            <input
              type="checkbox"
              checked={settingsForm.leaderboardEnabled ?? true}
              onChange={(e) => setSettingsForm({ ...settingsForm, leaderboardEnabled: e.target.checked })}
              className="w-4 h-4 accent-[#171717] cursor-pointer"
            />
          </label>

          <div>
            <label className="block text-[#525252] font-medium mb-1">Monthly limit per guest (0 = unlimited)</label>
            <input
              type="number"
              min="0"
              value={settingsForm.monthlyLimitPerCustomer ?? 0}
              onChange={(e) => setSettingsForm({ ...settingsForm, monthlyLimitPerCustomer: Number(e.target.value) })}
              className={inputClass}
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={isSavingSettings}
              className="w-full h-9 rounded-lg text-[13px] font-medium text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] transition-colors cursor-pointer disabled:opacity-50"
            >
              {isSavingSettings ? 'Saving…' : 'Save rules'}
            </button>
          </div>
        </form>
      </section>

      {/* Trust & Abuse Flags */}
      <section className="bg-white rounded-xl border border-neutral-900/[0.08] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-neutral-900/[0.07]">
          <div className="flex items-center gap-2">
            {(dashboardData?.abuseFlags?.length || 0) > 0 ? (
              <ShieldAlert className="w-4 h-4 text-[#dc2626]" strokeWidth={1.75} />
            ) : (
              <ShieldCheck className="w-4 h-4 text-[#16a34a]" strokeWidth={1.75} />
            )}
            <h2 className="font-display text-[14px] font-semibold text-[#171717]">
              Trust &amp; Abuse Flags
            </h2>
          </div>
          <span className="text-[12px] text-[#737373] tabular-nums">
            {dashboardData?.abuseFlags?.length || 0} active flag{(dashboardData?.abuseFlags?.length || 0) === 1 ? '' : 's'} · Rewards unlock only at desk QR check-in
          </span>
        </div>

        {(dashboardData?.abuseFlags || []).length === 0 ? (
          <p className="text-[12px] text-[#525252] py-2">
            No suspicious referral bursts, unconverted invite farms, repeat no-shows, or rapid cancellation patterns detected.
          </p>
        ) : (
          <div className="divide-y divide-neutral-900/[0.06]">
            {(dashboardData?.abuseFlags || []).map((flag) => (
              <div key={flag.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px]">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        flag.severity === 'high'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {flag.severity === 'high' ? 'High risk' : 'Watch'}
                    </span>
                    <span className="font-semibold text-[#171717]">{flag.customerName}</span>
                    <span className="font-mono text-[11px] text-[#737373]">{flag.customerPhone}</span>
                    {flag.referralCode && (
                      <span className="font-mono text-[11px] text-[#b45309]">{flag.referralCode}</span>
                    )}
                    {flag.isBlocked && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-900 text-white">
                        Bookings Blocked
                      </span>
                    )}
                  </div>
                  <p className="text-[12px] text-[#525252]">{flag.reason}</p>
                </div>
                <span className="font-mono text-[11px] text-[#737373] tabular-nums shrink-0">
                  {flag.count} event{flag.count === 1 ? '' : 's'}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Top Referrers & History */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Top Referrers */}
        <section className="bg-white rounded-xl border border-neutral-900/[0.08] p-5 space-y-3">
          <h2 className="font-display text-[14px] font-semibold text-[#171717]">Top referrers</h2>

          {(dashboardData?.topReferrers || []).length === 0 ? (
            <p className="text-[12px] text-[#737373] py-6 text-center">No referral conversions yet.</p>
          ) : (
            <div className="divide-y divide-neutral-900/[0.06]">
              {(dashboardData?.topReferrers || []).slice(0, 5).map((item) => (
                <div key={item.rank} className="py-2.5 flex items-center justify-between text-[12px]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-md flex items-center justify-center font-mono text-[11px] font-semibold shrink-0 ${
                        item.rank === 1
                          ? 'bg-[#FACC15] text-[#0F172A] font-semibold'
                          : 'bg-[#f4f4f5] text-[#525252]'
                      }`}
                    >
                      #{item.rank}
                    </span>
                    <div className="min-w-0">
                      <span className="font-medium text-[#171717] block truncate">{item.name}</span>
                      <span className="text-[11px] font-mono text-[#737373]">{item.code}</span>
                    </div>
                  </div>

                  <div className="text-right font-mono tabular-nums shrink-0 pl-2">
                    <span className="font-medium text-[#171717] block">{item.successfulCount} refs</span>
                    <span className="text-[11px] text-[#b45309]">+{item.creditsEarned} pts</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Full Referral History */}
        <section className="lg:col-span-2 bg-white rounded-xl border border-neutral-900/[0.08] overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-900/[0.08] flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-[14px] font-semibold text-[#171717]">Referral history</h2>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#737373] absolute left-2.5 top-1/2 -translate-y-1/2" strokeWidth={1.75} />
                <input
                  type="text"
                  placeholder="Search code or guest…"
                  value={searchTerm}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  className="h-8 bg-[#fafafa] border border-neutral-900/[0.10] rounded-lg pl-8 pr-3 text-[12px] text-[#171717] placeholder:text-[#737373] focus:outline-none focus:border-[#EAB308]/40 focus:bg-white"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 bg-[#fafafa] border border-neutral-900/[0.10] rounded-lg px-2.5 text-[12px] text-[#171717] focus:outline-none focus:border-[#EAB308]/40"
              >
                <option value="all">All statuses</option>
                <option value="pending">Pending</option>
                <option value="successful">Successful</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12px]">
              <thead className="bg-[#fafafa] border-b border-neutral-900/[0.07] text-[#737373] text-[11px] font-medium">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Referred guest</th>
                  <th className="px-4 py-2.5 font-medium">Referrer</th>
                  <th className="px-4 py-2.5 font-medium">Code</th>
                  <th className="px-4 py-2.5 font-medium">Date</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-5 py-2.5 font-medium text-right">Credits</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-900/[0.06]">
                {filteredHistory.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-[#737373]">
                      No referral records match your filter.
                    </td>
                  </tr>
                ) : (
                  filteredHistory.map((ref) => (
                    <tr key={ref.id} className="hover:bg-[#fafafa] transition-colors">
                      <td className="px-5 py-3">
                        <span className="font-medium text-[#171717] block">{ref.referredName}</span>
                        <span className="text-[11px] font-mono text-[#737373]">{ref.referredPhone}</span>
                      </td>

                      <td className="px-4 py-3">
                        <span className="font-medium text-[#525252] block">{ref.referrerName}</span>
                        <span className="text-[11px] font-mono text-[#737373]">{ref.referrerPhone}</span>
                      </td>

                      <td className="px-4 py-3 font-mono font-medium text-[#b45309]">{ref.referrerCode}</td>

                      <td className="px-4 py-3 font-mono text-[11px] text-[#737373] tabular-nums">
                        {formatDateIN(ref.registeredAt)}
                      </td>

                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#171717]">
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              ref.status === 'Rewarded' || ref.status === 'Successful'
                                ? 'bg-[#16a34a]'
                                : 'bg-[#d97706]'
                            }`}
                          />
                          {ref.status}
                        </span>
                      </td>

                      <td className="px-5 py-3 text-right font-mono font-medium text-[#171717] tabular-nums">
                        +{ref.referrerCreditsEarned + ref.referredCreditsEarned} pts
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
