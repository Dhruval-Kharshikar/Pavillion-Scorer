import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  ChevronDown,
  ChevronUp,
  Swords,
  Trophy,
} from 'lucide-react';
import { CricketMatch, Rivalry } from '../types/cricket';
import { calcEconomy, calcStrikeRate, getRivalryDisplayHeading } from '../utils/scoringEngine';

const INITIAL_VISIBLE_PLAYERS = 4;
const PLAYERS_PAGE_STEP = 20;

interface RivalryComparisonViewProps {
  rivalry: Rivalry | null;
  matches: CricketMatch[];
  loading?: boolean;
  onBack: () => void;
}

export function RivalryComparisonView({
  rivalry,
  matches,
  loading = false,
  onBack,
}: RivalryComparisonViewProps) {
  const [visibleBattersLimit, setVisibleBattersLimit] = useState(INITIAL_VISIBLE_PLAYERS);
  const [visibleBowlersLimit, setVisibleBowlersLimit] = useState(INITIAL_VISIBLE_PLAYERS);

  useEffect(() => {
    setVisibleBattersLimit(INITIAL_VISIBLE_PLAYERS);
    setVisibleBowlersLimit(INITIAL_VISIBLE_PLAYERS);
  }, [rivalry?.id]);

  const comparisonData = useMemo(() => {
    if (!rivalry) return null;

    const tA = rivalry.teamA.toLowerCase();
    const tB = rivalry.teamB.toLowerCase();

    const encounters = matches
      .filter((m) => {
        const mA = m.teamAName.toLowerCase();
        const mB = m.teamBName.toLowerCase();
        return (mA === tA && mB === tB) || (mA === tB && mB === tA);
      })
      .sort((a, b) => (b.updatedAtMs || b.createdAtMs) - (a.updatedAtMs || a.createdAtMs));

    const batterMap = new Map<
      string,
      { name: string; team: string; runs: number; balls: number }
    >();
    const bowlerMap = new Map<
      string,
      { name: string; team: string; wickets: number; runs: number; legalBalls: number }
    >();

    encounters.forEach((m) => {
      [m.innings1, m.innings2].forEach((inn) => {
        if (!inn) return;
        inn.batters.forEach((b) => {
          if (b.runs === 0 && b.balls === 0 && !b.isOut) return;
          const key = `${b.name.trim().toLowerCase()}___${inn.battingTeam.trim().toLowerCase()}`;
          const prev = batterMap.get(key) || {
            name: b.name.trim(),
            team: inn.battingTeam.trim(),
            runs: 0,
            balls: 0,
          };
          prev.runs += b.runs;
          prev.balls += b.balls;
          batterMap.set(key, prev);
        });

        inn.bowlers.forEach((bw) => {
          if (bw.legalBalls === 0 && bw.runs === 0 && bw.wickets === 0) return;
          const key = `${bw.name.trim().toLowerCase()}___${inn.bowlingTeam.trim().toLowerCase()}`;
          const prev = bowlerMap.get(key) || {
            name: bw.name.trim(),
            team: inn.bowlingTeam.trim(),
            wickets: 0,
            runs: 0,
            legalBalls: 0,
          };
          prev.wickets += bw.wickets;
          prev.runs += bw.runs;
          prev.legalBalls += bw.legalBalls;
          bowlerMap.set(key, prev);
        });
      });
    });

    const topBatters = Array.from(batterMap.values()).sort((a, b) => {
      if (b.runs !== a.runs) return b.runs - a.runs;
      const srA = a.balls > 0 ? a.runs / a.balls : 0;
      const srB = b.balls > 0 ? b.runs / b.balls : 0;
      return srB - srA;
    });

    const topBowlers = Array.from(bowlerMap.values()).sort((a, b) => {
      if (b.wickets !== a.wickets) return b.wickets - a.wickets;
      const ecoA = a.legalBalls > 0 ? a.runs / a.legalBalls : Number.POSITIVE_INFINITY;
      const ecoB = b.legalBalls > 0 ? b.runs / b.legalBalls : Number.POSITIVE_INFINITY;
      return ecoA - ecoB;
    });

    return {
      topBatters,
      topBowlers,
    };
  }, [rivalry, matches]);

  if (loading && !rivalry) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-4">
        <div className="h-32 bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl animate-pulse p-6" />
        <div className="h-64 bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl animate-pulse p-6" />
      </div>
    );
  }

  if (!rivalry || !comparisonData) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-12 pb-24 space-y-4">
        <button
          type="button"
          onClick={onBack}
          aria-label="Go back"
          title="Go back"
          className="p-1.5 -ml-1.5 bg-transparent border-0 inline-flex items-center justify-center text-black hover:text-slate-600 dark:text-white dark:hover:text-slate-300 transition-colors focus:outline-none"
        >
          <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>
        <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-10 text-center space-y-4 shadow-sm">
          <Swords className="w-9 h-9 text-slate-400 dark:text-slate-500 mx-auto" />
          <h1 className="font-display text-lg sm:text-2xl font-bold text-[#0A1D3D] dark:text-white">
            Rivalry Not Found
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
            This rivalry comparison may have been deleted or is unavailable in your current session.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="min-h-[40px] px-4 py-2 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Rivalries</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-4 sm:py-8 pb-24 md:pb-12 space-y-4 sm:space-y-6">
      {/* Page Header */}
      <div className="space-y-1.5">
        <button
          type="button"
          onClick={onBack}
          aria-label="Go back"
          title="Go back"
          className="p-1.5 -ml-1.5 bg-transparent border-0 inline-flex items-center justify-center text-black hover:text-slate-600 dark:text-white dark:hover:text-slate-300 transition-colors focus:outline-none"
        >
          <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>

        <h1 className="font-display text-xl sm:text-3xl font-bold tracking-tight text-[#0A1D3D] dark:text-white">
          {getRivalryDisplayHeading(rivalry, matches)} Top Performers
        </h1>
      </div>

      {/* Leading Run Scorers Table */}
      <section className="bg-white dark:bg-[#0A1735] border border-blue-200/80 dark:border-blue-900/50 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-4 sm:px-5 py-3 sm:py-3.5 bg-blue-50/80 dark:bg-[#0C1E42] border-b border-blue-100 dark:border-blue-900/50 text-slate-900 dark:text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Trophy className="w-4 h-4 text-blue-600 dark:text-sky-300 shrink-0" />
            <h2 className="font-display text-xs sm:text-base font-bold text-slate-900 dark:text-white truncate">
              Leading Run Scorers
            </h2>
          </div>
          <span className="text-[10px] sm:text-xs font-mono text-slate-500 dark:text-blue-100 tabular-nums shrink-0">
            {comparisonData.topBatters.length}{' '}
            {comparisonData.topBatters.length === 1 ? 'Batter' : 'Batters'}
          </span>
        </div>

        {comparisonData.topBatters.length > 0 ? (
          (() => {
            const visibleBatters = comparisonData.topBatters.slice(0, visibleBattersLimit);
            const hasMoreBatters = comparisonData.topBatters.length > visibleBattersLimit;
            const nextBattersLimit =
              visibleBattersLimit < PLAYERS_PAGE_STEP
                ? PLAYERS_PAGE_STEP
                : visibleBattersLimit + PLAYERS_PAGE_STEP;
            const isBattersExpanded = visibleBattersLimit > INITIAL_VISIBLE_PLAYERS;

            return (
              <>
                <table className="w-full text-[11px] sm:text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070E20] text-[10px] sm:text-xs text-slate-500 dark:text-slate-400">
                      <th className="py-2 sm:py-2.5 pl-3 pr-1.5 sm:px-5 text-left font-medium w-8">
                        #
                      </th>
                      <th className="py-2 sm:py-2.5 px-1.5 sm:px-4 text-left font-medium">
                        Player
                      </th>
                      <th className="hidden sm:table-cell py-2.5 px-4 text-left font-medium">
                        Team
                      </th>
                      <th className="py-2 sm:py-2.5 px-2 sm:px-4 text-right font-medium">
                        Runs
                      </th>
                      <th className="py-2 sm:py-2.5 pl-2 pr-3 sm:px-5 text-right font-medium">
                        <span className="sm:hidden">SR</span>
                        <span className="hidden sm:inline">Strike Rate</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {visibleBatters.map((batter, idx) => (
                      <tr
                        key={`${batter.name}_${batter.team}`}
                        className="hover:bg-blue-50/40 dark:hover:bg-slate-800/50 transition-colors"
                      >
                        <td className="py-2.5 sm:py-3 pl-3 pr-1.5 sm:px-5 font-mono text-[10px] sm:text-xs text-slate-400 dark:text-slate-500 tabular-nums align-top sm:align-middle">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 sm:py-3 px-1.5 sm:px-4 font-semibold text-[#0A1D3D] dark:text-white whitespace-normal break-words">
                          <div>{batter.name}</div>
                          <div className="sm:hidden text-[10px] font-normal text-slate-500 dark:text-slate-400 mt-0.5">
                            {batter.team}
                          </div>
                        </td>
                        <td className="hidden sm:table-cell py-3 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-normal break-words">
                          {batter.team}
                        </td>
                        <td className="py-2.5 sm:py-3 px-2 sm:px-4 text-right font-mono font-bold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                          {batter.runs}
                        </td>
                        <td className="py-2.5 sm:py-3 pl-2 pr-3 sm:px-5 text-right font-mono text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap">
                          {calcStrikeRate(batter.runs, batter.balls)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {(hasMoreBatters || isBattersExpanded) && (
                  <div className="px-4 sm:px-6 pt-3 pb-3.5 border-t border-slate-100 dark:border-slate-800 bg-gradient-to-b from-slate-50/70 to-white dark:from-slate-900/40 dark:to-[#0B152C] flex items-center justify-center gap-2.5 flex-wrap">
                    {hasMoreBatters && (
                      <button
                        type="button"
                        onClick={() => setVisibleBattersLimit(nextBattersLimit)}
                        className="group inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/90 border border-blue-200/80 dark:border-blue-800/80 text-xs font-semibold text-[#0A1D3D] dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-900/80 transition-colors"
                      >
                        <span>
                          View more (up to{' '}
                          {Math.min(comparisonData.topBatters.length, nextBattersLimit)} of{' '}
                          {comparisonData.topBatters.length})
                        </span>
                        <ChevronDown className="w-3.5 h-3.5 group-hover:translate-y-0.5 transition-transform" />
                      </button>
                    )}
                    {isBattersExpanded && (
                      <button
                        type="button"
                        onClick={() => setVisibleBattersLimit(INITIAL_VISIBLE_PLAYERS)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-[#0A1D3D] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <span>Show fewer</span>
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </>
            );
          })()
        ) : (
          <p className="py-8 px-4 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            No batting innings recorded in this rivalry yet.
          </p>
        )}
      </section>

      {/* Leading Wicket Takers Table */}
      <section className="bg-white dark:bg-[#0A1735] border border-blue-200/80 dark:border-blue-900/50 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-4 sm:px-5 py-3 sm:py-3.5 bg-blue-50/80 dark:bg-[#0C1E42] border-b border-blue-100 dark:border-blue-900/50 text-slate-900 dark:text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BarChart3 className="w-4 h-4 text-blue-600 dark:text-sky-300 shrink-0" />
            <h2 className="font-display text-xs sm:text-base font-bold text-slate-900 dark:text-white truncate">
              Leading Wicket Takers
            </h2>
          </div>
          <span className="text-[10px] sm:text-xs font-mono text-slate-500 dark:text-blue-100 tabular-nums shrink-0">
            {comparisonData.topBowlers.length}{' '}
            {comparisonData.topBowlers.length === 1 ? 'Bowler' : 'Bowlers'}
          </span>
        </div>

        {comparisonData.topBowlers.length > 0 ? (
          (() => {
            const visibleBowlers = comparisonData.topBowlers.slice(0, visibleBowlersLimit);
            const hasMoreBowlers = comparisonData.topBowlers.length > visibleBowlersLimit;
            const nextBowlersLimit =
              visibleBowlersLimit < PLAYERS_PAGE_STEP
                ? PLAYERS_PAGE_STEP
                : visibleBowlersLimit + PLAYERS_PAGE_STEP;
            const isBowlersExpanded = visibleBowlersLimit > INITIAL_VISIBLE_PLAYERS;

            return (
              <>
                <table className="w-full text-[11px] sm:text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070E20] text-[10px] sm:text-xs text-slate-500 dark:text-slate-400">
                      <th className="py-2 sm:py-2.5 pl-3 pr-1.5 sm:px-5 text-left font-medium w-8">
                        #
                      </th>
                      <th className="py-2 sm:py-2.5 px-1.5 sm:px-4 text-left font-medium">
                        Player
                      </th>
                      <th className="hidden sm:table-cell py-2.5 px-4 text-left font-medium">
                        Team
                      </th>
                      <th className="py-2 sm:py-2.5 px-2 sm:px-4 text-right font-medium">
                        <span className="sm:hidden">Wkts</span>
                        <span className="hidden sm:inline">Wickets</span>
                      </th>
                      <th className="py-2 sm:py-2.5 pl-2 pr-3 sm:px-5 text-right font-medium">
                        <span className="sm:hidden">Econ</span>
                        <span className="hidden sm:inline">Economy</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {visibleBowlers.map((bowler, idx) => (
                      <tr
                        key={`${bowler.name}_${bowler.team}`}
                        className="hover:bg-blue-50/40 dark:hover:bg-slate-800/50 transition-colors"
                      >
                        <td className="py-2.5 sm:py-3 pl-3 pr-1.5 sm:px-5 font-mono text-[10px] sm:text-xs text-slate-400 dark:text-slate-500 tabular-nums align-top sm:align-middle">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 sm:py-3 px-1.5 sm:px-4 font-semibold text-[#0A1D3D] dark:text-white whitespace-normal break-words">
                          <div>{bowler.name}</div>
                          <div className="sm:hidden text-[10px] font-normal text-slate-500 dark:text-slate-400 mt-0.5">
                            {bowler.team}
                          </div>
                        </td>
                        <td className="hidden sm:table-cell py-3 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-normal break-words">
                          {bowler.team}
                        </td>
                        <td className="py-2.5 sm:py-3 px-2 sm:px-4 text-right font-mono font-bold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                          {bowler.wickets}
                        </td>
                        <td className="py-2.5 sm:py-3 pl-2 pr-3 sm:px-5 text-right font-mono text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap">
                          {calcEconomy(bowler.runs, bowler.legalBalls)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {(hasMoreBowlers || isBowlersExpanded) && (
                  <div className="px-4 sm:px-6 pt-3 pb-3.5 border-t border-slate-100 dark:border-slate-800 bg-gradient-to-b from-slate-50/70 to-white dark:from-slate-900/40 dark:to-[#0B152C] flex items-center justify-center gap-2.5 flex-wrap">
                    {hasMoreBowlers && (
                      <button
                        type="button"
                        onClick={() => setVisibleBowlersLimit(nextBowlersLimit)}
                        className="group inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/90 border border-blue-200/80 dark:border-blue-800/80 text-xs font-semibold text-[#0A1D3D] dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-900/80 transition-colors"
                      >
                        <span>
                          View more (up to{' '}
                          {Math.min(comparisonData.topBowlers.length, nextBowlersLimit)} of{' '}
                          {comparisonData.topBowlers.length})
                        </span>
                        <ChevronDown className="w-3.5 h-3.5 group-hover:translate-y-0.5 transition-transform" />
                      </button>
                    )}
                    {isBowlersExpanded && (
                      <button
                        type="button"
                        onClick={() => setVisibleBowlersLimit(INITIAL_VISIBLE_PLAYERS)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-[#0A1D3D] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <span>Show fewer</span>
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </>
            );
          })()
        ) : (
          <p className="py-8 px-4 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            No bowling figures recorded in this rivalry yet.
          </p>
        )}
      </section>
    </div>
  );
}
