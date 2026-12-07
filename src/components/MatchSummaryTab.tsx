import { CricketMatch, InningsData } from '../types/cricket';
import { formatOvers } from '../utils/scoringEngine';

interface MatchSummaryTabProps {
  match: CricketMatch;
  onViewScorecard: () => void;
  onNewMatch?: () => void;
}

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
  onNewMatch,
}: MatchSummaryTabProps) {
  const inn1 = match.innings1;
  const inn2 = match.innings2;

  const top1 = getTopPerformers(inn1);
  const top2 = inn2 ? getTopPerformers(inn2) : null;

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Broadcast Graphics Frame with Light/Dark Theme Support */}
      <div className="bg-slate-100/90 dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700/80 rounded-2xl shadow-xl dark:shadow-2xl overflow-hidden transition-colors">
        {/* Title Bar */}
        <div className="bg-gradient-to-r from-slate-200 via-slate-100 to-slate-200 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900 px-4 py-2.5 sm:px-6 sm:py-3.5 border-b border-slate-300 dark:border-slate-700 text-center">
          <h2 className="font-display text-base sm:text-xl font-black uppercase tracking-widest text-[#0A1D3D] dark:text-slate-100">
            Match Summary
          </h2>
        </div>

        <div className="p-2.5 sm:p-6 space-y-3 sm:space-y-4">
          {/* Innings 1 Panel (Blue TV card style in Light & Dark modes) */}
          <div className="rounded-xl overflow-hidden shadow-md border border-blue-300 dark:border-blue-500/30">
            <div className="bg-gradient-to-r from-blue-700 via-blue-600 to-blue-800 px-3 py-2 sm:px-5 sm:py-3 text-white flex items-center justify-between gap-2">
              <span className="font-display text-xs sm:text-lg font-black tracking-wider uppercase truncate">
                {inn1.battingTeam}
              </span>
              <div className="font-mono text-xs sm:text-lg font-bold tabular-nums shrink-0 whitespace-nowrap">
                {formatOvers(inn1.legalBalls)} Ov <span className="mx-1 opacity-60">|</span> {inn1.runs}-{inn1.wickets}
              </div>
            </div>
            <div className="bg-white dark:bg-gradient-to-b dark:from-blue-950/90 dark:to-slate-900/90 grid grid-cols-2 divide-x divide-slate-200 dark:divide-blue-900/50 text-slate-900 dark:text-white font-mono text-[11px] sm:text-sm">
              {/* Batters Column */}
              <div className="p-2 sm:p-4 space-y-0.5 sm:space-y-1 divide-y divide-slate-100 dark:divide-blue-900/30 min-w-0">
                {top1.sortedBatters.map((b) => (
                  <div key={b.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-1.5 sm:gap-3 py-1.5 sm:py-2 items-center">
                    <span className="font-display font-bold uppercase tracking-wide truncate text-[#0A1D3D] dark:text-white">
                      {b.name}
                    </span>
                    <div className="flex items-center justify-end gap-2 sm:gap-4 tabular-nums font-bold shrink-0">
                      <span className="text-slate-900 dark:text-white text-right">{b.runs}</span>
                      <span className="text-slate-500 dark:text-blue-200/80 font-normal min-w-[1.5rem] sm:min-w-[2.25rem] text-right">{b.balls}</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Bowlers Column */}
              <div className="p-2 sm:p-4 space-y-0.5 sm:space-y-1 divide-y divide-slate-100 dark:divide-blue-900/30 min-w-0">
                {top1.sortedBowlers.map((bowler) => (
                  <div key={bowler.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-1.5 sm:gap-3 py-1.5 sm:py-2 items-center">
                    <span className="font-display font-bold uppercase tracking-wide truncate text-[#0A1D3D] dark:text-white">
                      {bowler.name}
                    </span>
                    <div className="flex items-center justify-end gap-2 sm:gap-4 tabular-nums font-bold shrink-0">
                      <span className="text-slate-900 dark:text-white text-right whitespace-nowrap">{bowler.wickets}-{bowler.runs}</span>
                      <span className="text-slate-500 dark:text-blue-200/80 font-normal min-w-[1.75rem] sm:min-w-[2.5rem] text-right">{formatOvers(bowler.legalBalls)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Innings 2 Panel (Green TV card style in Light & Dark modes) */}
          {inn2 && top2 && (
            <div className="rounded-xl overflow-hidden shadow-md border border-emerald-300 dark:border-emerald-500/30">
              <div className="bg-gradient-to-r from-emerald-700 via-emerald-600 to-emerald-800 px-3 py-2 sm:px-5 sm:py-3 text-white flex items-center justify-between gap-2">
                <span className="font-display text-xs sm:text-lg font-black tracking-wider uppercase truncate">
                  {inn2.battingTeam}
                </span>
                <div className="font-mono text-xs sm:text-lg font-bold tabular-nums shrink-0 whitespace-nowrap">
                  {formatOvers(inn2.legalBalls)} Ov <span className="mx-1 opacity-60">|</span> {inn2.runs}-{inn2.wickets}
                </div>
              </div>
              <div className="bg-white dark:bg-gradient-to-b dark:from-emerald-950/90 dark:to-slate-900/90 grid grid-cols-2 divide-x divide-slate-200 dark:divide-emerald-900/50 text-slate-900 dark:text-white font-mono text-[11px] sm:text-sm">
                {/* Batters Column */}
                <div className="p-2 sm:p-4 space-y-0.5 sm:space-y-1 divide-y divide-slate-100 dark:divide-emerald-900/30 min-w-0">
                  {top2.sortedBatters.map((b) => (
                    <div key={b.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-1.5 sm:gap-3 py-1.5 sm:py-2 items-center">
                      <span className="font-display font-bold uppercase tracking-wide truncate text-emerald-950 dark:text-white">
                        {b.name}
                      </span>
                      <div className="flex items-center justify-end gap-2 sm:gap-4 tabular-nums font-bold shrink-0">
                        <span className="text-slate-900 dark:text-white text-right">{b.runs}</span>
                        <span className="text-slate-500 dark:text-emerald-200/80 font-normal min-w-[1.5rem] sm:min-w-[2.25rem] text-right">{b.balls}</span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Bowlers Column */}
                <div className="p-2 sm:p-4 space-y-0.5 sm:space-y-1 divide-y divide-slate-100 dark:divide-emerald-900/30 min-w-0">
                  {top2.sortedBowlers.map((bowler) => (
                    <div key={bowler.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-1.5 sm:gap-3 py-1.5 sm:py-2 items-center">
                      <span className="font-display font-bold uppercase tracking-wide truncate text-emerald-950 dark:text-white">
                        {bowler.name}
                      </span>
                      <div className="flex items-center justify-end gap-2 sm:gap-4 tabular-nums font-bold shrink-0">
                        <span className="text-slate-900 dark:text-white text-right whitespace-nowrap">{bowler.wickets}-{bowler.runs}</span>
                        <span className="text-slate-500 dark:text-emerald-200/80 font-normal min-w-[1.75rem] sm:min-w-[2.5rem] text-right">{formatOvers(bowler.legalBalls)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Match Result Banner Footer */}
          {match.resultText && (
            <div className="bg-gradient-to-r from-slate-200 via-slate-100 to-slate-200 dark:from-slate-800 dark:via-slate-700 dark:to-slate-800 px-3 py-2.5 sm:px-6 sm:py-3.5 rounded-xl text-center border border-slate-300 dark:border-slate-600 shadow-sm">
              <p className="font-display text-xs sm:text-base font-black uppercase tracking-wider text-slate-900 dark:text-white">
                {match.resultText}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <button
          type="button"
          onClick={onViewScorecard}
          className="min-h-[44px] px-6 py-2.5 bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap"
        >
          View Full Detailed Scorecard
        </button>
        {onNewMatch && (
          <button
            type="button"
            onClick={onNewMatch}
            className="min-h-[44px] px-5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-blue-100 hover:text-[#0A1D3D] dark:hover:bg-blue-900/60 dark:hover:text-blue-100 text-slate-800 dark:text-slate-100 text-sm font-semibold rounded-xl transition-colors whitespace-nowrap"
          >
            Start New Match
          </button>
        )}
      </div>
    </div>
  );
}
