import React, { useState, useEffect } from 'react';
import {
  Wrench,
  AlertTriangle,
  CheckCircle2,
  Plus,
  Tv,
  Clock,
  User,
  X,
  ShieldAlert
} from 'lucide-react';
import { MaintenanceTicket, EquipmentStation } from '../../../shared/types';
import { adminApi, api } from '../../services/api';
import { formatDateTimeIN } from '../../utils/financeExport';

interface AdminMaintenanceProps {
  userPermissions: string[];
  onRefreshData: () => void;
}

export const AdminMaintenance: React.FC<AdminMaintenanceProps> = ({
  userPermissions,
  onRefreshData
}) => {
  const [tickets, setTickets] = useState<MaintenanceTicket[]>([]);
  const [stations, setStations] = useState<EquipmentStation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Report Modal
  const [showReportModal, setShowReportModal] = useState(false);
  const [selectedStationId, setSelectedStationId] = useState('');
  const [problem, setProblem] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'>('MEDIUM');

  // Resolve Modal
  const [resolvingTicket, setResolvingTicket] = useState<MaintenanceTicket | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState('');

  const [actionLoading, setActionLoading] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const loadData = async () => {
    try {
      setIsLoading(true);
      const [ticketList, floorData] = await Promise.all([
        adminApi.getMaintenanceTickets().catch(() => []),
        adminApi.getLiveFloor().catch(() => [])
      ]);
      setTickets(ticketList);
      if (Array.isArray(floorData)) {
        setStations(floorData);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load maintenance records');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleReportProblem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStationId || !problem.trim()) return;

    try {
      setActionLoading(true);
      setActionFeedback(null);
      await adminApi.reportMaintenance({
        stationId: selectedStationId,
        problem: problem.trim(),
        description: description.trim(),
        priority
      });
      setActionFeedback('Maintenance reported! Station capacity removed from availability.');
      setShowReportModal(false);
      setProblem('');
      setDescription('');
      setSelectedStationId('');
      setPriority('MEDIUM');
      await loadData();
      onRefreshData();
    } catch (err: any) {
      setActionFeedback(err.message || 'Failed to report maintenance problem');
    } finally {
      setActionLoading(false);
    }
  };

  const handleResolveTicket = async () => {
    if (!resolvingTicket) return;
    try {
      setActionLoading(true);
      setActionFeedback(null);
      await adminApi.resolveMaintenance(resolvingTicket.id, resolutionNotes);
      setActionFeedback(`Maintenance resolved! ${resolvingTicket.stationName} marked as AVAILABLE.`);
      setResolvingTicket(null);
      setResolutionNotes('');
      await loadData();
      onRefreshData();
    } catch (err: any) {
      setActionFeedback(err.message || 'Failed to resolve maintenance ticket');
    } finally {
      setActionLoading(false);
    }
  };

  const getPriorityBadge = (p: string) => {
    switch (p) {
      case 'CRITICAL':
        return 'bg-rose-600 text-white font-semibold shadow-xs';
      case 'HIGH':
        return 'bg-amber-500 text-white font-bold';
      case 'MEDIUM':
        return 'bg-[#f4f4f5] text-[#171717] font-bold';
      default:
        return 'bg-slate-100 text-slate-700 font-medium';
    }
  };

  return (
    <div className="space-y-5">
      {/* Title Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight">
            Equipment Maintenance & Hardware Status
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Report hardware faults, controller issues, display problems, and manage station repair availability.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowReportModal(true)}
          className="px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 shadow-sm flex items-center gap-2 cursor-pointer transition-colors active:translate-y-0.5 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Report Station Problem</span>
        </button>
      </div>

      {actionFeedback && (
        <div className="p-3.5 rounded-xl bg-[#f4f4f5] border border-neutral-900/[0.10] text-xs text-[#171717] font-semibold flex items-center justify-between">
          <span>{actionFeedback}</span>
          <button onClick={() => setActionFeedback(null)} className="text-[#b45309] hover:text-[#171717]">
            ✕
          </button>
        </div>
      )}

      {/* Tickets List */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {tickets.length === 0 ? (
          <div className="col-span-full bg-white p-8 rounded-2xl border border-slate-200 text-center space-y-2 text-slate-400 text-xs">
            <CheckCircle2 className="w-10 h-10 text-emerald-500/80 mx-auto" />
            <p className="font-bold text-slate-700">All Stations Operational & Ready</p>
            <p className="text-[11px]">No active maintenance tickets reported.</p>
          </div>
        ) : (
          tickets.map((t) => {
            const isOpen = t.status === 'OPEN' || t.status === 'IN_PROGRESS';
            const isCritical = t.priority === 'CRITICAL';

            return (
              <div
                key={t.id}
                className={`rounded-2xl border p-4 bg-white shadow-xs space-y-3 flex flex-col justify-between ${
                  isCritical ? 'border-rose-400 bg-rose-50/20 ring-1 ring-rose-300' : 'border-slate-200'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="font-bold text-slate-900 text-sm">{t.stationName}</span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full uppercase ${getPriorityBadge(t.priority)}`}>
                      {t.priority}
                    </span>
                  </div>

                  <h4 className="text-xs font-semibold text-slate-800">{t.problem}</h4>
                  {t.description && (
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{t.description}</p>
                  )}

                  <div className="mt-3 pt-2 border-t border-slate-100 text-[11px] text-slate-500 space-y-0.5">
                    <div>Reported By: <strong className="text-slate-700">{t.reportedBy}</strong></div>
                    <div>Date: {formatDateTimeIN(t.reportedAt)}</div>
                    {t.resolvedBy && (
                      <div className="text-emerald-700 font-semibold">Resolved By: {t.resolvedBy}</div>
                    )}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                    isOpen ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-900'
                  }`}>
                    {t.status}
                  </span>

                  {isOpen && (
                    <button
                      type="button"
                      onClick={() => setResolvingTicket(t)}
                      className="px-3 py-1.5 rounded-xl font-bold text-xs text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer shadow-2xs"
                    >
                      MARK AVAILABLE
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* REPORT PROBLEM MODAL */}
      {showReportModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md"
          onClick={() => setShowReportModal(false)}
        >
          <form
            onSubmit={handleReportProblem}
            className="w-full max-w-md bg-white rounded-2xl p-6 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Wrench className="w-5 h-5 text-rose-600" />
                <span>Report Equipment Problem</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Select Station <span className="text-rose-500">*</span></label>
              <select
                required
                value={selectedStationId}
                onChange={(e) => setSelectedStationId(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs text-slate-800"
              >
                <option value="">-- Choose Gaming Station --</option>
                <option value="eq_ps5_01">PS5 Station #1</option>
                <option value="eq_ps5_02">PS5 Station #2</option>
                <option value="eq_ps5_03">PS5 Station #3</option>
                <option value="eq_ps5_04">PS5 Station #4</option>
                <option value="eq_sim_01">Nitro Pro Sim Rig #1</option>
                <option value="eq_vr_01">Nitro VR Arena Station</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Problem Title <span className="text-rose-500">*</span></label>
              <input
                type="text"
                required
                placeholder="e.g. Controller Drift, HDMI Display Flicker..."
                value={problem}
                onChange={(e) => setProblem(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Issue Priority <span className="text-rose-500">*</span></label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as any)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs text-slate-800 font-bold"
              >
                <option value="LOW">LOW — Minor cosmetic or non-blocking</option>
                <option value="MEDIUM">MEDIUM — Secondary controller / audio issue</option>
                <option value="HIGH">HIGH — Display or major hardware issue</option>
                <option value="CRITICAL">CRITICAL — Station completely unplayable</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Detailed Notes (Optional)</label>
              <textarea
                rows={3}
                placeholder="Describe hardware symptoms or replacement parts required..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-xs text-slate-800"
              />
            </div>

            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 leading-relaxed">
              <strong>Notice:</strong> Reporting maintenance automatically removes station capacity from customer availability in real time.
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionLoading}
                className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 cursor-pointer shadow-sm"
              >
                {actionLoading ? 'Saving...' : 'Submit & Set Maintenance'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* RESOLVE MAINTENANCE MODAL */}
      {resolvingTicket && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md"
          onClick={() => setResolvingTicket(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl p-6 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Confirm Equipment Restoration
              </h3>
              <button
                type="button"
                onClick={() => setResolvingTicket(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              Please confirm that <span className="font-bold text-slate-900">{resolvingTicket.stationName}</span> has been repaired and tested before restoring it to public customer availability.
            </p>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Resolution Notes</label>
              <textarea
                rows={3}
                placeholder="e.g. Controller replaced, display cable secured and tested ok..."
                value={resolutionNotes}
                onChange={(e) => setResolutionNotes(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-xs text-slate-800"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setResolvingTicket(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleResolveTicket}
                className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer shadow-sm"
              >
                {actionLoading ? 'Restoring...' : 'Confirm & MARK AVAILABLE'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
