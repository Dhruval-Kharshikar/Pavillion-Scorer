import { ReactNode, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  ChevronDown,
  ChevronUp,
  Swords,
  Trophy,
} from 'lucide-react';
import { CricketMatch, MatchVisibility, Rivalry } from '../types/cricket';
import {
  calcBattingAverage,
  calcEconomy,
  getAllInningsList,
  getRivalryDisplayHeading,
} from '../utils/scoringEngine';
import { MatchCardList } from './MatchCardList';
import {
  getRivalryHeadToHead,
  RivalryFormatFilter,
  RivalrySummaryCard,
} from './RivalrySummaryCard';

const FORMAT_FILTER_OPTIONS: { id: RivalryFormatFilter; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'T10', label: 'T10' },
  { id: 'T20', label: 'T20' },
  { id: 'CUSTOM', label: 'Custom' },
  { id: 'TEST', label: 'Test' },
];

const INITIAL_VISIBLE_PLAYERS = 4;
const PLAYERS_PAGE_STEP = 20;

interface LeaderboardRow {
  key: string;
  name: string;
  team: string;
  primary: number;
  secondary: string;
}

interface LeaderboardCardProps {
  title: string;
  icon: ReactNode;
  singularLabel: string;
  pluralLabel: string;
  primaryColLabel: { mobile: string; desktop: string };
  secondaryColLabel: { mobile: string; desktop: string };
  rows: LeaderboardRow[];
  limit: number;
  onChangeLimit: (nextLimit: number) => void;
  emptyMessage: string;
}

