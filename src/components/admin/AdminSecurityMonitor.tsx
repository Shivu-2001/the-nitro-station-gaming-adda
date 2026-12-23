import React, { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Database,
  HardDriveDownload,
  KeyRound,
  Lock,
  MonitorSmartphone,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  XCircle,
} from 'lucide-react';
import { adminApi } from '../../services/api';
import { SecurityEvent, SecurityMonitoringOverview, User } from '../../../shared/types';
import { formatDateTimeIN } from '../../utils/financeExport';

interface AdminSecurityMonitorProps {
  currentUser: User;
  userPermissions: string[];
  onUserUpdated?: () => void;
}

interface BackupEntry {
  id: string;
  fileName: string;
  reason: string;
  createdBy: string;
  createdAt: string;
  sizeBytes: number;
  sha256: string;
  recordCounts: {
    bookings: number;
    customers: number;
    payments: number;
    expenses: number;
    users: number;
  };
  verifiedAt?: string;
  integrityStatus: 'verified' | 'unverified' | 'corrupted';
}

type SecuritySubTab = 'overview' | 'mfa' | 'sessions' | 'backups';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateTime(iso?: string): string {
  return formatDateTimeIN(iso);
}

export const AdminSecurityMonitor: React.FC<AdminSecurityMonitorProps> = ({
  currentUser,
  userPermissions,
  onUserUpdated,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<SecuritySubTab>('overview');
  const [overview, setOverview] = useState<SecurityMonitoringOverview | null>(null);
  const [backups, setBackups] = useState<BackupEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Event stream filters
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  // MFA enrollment state
  const [mfaEnabled, setMfaEnabled] = useState<boolean>(Boolean(currentUser?.mfaEnabled));
  const [mfaSetupData, setMfaSetupData] = useState<{
    secret: string;
    otpauthUrl: string;
    qrDataUrl: string;
  } | null>(null);
  const [mfaConfirmCode, setMfaConfirmCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [disablePassword, setDisablePassword] = useState('');
  const [disableCode, setDisableCode] = useState('');
  const [isMfaBusy, setIsMfaBusy] = useState(false);

  // Self password rotation state
  const [currPw, setCurrPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [isChangingPw, setIsChangingPw] = useState(false);

  // Backup action state
  const [backupReason, setBackupReason] = useState('');
  const [isBackupBusy, setIsBackupBusy] = useState<string | null>(null);
  const [restoreTestResult, setRestoreTestResult] = useState<{
    backupId: string;
    message: string;
    recordCounts: Record<string, number>;
  } | null>(null);

  const canManageSecurity = useMemo(() => {
    const role = currentUser?.role;
    return (
      role === 'admin' ||
      userPermissions.includes('*') ||
      userPermissions.includes('MANAGE_SECURITY_SETTINGS')
    );
  }, [currentUser?.role, userPermissions]);

  useEffect(() => {
    setMfaEnabled(Boolean(currentUser?.mfaEnabled));
  }, [currentUser?.mfaEnabled]);

  const loadData = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setIsLoading(true);
        else setIsRefreshing(true);

        const [monitorData, backupData] = await Promise.all([
          adminApi.getSecurityMonitor(),
          canManageSecurity ? adminApi.listBackups().catch(() => []) : Promise.resolve([]),
        ]);

        setOverview(monitorData);
        setBackups(Array.isArray(backupData) ? backupData : []);
      } catch (err: any) {
        setFeedback({ type: 'error', text: err.message || 'Unable to load security telemetry.' });
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [canManageSecurity]
  );

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const filteredEvents = useMemo<SecurityEvent[]>(() => {
    const list = overview?.recentEvents || [];
    return list.filter((ev) => {
      if (severityFilter !== 'all' && ev.severity !== severityFilter) return false;
      if (categoryFilter !== 'all' && ev.category !== categoryFilter) return false;
      return true;
    });
  }, [overview?.recentEvents, severityFilter, categoryFilter]);

  const handleStartMfa = async () => {
    try {
      setIsMfaBusy(true);
      setFeedback(null);
      setRecoveryCodes(null);
      const data = await adminApi.startMfaSetup();
      const qrDataUrl = await QRCode.toDataURL(data.otpauthUrl, {
        width: 220,
        margin: 2,
        color: { dark: '#0F172A', light: '#FFFFFF' },
      });
      setMfaSetupData({
        secret: data.secret,
        otpauthUrl: data.otpauthUrl,
        qrDataUrl,
      });
      setMfaConfirmCode('');
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to start MFA enrollment.' });
    } finally {
      setIsMfaBusy(false);
    }
  };

  const handleConfirmMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaConfirmCode.trim()) return;
    try {
      setIsMfaBusy(true);
      setFeedback(null);
      const res = await adminApi.confirmMfaSetup(mfaConfirmCode.trim());
      setMfaEnabled(true);
      setMfaSetupData(null);
      setMfaConfirmCode('');
      setRecoveryCodes(res.recoveryCodes || []);
      setFeedback({
        type: 'success',
        text: 'Authenticator MFA is now active. Save your recovery codes in a safe place.',
      });
      onUserUpdated?.();
      loadData(true);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Verification code did not match.' });
    } finally {
      setIsMfaBusy(false);
    }
  };

  const handleDisableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disablePassword || !disableCode.trim()) return;
    try {
      setIsMfaBusy(true);
      setFeedback(null);
      await adminApi.disableMfa(disablePassword, disableCode.trim());
      setMfaEnabled(false);
      setDisablePassword('');
      setDisableCode('');
      setRecoveryCodes(null);
      setFeedback({ type: 'success', text: 'Two-step verification disabled for your account.' });
      onUserUpdated?.();
      loadData(true);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Could not disable MFA.' });
    } finally {
      setIsMfaBusy(false);
    }
  };

  const handleChangeOwnPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPw !== confirmPw) {
      setFeedback({ type: 'error', text: 'New password and confirmation do not match.' });
      return;
    }
    try {
      setIsChangingPw(true);
      setFeedback(null);
      await adminApi.changePassword(currPw, newPw);
      setCurrPw('');
      setNewPw('');
      setConfirmPw('');
      setFeedback({
        type: 'success',
        text: 'Password updated. All other active administrator sessions were automatically signed out.',
      });
      loadData(true);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Unable to change password.' });
    } finally {
      setIsChangingPw(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    try {
      setFeedback(null);
      await adminApi.revokeSession(sessionId);
      setFeedback({ type: 'success', text: 'Administrator session revoked immediately.' });
      loadData(true);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to revoke session.' });
    }
  };

  const handleCreateBackup = async () => {
    try {
      setIsBackupBusy('create');
      setFeedback(null);
      await adminApi.createBackup(backupReason.trim() || 'Manual Admin Snapshot');
      setBackupReason('');
      setFeedback({ type: 'success', text: 'Verified SHA-256 database snapshot created.' });
      loadData(true);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Backup creation failed.' });
    } finally {
      setIsBackupBusy(null);
    }
  };

  const handleVerifyBackup = async (id: string) => {
    try {
      setIsBackupBusy(`verify_${id}`);
      setFeedback(null);
      const res = await adminApi.verifyBackup(id);
      setFeedback({
        type: res.valid ? 'success' : 'error',
        text: res.message || (res.valid ? 'Checksum verified.' : 'Integrity mismatch detected.'),
      });
      loadData(true);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Backup verification failed.' });
    } finally {
      setIsBackupBusy(null);
    }
  };

  const handleTestRestore = async (id: string) => {
    try {
      setIsBackupBusy(`restore_${id}`);
      setFeedback(null);
      const res = await adminApi.testRestoreBackup(id);
      setRestoreTestResult({
        backupId: id,
        message: res.message,
        recordCounts: res.recordCounts || {},
      });
      setFeedback({
        type: res.ok ? 'success' : 'error',
        text: res.message || 'Dry-run restore check completed.',
      });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Dry-run restore test failed.' });
    } finally {
      setIsBackupBusy(null);
    }
  };

  const copyText = (value: string, label: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(value).then(() => {
        setFeedback({ type: 'success', text: `${label} copied to clipboard.` });
      });
    }
  };

  const severityBadgeClass = (sev: SecurityEvent['severity']) => {
    switch (sev) {
      case 'critical':
        return 'bg-rose-100 text-rose-800 border-rose-200';
      case 'high':
        return 'bg-orange-100 text-orange-800 border-orange-200';
      case 'warning':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A]">
            Security &amp; Backups
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Authentication controls, two-step verification, active sessions, threat events, and
            tamper-evident backups.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={isRefreshing}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-[#0F172A] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          {canManageSecurity && (
            <button
              type="button"
              onClick={handleCreateBackup}
              disabled={isBackupBusy === 'create'}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#FACC15] px-3.5 text-sm font-semibold text-[#0F172A] shadow-xs transition-colors hover:bg-[#EAB308] disabled:opacity-50 cursor-pointer"
            >
              <HardDriveDownload className="h-4 w-4" />
              <span>{isBackupBusy === 'create' ? 'Creating...' : 'Create Backup'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-medium opacity-70 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Security Posture</span>
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-[#0F172A]">
              {overview ? `${overview.postureScore}%` : '—'}
            </span>
            {overview && (
              <span
                className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold capitalize ${
                  overview.status === 'healthy'
                    ? 'bg-emerald-50 text-emerald-700'
                    : overview.status === 'attention'
                    ? 'bg-amber-50 text-amber-700'
                    : 'bg-rose-50 text-rose-700'
                }`}
              >
                {overview.status}
              </span>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Active Sessions</span>
            <MonitorSmartphone className="h-4 w-4 text-slate-500" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#0F172A]">
            {overview ? overview.activeSessionsCount : '—'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Failed Logins (24h)</span>
            <Lock className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#0F172A]">
            {overview ? overview.failedLogins24h : '—'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Rate-Limit Blocks</span>
            <ShieldAlert className="h-4 w-4 text-rose-600" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#0F172A]">
            {overview ? overview.rateLimitBlocks24h : '—'}
          </div>
        </div>

        <div className="col-span-2 rounded-xl border border-slate-200 bg-white p-4 lg:col-span-1">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>MFA Adoption</span>
            <Smartphone className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#0F172A]">
            {overview
              ? `${overview.mfaAdoption.enabledCount}/${overview.mfaAdoption.totalActiveAdmins}`
              : '—'}
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3">
        {[
          { id: 'overview' as SecuritySubTab, label: 'Security Checks', icon: Shield },
          { id: 'mfa' as SecuritySubTab, label: 'MFA & Password', icon: KeyRound },
          { id: 'sessions' as SecuritySubTab, label: 'Sessions & Events', icon: MonitorSmartphone },
          { id: 'backups' as SecuritySubTab, label: 'Backups & Recovery', icon: Database },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
              className={`inline-flex h-9 items-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0F172A] text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 hover:text-[#0F172A]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {isLoading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading security status...
        </div>
      ) : (
        <>
          {/* TAB 1: OVERVIEW & CHECKS */}
          {activeSubTab === 'overview' && overview && (
            <div className="grid gap-6 lg:grid-cols-3">
              <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#0F172A]">
                      Active Security Controls
                    </h2>
                    <p className="text-xs text-slate-500">
                      Live server-side verification across authentication, sessions, secrets, and
                      backups.
                    </p>
                  </div>
                  <span className="font-mono text-xs text-slate-400">
                    Updated {formatDateTime(overview.lastAuditAt)}
                  </span>
                </div>

                <div className="mt-4 divide-y divide-slate-100">
                  {overview.checks.map((chk) => (
                    <div key={chk.id} className="flex items-start justify-between gap-4 py-3.5">
                      <div className="flex items-start gap-3">
                        {chk.status === 'pass' ? (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        ) : (
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                        )}
                        <div>
                          <div className="text-sm font-semibold text-[#0F172A]">{chk.label}</div>
                          <div className="mt-0.5 text-xs text-slate-600">{chk.detail}</div>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase ${
                          chk.status === 'pass'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {chk.status === 'pass' ? 'Verified' : 'Action Recommended'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                <h2 className="font-display text-base font-bold text-[#0F172A]">
                  Quick Posture Summary
                </h2>
                <div className="space-y-3 text-sm">
                  <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3.5 py-2.5">
                    <span className="text-slate-600">Suspicious Alerts (24h)</span>
                    <span className="font-mono font-semibold text-[#0F172A]">
                      {overview.suspiciousEvents24h}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3.5 py-2.5">
                    <span className="text-slate-600">Critical Security Events</span>
                    <span className="font-mono font-semibold text-[#0F172A]">
                      {overview.criticalAlertsCount}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3.5 py-2.5">
                    <span className="text-slate-600">Verified Backups</span>
                    <span className="font-mono font-semibold text-[#0F172A]">
                      {overview.backupsCount}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3.5 py-2.5">
                    <span className="text-slate-600">Latest Backup</span>
                    <span className="font-mono text-xs text-slate-700">
                      {formatDateTime(overview.latestBackupAt)}
                    </span>
                  </div>
                </div>

                {!mfaEnabled && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                    <div className="font-semibold">Protect your admin account with MFA</div>
                    <p className="mt-1 leading-relaxed text-amber-800">
                      Two-step verification is not yet active on your login. Enable Google
                      Authenticator or any TOTP app in 60 seconds.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveSubTab('mfa')}
                      className="mt-2.5 inline-flex h-8 items-center rounded-lg bg-[#0F172A] px-3 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                    >
                      Set up Authenticator MFA
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: MFA & PASSWORD */}
          {activeSubTab === 'mfa' && (
            <div className="grid gap-6 lg:grid-cols-2">
              {/* TOTP MFA Card */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#0F172A]">
                      Two-Step Verification (TOTP MFA)
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Works with Google Authenticator, Microsoft Authenticator, Authy, or 1Password.
                    </p>
                  </div>
                  <span
                    className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                      mfaEnabled
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {mfaEnabled ? 'Enabled' : 'Not enabled'}
                  </span>
                </div>

                {recoveryCodes && recoveryCodes.length > 0 && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                        One-Time Recovery Codes (Save Now)
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText(recoveryCodes.join('\n'), 'Recovery codes')}
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copy all
                      </button>
                    </div>
                    <p className="text-xs text-emerald-800">
                      Each code works once if you lose access to your authenticator app. They will
                      not be shown again.
                    </p>
                    <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                      {recoveryCodes.map((code) => (
                        <div
                          key={code}
                          className="rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 text-center font-semibold text-[#0F172A]"
                        >
                          {code}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {!mfaEnabled ? (
                  mfaSetupData ? (
                    <form onSubmit={handleConfirmMfa} className="space-y-4">
                      <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <img
                          src={mfaSetupData.qrDataUrl}
                          alt="Authenticator setup QR code"
                          className="h-44 w-44 rounded-lg border border-slate-200 bg-white p-2"
                        />
                        <div className="text-center">
                          <div className="text-xs text-slate-500">Manual setup key</div>
                          <div className="mt-1 inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1 font-mono text-xs font-semibold text-[#0F172A]">
                            <span>{mfaSetupData.secret}</span>
                            <button
                              type="button"
                              onClick={() => copyText(mfaSetupData.secret, 'Secret key')}
                              className="text-slate-400 hover:text-[#0F172A] cursor-pointer"
                              aria-label="Copy secret key"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="mfa-confirm-code"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Enter the 6-digit code shown in your app
                        </label>
                        <input
                          id="mfa-confirm-code"
                          type="text"
                          required
                          value={mfaConfirmCode}
                          onChange={(e) => setMfaConfirmCode(e.target.value)}
                          placeholder="000000"
                          className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm tracking-widest text-[#0F172A] focus:border-[#EAB308] focus:outline-none focus:ring-2 focus:ring-[#FACC15]/30"
                        />
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="submit"
                          disabled={isMfaBusy}
                          className="inline-flex h-9 items-center rounded-lg bg-[#FACC15] px-4 text-sm font-semibold text-[#0F172A] hover:bg-[#EAB308] disabled:opacity-50 cursor-pointer"
                        >
                          {isMfaBusy ? 'Verifying...' : 'Confirm & Enable MFA'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setMfaSetupData(null)}
                          className="inline-flex h-9 items-center rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="space-y-3 pt-1">
                      <p className="text-sm text-slate-600">
                        Protect Super Admin and financial modules by requiring a time-based 6-digit
                        code at sign-in.
                      </p>
                      <button
                        type="button"
                        onClick={handleStartMfa}
                        disabled={isMfaBusy}
                        className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#FACC15] px-4 text-sm font-semibold text-[#0F172A] hover:bg-[#EAB308] disabled:opacity-50 cursor-pointer"
                      >
                        <Smartphone className="h-4 w-4" />
                        <span>{isMfaBusy ? 'Generating QR...' : 'Enable Authenticator MFA'}</span>
                      </button>
                    </div>
                  )
                ) : (
                  <form
                    onSubmit={handleDisableMfa}
                    className="space-y-3 border-t border-slate-100 pt-4"
                  >
                    <div className="text-xs font-semibold text-slate-700">
                      Disable MFA (requires password + current authenticator code)
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <input
                        type="password"
                        required
                        autoComplete="current-password"
                        value={disablePassword}
                        onChange={(e) => setDisablePassword(e.target.value)}
                        placeholder="Current password"
                        className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#0F172A] focus:border-[#EAB308] focus:outline-none"
                      />
                      <input
                        type="text"
                        required
                        value={disableCode}
                        onChange={(e) => setDisableCode(e.target.value)}
                        placeholder="6-digit code or recovery code"
                        className="h-9 rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-[#0F172A] focus:border-[#EAB308] focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={isMfaBusy}
                      className="inline-flex h-9 items-center rounded-lg border border-rose-300 bg-rose-50 px-3.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                    >
                      {isMfaBusy ? 'Updating...' : 'Disable two-step verification'}
                    </button>
                  </form>
                )}
              </div>

              {/* Password Rotation Card */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                <div>
                  <h2 className="font-display text-base font-bold text-[#0F172A]">
                    Change My Password
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Changing your password rotates your session token and automatically signs out
                    every other device logged into your account.
                  </p>
                </div>

                <form onSubmit={handleChangeOwnPassword} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Current password
                    </label>
                    <input
                      type="password"
                      required
                      autoComplete="current-password"
                      value={currPw}
                      onChange={(e) => setCurrPw(e.target.value)}
                      className="h-10 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm text-[#0F172A] focus:border-[#EAB308] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      New strong password
                    </label>
                    <input
                      type="password"
                      required
                      autoComplete="new-password"
                      value={newPw}
                      onChange={(e) => setNewPw(e.target.value)}
                      placeholder="Min 8 chars, upper, lower, number, symbol"
                      className="h-10 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm text-[#0F172A] focus:border-[#EAB308] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Confirm new password
                    </label>
                    <input
                      type="password"
                      required
                      autoComplete="new-password"
                      value={confirmPw}
                      onChange={(e) => setConfirmPw(e.target.value)}
                      className="h-10 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm text-[#0F172A] focus:border-[#EAB308] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isChangingPw}
                    className="inline-flex h-10 items-center rounded-lg bg-[#0F172A] px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                  >
                    {isChangingPw ? 'Updating password...' : 'Update password & revoke other sessions'}
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* TAB 3: SESSIONS & SECURITY EVENTS */}
          {activeSubTab === 'sessions' && overview && (
            <div className="space-y-6">
              {/* Active Sessions */}
              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="border-b border-slate-100 px-5 py-4">
                  <h2 className="font-display text-base font-bold text-[#0F172A]">
                    Active Administrator Sessions ({overview.activeSessions.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Every active staff desk session with device fingerprint, IP address, and
                    instant remote revocation.
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Staff Member</th>
                        <th className="px-4 py-3">Device</th>
                        <th className="px-4 py-3">IP Address</th>
                        <th className="px-4 py-3">Last Active</th>
                        <th className="px-4 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {overview.activeSessions.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                            No active sessions found.
                          </td>
                        </tr>
                      ) : (
                        overview.activeSessions.map((sess) => (
                          <tr key={sess.sessionId} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-[#0F172A]">
                                  {sess.userName}
                                </span>
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium capitalize text-slate-600">
                                  {sess.role}
                                </span>
                                {sess.isCurrent && (
                                  <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                                    This device
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-600">{sess.deviceLabel}</td>
                            <td className="px-4 py-3 font-mono text-xs text-slate-600">
                              {sess.ipAddress}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-slate-500">
                              {formatDateTime(sess.lastActivityAt)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {canManageSecurity && !sess.isCurrent ? (
                                <button
                                  type="button"
                                  onClick={() => handleRevokeSession(sess.sessionId)}
                                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Revoke
                                </button>
                              ) : (
                                <span className="text-xs text-slate-400">
                                  {sess.isCurrent ? 'Current' : 'Read-only'}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Security Event Stream */}
              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#0F172A]">
                      Security Event Log
                    </h2>
                    <p className="text-xs text-slate-500">
                      Sensitive fields (passwords, tokens, secrets) are automatically redacted
                      before recording.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={severityFilter}
                      onChange={(e) => setSeverityFilter(e.target.value)}
                      className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700"
                    >
                      <option value="all">All Severities</option>
                      <option value="critical">Critical</option>
                      <option value="high">High</option>
                      <option value="warning">Warning</option>
                      <option value="info">Info</option>
                    </select>
                    <select
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value)}
                      className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700"
                    >
                      <option value="all">All Categories</option>
                      <option value="auth">Auth</option>
                      <option value="mfa">MFA</option>
                      <option value="session">Session</option>
                      <option value="access_control">Access Control</option>
                      <option value="rate_limit">Rate Limit</option>
                      <option value="backup">Backup</option>
                    </select>
                  </div>
                </div>

                <div className="divide-y divide-slate-100 max-h-[460px] overflow-y-auto">
                  {filteredEvents.length === 0 ? (
                    <div className="px-5 py-10 text-center text-xs text-slate-500">
                      No matching security events recorded yet.
                    </div>
                  ) : (
                    filteredEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="flex flex-col gap-1.5 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${severityBadgeClass(
                                ev.severity
                              )}`}
                            >
                              {ev.severity}
                            </span>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
                              {ev.category}
                            </span>
                            <span className="text-sm font-medium text-[#0F172A]">{ev.summary}</span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                            {ev.actorName && <span>Actor: {ev.actorName}</span>}
                            {ev.ipAddress && <span className="font-mono">IP: {ev.ipAddress}</span>}
                            {ev.path && <span className="font-mono">{ev.path}</span>}
                          </div>
                        </div>
                        <div className="shrink-0 font-mono text-xs text-slate-400">
                          {formatDateTime(ev.timestamp)}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: BACKUPS & DISASTER RECOVERY */}
          {activeSubTab === 'backups' && (
            <div className="space-y-4">
              {!canManageSecurity ? (
                <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
                  Backup management requires the <code className="font-mono">MANAGE_SECURITY_SETTINGS</code>{' '}
                  permission.
                </div>
              ) : (
                <>
                  <div className="rounded-xl border border-slate-200 bg-white p-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                      <div className="flex-1">
                        <h2 className="font-display text-base font-bold text-[#0F172A]">
                          Tamper-Evident Database Snapshots
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Every snapshot is hashed with SHA-256 and protected against accidental
                          bulk deletion. Run a non-destructive restore test anytime.
                        </p>
                      </div>
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <input
                          type="text"
                          value={backupReason}
                          onChange={(e) => setBackupReason(e.target.value)}
                          placeholder="Snapshot note (e.g. Pre-closing)"
                          className="h-9 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm text-[#0F172A] focus:border-[#EAB308] focus:bg-white focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleCreateBackup}
                          disabled={isBackupBusy === 'create'}
                          className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-[#FACC15] px-4 text-sm font-semibold text-[#0F172A] hover:bg-[#EAB308] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          <HardDriveDownload className="h-4 w-4" />
                          <span>{isBackupBusy === 'create' ? 'Saving...' : 'Create Snapshot'}</span>
                        </button>
                      </div>
                    </div>

                    {restoreTestResult && (
                      <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 text-xs text-indigo-950">
                        <div className="font-semibold">
                          Dry-Run Restore Verification ({restoreTestResult.backupId})
                        </div>
                        <p className="mt-0.5 text-indigo-900">{restoreTestResult.message}</p>
                        <div className="mt-2 flex flex-wrap gap-2 font-mono">
                          {Object.entries(restoreTestResult.recordCounts).map(([k, v]) => (
                            <span
                              key={k}
                              className="rounded bg-white px-2 py-0.5 text-[11px] border border-indigo-200"
                            >
                              {k}: {v}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                          <tr>
                            <th className="px-4 py-3">Snapshot</th>
                            <th className="px-4 py-3">Records</th>
                            <th className="px-4 py-3">SHA-256 Digest</th>
                            <th className="px-4 py-3">Integrity</th>
                            <th className="px-4 py-3 text-right">Verification</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {backups.length === 0 ? (
                            <tr>
                              <td
                                colSpan={5}
                                className="px-4 py-10 text-center text-xs text-slate-500"
                              >
                                No snapshots created yet. Click &ldquo;Create Snapshot&rdquo; to
                                save your first verified backup.
                              </td>
                            </tr>
                          ) : (
                            backups.map((bk) => (
                              <tr key={bk.id} className="hover:bg-slate-50/60">
                                <td className="px-4 py-3">
                                  <div className="font-semibold text-[#0F172A]">{bk.reason}</div>
                                  <div className="text-xs text-slate-500">
                                    {formatDateTime(bk.createdAt)} · {formatBytes(bk.sizeBytes)} ·{' '}
                                    {bk.createdBy}
                                  </div>
                                </td>
                                <td className="px-4 py-3 font-mono text-xs text-slate-600">
                                  {bk.recordCounts.bookings} bookings · {bk.recordCounts.customers}{' '}
                                  customers · {bk.recordCounts.payments} payments
                                </td>
                                <td className="px-4 py-3 font-mono text-xs text-slate-500">
                                  {bk.sha256.slice(0, 16)}…
                                </td>
                                <td className="px-4 py-3">
                                  {bk.integrityStatus === 'verified' ? (
                                    <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                      Verified
                                    </span>
                                  ) : bk.integrityStatus === 'corrupted' ? (
                                    <span className="inline-flex items-center gap-1 rounded bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700">
                                      <XCircle className="h-3.5 w-3.5" />
                                      Corrupted
                                    </span>
                                  ) : (
                                    <span className="inline-flex rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                                      Unverified
                                    </span>
                                  )}
                                </td>
                                <td className="px-4 py-3 text-right">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => handleVerifyBackup(bk.id)}
                                      disabled={isBackupBusy === `verify_${bk.id}`}
                                      className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                                    >
                                      {isBackupBusy === `verify_${bk.id}`
                                        ? 'Checking...'
                                        : 'Verify'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleTestRestore(bk.id)}
                                      disabled={isBackupBusy === `restore_${bk.id}`}
                                      className="h-8 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50 cursor-pointer"
                                    >
                                      {isBackupBusy === `restore_${bk.id}`
                                        ? 'Testing...'
                                        : 'Test Restore'}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
