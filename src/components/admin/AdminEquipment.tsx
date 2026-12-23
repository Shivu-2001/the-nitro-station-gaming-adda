import React, { useState, useEffect } from 'react';
import { Gamepad2, Tv, Wrench, PowerOff, CheckCircle2, AlertCircle, Clock, Plus, X, Ban } from 'lucide-react';
import { adminApi, api } from '../../services/api';
import { GamingExperience } from '../../../shared/types';
import { formatDateIN } from '../../utils/financeExport';

interface EquipmentStationItem {
  id: string;
  name: string;
  type: string;
  experienceId: string;
  status: 'available' | 'maintenance' | 'reserved' | 'offline';
  hardwareSpecs: {
    consoleOrRig: string;
    display: string;
    audio: string;
    controllers: number;
  };
  isActive: boolean;
}

interface BlockedSlot {
  id: string;
  experienceId?: string;
  stationId?: string;
  date: string;
  startTime: string;
  endTime: string;
  reason: string;
  note?: string;
}

interface AdminEquipmentProps {
  experiences: GamingExperience[];
  onRefresh: () => void;
}

export const AdminEquipment: React.FC<AdminEquipmentProps> = ({ experiences, onRefresh }) => {
  const [stations, setStations] = useState<EquipmentStationItem[]>([]);
  const [blockedSlots, setBlockedSlots] = useState<BlockedSlot[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [sortBy, setSortBy] = useState<'name' | 'status' | 'experience'>('name');

  // Block Slot Modal state
  const [isBlockModalOpen, setIsBlockModalOpen] = useState(false);
  const [blockStationId, setBlockStationId] = useState('');
  const [blockExperienceId, setBlockExperienceId] = useState('');
  const [blockDate, setBlockDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [blockStartTime, setBlockStartTime] = useState('14:00');
  const [blockEndTime, setBlockEndTime] = useState('16:00');
  const [blockReason, setBlockReason] = useState<'maintenance' | 'event' | 'admin_block'>('maintenance');
  const [blockNote, setBlockNote] = useState('');

  const loadData = async () => {
    try {
      setIsLoading(true);
      const floor = await adminApi.getLiveFloor();
      setStations(floor.map((f: any) => {
        const lower = String(f.status || '').toLowerCase();
        const mappedStatus: EquipmentStationItem['status'] =
          lower === 'maintenance'
            ? 'maintenance'
            : lower === 'offline'
            ? 'offline'
            : lower === 'reserved'
            ? 'reserved'
            : 'available';
        return {
          id: f.stationId,
          name: f.name,
          type: f.type,
          experienceId: f.experienceId,
          status: mappedStatus,
          hardwareSpecs: f.hardwareSpecs,
          isActive: lower !== 'offline'
        };
      }));

      const blocked = await api.getBlockedSlots();
      setBlockedSlots(blocked || []);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to load equipment' });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleStatusChange = async (stationId: string, newStatus: string) => {
    try {
      await adminApi.updateEquipmentStatus(stationId, newStatus);
      setFeedback({ type: 'success', text: 'Station hardware status updated.' });
      loadData();
      onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to update station' });
    }
  };

  const handleCreateBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.blockSlot({
        stationId: blockStationId || undefined,
        experienceId: blockExperienceId || undefined,
        date: blockDate,
        startTime: blockStartTime,
        endTime: blockEndTime,
        reason: blockReason,
        note: blockNote
      });

      setFeedback({ type: 'success', text: 'Time slot blocked successfully. Customer availability updated.' });
      setIsBlockModalOpen(false);
      loadData();
      onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to block slot' });
    }
  };

  const handleUnblock = async (id: string) => {
    try {
      await api.unblockSlot(id);
      setFeedback({ type: 'success', text: 'Slot unblocked and released.' });
      loadData();
      onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to unblock slot' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight">
            Equipment & Station Management
          </h1>
          <p className="text-xs text-slate-500">
            Control physical station status, maintenance holds, and block specific calendar intervals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Sort equipment"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-white border border-slate-200 focus:outline-none"
          >
            <option value="name">Sort: Name</option>
            <option value="status">Sort: Status</option>
            <option value="experience">Sort: Experience</option>
          </select>

          <button
            type="button"
            onClick={() => setIsBlockModalOpen(true)}
            className="px-3.5 py-2 rounded-xl text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] shadow-sm flex items-center gap-1.5 cursor-pointer"
          >
            <Ban className="w-4 h-4" />
            <span>Block Time Interval</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className={`p-3.5 rounded-xl border text-xs font-bold flex items-center gap-2 ${
          feedback.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'
        }`}>
          {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <AlertCircle className="w-4 h-4 text-rose-600" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Equipment Stations Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {[...stations]
          .sort((a, b) => {
            if (sortBy === 'name') return a.name.localeCompare(b.name);
            if (sortBy === 'experience') return a.type.localeCompare(b.type) || a.name.localeCompare(b.name);
            const rank = (s: EquipmentStationItem['status']) =>
              s === 'available' ? 0 : s === 'reserved' ? 1 : s === 'maintenance' ? 2 : 3;
            return rank(a.status) - rank(b.status) || a.name.localeCompare(b.name);
          })
          .map((st) => (
          <div key={st.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-[#b45309] font-bold">
                  <Gamepad2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">{st.name}</h3>
                  <span className="text-[11px] text-slate-500 capitalize">{st.type.replace('_', ' ')}</span>
                </div>
              </div>

              <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase ${
                st.status === 'available'
                  ? 'bg-emerald-100 text-emerald-800'
                  : st.status === 'maintenance'
                  ? 'bg-orange-100 text-orange-900'
                  : st.status === 'reserved'
                  ? 'bg-amber-100 text-amber-900'
                  : 'bg-slate-200 text-slate-700'
              }`}>
                {st.status === 'available' ? 'Online' : st.status}
              </span>
            </div>

            {/* Hardware specifications */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs space-y-1 text-slate-600">
              <div><span className="text-slate-400 font-bold">Display:</span> {st.hardwareSpecs?.display || '4K HDR'}</div>
              <div><span className="text-slate-400 font-bold">Hardware:</span> {st.hardwareSpecs?.consoleOrRig || 'Console Unit'}</div>
              <div><span className="text-slate-400 font-bold">Audio:</span> {st.hardwareSpecs?.audio || '3D Audio'}</div>
            </div>

            {/* Status Change Control */}
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700">Hardware Status:</label>
              <select
                value={st.status}
                onChange={(e) => handleStatusChange(st.id, e.target.value)}
                className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs text-slate-800 font-semibold"
              >
                <option value="available">Online / Available</option>
                <option value="maintenance">Maintenance</option>
                <option value="offline">Offline</option>
              </select>
            </div>
          </div>
        ))}
      </div>

      {/* Blocked Time Intervals Table (Point 19) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3">
        <h2 className="font-display text-sm font-bold text-slate-900">
          Active Time Blocks ({blockedSlots.length})
        </h2>
        <p className="text-xs text-slate-500">
          Periods manually blocked from customer availability for maintenance, VIP bookings, or store events.
        </p>

        {blockedSlots.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">No active time blocks configured.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Time Range</th>
                  <th className="py-2.5 px-3">Station / Target</th>
                  <th className="py-2.5 px-3">Reason</th>
                  <th className="py-2.5 px-3">Notes</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {blockedSlots.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-semibold text-slate-900">{formatDateIN(b.date)}</td>
                    <td className="py-2.5 px-3 font-mono">{b.startTime} – {b.endTime}</td>
                    <td className="py-2.5 px-3 font-medium text-[#171717]">
                      {b.stationId ? stations.find((s) => s.id === b.stationId)?.name || b.stationId : 'Entire Experience'}
                    </td>
                    <td className="py-2.5 px-3 capitalize">{b.reason.replace('_', ' ')}</td>
                    <td className="py-2.5 px-3 text-slate-500">{b.note || '—'}</td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleUnblock(b.id)}
                        className="px-2 py-1 rounded text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        Remove Block
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Block Slot Modal (Point 19) */}
      {isBlockModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md"
          onClick={() => setIsBlockModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl p-5 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">Block Specific Time Interval</h3>
              <button
                type="button"
                onClick={() => setIsBlockModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateBlock} className="space-y-3 text-xs">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Target Station</label>
                <select
                  value={blockStationId}
                  onChange={(e) => setBlockStationId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs text-slate-800"
                >
                  <option value="">All Stations in Selected Experience</option>
                  {stations.map((st) => (
                    <option key={st.id} value={st.id}>{st.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={blockDate}
                  onChange={(e) => setBlockDate(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs text-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Start Time (24h)</label>
                  <input
                    type="time"
                    required
                    value={blockStartTime}
                    onChange={(e) => setBlockStartTime(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">End Time (24h)</label>
                  <input
                    type="time"
                    required
                    value={blockEndTime}
                    onChange={(e) => setBlockEndTime(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs text-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Reason</label>
                <select
                  value={blockReason}
                  onChange={(e) => setBlockReason(e.target.value as any)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs text-slate-800"
                >
                  <option value="maintenance">Hardware / Console Maintenance</option>
                  <option value="event">Private Lounge Event</option>
                  <option value="admin_block">Admin Reservation Hold</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Internal Note (Optional)</label>
                <input
                  type="text"
                  value={blockNote}
                  onChange={(e) => setBlockNote(e.target.value)}
                  placeholder="e.g. Sony service engineer visit"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs text-slate-800"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsBlockModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 cursor-pointer"
                >
                  Apply Block
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
