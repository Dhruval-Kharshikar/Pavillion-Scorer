import { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowRight,
  BarChart3,
  Flame,
  PlusCircle,
  Swords,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { CricketMatch, Rivalry } from '../types/cricket';
import { formatOvers } from '../utils/scoringEngine';
import { getMatchTeamShortCode } from './MatchCardList';

interface RivalriesViewProps {
  user: User | null;
  matches: CricketMatch[];
  onOpenMatch: (match: CricketMatch, initialTab: 'live' | 'scorecard') => void;
  onStartMatchWithTeams: (teamA: string, teamB: string) => void;
}

const RIVALRIES_STORAGE_PREFIX = 'pavilion_scorer_rivalries_v1_';

export function RivalriesView({
  user,
  matches,
  onOpenMatch,
  onStartMatchWithTeams,
}: RivalriesViewProps) {
  const storageKey = `${RIVALRIES_STORAGE_PREFIX}${user?.uid || 'guest'}`;

  const [rivalries, setRivalries] = useState<Rivalry[]>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) return JSON.parse(saved) as Rivalry[];
    } catch {
      // Ignore parse errors
    }
    return [];
  });

  // Sync to local storage
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(rivalries));
    } catch {
      // Ignore quota errors
    }
  }, [rivalries, storageKey]);

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [rivalryName, setRivalryName] = useState('');
  const [teamA, setTeamA] = useState('');
  const [teamB, setTeamB] = useState('');
  const [description, setDescription] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Player comparison modal state
  const [comparisonModalRivalry, setComparisonModalRivalry] = useState<Rivalry | null>(null);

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

  // Auto-detect recurring team pairs with at least 1 match not yet tracked
  const suggestedPairs = useMemo(() => {
    const pairCounts = new Map<string, { teamA: string; teamB: string; count: number }>();
    matches.forEach((m) => {
      const tA = m.teamAName;
      const tB = m.teamBName;
      if (!tA || !tB || tA === tB) return;
      const key = [tA, tB].sort().join('___');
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

  // Compute stats for a specific rivalry
  const getRivalryStats = (r: Rivalry) => {
    const tA = r.teamA.toLowerCase();
    const tB = r.teamB.toLowerCase();

    const rivalryMatches = matches.filter((m) => {
      const mA = m.teamAName.toLowerCase();
      const mB = m.teamBName.toLowerCase();
      return (mA === tA && mB === tB) || (mA === tB && mB === tA);
    });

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
      encounters: rivalryMatches,
      totalPlayed: rivalryMatches.length,
      completedCount: winsA + winsB + ties,
      winsA,
      winsB,
      ties,
      highA,
      highB,
    };
  };

  const handleCreateRivalry = (e: React.FormEvent) => {
    e.preventDefault();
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

    const newRivalry: Rivalry = {
      id: `riv_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      name: trimmedName || `${trimmedA} vs ${trimmedB}`,
      teamA: trimmedA,
      teamB: trimmedB,
      description: description.trim() || undefined,
      createdAtMs: Date.now(),
    };

    setRivalries((prev) => [newRivalry, ...prev]);
    setCreateModalOpen(false);
    setRivalryName('');
    setTeamA('');
    setTeamB('');
    setDescription('');
    setErrorMsg(null);
  };

  const handleTrackSuggested = (pair: { teamA: string; teamB: string }) => {
    const newRivalry: Rivalry = {
      id: `riv_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      name: `${pair.teamA} vs ${pair.teamB}`,
      teamA: pair.teamA,
      teamB: pair.teamB,
      createdAtMs: Date.now(),
    };
    setRivalries((prev) => [newRivalry, ...prev]);
  };

  const handleDeleteRivalry = (id: string) => {
    setRivalries((prev) => prev.filter((r) => r.id !== id));
  };

  // Compute top performers across rivalry matches for player comparison modal
  const comparisonData = useMemo(() => {
    if (!comparisonModalRivalry) return null;
    const stats = getRivalryStats(comparisonModalRivalry);

    const batterMap = new Map<string, { name: string; team: string; runs: number; balls: number; fours: number; sixes: number }>();
    const bowlerMap = new Map<string, { name: string; team: string; wickets: number; runs: number; overs: number }>();

    stats.encounters.forEach((m) => {
      [m.innings1, m.innings2].forEach((inn) => {
        if (!inn) return;
        inn.batters.forEach((b) => {
          const key = `${b.name}___${inn.battingTeam}`;
          const prev = batterMap.get(key) || { name: b.name, team: inn.battingTeam, runs: 0, balls: 0, fours: 0, sixes: 0 };
          prev.runs += b.runs;
          prev.balls += b.balls;
          prev.fours += b.fours;
          prev.sixes += b.sixes;
          batterMap.set(key, prev);
        });

        inn.bowlers.forEach((bw) => {
          const key = `${bw.name}___${inn.bowlingTeam}`;
          const prev = bowlerMap.get(key) || { name: bw.name, team: inn.bowlingTeam, wickets: 0, runs: 0, overs: 0 };
          prev.wickets += bw.wickets;
          prev.runs += bw.runs;
          prev.overs += bw.legalBalls / 6;
          bowlerMap.set(key, prev);
        });
      });
    });

    const topBatters = Array.from(batterMap.values()).sort((a, b) => b.runs - a.runs).slice(0, 6);
    const topBowlers = Array.from(bowlerMap.values()).sort((a, b) => b.wickets - a.wickets || a.runs - b.runs).slice(0, 6);

    return {
      rivalry: comparisonModalRivalry,
      stats,
      topBatters,
      topBowlers,
    };
  }, [comparisonModalRivalry, matches]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10 pb-24 md:pb-12 space-y-8">
      {/* 1. Header */}
      <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6 shadow-sm">
        <div className="space-y-1.5 max-w-xl">
          <div className="flex items-center gap-2 text-xs font-semibold text-blue-700 dark:text-blue-400 uppercase tracking-wider">
            <Swords className="w-3.5 h-3.5" />
            <span>Head-to-Head Series</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0A1D3D] dark:text-white">
            Club &amp; Team Rivalries
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Track historical win records, head-to-head encounters, and player statistics between your recurring cricket matchups.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setErrorMsg(null);
            setCreateModalOpen(true);
          }}
          className="min-h-[44px] px-5 py-2.5 bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-2 shrink-0 self-start sm:self-auto shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          <PlusCircle className="w-4 h-4 shrink-0" />
          <span>Create Rivalry</span>
        </button>
      </div>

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
        <h2 id="active-rivalries" className="sr-only">Active Tracked Rivalries</h2>

        {rivalries.length === 0 ? (
          <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl p-10 sm:p-14 text-center space-y-3 shadow-sm">
            <Swords className="w-10 h-10 text-slate-400 dark:text-slate-500 mx-auto" />
            <h3 className="font-display text-lg font-bold text-[#0A1D3D] dark:text-white">
              No rivalries configured yet
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
              Create custom rivalries to compare head-to-head records, highest innings totals, and player match statistics between any two teams.
            </p>
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setCreateModalOpen(true);
              }}
              className="mt-3 min-h-[44px] px-5 py-2.5 bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-2 shadow-sm"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Create Your First Rivalry</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {rivalries.map((r) => {
              const stats = getRivalryStats(r);
              const totalGames = stats.completedCount || 1;
              const winPctA = Math.round((stats.winsA / totalGames) * 100);
              const winPctB = Math.round((stats.winsB / totalGames) * 100);

              return (
                <div
                  key={r.id}
                  className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between gap-5 shadow-sm"
                >
                  <div className="space-y-4">
                    {/* Rivalry Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-[11px] font-semibold tracking-wider uppercase text-blue-700 dark:text-blue-400">
                          {stats.totalPlayed} Match{stats.totalPlayed !== 1 ? 'es' : ''} Encountered
                        </span>
                        <h3 className="font-display text-xl font-bold text-[#0A1D3D] dark:text-white mt-0.5">
                          {r.name}
                        </h3>
                        {r.description && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            {r.description}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        aria-label={`Delete rivalry ${r.name}`}
                        onClick={() => handleDeleteRivalry(r.id)}
                        className="text-slate-400 hover:text-red-600 dark:text-slate-500 dark:hover:text-red-400 p-1.5 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Team Names and Win Counts */}
                    <div className="bg-slate-50 dark:bg-[#070E20] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <p className="font-display text-sm sm:text-base font-bold text-[#0A1D3D] dark:text-white truncate">
                            {r.teamA}
                          </p>
                          <p className="font-mono text-2xl font-black text-blue-700 dark:text-blue-400 tabular-nums">
                            {stats.winsA} <span className="text-xs font-normal text-slate-500">wins</span>
                          </p>
                          <p className="text-[11px] text-slate-500 font-mono">
                            High: {stats.highA || '—'}
                          </p>
                        </div>

                        <div className="space-y-1 text-right">
                          <p className="font-display text-sm sm:text-base font-bold text-[#0A1D3D] dark:text-white truncate">
                            {r.teamB}
                          </p>
                          <p className="font-mono text-2xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                            {stats.winsB} <span className="text-xs font-normal text-slate-500">wins</span>
                          </p>
                          <p className="text-[11px] text-slate-500 font-mono">
                            High: {stats.highB || '—'}
                          </p>
                        </div>
                      </div>

                      {/* Head-to-Head Win Proportion Bar */}
                      {stats.completedCount > 0 ? (
                        <div className="space-y-1">
                          <div className="h-2 w-full bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden flex">
                            <div
                              style={{ width: `${winPctA}%` }}
                              className="bg-blue-600 dark:bg-blue-500 transition-all duration-300"
                              title={`${r.teamA}: ${winPctA}%`}
                            />
                            <div
                              style={{ width: `${winPctB}%` }}
                              className="bg-emerald-600 dark:bg-emerald-500 transition-all duration-300"
                              title={`${r.teamB}: ${winPctB}%`}
                            />
                          </div>
                          <div className="flex justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400">
                            <span>{winPctA}%</span>
                            {stats.ties > 0 && <span>{stats.ties} tie{stats.ties > 1 ? 's' : ''}</span>}
                            <span>{winPctB}%</span>
                          </div>
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-400 dark:text-slate-500 text-center">
                          No completed matches recorded yet between these teams.
                        </p>
                      )}
                    </div>

                    {/* Recent Encounters List */}
                    <div className="space-y-2">
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                        Recent Encounters ({stats.encounters.length})
                      </p>
                      {stats.encounters.length > 0 ? (
                        <div className="space-y-1.5 max-h-44 overflow-y-auto no-scrollbar pr-1">
                          {stats.encounters.slice(0, 3).map((match) => (
                            <div
                              key={match.id}
                              className="bg-white dark:bg-[#070E20] border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 flex items-center justify-between text-xs gap-2"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                                  {match.resultText || `${match.innings1.battingTeam} vs ${match.innings1.bowlingTeam}`}
                                </p>
                                <p className="text-[11px] text-slate-400">
                                  {new Date(match.updatedAtMs || match.createdAtMs).toLocaleDateString()} · {match.venue || match.format}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => onOpenMatch(match, 'scorecard')}
                                className="px-2.5 py-1 bg-slate-100 hover:bg-blue-100 hover:text-blue-900 dark:bg-slate-800 dark:hover:bg-blue-900/60 text-slate-700 dark:text-slate-300 font-medium rounded text-[11px] whitespace-nowrap shrink-0 transition-colors"
                              >
                                Scorecard
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400 dark:text-slate-500">
                          Matches between {r.teamA} and {r.teamB} will automatically populate here.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Actions Footer */}
                  <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setComparisonModalRivalry(r)}
                      className="min-h-[38px] px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5"
                    >
                      <BarChart3 className="w-3.5 h-3.5" />
                      <span>Player Comparisons</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onStartMatchWithTeams(r.teamA, r.teamB)}
                      className="min-h-[38px] px-4 py-1.5 bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs"
                    >
                      <span>Play Match</span>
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
                <h3 id="create-rivalry-title" className="font-display text-lg font-bold text-[#0A1D3D] dark:text-white">
                  Create New Rivalry
                </h3>
              </div>
              <button
                type="button"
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

            <form onSubmit={handleCreateRivalry} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Rivalry Title (Optional)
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
                  className="min-h-[40px] px-5 py-2 bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-xs font-semibold rounded-xl transition-colors"
                >
                  Save Rivalry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5. Player Comparison Modal */}
      {comparisonData && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="comparison-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 max-w-2xl w-full max-h-[90vh] overflow-y-auto space-y-6 shadow-2xl relative">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold text-blue-700 dark:text-blue-400 uppercase tracking-wider">
                  Player Comparison
                </span>
                <h3 id="comparison-modal-title" className="font-display text-xl font-bold text-[#0A1D3D] dark:text-white">
                  {comparisonData.rivalry.name} Top Performers
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setComparisonModalRivalry(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Top Batters */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-500" />
                <h4 className="font-display text-sm font-bold text-[#0A1D3D] dark:text-white uppercase tracking-wider">
                  Leading Run Scorers in this Rivalry
                </h4>
              </div>
              {comparisonData.topBatters.length > 0 ? (
                <div className="bg-slate-50 dark:bg-[#070E20] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800/80 overflow-hidden">
                  {comparisonData.topBatters.map((b) => (
                    <div key={b.name} className="p-3 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-bold text-[#0A1D3D] dark:text-white mr-2">{b.name}</span>
                        <span className="text-slate-400 text-[11px]">({b.team})</span>
                      </div>
                      <div className="font-mono tabular-nums text-right">
                        <span className="font-bold text-slate-900 dark:text-white mr-3">{b.runs} runs</span>
                        <span className="text-slate-400 text-[11px]">{b.balls} balls · {b.fours} 4s · {b.sixes} 6s</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">No batting innings recorded in this series yet.</p>
              )}
            </div>

            {/* Top Bowlers */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-blue-500" />
                <h4 className="font-display text-sm font-bold text-[#0A1D3D] dark:text-white uppercase tracking-wider">
                  Leading Wicket Takers in this Rivalry
                </h4>
              </div>
              {comparisonData.topBowlers.length > 0 ? (
                <div className="bg-slate-50 dark:bg-[#070E20] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800/80 overflow-hidden">
                  {comparisonData.topBowlers.map((bw) => (
                    <div key={bw.name} className="p-3 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-bold text-[#0A1D3D] dark:text-white mr-2">{bw.name}</span>
                        <span className="text-slate-400 text-[11px]">({bw.team})</span>
                      </div>
                      <div className="font-mono tabular-nums text-right">
                        <span className="font-bold text-slate-900 dark:text-white mr-3">{bw.wickets} wkts</span>
                        <span className="text-slate-400 text-[11px]">{bw.runs} runs · {bw.overs.toFixed(1)} overs</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">No bowling figures recorded in this series yet.</p>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setComparisonModalRivalry(null)}
                className="min-h-[40px] px-5 py-2 bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-xs font-semibold rounded-xl transition-colors"
              >
                Close Comparison
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
