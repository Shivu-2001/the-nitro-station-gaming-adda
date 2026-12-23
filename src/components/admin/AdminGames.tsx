import React, { useState, useMemo } from 'react';
import { Plus, Search, Edit, Eye, EyeOff, CheckCircle2, AlertCircle, Archive, X } from 'lucide-react';
import { GameItem, GamingExperience } from '../../../shared/types';
import { adminApi } from '../../services/api';
import { useVisualViewportOverlayStyle, useScrollFocusedInput } from '../../hooks/useMobileKeyboardScroll';

interface AdminGamesProps {
  games: GameItem[];
  experiences: GamingExperience[];
  onRefresh: () => void;
}

export const AdminGames: React.FC<AdminGamesProps> = ({ games, experiences, onRefresh }) => {
  const [search, setSearch] = useState('');
  const [filterExp, setFilterExp] = useState('all');
  const [viewFilter, setViewFilter] = useState<'all' | 'active' | 'hidden'>('all');
  const [sortBy, setSortBy] = useState<'name' | 'platform' | 'genre' | 'status' | 'hidden'>('name');
  const [modalMode, setModalMode] = useState<'add' | 'edit' | null>(null);
  const overlayStyle = useVisualViewportOverlayStyle(modalMode !== null);
  const handleFormFocus = useScrollFocusedInput();
  const [editingGame, setEditingGame] = useState<GameItem | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [confirmArchiveId, setConfirmArchiveId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [platform, setPlatform] = useState('PS5');
  const [experience, setExperience] = useState<'ps5' | 'racing' | 'vr'>('ps5');
  const [experienceId, setExperienceId] = useState('exp_ps5');
  const [image, setImage] = useState('');
  const [description, setDescription] = useState('');
  const [genre, setGenre] = useState('');
  const [maxPlayers, setMaxPlayers] = useState(1);
  const [availabilityStatus, setAvailabilityStatus] = useState<'available' | 'maintenance' | 'coming_soon'>('available');
  const [hourlyPriceAdj, setHourlyPriceAdj] = useState<string>('0');

  const [isLoading, setIsLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const openAdd = () => {
    setModalMode('add');
    setEditingGame(null);
    setName('');
    setPlatform('PS5');
    setExperience('ps5');
    setExperienceId('exp_ps5');
    setImage('https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=800&q=80');
    setDescription('');
    setGenre('Action');
    setMaxPlayers(1);
    setAvailabilityStatus('available');
    setHourlyPriceAdj('0');
  };

  const openEdit = (g: GameItem) => {
    setModalMode('edit');
    setEditingGame(g);
    setName(g.name);
    setPlatform(g.platform);
    setExperience(g.experience);
    setExperienceId(g.experienceId);
    setImage(g.image);
    setDescription(g.description);
    setGenre(g.genre);
    setMaxPlayers(g.maxLocalPlayers);
    setAvailabilityStatus(g.availabilityStatus);
    setHourlyPriceAdj(String(Math.round(Number(g.hourlyPriceAdjustment || 0))));
  };

  const handleHide = async (g: GameItem) => {
    setTogglingId(g.id);
    try {
      await adminApi.toggleGame(g.id, false);
      setFeedback({ type: 'success', text: `Game "${g.name}" moved to Hidden Games.` });
      onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to hide game' });
    } finally {
      setTogglingId(null);
    }
  };

  const handleRestore = async (g: GameItem) => {
    setTogglingId(g.id);
    try {
      if (g.isArchived) {
        await adminApi.updateGame(g.id, { isArchived: false, isActive: true, hiddenReason: undefined });
      } else {
        await adminApi.toggleGame(g.id, true);
      }
      setFeedback({ type: 'success', text: `Game "${g.name}" is now visible on the live website.` });
      onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to unhide game' });
    } finally {
      setTogglingId(null);
    }
  };

  const handleArchive = async (id: string) => {
    try {
      await adminApi.deleteGame(id, 'Archived from admin panel');
      setConfirmArchiveId(null);
      setFeedback({ type: 'success', text: 'Game archived safely (historical bookings preserved).' });
      onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to archive game' });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const parsedAdj = Number(hourlyPriceAdj);
    const sanitizedAdj = Number.isFinite(parsedAdj)
      ? Math.max(-5000, Math.min(5000, Math.round(parsedAdj)))
      : 0;

    try {
      setIsLoading(true);
      if (modalMode === 'add') {
        await adminApi.addGame({
          name: name.trim(),
          slug: name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          platform,
          experience,
          experienceId,
          image,
          description: description.trim(),
          isActive: true,
          availabilityStatus,
          maxLocalPlayers: maxPlayers,
          genre: genre.trim(),
          hourlyPriceAdjustment: sanitizedAdj,
          highlights: ['4K HDR High Frame Rate', 'Instant Gaming Station Ready'],
          sortOrder: games.length + 1
        });
        setFeedback({ type: 'success', text: `Game "${name}" added successfully.` });
      } else if (modalMode === 'edit' && editingGame) {
        await adminApi.updateGame(editingGame.id, {
          name: name.trim(),
          platform,
          experience,
          experienceId,
          image,
          description: description.trim(),
          genre: genre.trim(),
          maxLocalPlayers: maxPlayers,
          availabilityStatus,
          hourlyPriceAdjustment: sanitizedAdj
        });
        setFeedback({ type: 'success', text: `Game "${name}" updated.` });
      }
      setModalMode(null);
      onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to save game' });
    } finally {
      setIsLoading(false);
    }
  };

  const filterAndSort = (list: GameItem[]) => {
    const filtered = list.filter((g) => {
      if (filterExp !== 'all' && g.experience !== filterExp) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return g.name.toLowerCase().includes(q) || g.genre.toLowerCase().includes(q);
      }
      return true;
    });
    return [...filtered].sort((a, b) => {
      if (sortBy === 'hidden') {
        const aHidden = a.isActive === false || Boolean(a.isArchived);
        const bHidden = b.isActive === false || Boolean(b.isArchived);
        if (aHidden !== bHidden) return aHidden ? -1 : 1;
        return a.name.localeCompare(b.name);
      }
      if (sortBy === 'platform') return a.platform.localeCompare(b.platform) || a.name.localeCompare(b.name);
      if (sortBy === 'genre') return a.genre.localeCompare(b.genre) || a.name.localeCompare(b.name);
      if (sortBy === 'status') return a.availabilityStatus.localeCompare(b.availabilityStatus) || a.name.localeCompare(b.name);
      return a.name.localeCompare(b.name);
    });
  };

  const visibleGames = useMemo(() => filterAndSort(games.filter((g) => g.isActive !== false && !g.isArchived)), [games, filterExp, search, sortBy]);
  const hiddenGames = useMemo(() => filterAndSort(games.filter((g) => g.isActive === false || g.isArchived)), [games, filterExp, search, sortBy]);

  const renderGameCard = (g: GameItem, isHidden: boolean) => (
    <div
      key={g.id}
      className={`bg-white rounded-2xl border overflow-hidden shadow-2xs flex flex-col transition-colors ${
        isHidden ? 'border-slate-200 bg-slate-50 opacity-85' : 'border-slate-200 hover:border-neutral-900/[0.20]'
      }`}
    >
      <div className="relative aspect-[16/10] bg-slate-100 overflow-hidden">
        <img src={g.image} alt={g.name} className="w-full h-full object-cover" />
        <div className="absolute top-2 left-2 flex gap-1">
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-950/80 text-white backdrop-blur-xs">
            {g.platform}
          </span>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#171717]/90 text-white backdrop-blur-xs">
            {g.genre}
          </span>
        </div>
        <span className={`absolute bottom-2 right-2 text-[10px] font-bold px-2 py-0.5 rounded-md ${
          g.isArchived ? 'bg-rose-600 text-white' : isHidden ? 'bg-slate-600 text-white' : 'bg-emerald-600 text-white'
        }`}>
          {g.isArchived ? 'Archived' : isHidden ? 'Hidden' : g.availabilityStatus.replace('_', ' ')}
        </span>
      </div>

      <div className="p-3.5 flex-1 flex flex-col justify-between">
        <div>
          <h3 className="font-bold text-slate-900 text-xs sm:text-sm line-clamp-1">{g.name}</h3>
          <p className="text-[11px] text-slate-500 line-clamp-2 mt-1">{g.description}</p>
          {isHidden && g.hiddenReason && (
            <p className="mt-1.5 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1">
              Reason: {g.hiddenReason}
            </p>
          )}
        </div>

        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] text-slate-500 font-semibold whitespace-nowrap">
              {g.maxLocalPlayers === 1 ? '1 Player' : `Up to ${g.maxLocalPlayers}P`}
            </span>
            {Boolean(g.hourlyPriceAdjustment) && (
              <span
                className={`text-[11px] font-mono font-bold tabular-nums whitespace-nowrap ${
                  (g.hourlyPriceAdjustment || 0) > 0 ? 'text-amber-700' : 'text-emerald-700'
                }`}
              >
                {(g.hourlyPriceAdjustment || 0) > 0
                  ? `+₹${g.hourlyPriceAdjustment}/hr`
                  : `−₹${Math.abs(g.hourlyPriceAdjustment || 0)}/hr`}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => openEdit(g)}
              className="p-1.5 rounded-lg text-slate-600 hover:text-[#171717] hover:bg-slate-100 cursor-pointer"
              title="Edit Game"
            >
              <Edit className="w-3.5 h-3.5" />
            </button>

            {isHidden ? (
              <button
                type="button"
                disabled={togglingId === g.id}
                onClick={() => handleRestore(g)}
                className="px-2 py-1 rounded-lg text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50 disabled:cursor-wait cursor-pointer flex items-center gap-1 whitespace-nowrap"
                title="Unhide and show on live website"
              >
                <Eye className="w-3.5 h-3.5" />
                {togglingId === g.id ? 'Updating…' : 'Unhide'}
              </button>
            ) : (
              <button
                type="button"
                disabled={togglingId === g.id}
                onClick={() => handleHide(g)}
                className="px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-700 hover:text-amber-700 hover:bg-amber-50 disabled:opacity-50 disabled:cursor-wait cursor-pointer flex items-center gap-1 whitespace-nowrap"
                title="Hide from website (you can unhide later)"
              >
                <EyeOff className="w-3.5 h-3.5" />
                {togglingId === g.id ? 'Hiding…' : 'Hide'}
              </button>
            )}

            {!g.isArchived && (
              confirmArchiveId === g.id ? (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleArchive(g.id)}
                    className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmArchiveId(null)}
                    className="px-1.5 py-1 rounded bg-slate-100 text-slate-600 text-[10px] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmArchiveId(g.id)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                  title="Archive game"
                >
                  <Archive className="w-3.5 h-3.5" />
                </button>
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight">
            Games Library Management
          </h1>
          <p className="text-xs text-slate-500">
            Configure titles, artwork, availability, sorting, and hidden/archived titles while keeping booking history intact.
          </p>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="px-3.5 py-2 rounded-xl text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] shadow-sm flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Game</span>
        </button>
      </div>

      {feedback && (
        <div className={`p-3.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
          feedback.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'
        }`}>
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <AlertCircle className="w-4 h-4 text-rose-600" />}
            <span>{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Filter, Search & Sort */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {([
            { id: 'all', label: 'All', count: visibleGames.length + hiddenGames.length },
            { id: 'active', label: 'Active', count: visibleGames.length },
            { id: 'hidden', label: 'Hidden', count: hiddenGames.length }
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setViewFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                viewFilter === tab.id
                  ? tab.id === 'hidden'
                    ? 'bg-slate-900 text-[#FACC15]'
                    : 'bg-[#FACC15] text-[#0F172A]'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.id === 'hidden' && <EyeOff className="w-3.5 h-3.5" />}
              {tab.id === 'active' && <Eye className="w-3.5 h-3.5" />}
              <span>{tab.label}</span>
              <span className="font-mono tabular-nums opacity-80">({tab.count})</span>
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1 relative">
            <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by game title, genre..."
              className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 text-xs text-slate-900 caret-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#EAB308]/40"
            />
          </div>

          <select
            value={filterExp}
            onChange={(e) => setFilterExp(e.target.value)}
            className="h-10 bg-slate-50 border border-slate-200 rounded-xl px-3 text-xs text-slate-800"
          >
            <option value="all">All Experiences</option>
            <option value="ps5">PS5 Console</option>
            <option value="racing">Racing Simulator</option>
            <option value="vr">VR Arena</option>
          </select>

          <select
            aria-label="Sort games"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="h-10 bg-slate-50 border border-slate-200 rounded-xl px-3 text-xs text-slate-800"
          >
            <option value="name">Sort: Name</option>
            <option value="hidden">Sort: Hidden first</option>
            <option value="platform">Sort: Platform</option>
            <option value="genre">Sort: Genre</option>
            <option value="status">Sort: Availability</option>
          </select>
        </div>
      </div>

      {(() => {
        const activeSection = (
          <section key="active" className="space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Active Library ({visibleGames.length})</h2>
            {visibleGames.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
                {games.length === 0
                  ? 'No games loaded yet. Refresh or add a new game above.'
                  : 'No active games match your current search or filter.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {visibleGames.map((g) => renderGameCard(g, false))}
              </div>
            )}
          </section>
        );

        const hiddenSection = (
          <section
            key="hidden"
            className={`space-y-3 ${viewFilter === 'all' ? 'pt-4 border-t border-slate-200' : ''}`}
          >
            <div>
              <h2 className="text-sm font-bold text-slate-900">Hidden Games ({hiddenGames.length})</h2>
              <p className="text-xs text-slate-500">Hidden and archived titles stay off the customer website until restored.</p>
            </div>
            {hiddenGames.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs text-slate-500">
                No hidden or archived games.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {hiddenGames.map((g) => renderGameCard(g, true))}
              </div>
            )}
          </section>
        );

        if (viewFilter === 'hidden') return hiddenSection;
        if (viewFilter === 'active') return activeSection;
        return sortBy === 'hidden' ? [hiddenSection, activeSection] : [activeSection, hiddenSection];
      })()}

      {/* Add / Edit Game Modal */}
      {modalMode && (
        <div
          role="dialog"
          aria-modal="true"
          style={overlayStyle}
          className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2.5 sm:p-4 bg-slate-950/70 backdrop-blur-md overflow-hidden"
          onClick={() => setModalMode(null)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-full sm:max-h-[90dvh] [color-scheme:light] caret-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 p-4 sm:px-6 bg-[#F8F9FB] border-b border-slate-200 text-[#0F172A] flex items-center justify-between">
              <h3 className="font-display text-sm sm:text-base font-bold text-[#0F172A]">
                {modalMode === 'add' ? 'Add Game to Library' : 'Edit Game Details'}
              </h3>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                aria-label="Close modal"
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              onFocusCapture={handleFormFocus}
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 pb-24 sm:pb-6 scroll-pb-24 space-y-3.5 text-xs"
            >
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Game Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. EA Sports FC 25"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Experience</label>
                  <select
                    value={experience}
                    onChange={(e) => {
                      const exp = e.target.value as any;
                      setExperience(exp);
                      if (exp === 'ps5') {
                        setExperienceId('exp_ps5');
                        setPlatform('PS5');
                      } else if (exp === 'racing') {
                        setExperienceId('exp_racing_sim');
                        setPlatform('Racing Simulator');
                      } else {
                        setExperienceId('exp_vr');
                        setPlatform('VR Gaming');
                      }
                    }}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 text-xs text-slate-800"
                  >
                    <option value="ps5">PS5 Gaming</option>
                    <option value="racing">Racing Simulator</option>
                    <option value="vr">VR Gaming</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Platform Label</label>
                  <input
                    type="text"
                    required
                    value={platform}
                    onChange={(e) => setPlatform(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Genre</label>
                  <input
                    type="text"
                    required
                    value={genre}
                    onChange={(e) => setGenre(e.target.value)}
                    placeholder="e.g. Sports"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Max Players</label>
                  <select
                    value={maxPlayers}
                    onChange={(e) => setMaxPlayers(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 text-xs text-slate-800"
                  >
                    <option value={1}>1 Player</option>
                    <option value={2}>2 Players</option>
                    <option value={4}>4 Players</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Availability</label>
                  <select
                    value={availabilityStatus}
                    onChange={(e) => setAvailabilityStatus(e.target.value as any)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 text-xs text-slate-800"
                  >
                    <option value="available">Available</option>
                    <option value="maintenance">Maintenance</option>
                    <option value="coming_soon">Coming Soon</option>
                  </select>
                </div>
              </div>

              {(() => {
                const matchedExp = experiences.find((ex) => ex.id === experienceId || ex.slug.includes(experience));
                const baseAmt = matchedExp?.pricingReference?.amount;
                const parsed = Number(hourlyPriceAdj);
                const delta = Number.isFinite(parsed) ? Math.max(-5000, Math.min(5000, Math.round(parsed))) : 0;
                const isVrHalfHour = Boolean(matchedExp?.slug.includes('vr'));
                const baseHourly = baseAmt !== undefined ? (isVrHalfHour ? baseAmt * 2 : baseAmt) : null;
                const previewHourly = baseHourly !== null ? Math.max(0, baseHourly + delta) : null;
                return (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="game-hourly-adj" className="text-xs font-bold text-slate-700">
                        Hourly price adjustment (₹/hr)
                      </label>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500">
                        {delta === 0
                          ? 'Standard rate'
                          : delta > 0
                          ? `+₹${delta}/hr increase`
                          : `−₹${Math.abs(delta)}/hr discount`}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        id="game-hourly-adj"
                        type="number"
                        step="10"
                        min={-5000}
                        max={5000}
                        value={hourlyPriceAdj}
                        onChange={(e) => setHourlyPriceAdj(e.target.value)}
                        placeholder="0"
                        className="w-32 bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono tabular-nums text-slate-900 focus:outline-none focus:border-amber-500"
                      />
                      <button
                        type="button"
                        onClick={() => setHourlyPriceAdj(String(delta - 20))}
                        className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                      >
                        −₹20
                      </button>
                      <button
                        type="button"
                        onClick={() => setHourlyPriceAdj('0')}
                        className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-[11px] font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        Reset
                      </button>
                      <button
                        type="button"
                        onClick={() => setHourlyPriceAdj(String(delta + 20))}
                        className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-[11px] font-semibold text-amber-700 hover:bg-amber-50 cursor-pointer"
                      >
                        +₹20
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {previewHourly !== null && baseHourly !== null
                        ? `Zone base ₹${baseHourly}/hr → effective ₹${previewHourly}/hr per player when this game is selected.`
                        : 'Use a negative amount for a discount or positive for an extra charge. Applies to new bookings only.'}
                    </p>
                  </div>
                );
              })()}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Image Artwork URL</label>
                <input
                  type="url"
                  required
                  value={image}
                  onChange={(e) => setImage(e.target.value)}
                  placeholder="https://images.unsplash.com/..."
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe gameplay, features, and graphics..."
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="px-5 py-2 rounded-xl text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] cursor-pointer"
                >
                  {isLoading ? 'Saving...' : 'Save Game'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
