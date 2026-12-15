import { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Flame,
  LogIn,
  PlusCircle,
  Swords,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { CricketMatch, Rivalry } from '../types/cricket';
import { getRivalryDisplayHeading, getShortTeamName } from '../utils/scoringEngine';

interface RivalriesViewProps {
  user: User | null;
  matches: CricketMatch[];
  rivalries: Rivalry[];
  loading: boolean;
  error?: string | null;
  onCreateRivalry: (input: {
    name: string;
    teamA: string;
    teamB: string;
    description?: string;
  }) => Promise<void> | void;
  onDeleteRivalry: (rivalryId: string) => Promise<void> | void;
  onStartRivalryMatch: (teamA: string, teamB: string) => void;
  onOpenComparison: (rivalry: Rivalry) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onBack: () => void;
}

export function RivalriesView({
  user,
  matches,
  rivalries,
  loading,
  error = null,
  onCreateRivalry,
  onDeleteRivalry,
  onStartRivalryMatch,
  onOpenComparison,
  onOpenAuth,
  onBack,
}: RivalriesViewProps) {
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [rivalryName, setRivalryName] = useState('');
  const [teamA, setTeamA] = useState('');
  const [teamB, setTeamB] = useState('');
  const [description, setDescription] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Extract all unique team names from existing matches
  const knownTeams = useMemo(() => {
    const set = new Set<string>();
    matches.forEach((m) => {
      if (m.teamAName) set.add(m.teamAName);
      if (m.teamBName) set.add(m.teamBName);
      if (m.innings1?.battingTeam) set.add(m.innings1.battingTeam);
      if (m.innings1?.bowlingTeam) set.add(m.innings1.bowlingTeam);
    });
    return Array.from(set).sort();
  }, [matches]);

  // Auto-detect team pairs from user matches not yet tracked as a rivalry
  const suggestedPairs = useMemo(() => {
    const pairCounts = new Map<string, { teamA: string; teamB: string; count: number }>();
    matches.forEach((m) => {
      const tA = m.teamAName;
      const tB = m.teamBName;
      if (!tA || !tB || tA.toLowerCase() === tB.toLowerCase()) return;
      const key = [tA.toLowerCase(), tB.toLowerCase()].sort().join('___');
      const prev = pairCounts.get(key);
      if (prev) {
        prev.count += 1;
      } else {
        pairCounts.set(key, { teamA: tA, teamB: tB, count: 1 });
      }
    });

    return Array.from(pairCounts.values()).filter((p) => {
      return !rivalries.some(
        (r) =>
          (r.teamA.toLowerCase() === p.teamA.toLowerCase() &&
            r.teamB.toLowerCase() === p.teamB.toLowerCase()) ||
          (r.teamA.toLowerCase() === p.teamB.toLowerCase() &&
            r.teamB.toLowerCase() === p.teamA.toLowerCase())
      );
    });
  }, [matches, rivalries]);

  const getRivalryStats = (r: Rivalry) => {
    const tA = r.teamA.toLowerCase();
    const tB = r.teamB.toLowerCase();

    const rivalryMatches = matches
      .filter((m) => {
        const mA = m.teamAName.toLowerCase();
        const mB = m.teamBName.toLowerCase();
        return (mA === tA && mB === tB) || (mA === tB && mB === tA);
      })
      .sort((a, b) => (b.createdAtMs || b.updatedAtMs) - (a.createdAtMs || a.updatedAtMs));

    let winsA = 0;
    let winsB = 0;
    let ties = 0;
    let highA = 0;
    let highB = 0;

    rivalryMatches.forEach((m) => {
      if (m.status !== 'completed' || !m.innings2) return;

      const inn1Team = m.innings1.battingTeam.toLowerCase();
      const inn2Team = m.innings2.battingTeam.toLowerCase();

      const runsInn1 = m.innings1.runs;
      const runsInn2 = m.innings2.runs;

      if (inn1Team === tA) highA = Math.max(highA, runsInn1);
      if (inn1Team === tB) highB = Math.max(highB, runsInn1);
      if (inn2Team === tA) highA = Math.max(highA, runsInn2);
      if (inn2Team === tB) highB = Math.max(highB, runsInn2);

      if (runsInn1 > runsInn2) {
        if (inn1Team === tA) winsA++;
        else if (inn1Team === tB) winsB++;
      } else if (runsInn2 > runsInn1) {
        if (inn2Team === tA) winsA++;
        else if (inn2Team === tB) winsB++;
      } else {
        ties++;
      }
    });

    return {
      totalPlayed: rivalryMatches.length,
      completedCount: winsA + winsB + ties,
      winsA,
      winsB,
      ties,
      highA,
      highB,
    };
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const trimmedName = rivalryName.trim();
    const trimmedA = teamA.trim();
    const trimmedB = teamB.trim();

    if (!trimmedA || !trimmedB) {
      setErrorMsg('Please select or specify both participating teams.');
      return;
    }
    if (trimmedA.toLowerCase() === trimmedB.toLowerCase()) {
      setErrorMsg('Participating teams must be different.');
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);
    try {
      await onCreateRivalry({
        name:
          trimmedName ||
          `${getShortTeamName(trimmedA, matches)} vs ${getShortTeamName(trimmedB, matches)}`,
        teamA: trimmedA,
        teamB: trimmedB,
        description: description.trim() || undefined,
      });
      setCreateModalOpen(false);
      setRivalryName('');
      setTeamA('');
      setTeamB('');
      setDescription('');
    } catch {
      setErrorMsg('Unable to save rivalry right now. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleTrackSuggested = async (pair: { teamA: string; teamB: string }) => {
    try {
      await onCreateRivalry({
        name: `${getShortTeamName(pair.teamA, matches)} vs ${getShortTeamName(pair.teamB, matches)}`,
        teamA: pair.teamA,
        teamB: pair.teamB,
      });
    } catch {
      // Handled via parent error notice
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-4 sm:py-10 pb-24 md:pb-12 space-y-5 sm:space-y-8">
      {/* 1. Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3.5 sm:gap-6">
        <div className="space-y-1 max-w-xl">
          <button
            type="button"
            onClick={onBack}
            aria-label="Go back"
            title="Go back"
            className="mb-1 p-1.5 -ml-1.5 bg-transparent border-0 inline-flex items-center justify-center text-black hover:text-slate-600 dark:text-white dark:hover:text-slate-300 transition-colors focus:outline-none"
          >
            <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
          <h1 className="font-display text-xl sm:text-3xl font-bold tracking-tight text-[#0A1D3D] dark:text-white">
            Team Rivalries
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Track head-to-head records, highest totals, and player comparisons across teams you manage.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!user && (
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="min-h-[38px] sm:min-h-[44px] px-3.5 sm:px-4 py-2 sm:py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-blue-100 hover:text-[#0A1D3D] dark:hover:bg-blue-900/60 dark:hover:text-blue-100 text-slate-800 dark:text-slate-200 text-xs sm:text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5"
            >
              <LogIn className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>Sign in to Sync</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              setCreateModalOpen(true);
            }}
            className="min-h-[38px] sm:min-h-[44px] px-4 sm:px-5 py-2 sm:py-2.5 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5 sm:gap-2 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            <PlusCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span>Create Rivalry</span>
          </button>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-2xl p-4 flex items-center gap-3 text-sm text-red-800 dark:text-red-200"
        >
          <AlertCircle className="w-5 h-5 shrink-0 text-red-600 dark:text-red-400" />
          <p>{error}</p>
        </div>
      )}

      {/* 2. Suggested Rivalries from Match History */}
      {suggestedPairs.length > 0 && (
        <section aria-labelledby="suggested-rivalries" className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            <Flame className="w-3.5 h-3.5 text-amber-500" />
            <h2 id="suggested-rivalries">Detected from your Match History</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {suggestedPairs.map((pair) => (
              <div
                key={`${pair.teamA}_${pair.teamB}`}
                className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-center justify-between gap-3 shadow-xs"
              >
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-[#0A1D3D] dark:text-white truncate">
                    {pair.teamA} vs {pair.teamB}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {pair.count} match{pair.count > 1 ? 'es' : ''} recorded
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleTrackSuggested(pair)}
                  className="min-h-[36px] px-3 py-1.5 bg-slate-100 hover:bg-blue-100 hover:text-[#0A1D3D] dark:bg-slate-800 dark:hover:bg-blue-900/60 dark:hover:text-blue-200 text-slate-800 dark:text-slate-200 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Track Rivalry
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 3. Existing Rivalries List */}
      <section aria-labelledby="active-rivalries" className="space-y-6">
        <h2 id="active-rivalries" className="sr-only">
          Active Tracked Rivalries
        </h2>

        {loading && rivalries.length === 0 ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {[1, 2].map((n) => (
              <div
                key={n}
                className="h-72 bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 animate-pulse"
              />
            ))}
          </div>
        ) : rivalries.length === 0 ? (
          <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl p-10 sm:p-14 text-center space-y-3 shadow-sm">
            <Swords className="w-10 h-10 text-slate-400 dark:text-slate-500 mx-auto" />
            <h3 className="font-display text-lg font-bold text-[#0A1D3D] dark:text-white">
              No rivalries configured yet
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
              Create custom rivalries to compare head-to-head records, highest innings totals, and
              player match statistics between any two teams.
            </p>
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setCreateModalOpen(true);
              }}
              className="mt-3 min-h-[44px] px-5 py-2.5 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-2 shadow-sm"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Create Your First Rivalry</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {rivalries.map((r) => {
              const stats = getRivalryStats(r);
              const displayHeading = getRivalryDisplayHeading(r, matches);
              const totalGames = stats.completedCount || 1;
              const winPctA = Math.round((stats.winsA / totalGames) * 100);
              const winPctB = Math.round((stats.winsB / totalGames) * 100);

              return (
                <div
                  key={r.id}
                  className="bg-white dark:bg-[#0A1735] border border-blue-200/80 dark:border-blue-900/50 rounded-2xl p-4 sm:p-6 flex flex-col justify-between gap-4 sm:gap-5 shadow-xs hover:border-blue-300 dark:hover:border-blue-700 transition-colors"
                >
                  <div className="space-y-3.5 sm:space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-[10px] sm:text-[11px] font-semibold tracking-wider uppercase text-blue-700 dark:text-blue-300">
                          {stats.totalPlayed} Match{stats.totalPlayed !== 1 ? 'es' : ''} Recorded
                        </span>
                        <h3 className="font-display text-base sm:text-xl font-bold text-[#0A1D3D] dark:text-white mt-0.5">
                          {displayHeading}
                        </h3>
                        {r.description && (
                          <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-1">
                            {r.description}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        aria-label={`Delete rivalry ${displayHeading}`}
                        onClick={() => onDeleteRivalry(r.id)}
                        className="text-slate-400 hover:text-red-600 dark:text-slate-500 dark:hover:text-red-400 p-1.5 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="bg-blue-50/50 dark:bg-[#07132B] border border-blue-100 dark:border-blue-900/50 rounded-xl p-3 sm:p-4 space-y-2.5 sm:space-y-3">
                      <div className="grid grid-cols-2 gap-3 sm:gap-4">
                        <div className="space-y-0.5 sm:space-y-1">
                          <p className="font-display text-xs sm:text-base font-bold text-[#0A1D3D] dark:text-white truncate">
                            {r.teamA}
                          </p>
                          <p className="font-mono text-xl sm:text-2xl font-black text-blue-700 dark:text-blue-400 tabular-nums">
                            {stats.winsA}{' '}
                            <span className="text-[11px] sm:text-xs font-normal text-slate-500">wins</span>
                          </p>
                          <p className="text-[10px] sm:text-[11px] text-slate-500 font-mono">
                            High: {stats.highA || '—'}
                          </p>
                        </div>

                        <div className="space-y-0.5 sm:space-y-1 text-right">
                          <p className="font-display text-xs sm:text-base font-bold text-[#0A1D3D] dark:text-white truncate">
                            {r.teamB}
                          </p>
                          <p className="font-mono text-xl sm:text-2xl font-black text-orange-600 dark:text-orange-400 tabular-nums">
                            {stats.winsB}{' '}
                            <span className="text-[11px] sm:text-xs font-normal text-slate-500">wins</span>
                          </p>
                          <p className="text-[10px] sm:text-[11px] text-slate-500 font-mono">
                            High: {stats.highB || '—'}
                          </p>
                        </div>
                      </div>

                      {stats.completedCount > 0 ? (
                        <div className="space-y-1">
                          <div className="h-2.5 w-full bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden flex">
                            <div
                              style={{ width: `${winPctA}%` }}
                              className="bg-blue-600 dark:bg-blue-500 transition-all duration-300"
                              title={`${r.teamA}: ${winPctA}%`}
                            />
                            <div
                              style={{ width: `${winPctB}%` }}
                              className="bg-orange-500 dark:bg-orange-400 transition-all duration-300"
                              title={`${r.teamB}: ${winPctB}%`}
                            />
                          </div>
                          <div className="flex justify-between text-[10px] font-mono">
                            <span className="font-semibold text-blue-700 dark:text-blue-400">{winPctA}%</span>
                            {stats.ties > 0 && (
                              <span className="text-slate-500 dark:text-slate-400">
                                {stats.ties} tie{stats.ties > 1 ? 's' : ''}
                              </span>
                            )}
                            <span className="font-semibold text-orange-600 dark:text-orange-400">{winPctB}%</span>
                          </div>
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-400 dark:text-slate-500 text-center">
                          No completed matches recorded yet between these teams.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 sm:pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2.5 sm:gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenComparison(r)}
                      className="min-h-[36px] sm:min-h-[38px] px-3 sm:px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] sm:text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <BarChart3 className="w-3.5 h-3.5" />
                      <span>Player Comparison</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onStartRivalryMatch(r.teamA, r.teamB)}
                      className="min-h-[36px] sm:min-h-[38px] px-3.5 sm:px-4 py-1.5 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-[11px] sm:text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs"
                    >
                      <span>Start Match</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. Create Rivalry Modal */}
      {createModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-rivalry-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 max-w-lg w-full space-y-5 shadow-2xl relative">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Swords className="w-5 h-5 text-blue-700 dark:text-blue-400" />
                <h3
                  id="create-rivalry-title"
                  className="font-display text-lg font-bold text-[#0A1D3D] dark:text-white"
                >
                  Create Rivalry
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setCreateModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {errorMsg && (
              <p className="text-xs text-red-700 dark:text-red-400 font-medium bg-red-50 dark:bg-red-950/50 p-2.5 rounded-lg border border-red-200 dark:border-red-800">
                {errorMsg}
              </p>
            )}

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Rivalry Name (Optional)
                  <input
                    type="text"
                    maxLength={80}
                    value={rivalryName}
                    onChange={(e) => setRivalryName(e.target.value)}
                    placeholder="e.g. The Sunday League Derby"
                    className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#070E20] text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-800 dark:focus:border-blue-500"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Team A
                    <input
                      type="text"
                      list="teams-list-a"
                      maxLength={60}
                      value={teamA}
                      onChange={(e) => {
                        setTeamA(e.target.value);
                        setErrorMsg(null);
                      }}
                      placeholder="e.g. Titans"
                      className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#070E20] text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-800 dark:focus:border-blue-500"
                    />
                    <datalist id="teams-list-a">
                      {knownTeams.map((t) => (
                        <option key={t} value={t} />
                      ))}
                    </datalist>
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Team B
                    <input
                      type="text"
                      list="teams-list-b"
                      maxLength={60}
                      value={teamB}
                      onChange={(e) => {
                        setTeamB(e.target.value);
                        setErrorMsg(null);
                      }}
                      placeholder="e.g. Royals"
                      className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#070E20] text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-800 dark:focus:border-blue-500"
                    />
                    <datalist id="teams-list-b">
                      {knownTeams.map((t) => (
                        <option key={t} value={t} />
                      ))}
                    </datalist>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Notes or Series Context (Optional)
                  <textarea
                    rows={2}
                    maxLength={200}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="e.g. Annual summer cup between local clubs."
                    className="mt-1.5 w-full px-3.5 py-2 text-sm bg-white dark:bg-[#070E20] text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-800 dark:focus:border-blue-500"
                  />
                </label>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="min-h-[40px] px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-medium rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="min-h-[40px] px-5 py-2 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 disabled:opacity-60 text-white text-xs font-semibold rounded-xl transition-colors"
                >
                  {isSaving ? 'Saving...' : 'Save Rivalry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
