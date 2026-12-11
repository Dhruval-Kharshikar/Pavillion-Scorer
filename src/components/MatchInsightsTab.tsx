import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { CricketMatch, InningsData } from '../types/cricket';
import { getOverSummaries } from '../utils/scoringEngine';

interface MatchInsightsTabProps {
  match: CricketMatch;
}

const INITIAL_VISIBLE_OVERS = 4;
const OVERS_PAGE_STEP = 20;

export function MatchInsightsTab({ match }: MatchInsightsTabProps) {
  const [selectedInnings, setSelectedInnings] = useState<1 | 2>(
    match.innings2 ? match.currentInnings : 1
  );
  const [visibleOversLimit, setVisibleOversLimit] = useState(INITIAL_VISIBLE_OVERS);

  const innings: InningsData | null =
    selectedInnings === 2 && match.innings2 ? match.innings2 : match.innings1;

  if (!innings) return null;

  const slideDirection = selectedInnings === 2 ? 1 : -1;
  const overSummaries = getOverSummaries(innings.balls);

  return (
    <div className="w-full space-y-4">
      {/* Innings Switcher with Sliding Active Pill (compact width, left/right margins) */}
      {match.innings2 && (
        <div className="w-full md:max-w-7xl md:mx-auto px-3 md:px-6">
          <div
            role="tablist"
            aria-label="Innings Insights Views"
            className="w-fit max-w-full flex items-center gap-1 p-1 bg-blue-50/90 dark:bg-blue-950/70 border border-blue-200/70 dark:border-blue-900/50 rounded-xl"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedInnings === 1}
              onClick={() => {
                setVisibleOversLimit(INITIAL_VISIBLE_OVERS);
                setSelectedInnings(1);
              }}
              className={`relative min-w-0 min-h-[38px] px-3 sm:px-4 py-1.5 text-[11px] sm:text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                selectedInnings === 1
                  ? 'text-blue-700 dark:text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-blue-900 dark:hover:text-white'
              }`}
            >
              {selectedInnings === 1 && (
                <motion.span
                  layoutId="insights-innings-switch-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                  className="absolute inset-0 bg-white dark:bg-blue-700 rounded-lg shadow-sm border border-blue-200/80 dark:border-transparent"
                />
              )}
              <span className="relative z-10 block truncate">
                {match.innings1.battingTeam} | {match.innings1.runs}/{match.innings1.wickets}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={selectedInnings === 2}
              onClick={() => {
                setVisibleOversLimit(INITIAL_VISIBLE_OVERS);
                setSelectedInnings(2);
              }}
              className={`relative min-w-0 min-h-[38px] px-3 sm:px-4 py-1.5 text-[11px] sm:text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                selectedInnings === 2
                  ? 'text-blue-700 dark:text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {selectedInnings === 2 && (
                <motion.span
                  layoutId="insights-innings-switch-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                  className="absolute inset-0 bg-white dark:bg-blue-700 rounded-lg shadow-sm border border-slate-200/80 dark:border-transparent"
                />
              )}
              <span className="relative z-10 block truncate">
                {match.innings2.battingTeam} | {match.innings2.runs}/{match.innings2.wickets}
              </span>
            </button>
          </div>
        </div>
      )}

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={selectedInnings}
          initial={{ opacity: 0, x: slideDirection * 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -slideDirection * 24 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="w-full md:max-w-7xl md:mx-auto md:px-6"
        >
          <div className="w-full space-y-0 overflow-hidden md:rounded-2xl md:border md:border-slate-200 dark:md:border-slate-800 md:shadow-sm">
          {/* Over-by-Over Log Section */}
          <section className="w-full bg-white dark:bg-[#0B152C] border-t md:border-t-0 border-b-0 border-x-0 border-slate-200 dark:border-slate-800 rounded-none overflow-hidden shadow-sm md:shadow-none">
            <div className="px-4 sm:px-5 py-3.5 bg-sky-200/80 dark:bg-sky-600 border-b border-sky-300/90 dark:border-sky-400/60 text-slate-900 dark:text-white flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Over-by-Over Log
              </h3>
              <span className="text-xs font-mono text-slate-600 dark:text-sky-100 tabular-nums">
                {overSummaries.length} {overSummaries.length === 1 ? 'over' : 'overs'}
              </span>
            </div>

            <div className="relative px-5 sm:px-6">
              {overSummaries.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  Deliveries will appear here as each over is bowled.
                </p>
              ) : (
                (() => {
                  const visibleOvers = overSummaries.slice(0, visibleOversLimit);
                  const hasMoreOvers = overSummaries.length > visibleOversLimit;
                  const nextLimit =
                    visibleOversLimit < OVERS_PAGE_STEP
                      ? OVERS_PAGE_STEP
                      : visibleOversLimit + OVERS_PAGE_STEP;
                  const isExpanded = visibleOversLimit > INITIAL_VISIBLE_OVERS;

                  return (
                    <>
                      <div className="divide-y divide-slate-100 dark:divide-slate-800 py-2">
                        {visibleOvers.map((ov) => (
                          <div key={ov.overNumber} className="py-3.5 space-y-2">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-[#0A1D3D] dark:text-white">
                                Over {ov.overNumber + 1}
                              </span>
                              <span className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                                {ov.runs} {ov.runs === 1 ? 'run' : 'runs'}
                                {ov.wickets > 0 ? ` | ${ov.wickets} wkt` : ''}
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {ov.balls.map((ball) => (
                                <span
                                  key={ball.id}
                                  className={`inline-flex items-center justify-center min-w-[28px] h-7 px-1.5 rounded-md font-mono text-xs font-medium tabular-nums ${
                                    ball.isWicket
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
                          </div>
                        ))}
                      </div>

                      {(hasMoreOvers || isExpanded) && (
                        <div className="relative -mx-5 sm:-mx-6 px-5 sm:px-6 pt-3 pb-3.5 border-t border-slate-100 dark:border-slate-800 bg-gradient-to-b from-slate-50/70 to-white dark:from-slate-900/40 dark:to-[#0B152C] flex items-center justify-center gap-2.5 flex-wrap">
                          {hasMoreOvers && (
                            <button
                              type="button"
                              onClick={() => setVisibleOversLimit(nextLimit)}
                              className="group inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/90 border border-blue-200/80 dark:border-blue-800/80 text-xs font-semibold text-blue-700 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-900/80 transition-colors"
                            >
                              <span>
                                Scroll for earlier overs (up to{' '}
                                {Math.min(overSummaries.length, nextLimit)} of{' '}
                                {overSummaries.length})
                              </span>
                              <ChevronDown className="w-3.5 h-3.5 group-hover:translate-y-0.5 transition-transform" />
                            </button>
                          )}
                          {isExpanded && (
                            <button
                              type="button"
                              onClick={() => setVisibleOversLimit(INITIAL_VISIBLE_OVERS)}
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
              )}
            </div>
          </section>

          {/* Innings Extras & Summary */}
          <section className="w-full bg-white dark:bg-[#0B152C] border-y md:border-b-0 border-x-0 border-slate-200 dark:border-slate-800 rounded-none overflow-hidden shadow-sm md:shadow-none">
            <div className="px-4 sm:px-5 py-3.5 bg-sky-200/80 dark:bg-sky-600 border-b border-sky-300/90 dark:border-sky-400/60 text-slate-900 dark:text-white">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Innings Extras &amp; Summary
              </h3>
            </div>
            <div className="p-5 sm:px-6 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#070E20] border border-slate-200 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">Wides</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {innings.extras.wides}
                </span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#070E20] border border-slate-200 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">No Balls</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {innings.extras.noBalls}
                </span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#070E20] border border-slate-200 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">Byes</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {innings.extras.byes}
                </span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#070E20] border border-slate-200 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">Leg Byes</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {innings.extras.legByes}
                </span>
              </div>
            </div>
          </section>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
