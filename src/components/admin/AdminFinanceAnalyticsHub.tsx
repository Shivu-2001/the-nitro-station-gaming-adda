import React, { useEffect, useState } from 'react';
import { Activity, BarChart3, FileSpreadsheet } from 'lucide-react';
import { AdminBusinessAnalysis } from './AdminBusinessAnalysis';
import { AdminProfitLoss } from './AdminProfitLoss';
import { AdminReports } from './AdminReports';

export type FinanceAnalyticsSubTab = 'analysis' | 'pnl' | 'reports';

interface AdminFinanceAnalyticsHubProps {
  currentUserName?: string;
  userPermissions: string[];
  initialSubTab?: FinanceAnalyticsSubTab;
}

export const AdminFinanceAnalyticsHub: React.FC<AdminFinanceAnalyticsHubProps> = ({
  currentUserName,
  userPermissions,
  initialSubTab = 'analysis'
}) => {
  const canViewPnL = userPermissions.includes('*') || userPermissions.includes('VIEW_PNL');
  const canViewReports = userPermissions.includes('*') || userPermissions.includes('VIEW_REPORTS');

  const resolveAllowedTab = (tab: FinanceAnalyticsSubTab): FinanceAnalyticsSubTab => {
    if (tab === 'reports' && canViewReports) return 'reports';
    if ((tab === 'analysis' || tab === 'pnl') && canViewPnL) return tab;
    if (canViewPnL) return 'analysis';
    if (canViewReports) return 'reports';
    return 'analysis';
  };

  const [subTab, setSubTab] = useState<FinanceAnalyticsSubTab>(() =>
    resolveAllowedTab(initialSubTab)
  );

  useEffect(() => {
    setSubTab(resolveAllowedTab(initialSubTab));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSubTab, canViewPnL, canViewReports]);

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 pt-5 pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              Analytics &amp; Financial Reports
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Unified view for business health analysis, profit &amp; loss statements, and downloadable financial reports.
            </p>
          </div>
        </div>

        <div className="px-5 border-t border-slate-100 bg-slate-50/50 flex items-center gap-1 overflow-x-auto no-scrollbar">
          {canViewPnL && (
            <>
              <button
                type="button"
                onClick={() => setSubTab('analysis')}
                className={`inline-flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-slate-900 ${
                  subTab === 'analysis'
                    ? 'border-slate-900 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Activity className="w-4 h-4" />
                <span>Business Analysis</span>
              </button>
              <button
                type="button"
                onClick={() => setSubTab('pnl')}
                className={`inline-flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-slate-900 ${
                  subTab === 'pnl'
                    ? 'border-slate-900 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Profit &amp; Loss (P&amp;L)</span>
              </button>
            </>
          )}
          {canViewReports && (
            <button
              type="button"
              onClick={() => setSubTab('reports')}
              className={`inline-flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-slate-900 ${
                subTab === 'reports'
                  ? 'border-slate-900 text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>Financial Reports</span>
            </button>
          )}
        </div>
      </div>

      {subTab === 'analysis' && canViewPnL && (
        <AdminBusinessAnalysis currentUserName={currentUserName} />
      )}
      {subTab === 'pnl' && canViewPnL && (
        <AdminProfitLoss currentUserName={currentUserName} />
      )}
      {subTab === 'reports' && canViewReports && (
        <AdminReports
          currentUserName={currentUserName}
          canExportAll={userPermissions.includes('*') || userPermissions.includes('EXPORT_REPORTS')}
        />
      )}
    </div>
  );
};