function LeaderboardCard({
  title,
  icon,
  singularLabel,
  pluralLabel,
  primaryColLabel,
  secondaryColLabel,
  rows,
  limit,
  onChangeLimit,
  emptyMessage,
}: LeaderboardCardProps) {
  const visibleRows = rows.slice(0, limit);
  const hasMore = rows.length > limit;
  const nextLimit = limit < PLAYERS_PAGE_STEP ? PLAYERS_PAGE_STEP : limit + PLAYERS_PAGE_STEP;
  const isExpanded = limit > INITIAL_VISIBLE_PLAYERS;

  return (
    <section className="bg-white dark:bg-[#0D2144] border border-blue-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
      <div className="px-4 sm:px-5 py-3 sm:py-3.5 bg-sky-200/90 dark:bg-[#070E20] border-b border-sky-300/90 dark:border-slate-800 text-slate-900 dark:text-white flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {icon}
          <h3 className="font-display text-xs sm:text-base font-bold text-slate-900 dark:text-white truncate">
            {title}
          </h3>
        </div>
        <span className="text-[10px] sm:text-xs font-mono text-slate-500 dark:text-blue-100 tabular-nums shrink-0">
          {rows.length} {rows.length === 1 ? singularLabel : pluralLabel}
        </span>
      </div>

      {rows.length > 0 ? (
        <>
          <table className="w-full text-[11px] sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#0A1735] text-[10px] sm:text-xs text-slate-600 dark:text-slate-300">
                <th className="py-2 sm:py-2.5 pl-3 pr-1.5 sm:px-5 text-left font-medium w-8">
                  #
                </th>
                <th className="py-2 sm:py-2.5 px-1.5 sm:px-4 text-left font-medium">Player</th>
                <th className="hidden sm:table-cell py-2.5 px-4 text-left font-medium">Team</th>
                <th className="py-2 sm:py-2.5 px-2 sm:px-4 text-right font-medium">
                  <span className="sm:hidden">{primaryColLabel.mobile}</span>
                  <span className="hidden sm:inline">{primaryColLabel.desktop}</span>
                </th>
                <th className="py-2 sm:py-2.5 pl-2 pr-3 sm:px-5 text-right font-medium">
                  <span className="sm:hidden">{secondaryColLabel.mobile}</span>
                  <span className="hidden sm:inline">{secondaryColLabel.desktop}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {visibleRows.map((row, idx) => (
                <tr
                  key={row.key}
                  className="hover:bg-blue-50/40 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <td className="py-2.5 sm:py-3 pl-3 pr-1.5 sm:px-5 font-mono text-[10px] sm:text-xs text-slate-400 dark:text-slate-500 tabular-nums align-top sm:align-middle">
                    {idx + 1}
                  </td>
                  <td className="py-2.5 sm:py-3 px-1.5 sm:px-4 font-semibold text-[#0A1D3D] dark:text-white whitespace-normal break-words">
                    <div>{row.name}</div>
                    <div className="sm:hidden text-[10px] font-normal text-slate-500 dark:text-slate-400 mt-0.5">
                      {row.team}
                    </div>
                  </td>
                  <td className="hidden sm:table-cell py-3 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-normal break-words">
                    {row.team}
                  </td>
                  <td className="py-2.5 sm:py-3 px-2 sm:px-4 text-right font-mono font-bold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                    {row.primary}
                  </td>
                  <td className="py-2.5 sm:py-3 pl-2 pr-3 sm:px-5 text-right font-mono text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap">
                    {row.secondary}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {(hasMore || isExpanded) && (
            <div className="px-4 sm:px-6 pt-3 pb-3.5 border-t border-slate-100 dark:border-slate-800 bg-gradient-to-b from-slate-50/70 to-white dark:from-slate-900/40 dark:to-[#0B152C] flex items-center justify-center gap-2.5 flex-wrap">
              {hasMore && (
                <button
                  type="button"
                  onClick={() => onChangeLimit(nextLimit)}
                  className="group inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/90 border border-blue-200/80 dark:border-blue-800/80 text-xs font-semibold text-[#0A1D3D] dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-900/80 transition-colors"
                >
                  <span>
                    View more (up to {Math.min(rows.length, nextLimit)} of {rows.length})
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 group-hover:translate-y-0.5 transition-transform" />
                </button>
              )}
              {isExpanded && (
                <button
                  type="button"
                  onClick={() => onChangeLimit(INITIAL_VISIBLE_PLAYERS)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-[#0A1D3D] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <span>Show fewer</span>
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </>
      ) : (
        <p className="py-8 px-4 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          {emptyMessage}
        </p>
      )}
    </section>
  );
}

interface RivalryComparisonViewProps {
  rivalry: Rivalry | null;
  matches: CricketMatch[];
  loading?: boolean;
  onBack: () => void;
  onOpenMatch?: (match: CricketMatch, initialTab: 'live' | 'scorecard') => void;
  onDeleteMatch?: (matchId: string) => void;
  onShareMatch?: (match: CricketMatch) => void;
  onToggleVisibility?: (match: CricketMatch, nextVisibility: MatchVisibility) => void;
}

export function RivalryComparisonView({
  rivalry,
  matches,
  loading = false,
  onBack,
  onOpenMatch,
  onDeleteMatch,
  onShareMatch,
  onToggleVisibility,
}: RivalryComparisonViewProps) {
  const [visibleBattersLimit, setVisibleBattersLimit] = useState(INITIAL_VISIBLE_PLAYERS);
  const [visibleBowlersLimit, setVisibleBowlersLimit] = useState(INITIAL_VISIBLE_PLAYERS);
  const [formatFilter, setFormatFilter] = useState<RivalryFormatFilter>('ALL');
  const [showAllMatches, setShowAllMatches] = useState(false);

  useEffect(() => {
    setVisibleBattersLimit(INITIAL_VISIBLE_PLAYERS);
    setVisibleBowlersLimit(INITIAL_VISIBLE_PLAYERS);
    setShowAllMatches(false);
  }, [rivalry?.id, formatFilter]);

  const activeFormatLabel =
    FORMAT_FILTER_OPTIONS.find((o) => o.id === formatFilter)?.label ?? 'All';

  const comparisonData = useMemo(() => {
    if (!rivalry) return null;

    const headToHead = getRivalryHeadToHead(rivalry, matches, formatFilter);
    const batterMap = new Map<
      string,
      { name: string; team: string; runs: number; outs: number }
    >();
    const bowlerMap = new Map<
      string,
      { name: string; team: string; wickets: number; runs: number; legalBalls: number }
    >();

    headToHead.encounters.forEach((m) => {
      getAllInningsList(m).forEach(({ innings: inn }) => {
        if (!inn) return;

        inn.batters.forEach((b) => {
          if (b.runs === 0 && b.balls === 0 && !b.isOut) return;
          const key = `${b.name.trim().toLowerCase()}___${inn.battingTeam.trim().toLowerCase()}`;
          const prev = batterMap.get(key) || {
            name: b.name.trim(),
            team: inn.battingTeam.trim(),
            runs: 0,
            outs: 0,
          };
          prev.runs += b.runs;
          if (b.isOut) prev.outs += 1;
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

    const batterRows: LeaderboardRow[] = Array.from(batterMap.values())
      .sort((a, b) => {
        if (b.runs !== a.runs) return b.runs - a.runs;
        const avgA = a.outs > 0 ? a.runs / a.outs : a.runs > 0 ? Number.POSITIVE_INFINITY : 0;
        const avgB = b.outs > 0 ? b.runs / b.outs : b.runs > 0 ? Number.POSITIVE_INFINITY : 0;
        if (avgA !== avgB) return avgB - avgA;
        return 0;
      })
      .map((batter) => ({
        key: `${batter.name}_${batter.team}`,
        name: batter.name,
        team: batter.team,
        primary: batter.runs,
        secondary: calcBattingAverage(batter.runs, batter.outs),
      }));

    const bowlerRows: LeaderboardRow[] = Array.from(bowlerMap.values())
      .sort((a, b) => {
        if (b.wickets !== a.wickets) return b.wickets - a.wickets;
        const ecoA = a.legalBalls > 0 ? a.runs / a.legalBalls : Number.POSITIVE_INFINITY;
        const ecoB = b.legalBalls > 0 ? b.runs / b.legalBalls : Number.POSITIVE_INFINITY;
        return ecoA - ecoB;
      })
      .map((bowler) => ({
        key: `${bowler.name}_${bowler.team}`,
        name: bowler.name,
        team: bowler.team,
        primary: bowler.wickets,
        secondary: calcEconomy(bowler.runs, bowler.legalBalls),
      }));

    return {
      headToHead,
      batterRows,
      bowlerRows,
    };
  }, [rivalry, matches, formatFilter]);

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

  const { headToHead, batterRows, bowlerRows } = comparisonData;
  const displayedMatches = showAllMatches
    ? headToHead.encounters
    : headToHead.encounters.slice(0, 1);

  return (
    <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-4 sm:py-8 pb-24 md:pb-12 space-y-4 sm:space-y-6">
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
          {getRivalryDisplayHeading(rivalry, matches)}
        </h1>

        {rivalry.description && (
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            {rivalry.description}
          </p>
        )}

        <div className="pt-2">
          <div
            role="tablist"
            aria-label="Filter rivalry stats by match format"
            className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-slate-200/80 dark:bg-slate-800/90 w-full sm:w-auto sm:inline-grid sm:min-w-[340px]"
          >
            {FORMAT_FILTER_OPTIONS.map((opt) => {
              const isActive = formatFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setFormatFilter(opt.id)}
                  className={`min-h-[34px] px-2.5 sm:px-3.5 py-1 text-[11px] sm:text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-white dark:bg-[#070E20] text-[#0A1D3D] dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-[#0A1D3D] dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Section: Wins, Win-Bar & Matches */}
      <section aria-labelledby="rivalry-summary-heading" className="space-y-4">
        <div className="bg-white dark:bg-[#0A1735] border border-blue-200/80 dark:border-blue-900/50 rounded-2xl p-4 sm:p-6 space-y-4 shadow-xs">
          <h2
            id="rivalry-summary-heading"
            className="text-[11px] sm:text-xs font-semibold tracking-wider uppercase text-blue-700 dark:text-blue-300"
          >
            {headToHead.totalPlayed} Match{headToHead.totalPlayed !== 1 ? 'es' : ''} Recorded
          </h2>

          <RivalrySummaryCard
            teamA={rivalry.teamA}
            teamB={rivalry.teamB}
            stats={headToHead}
            size="default"
            emptyMessage={
              formatFilter === 'ALL'
                ? 'No completed matches recorded yet between these teams.'
                : `No completed ${activeFormatLabel} matches recorded yet between these teams.`
            }
          />
        </div>

        {headToHead.encounters.length > 0 && (
          <div className="space-y-3">
            <h3 className="px-1 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {showAllMatches
                ? `All Matches (${headToHead.encounters.length})`
                : 'Latest Match'}
            </h3>

            <MatchCardList
              matches={displayedMatches}
              clickableCards={Boolean(onOpenMatch)}
              resumeLabel="Continue Scoring"
              onOpenMatch={(m, tab) => onOpenMatch?.(m, tab)}
              onDeleteMatch={onDeleteMatch}
              onShareMatch={onShareMatch}
              onToggleVisibility={onToggleVisibility}
            />

            {headToHead.encounters.length > 1 && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowAllMatches((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white dark:bg-[#0A1735] border border-blue-200/80 dark:border-blue-900/50 text-xs font-semibold text-[#0A1D3D] dark:text-blue-200 hover:bg-blue-50 dark:hover:bg-[#0E2048] transition-colors shadow-xs"
                >
                  {showAllMatches ? (
                    <>
                      <span>Show Latest Only</span>
                      <ChevronUp className="w-3.5 h-3.5" />
                    </>
                  ) : (
                    <>
                      <span>View More ({headToHead.encounters.length - 1} more)</span>
                      <ChevronDown className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Player Comparison Section */}
      <div className="pt-2 space-y-4 sm:space-y-6">
        <div className="flex items-center gap-2 px-1">
          <BarChart3 className="w-4 h-4 text-blue-600 dark:text-sky-400 shrink-0" />
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#0A1D3D] dark:text-white">
            Player Comparison
          </h2>
        </div>

        <LeaderboardCard
          title="Leading Run Scorers"
          icon={<Trophy className="w-4 h-4 text-blue-600 dark:text-sky-300 shrink-0" />}
          singularLabel="Batter"
          pluralLabel="Batters"
          primaryColLabel={{ mobile: 'Runs', desktop: 'Runs' }}
          secondaryColLabel={{ mobile: 'Avg', desktop: 'Average' }}
          rows={batterRows}
          limit={visibleBattersLimit}
          onChangeLimit={setVisibleBattersLimit}
          emptyMessage={
            formatFilter === 'ALL'
              ? 'No batting innings recorded in this rivalry yet.'
              : `No batting innings recorded in ${activeFormatLabel} matches for this rivalry yet.`
          }
        />

        <LeaderboardCard
          title="Leading Wicket Takers"
          icon={<BarChart3 className="w-4 h-4 text-blue-600 dark:text-sky-300 shrink-0" />}
          singularLabel="Bowler"
          pluralLabel="Bowlers"
          primaryColLabel={{ mobile: 'Wkts', desktop: 'Wickets' }}
          secondaryColLabel={{ mobile: 'Econ', desktop: 'Economy' }}
          rows={bowlerRows}
          limit={visibleBowlersLimit}
          onChangeLimit={setVisibleBowlersLimit}
          emptyMessage={
            formatFilter === 'ALL'
              ? 'No bowling figures recorded in this rivalry yet.'
              : `No bowling figures recorded in ${activeFormatLabel} matches for this rivalry yet.`
          }
        />
      </div>
    </div>
  );
}
