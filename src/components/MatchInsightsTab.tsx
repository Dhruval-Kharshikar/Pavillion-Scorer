import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CricketMatch, InningsData } from '../types/cricket';
import { formatScore, getOverSummaries } from '../utils/scoringEngine';
import { OverByOverLogList } from './OverByOverLogList';
import { WormGraph } from './WormGraph';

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
  const overSummaries = getOverSummaries(
    innings.balls,
    innings.batters,
    innings.bowlers
  );

  return (
    <div className="w-full space-y-4">
      {/* Match-Wide Worm Graph (compares both teams side by side) */}
      <div className="w-full md:max-w-7xl md:mx-auto md:px-6">
        <div className="w-full overflow-hidden md:rounded-2xl md:border md:border-slate-200 dark:md:border-slate-800 md:shadow-sm">
          <WormGraph match={match} />
        </div>
      </div>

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
                {match.innings1.battingTeam} | {formatScore(match.innings1.runs, match.innings1.wickets)}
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
                {match.innings2.battingTeam} | {formatScore(match.innings2.runs, match.innings2.wickets)}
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

            <div className="relative px-4 sm:px-5">
              <OverByOverLogList
                overSummaries={overSummaries}
                visibleOversLimit={visibleOversLimit}
                initialVisibleOvers={INITIAL_VISIBLE_OVERS}
                oversPageStep={OVERS_PAGE_STEP}
                onChangeVisibleLimit={setVisibleOversLimit}
                footerBgClass="dark:to-[#0B152C]"
              />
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
