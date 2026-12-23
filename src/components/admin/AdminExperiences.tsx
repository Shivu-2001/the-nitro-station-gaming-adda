import React, { useState } from 'react';
import { Plus, Edit, CheckCircle2, AlertCircle, Gamepad2, Users, Layers, Clock } from 'lucide-react';
import { GamingExperience } from '../../../shared/types';
import { adminApi } from '../../services/api';

interface AdminExperiencesProps {
  experiences: GamingExperience[];
  onRefresh: () => void;
}

export const AdminExperiences: React.FC<AdminExperiencesProps> = ({ experiences, onRefresh }) => {
  const [modalMode, setModalMode] = useState<'edit' | null>(null);
  const [editingExp, setEditingExp] = useState<GamingExperience | null>(null);

  // Form states
  const [name, setName] = useState('');
  const [tagline, setTagline] = useState('');
  const [description, setDescription] = useState('');
  const [capacity, setCapacity] = useState(1);
  const [defaultDuration, setDefaultDuration] = useState(60);
  const [image, setImage] = useState('');
  const [hardware, setHardware] = useState<string[]>([]);
  const [hardwareText, setHardwareText] = useState('');
  const [highlightsText, setHighlightsText] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const openEdit = (exp: GamingExperience) => {
    setModalMode('edit');
    setEditingExp(exp);
    setName(exp.name);
    setTagline(exp.tagline || '');
    setDescription(exp.description);
    setCapacity(exp.stationCount || 1);
    setDefaultDuration(exp.defaultDurationMinutes || 60);
    setImage(exp.image);
    setHardware(exp.hardware || []);
    setHardwareText((exp.hardware || []).join('\n'));
    setHighlightsText((exp.highlights || []).join('\n'));
  };

  const handleToggle = async (exp: GamingExperience) => {
    try {
      await adminApi.toggleExperience(exp.id, !exp.isActive);
      setFeedback({
        type: 'success',
        text: `Experience "${exp.name}" is now ${!exp.isActive ? 'Active (Offered to customers)' : 'Inactive (Hidden from new customer bookings)'}.`
      });
      onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to toggle experience status' });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingExp) return;

    try {
      setIsLoading(true);
      setFeedback(null);

      const payload = {
        name,
        tagline,
        description,
        stationCount: Number(capacity),
        defaultDurationMinutes: Number(defaultDuration),
        image,
        hardware: hardwareText.split('\n').map((s) => s.trim()).filter(Boolean),
        highlights: highlightsText.split('\n').map((s) => s.trim()).filter(Boolean)
      };

      await adminApi.updateExperience(editingExp.id, payload);
      setFeedback({ type: 'success', text: `Experience "${name}" updated successfully.` });
      setModalMode(null);
      onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to save experience' });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="font-display text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight">
          Experience Management
        </h1>
        <p className="text-xs text-slate-500">
          Configure PS5, Racing Sim, and VR Gaming details, hardware specs, station counts, and active status. Manage all rates in Pricing &amp; Duration Management.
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

      {/* Grid of Experiences */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {experiences.map((exp) => (
          <div
            key={exp.id}
            className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col hover:border-slate-300 transition-colors"
          >
            <div className="relative h-44 w-full bg-slate-100 overflow-hidden">
              <img
                src={exp.image}
                alt={exp.name}
                className="w-full h-full object-cover opacity-90 hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-black/20" />
              <div className="absolute top-3 right-3">
                <span
                  className={`text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider ${
                    exp.isActive
                      ? 'bg-emerald-500 text-white shadow-xs'
                      : 'bg-rose-500 text-white shadow-xs'
                  }`}
                >
                  {exp.isActive ? 'Active' : 'Inactive'}
                </span>
              </div>
              <div className="absolute bottom-3 left-3 right-3 text-white">
                <h3 className="font-bold text-base tracking-tight">{exp.name}</h3>
                <p className="text-xs text-neutral-300 line-clamp-1">{exp.tagline}</p>
              </div>
            </div>

            <div className="p-4 flex-1 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                  {exp.description}
                </p>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-150">
                    <span className="text-[10px] font-bold text-slate-400 block uppercase">Default Duration</span>
                    <span className="font-semibold text-slate-800 text-sm">{exp.defaultDurationMinutes || 60} min</span>
                    <span className="text-[10px] text-slate-400 block">Rates in Pricing tab</span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-150">
                    <span className="text-[10px] font-bold text-slate-400 block uppercase">Stations</span>
                    <span className="font-semibold text-slate-800 text-sm">{exp.stationCount || exp.availableEquipmentCount || 1} Station(s)</span>
                    <span className="text-[10px] text-slate-400 block">Hubli Centre</span>
                  </div>
                </div>

                {exp.hardware && exp.hardware.length > 0 && (
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                      Hardware Config
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {exp.hardware.slice(0, 3).map((h: string, i: number) => (
                        <span
                          key={i}
                          className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-700"
                        >
                          {h}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleToggle(exp)}
                  className={`text-xs font-semibold px-3 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                    exp.isActive
                      ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                      : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                  }`}
                >
                  {exp.isActive ? 'Deactivate' : 'Reactivate'}
                </button>

                <button
                  type="button"
                  onClick={() => openEdit(exp)}
                  className="text-xs font-bold px-3 py-1.5 rounded-lg bg-[#f4f4f5] text-[#171717] hover:bg-[#f4f4f5] border border-neutral-900/[0.10] flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit className="w-3.5 h-3.5" />
                  <span>Configure</span>
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Edit Experience Modal */}
      {modalMode === 'edit' && editingExp && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setModalMode(null)}
        >
          <div
            className="relative w-full max-w-lg bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-2xl p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Configure Experience: {editingExp.name}
                </h3>
                <p className="text-xs text-slate-500">
                  Update customer descriptions, hardware, station count, and duration defaults. Pricing is managed separately in Pricing &amp; Duration Management.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Experience Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-800 text-xs focus:ring-1 focus:ring-neutral-900/15 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Tagline</label>
                <input
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-800 text-xs focus:ring-1 focus:ring-neutral-900/15 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Stations Count</label>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    required
                    value={capacity}
                    onChange={(e) => setCapacity(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-800 text-xs focus:ring-1 focus:ring-neutral-900/15 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Default Duration (min)</label>
                  <input
                    type="number"
                    min="30"
                    step="15"
                    required
                    value={defaultDuration}
                    onChange={(e) => setDefaultDuration(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-800 text-xs focus:ring-1 focus:ring-neutral-900/15 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Banner Image URL</label>
                <input
                  type="url"
                  required
                  value={image}
                  onChange={(e) => setImage(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-800 text-xs focus:ring-1 focus:ring-neutral-900/15 focus:outline-none font-mono text-[11px]"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-800 text-xs focus:ring-1 focus:ring-neutral-900/15 focus:outline-none leading-relaxed"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Hardware Specs (one per line)</label>
                <textarea
                  rows={2}
                  value={hardwareText}
                  onChange={(e) => setHardwareText(e.target.value)}
                  placeholder="PlayStation 5 Disc Edition 4K 120Hz&#10;DualSense Wireless Controllers&#10;55-inch 4K HDR Gaming TV"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-800 text-xs focus:ring-1 focus:ring-neutral-900/15 focus:outline-none font-mono text-[11px]"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Feature Highlights (one per line)</label>
                <textarea
                  rows={2}
                  value={highlightsText}
                  onChange={(e) => setHighlightsText(e.target.value)}
                  placeholder="4K 120Hz Ultra HD Output&#10;DualSense Haptic Feedback&#10;Multiplayer Up to 4 Players"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-800 text-xs focus:ring-1 focus:ring-neutral-900/15 focus:outline-none font-mono text-[11px]"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 border border-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="px-5 py-2 rounded-xl text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] shadow-md disabled:opacity-50 cursor-pointer"
                >
                  {isLoading ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
