import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CricketMatch, InningsData, InningsNumber } from '../types/cricket';
import {
  formatInningsScore,
  getAllInningsList,
  getInningsByNumber,
  getInningsMaxWickets,
  getOverSummaries,
  isTestMatch,
} from '../utils/scoringEngine';
import { OverByOverLogList } from './OverByOverLogList';
import { WormGraph } from './WormGraph';

interface MatchInsightsTabProps {
  match: CricketMatch;
}

const INITIAL_VISIBLE_OVERS = 4;
const OVERS_PAGE_STEP = 20;

export function MatchInsightsTab({ match }: MatchInsightsTabProps) {
  const inningsList = getAllInningsList(match);
  const [selectedInnings, setSelectedInnings] = useState<InningsNumber>(
    inningsList.length > 1 ? match.currentInnings : 1
  );
  const [visibleOversLimit, setVisibleOversLimit] = useState(INITIAL_VISIBLE_OVERS);

  const resolvedInningsNum: InningsNumber = getInningsByNumber(match, selectedInnings)
    ? selectedInnings
    : 1;
  const innings: InningsData | null = getInningsByNumber(match, resolvedInningsNum);

  if (!innings) return null;

  const isTest = isTestMatch(match);
  const maxWickets = getInningsMaxWickets(match, innings);
  const slideDirection = resolvedInningsNum >= 2 ? 1 : -1;
  const overSummaries = getOverSummaries(
    innings.balls,
    innings.batters,
    innings.bowlers
  );

  return (
    <div className="w-full space-y-4">
      {/* Match-Wide Worm Graph (compares all started innings side by side) */}
      <div className="w-full md:max-w-7xl md:mx-auto md:px-6">
        <div className="w-full overflow-hidden md:rounded-2xl md:border md:border-slate-200 dark:md:border-slate-800 md:shadow-sm">
          <WormGraph match={match} />
        </div>
      </div>

      {/* Innings Switcher with Sliding Active Pill (compact width, left/right margins) */}
      {inningsList.length > 1 && (
        <div className="w-full md:max-w-7xl md:mx-auto px-3 md:px-6 overflow-x-auto">
          <div
            role="tablist"
            aria-label="Innings Insights Views"
            className="w-fit max-w-full flex items-center gap-1 p-1 bg-blue-50/90 dark:bg-blue-950/70 border border-blue-200/70 dark:border-blue-900/50 rounded-xl overflow-x-auto"
          >
            {inningsList.map((entry) => {
              const isActive = resolvedInningsNum === entry.number;
              const shortTag =
                inningsList.length > 2 || isTest
                  ? ` (${entry.number}${entry.number === 1 ? 'st' : entry.number === 2 ? 'nd' : entry.number === 3 ? 'rd' : 'th'})`
                  : '';
              return (
                <button
                  key={entry.number}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setVisibleOversLimit(INITIAL_VISIBLE_OVERS);
                    setSelectedInnings(entry.number);
                  }}
                  className={`relative min-w-0 min-h-[38px] px-3 sm:px-4 py-1.5 text-[11px] sm:text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'text-blue-700 dark:text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-blue-900 dark:hover:text-white'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="insights-innings-switch-pill"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      className="absolute inset-0 bg-white dark:bg-blue-700 rounded-lg shadow-sm border border-blue-200/80 dark:border-transparent"
                    />
                  )}
                  <span className="relative z-10 block truncate font-mono">
                    <span className="font-sans">{entry.innings.battingTeam}{shortTag}</span>
                    {' | '}
                    {formatInningsScore(match, entry.innings)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={resolvedInningsNum}
          initial={{ opacity: 0, x: slideDirection * 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -slideDirection * 24 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="w-full md:max-w-7xl md:mx-auto md:px-6"
        >
          <div className="w-full space-y-0 overflow-hidden md:rounded-2xl md:border md:border-slate-200 dark:md:border-slate-800 md:shadow-sm">
          {/* Over-by-Over Log Section */}
          <section className="w-full bg-white dark:bg-[#0D2144] border-t md:border-t-0 border-b-0 border-x-0 border-blue-200/80 dark:border-slate-800 rounded-none overflow-hidden shadow-sm md:shadow-none">
            <div className="px-4 sm:px-5 py-3.5 bg-sky-200/90 dark:bg-[#070E20] border-b border-sky-300/90 dark:border-slate-800 text-slate-900 dark:text-white flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Over-by-Over Log
              </h3>
              <span className="text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                {overSummaries.length} {overSummaries.length === 1 ? 'over' : 'overs'}
              </span>
            </div>

            <div className="relative px-4 sm:px-5 bg-white dark:bg-[#0D2144]">
              <OverByOverLogList
                overSummaries={overSummaries}
                visibleOversLimit={visibleOversLimit}
                initialVisibleOvers={INITIAL_VISIBLE_OVERS}
                oversPageStep={OVERS_PAGE_STEP}
                onChangeVisibleLimit={setVisibleOversLimit}
                footerBgClass="dark:bg-[#0A1735]"
                maxWickets={maxWickets}
              />
            </div>
          </section>

          {/* Innings Extras & Summary */}
          <section className="w-full bg-white dark:bg-[#0D2144] border-y md:border-b-0 border-x-0 border-blue-200/80 dark:border-slate-800 rounded-none overflow-hidden shadow-sm md:shadow-none">
            <div className="px-4 sm:px-5 py-3.5 bg-sky-200/90 dark:bg-[#070E20] border-b border-sky-300/90 dark:border-slate-800 text-slate-900 dark:text-white">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Innings Extras &amp; Summary
              </h3>
            </div>
            <div className="p-5 sm:px-6 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-white dark:bg-[#0D2144]">
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-100 dark:bg-[#0A1735] border border-slate-200 dark:border-slate-700/70">
                <span className="text-slate-600 dark:text-slate-300">Wides</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {innings.extras.wides}
                </span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-100 dark:bg-[#0A1735] border border-slate-200 dark:border-slate-700/70">
                <span className="text-slate-600 dark:text-slate-300">No Balls</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {innings.extras.noBalls}
                </span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-100 dark:bg-[#0A1735] border border-slate-200 dark:border-slate-700/70">
                <span className="text-slate-600 dark:text-slate-300">Byes</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {innings.extras.byes}
                </span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-100 dark:bg-[#0A1735] border border-slate-200 dark:border-slate-700/70">
                <span className="text-slate-600 dark:text-slate-300">Leg Byes</span>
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
