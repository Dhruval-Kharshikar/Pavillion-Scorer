import { ChevronDown, ChevronUp } from 'lucide-react';
import { formatScore, OverSummary } from '../utils/scoringEngine';

interface OverByOverLogListProps {
  overSummaries: OverSummary[];
  visibleOversLimit: number;
  initialVisibleOvers?: number;
  oversPageStep?: number;
  onChangeVisibleLimit: (nextLimit: number) => void;
  footerBgClass?: string;
  maxWickets?: number;
}

function formatBattersList(names: string[]): string {
  if (names.length === 0) return '';
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export function OverByOverLogList({
  overSummaries,
  visibleOversLimit,
  initialVisibleOvers = 4,
  oversPageStep = 20,
  onChangeVisibleLimit,
  footerBgClass = 'dark:bg-[#0A1735]',
  maxWickets = 10,
}: OverByOverLogListProps) {
  if (overSummaries.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
        Deliveries will appear here as each over is bowled.
      </p>
    );
  }

  const visibleOvers = overSummaries.slice(0, visibleOversLimit);
  const hasMoreOvers = overSummaries.length > visibleOversLimit;
  const nextLimit =
    visibleOversLimit < oversPageStep ? oversPageStep : visibleOversLimit + oversPageStep;
  const isExpanded = visibleOversLimit > initialVisibleOvers;

  return (
    <>
      <div className="divide-y divide-slate-100 dark:divide-slate-700/60 py-1.5">
        {visibleOvers.map((ov) => (
          <div
            key={ov.overNumber}
            className="py-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 sm:gap-x-4 gap-y-2 items-center"
          >
            {/* Row 1, Col 1: Over Heading */}
            <div className="font-display text-xs sm:text-sm font-bold text-[#0A1D3D] dark:text-white leading-tight whitespace-nowrap">
              Over {ov.overNumber + 1}
            </div>

            {/* Row 1, Col 2: Bowler to Batsman 1 (and Batsman 2) */}
            <p className="min-w-0 text-xs sm:text-[13px] text-slate-700 dark:text-slate-200 leading-snug break-words">
              <span className="font-semibold text-slate-900 dark:text-white">
                {ov.bowlerNames.join(' and ')}
              </span>
              {ov.batterNames.length > 0 && (
                <>
                  <span className="text-slate-500 dark:text-slate-400"> to </span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {formatBattersList(ov.batterNames)}
                  </span>
                </>
              )}
            </p>

            {/* Row 2, Col 1: Team Score below Over n */}
            <div className="font-mono text-xs sm:text-[13px] font-bold text-blue-700 dark:text-sky-300 tabular-nums whitespace-nowrap">
              {formatScore(ov.teamRuns, ov.teamWickets, '/', maxWickets)}
            </div>

            {/* Row 2, Col 2: Ball-by-Ball Chips + Over Runs on Right */}
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                {ov.balls.map((ball) => (
                  <span
                    key={ball.id}
                    className={`inline-flex items-center justify-center min-w-[26px] sm:min-w-[28px] h-6 sm:h-7 px-1.5 rounded-md font-mono text-[11px] sm:text-xs font-medium tabular-nums ${
                      ball.isWicket && ball.dismissalType === 'retired_hurt'
                        ? 'bg-amber-600 text-white'
                        : ball.isWicket
                          ? 'bg-red-700 text-white'
                          : ball.batsmanRuns === 4 || ball.batsmanRuns === 6
                            ? 'bg-blue-600 dark:bg-blue-700 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {ball.label}
                  </span>
                ))}
              </div>

              <span className="shrink-0 font-mono text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                {ov.runs} {ov.runs === 1 ? 'run' : 'runs'}
                {ov.wickets > 0 ? ` | ${ov.wickets} wkt` : ''}
              </span>
            </div>
          </div>
        ))}
      </div>

      {(hasMoreOvers || isExpanded) && (
        <div
          className={`relative -mx-4 sm:-mx-5 px-4 sm:px-5 pt-3 pb-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-100 ${footerBgClass} flex items-center justify-center gap-2.5 flex-wrap`}
        >
          {hasMoreOvers && (
            <button
              type="button"
              onClick={() => onChangeVisibleLimit(nextLimit)}
              className="group inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/90 border border-blue-200/80 dark:border-blue-800/80 text-xs font-semibold text-blue-700 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-900/80 transition-colors"
            >
              <span>
                Scroll for earlier overs (up to{' '}
                {Math.min(overSummaries.length, nextLimit)} of {overSummaries.length})
              </span>
              <ChevronDown className="w-3.5 h-3.5 group-hover:translate-y-0.5 transition-transform" />
            </button>
          )}
          {isExpanded && (
            <button
              type="button"
              onClick={() => onChangeVisibleLimit(initialVisibleOvers)}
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
}
