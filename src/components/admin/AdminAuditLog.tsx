import React, { useState, useEffect, useCallback } from 'react';
import { Search, User, RefreshCw, Download, FileSpreadsheet, FileText, ShieldCheck } from 'lucide-react';
import { AuditLog } from '../../../shared/types';
import { adminApi } from '../../services/api';
import {
  formatDateIN,
  formatTime12hIN,
  formatDateTimeIN,
  exportToCSV,
  exportToExcel,
  exportToPDF
} from '../../utils/financeExport';

interface AdminAuditLogProps {
  currentUserName?: string;
}

const formatSnapshot = (val: any): string => {
  if (val === undefined || val === null) return '';
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return String(val);
  }
  if (typeof val === 'object') {
    const entries = Object.entries(val)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`);
    return entries.join(' · ');
  }
  return String(val);
};

export const AdminAuditLog: React.FC<AdminAuditLogProps> = ({ currentUserName }) => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [filterType, setFilterType] = useState('all');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(150);
  const [isLoading, setIsLoading] = useState(true);

  const loadLogs = useCallback(async () => {
    try {
      setIsLoading(true);
      const data = await adminApi.getAuditLogs(limit, filterType === 'financial' ? 'all' : filterType);
      setLogs(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to load audit logs:', err);
    } finally {
      setIsLoading(false);
    }
  }, [filterType, limit]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const filteredLogs = logs.filter((log: any) => {
    const entityType = (log.recordType || log.entityType || '').toLowerCase();
    const entityId = log.recordId || log.entityId || '';
    const act = (log.action || '').toUpperCase();

    if (filterType === 'financial') {
      const isFinancial =
        ['expense', 'recurring_expense', 'payment', 'daily_closing', 'financial_snapshot'].includes(entityType) ||
        act.includes('EXPENSE') ||
        act.includes('PAYMENT') ||
        act.includes('REFUND') ||
        act.includes('CLOSING') ||
        act.includes('SNAPSHOT') ||
        act.includes('OFFLINE_REVENUE');
      if (!isFinancial) return false;
    }

    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      act.toLowerCase().includes(q) ||
      (log.userName && log.userName.toLowerCase().includes(q)) ||
      (log.userId && log.userId.toLowerCase().includes(q)) ||
      entityType.includes(q) ||
      String(entityId).toLowerCase().includes(q) ||
      (log.reason && log.reason.toLowerCase().includes(q)) ||
      (log.oldValue && JSON.stringify(log.oldValue).toLowerCase().includes(q)) ||
      (log.newValue && JSON.stringify(log.newValue).toLowerCase().includes(q)) ||
      (log.ipAddress && log.ipAddress.toLowerCase().includes(q))
    );
  });

  const getActionTone = (action: string) => {
    const act = action.toUpperCase();
    if (act.includes('VOID') || act.includes('DELETE') || act.includes('CANCEL') || act.includes('REJECT') || act.includes('REFUND')) {
      return 'text-red-700';
    }
    if (act.includes('CREATE') || act.includes('CONFIRM') || act.includes('ACCEPT') || act.includes('CHECK_IN')) {
      return 'text-emerald-700';
    }
    if (act.includes('UPDATE') || act.includes('EDIT') || act.includes('REOPEN')) {
      return 'text-amber-700';
    }
    return 'text-slate-800';
  };

  const handleExport = (format: 'csv' | 'excel' | 'pdf') => {
    const meta = {
      title: 'Financial & System Audit History (Immutable Log)',
      subtitle: 'Read-only chronological record of all administrative and financial changes',
      dateRangeLabel: `Latest ${filteredLogs.length} entries`,
      generatedBy: currentUserName || 'Administrator'
    };
    const columns = [
      { key: 'timestamp', label: 'Date & Time (IST)', format: (v: string) => formatDateTimeIN(v) },
      { key: 'userName', label: 'Staff / Admin' },
      { key: 'userId', label: 'User ID' },
      { key: 'action', label: 'Action' },
      { key: 'recordType', label: 'Module', format: (v: any, r: any) => v || r.entityType || 'system' },
      { key: 'recordId', label: 'Record ID', format: (v: any, r: any) => v || r.entityId || '-' },
      { key: 'oldValue', label: 'Previous Value', format: (v: any) => formatSnapshot(v) || '-' },
      { key: 'newValue', label: 'New Value', format: (v: any) => formatSnapshot(v) || '-' },
      { key: 'reason', label: 'Reason', format: (v: any) => v || '-' },
      { key: 'ipAddress', label: 'IP / Session', format: (v: any) => v || '-' }
    ];
    if (format === 'csv') exportToCSV('nitro_audit_history', meta, columns, filteredLogs);
    else if (format === 'excel') exportToExcel('nitro_audit_history', meta, columns, filteredLogs);
    else exportToPDF(meta, columns, filteredLogs);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Financial Activity &amp; Audit History</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Read-only immutable trail capturing who made each financial or operational change, before/after values, reason, and IST timestamp.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => handleExport('pdf')}
            disabled={filteredLogs.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <FileText className="w-3.5 h-3.5" />
            PDF
          </button>
          <button
            type="button"
            onClick={() => handleExport('excel')}
            disabled={filteredLogs.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => handleExport('csv')}
            disabled={filteredLogs.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
        </div>
      </div>

      {/* Immutable Control Notice */}
      <div className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-600 flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
        <span>
          Audit logs are strictly read-only and cannot be edited or deleted by any staff account.
        </span>
      </div>

      {/* Filters & Search */}
      <div className="bg-white rounded-xl p-3 border border-slate-200 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search staff name, User ID, action, record ID, reason, or changed values..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full border border-slate-200 rounded-lg pl-9 pr-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-slate-400"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="border border-slate-200 bg-white rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none"
          >
            <option value="all">All Modules</option>
            <option value="financial">All Financial Activity</option>
            <option value="expense">Expenses</option>
            <option value="recurring_expense">Recurring Bills</option>
            <option value="payment">Payments &amp; Refunds</option>
            <option value="daily_closing">Daily Closing</option>
            <option value="booking">Bookings</option>
            <option value="equipment">Equipment Stations</option>
            <option value="pricing">Pricing</option>
            <option value="user">Users &amp; Staff</option>
            <option value="settings">Settings</option>
          </select>

          <select
            value={limit}
            onChange={(e) => setLimit(Number(e.target.value))}
            className="border border-slate-200 bg-white rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none"
          >
            <option value={50}>Last 50</option>
            <option value={150}>Last 150</option>
            <option value={300}>Last 300</option>
          </select>

          <button
            type="button"
            onClick={loadLogs}
            className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 cursor-pointer"
            title="Refresh audit logs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Audit Log Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600 border-collapse">
            <thead className="bg-slate-50/70 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[11px] font-semibold">
              <tr>
                <th className="py-3 px-4">Date &amp; Time (IST)</th>
                <th className="py-3 px-4">Person / User ID</th>
                <th className="py-3 px-4">Action &amp; Module</th>
                <th className="py-3 px-4">Previous → New Value</th>
                <th className="py-3 px-4">Reason &amp; Session</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading && filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-400">
                    Loading immutable audit history...
                  </td>
                </tr>
              ) : filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-400">
                    No audit records found matching your filters.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log: any) => {
                  const mod = log.recordType || log.entityType || 'system';
                  const recId = log.recordId || log.entityId || '';
                  const prevStr = formatSnapshot(log.oldValue);
                  const nextStr = formatSnapshot(log.newValue || log.details);

                  return (
                    <tr key={log.id} className="hover:bg-slate-50/70 align-top">
                      <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap">
                        <div className="font-semibold text-slate-900">{formatDateIN(log.timestamp)}</div>
                        <div className="text-[11px] text-slate-500">{formatTime12hIN(log.timestamp)}</div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                          <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{log.userName || 'System'}</span>
                        </div>
                        <div className="font-mono text-[10px] text-slate-400 mt-0.5">{log.userId || '—'}</div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className={`font-bold uppercase tracking-wide text-[11px] ${getActionTone(log.action || '')}`}>
                          {log.action}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          <span className="capitalize">{mod.replace(/_/g, ' ')}</span>
                          {recId && <span className="font-mono text-slate-400"> · {String(recId).slice(-14)}</span>}
                        </div>
                      </td>

                      <td className="py-3 px-4 max-w-md space-y-1">
                        {prevStr && (
                          <div className="text-[11px] text-red-700 font-mono break-words">
                            <span className="font-sans font-semibold text-slate-500">Prev: </span>
                            {prevStr.slice(0, 180)}
                          </div>
                        )}
                        {nextStr ? (
                          <div className="text-[11px] text-slate-800 font-mono break-words">
                            <span className="font-sans font-semibold text-slate-500">New: </span>
                            {nextStr.slice(0, 220)}
                          </div>
                        ) : (
                          !prevStr && <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-3 px-4 max-w-[220px]">
                        {log.reason ? (
                          <div className="text-xs font-medium text-slate-800 break-words">{log.reason}</div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                        {(log.ipAddress || log.deviceInfo) && (
                          <div className="font-mono text-[10px] text-slate-400 mt-1 truncate" title={log.deviceInfo || log.ipAddress}>
                            {log.ipAddress ? `IP: ${log.ipAddress}` : ''}
                            {log.ipAddress && log.deviceInfo ? ' · ' : ''}
                            {log.deviceInfo ? log.deviceInfo.slice(0, 36) : ''}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
