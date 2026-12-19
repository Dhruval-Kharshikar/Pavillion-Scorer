import { CricketMatch, InningsData } from '../types/cricket';
import {
  formatInningsScore,
  formatOvers,
  getAllInningsList,
  getInningsLabel,
  isTestMatch,
} from '../utils/scoringEngine';

interface MatchSummaryTabProps {
  match: CricketMatch;
  onViewScorecard: () => void;
}

const INNINGS_THEMES = [
  {
    border: 'border-blue-300 dark:border-blue-500/30',
    header: 'from-blue-700 via-blue-600 to-blue-800',
    body: 'bg-white dark:bg-gradient-to-b dark:from-blue-950/90 dark:to-slate-900/90',
    name: 'text-[#0A1D3D] dark:text-white',
    meta: 'text-slate-500 dark:text-blue-200/80',
  },
  {
    border: 'border-orange-300 dark:border-orange-500/30',
    header: 'from-orange-700 via-orange-600 to-orange-700',
    body: 'bg-white dark:bg-gradient-to-b dark:from-orange-950/90 dark:to-slate-900/90',
    name: 'text-orange-950 dark:text-white',
    meta: 'text-slate-500 dark:text-orange-200/80',
  },
] as const;

function getTopPerformers(innings: InningsData) {
  const sortedBatters = [...innings.batters]
    .filter((b) => b.runs > 0 || b.balls > 0 || b.isOut)
    .sort((a, b) => b.runs - a.runs || a.balls - b.balls)
    .slice(0, 4);

  const sortedBowlers = [...innings.bowlers]
    .filter((b) => b.legalBalls > 0 || b.runs > 0 || b.wickets > 0)
    .sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)
    .slice(0, 4);

  return { sortedBatters, sortedBowlers };
}

export function MatchSummaryTab({
  match,
  onViewScorecard,
}: MatchSummaryTabProps) {
  const inningsList = getAllInningsList(match);
  const isTest = isTestMatch(match);

  return (
    <div className="w-full space-y-6">
      {/* Broadcast Graphics Frame — outermost division spans 100% width with zero outer mobile margin */}
      <div className="-mx-3 sm:mx-0 w-[calc(100%+1.5rem)] sm:w-full bg-slate-100/90 dark:bg-slate-900 border-y sm:border border-x-0 sm:border-x border-slate-300 dark:border-slate-700/80 rounded-none sm:rounded-2xl shadow-md dark:shadow-2xl overflow-hidden transition-colors">
        {/* Title Bar */}
        <div className="bg-gradient-to-r from-slate-200 via-slate-100 to-slate-200 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900 px-4 py-2.5 sm:px-6 sm:py-3.5 border-b border-slate-300 dark:border-slate-700 text-center">
          <h2 className="font-display text-base sm:text-xl font-black uppercase tracking-widest text-[#0A1D3D] dark:text-slate-100">
            Match Summary
          </h2>
        </div>

        <div className="p-2.5 sm:p-5 space-y-3 sm:space-y-4">
          {inningsList.map((entry) => {
            const inn = entry.innings;
            const top = getTopPerformers(inn);
            const teamIndex =
              inn.battingTeam.trim().toLowerCase() ===
              match.innings1.battingTeam.trim().toLowerCase()
                ? 0
                : 1;
            const theme = INNINGS_THEMES[teamIndex];

            return (
              <div
                key={`summary-inn-${entry.number}`}
                className={`rounded-xl overflow-hidden shadow-sm border ${theme.border}`}
              >
                <div className={`bg-gradient-to-r ${theme.header} px-3.5 py-2 sm:px-5 sm:py-2.5 text-white flex items-center justify-between gap-2`}>
                  <div className="min-w-0 flex items-baseline gap-2">
                    <span className="font-display text-sm sm:text-base font-extrabold tracking-wider uppercase truncate">
                      {inn.battingTeam}
                    </span>
                    {(isTest || inningsList.length > 2) && (
                      <span className="text-[10px] sm:text-xs font-medium text-white/80 whitespace-nowrap shrink-0">
                        {getInningsLabel(entry.number)}
                        {inn.isFollowOn ? ' (f/o)' : ''}
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-sm sm:text-base font-bold tabular-nums shrink-0 whitespace-nowrap">
                    {formatOvers(inn.legalBalls)} Ov <span className="mx-1 opacity-60">|</span> {formatInningsScore(match, inn, '-')}
                  </div>
                </div>
                <div className={`${theme.body} grid grid-cols-2 divide-x-2 divide-slate-300 dark:divide-slate-400/70 text-slate-900 dark:text-white font-mono text-[10px] sm:text-xs`}>
                  {/* Batters Column */}
                  <div className="p-2.5 sm:p-4 divide-y divide-slate-200/80 dark:divide-white/15 min-w-0">
                    {top.sortedBatters.map((b) => (
                      <div key={b.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-1.5 sm:gap-3 py-1.5 sm:py-2 items-center">
                        <span className={`font-display font-semibold uppercase tracking-wide min-w-0 inline-flex items-baseline ${theme.name}`}>
                          <span className="truncate">{b.name}</span>
                          {!b.isOut && <span className="shrink-0">*</span>}
                        </span>
                        <div className="flex items-center justify-end gap-1.5 sm:gap-3 tabular-nums font-semibold shrink-0">
                          <span className="text-slate-900 dark:text-white text-right">{b.runs}</span>
                          <span className={`${theme.meta} font-normal text-[9.5px] sm:text-[11px] min-w-[1.25rem] sm:min-w-[1.75rem] text-right`}>{b.balls}</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Bowlers Column */}
                  <div className="p-2.5 sm:p-4 divide-y divide-slate-200/80 dark:divide-white/15 min-w-0">
                    {top.sortedBowlers.map((bowler) => (
                      <div key={bowler.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-1.5 sm:gap-3 py-1.5 sm:py-2 items-center">
                        <span className={`font-display font-semibold uppercase tracking-wide truncate ${theme.name}`}>
                          {bowler.name}
                        </span>
                        <div className="flex items-center justify-end gap-1.5 sm:gap-3 tabular-nums font-semibold shrink-0">
                          <span className="text-slate-900 dark:text-white text-right whitespace-nowrap">{bowler.wickets}-{bowler.runs}</span>
                          <span className={`${theme.meta} font-normal text-[9.5px] sm:text-[11px] min-w-[1.5rem] sm:min-w-[2rem] text-right`}>{formatOvers(bowler.legalBalls)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}

          {/* Match Result Banner Footer */}
          {match.resultText && (
            <div className="bg-gradient-to-r from-slate-200 via-slate-100 to-slate-200 dark:from-slate-800 dark:via-slate-700 dark:to-slate-800 px-3 py-2 sm:px-6 sm:py-3 rounded-xl text-center border border-slate-300 dark:border-slate-600 shadow-sm">
              <p className="font-display text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-900 dark:text-white">
                {match.resultText}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Action Button */}
      <div className="flex items-center justify-end">
        <button
          type="button"
          onClick={onViewScorecard}
          className="min-h-[44px] px-6 py-2.5 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap"
        >
          View Full Detailed Scorecard
        </button>
      </div>
    </div>
  );
}
