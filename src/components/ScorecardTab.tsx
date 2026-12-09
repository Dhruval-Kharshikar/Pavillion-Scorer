import { useState, FormEvent } from 'react';
import { Check, ChevronDown, ChevronUp, Pencil, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { CricketMatch, InningsData } from '../types/cricket';
import {
  calcEconomy,
  calcRunRate,
  calcStrikeRate,
  formatOvers,
  getOverSummaries,
} from '../utils/scoringEngine';

interface ScorecardTabProps {
  match: CricketMatch;
  onEditPlayerName?: (
    inningsNum: 1 | 2,
    role: 'batter' | 'bowler',
    playerId: string,
    newName: string
  ) => void;
}

const INITIAL_VISIBLE_OVERS = 4;
const OVERS_PAGE_STEP = 20;

export function ScorecardTab({ match, onEditPlayerName }: ScorecardTabProps) {
  const [selectedInnings, setSelectedInnings] = useState<1 | 2>(
    match.innings2 ? match.currentInnings : 1
  );

  const [visibleOversLimit, setVisibleOversLimit] = useState(INITIAL_VISIBLE_OVERS);

  const [editingTarget, setEditingTarget] = useState<{
    role: 'batter' | 'bowler';
    id: string;
  } | null>(null);
  const [draftName, setDraftName] = useState('');

  const innings: InningsData | null =
    selectedInnings === 2 && match.innings2 ? match.innings2 : match.innings1;

  if (!innings) return null;

  const totalExtras =
    innings.extras.wides +
    innings.extras.noBalls +
    innings.extras.byes +
    innings.extras.legByes;

  const slideDirection = selectedInnings === 2 ? 1 : -1;

  const startEdit = (role: 'batter' | 'bowler', id: string, currentName: string) => {
    setEditingTarget({ role, id });
    setDraftName(currentName);
  };

  const cancelEdit = () => {
    setEditingTarget(null);
    setDraftName('');
  };

  const commitEdit = (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (!editingTarget) return;
    const cleaned = draftName.trim();
    if (cleaned && onEditPlayerName) {
      onEditPlayerName(selectedInnings, editingTarget.role, editingTarget.id, cleaned);
    }
    setEditingTarget(null);
    setDraftName('');
  };

  return (
    <div className="space-y-6">
      {/* Innings Switcher with Sliding Active Pill (matches Live Score / Scorecard pill) */}
      {match.innings2 && (
        <div
          role="tablist"
          aria-label="Innings Scorecard Views"
          className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl w-full sm:w-fit"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedInnings === 1}
            onClick={() => {
              cancelEdit();
              setVisibleOversLimit(INITIAL_VISIBLE_OVERS);
              setSelectedInnings(1);
            }}
            className={`relative flex-1 sm:flex-initial min-w-0 min-h-[40px] px-3 sm:px-5 py-2 text-[11px] sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
              selectedInnings === 1
                ? 'text-blue-700 dark:text-white'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {selectedInnings === 1 && (
              <motion.span
                layoutId="innings-switch-pill"
                transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                className="absolute inset-0 bg-white dark:bg-blue-700 rounded-lg shadow-sm border border-slate-200/80 dark:border-transparent"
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
              cancelEdit();
              setVisibleOversLimit(INITIAL_VISIBLE_OVERS);
              setSelectedInnings(2);
            }}
            className={`relative flex-1 sm:flex-initial min-w-0 min-h-[40px] px-3 sm:px-5 py-2 text-[11px] sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
              selectedInnings === 2
                ? 'text-blue-700 dark:text-white'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {selectedInnings === 2 && (
              <motion.span
                layoutId="innings-switch-pill"
                transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                className="absolute inset-0 bg-white dark:bg-blue-700 rounded-lg shadow-sm border border-slate-200/80 dark:border-transparent"
              />
            )}
            <span className="relative z-10 block truncate">
              {match.innings2.battingTeam} | {match.innings2.runs}/{match.innings2.wickets}
            </span>
          </button>
        </div>
      )}

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={selectedInnings}
          initial={{ opacity: 0, x: slideDirection * 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -slideDirection * 24 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-6"
        >
          {/* Batting Scorecard Table */}
          <section className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 bg-slate-50 dark:bg-[#0D2144] border-b border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white flex flex-wrap items-baseline justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                  {innings.battingTeam} Batting
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-blue-200 mt-0.5">
                  {selectedInnings === 1 ? '1st Innings' : '2nd Innings'}
                  <span aria-hidden="true" className="text-slate-400 dark:text-slate-500"> | </span>
                  <span>
                    {formatOvers(innings.legalBalls)} / {match.oversLimit} overs
                  </span>
                </p>
              </div>
              <div className="font-mono text-lg sm:text-xl font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                {innings.runs}/{innings.wickets}
              </div>
            </div>

            <table className="w-full text-[11px] sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070E20] text-[10px] sm:text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pl-3 pr-1.5 sm:px-5 text-left font-medium">Batter</th>
                  <th className="hidden sm:table-cell py-2.5 px-4 text-left font-medium">
                    Dismissal
                  </th>
                  <th className="py-2.5 px-1 sm:px-3 text-right font-medium">R</th>
                  <th className="py-2.5 px-1 sm:px-3 text-right font-medium">B</th>
                  <th className="py-2.5 px-1 sm:px-3 text-right font-medium">4s</th>
                  <th className="py-2.5 px-1 sm:px-3 text-right font-medium">6s</th>
                  <th className="py-2.5 pl-1 pr-3 sm:px-5 text-right font-medium">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {innings.batters.map((batter) => {
                  const isAtCrease =
                    !batter.isOut &&
                    (batter.id === innings.strikerId ||
                      batter.id === innings.nonStrikerId);
                  const isEditing =
                    editingTarget?.role === 'batter' && editingTarget.id === batter.id;

                  return (
                    <tr key={batter.id}>
                      <td className="py-2 sm:py-3 pl-3 pr-1.5 sm:px-5 font-medium text-slate-900 dark:text-white max-w-[130px] sm:max-w-none">
                        {isEditing ? (
                          <form
                            onSubmit={commitEdit}
                            className="flex items-center gap-1"
                          >
                            <input
                              type="text"
                              autoFocus
                              maxLength={50}
                              value={draftName}
                              onChange={(e) => setDraftName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') cancelEdit();
                              }}
                              className="w-20 sm:w-40 min-w-0 px-2 py-1 text-[11px] sm:text-xs bg-white dark:bg-[#070E20] text-slate-900 dark:text-white border border-blue-700 rounded-md focus:outline-none"
                            />
                            <button
                              type="submit"
                              aria-label="Save batter name"
                              className="p-1 rounded-md bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white transition-colors shrink-0"
                            >
                              <Check className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={cancelEdit}
                              aria-label="Cancel edit"
                              className="p-1 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-300 transition-colors shrink-0"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </form>
                        ) : (
                          <>
                            <div className="flex items-center gap-1 min-w-0">
                              <span className="truncate">{batter.name}</span>
                              {isAtCrease && !innings.isCompleted && (
                                <span className="font-mono text-blue-700 dark:text-blue-400 font-bold shrink-0">
                                  *
                                </span>
                              )}
                              {onEditPlayerName && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    startEdit('batter', batter.id, batter.name)
                                  }
                                  aria-label={`Edit ${batter.name}`}
                                  title="Edit player name"
                                  className="p-0.5 rounded text-slate-400 hover:text-[#0A1D3D] dark:hover:text-blue-300 hover:bg-blue-100/70 dark:hover:bg-slate-700 transition-colors shrink-0"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                            <div className="sm:hidden text-[10px] font-normal text-slate-500 dark:text-slate-400 truncate">
                              {batter.isOut ? batter.dismissalText : 'not out'}
                            </div>
                          </>
                        )}
                      </td>
                      <td className="hidden sm:table-cell py-3 px-4 text-xs text-slate-500 dark:text-slate-400">
                        {batter.isOut ? batter.dismissalText : 'not out'}
                      </td>
                      <td className="py-2 sm:py-3 px-1 sm:px-3 text-right font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                        {batter.runs}
                      </td>
                      <td className="py-2 sm:py-3 px-1 sm:px-3 text-right font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                        {batter.balls}
                      </td>
                      <td className="py-2 sm:py-3 px-1 sm:px-3 text-right font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                        {batter.fours}
                      </td>
                      <td className="py-2 sm:py-3 px-1 sm:px-3 text-right font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                        {batter.sixes}
                      </td>
                      <td className="py-2 sm:py-3 pl-1 pr-3 sm:px-5 text-right font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                        {calcStrikeRate(batter.runs, batter.balls)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Extras & Total Summary */}
            <div className="px-3 sm:px-5 py-3 sm:py-3.5 bg-slate-50 dark:bg-[#070E20] border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 sm:gap-4 text-[11px] sm:text-sm">
              <div className="text-slate-600 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-white">Extras: </span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {totalExtras}
                </span>{' '}
                <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  (b {innings.extras.byes}, lb {innings.extras.legByes}, w{' '}
                  {innings.extras.wides}, nb {innings.extras.noBalls})
                </span>
              </div>
              <div className="font-semibold text-slate-900 dark:text-white font-mono tabular-nums">
                Total {innings.runs}/{innings.wickets} ({formatOvers(innings.legalBalls)} ov, RR{' '}
                {calcRunRate(innings.runs, innings.legalBalls)})
              </div>
            </div>
          </section>

          {/* Bowling Scorecard Table — NB and WD columns removed */}
          <section className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 bg-slate-50 dark:bg-[#0D2144] border-b border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white">
              <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                {innings.bowlingTeam} Bowling
              </h3>
            </div>
            <table className="w-full text-[11px] sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070E20] text-[10px] sm:text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pl-3 pr-1 sm:px-5 text-left font-medium">Bowler</th>
                  <th className="py-2.5 px-1.5 sm:px-3 text-right font-medium">O</th>
                  <th className="py-2.5 px-1.5 sm:px-3 text-right font-medium">M</th>
                  <th className="py-2.5 px-1.5 sm:px-3 text-right font-medium">R</th>
                  <th className="py-2.5 px-1.5 sm:px-3 text-right font-medium">W</th>
                  <th className="py-2.5 pl-1.5 pr-3 sm:px-5 text-right font-medium">
                    <span className="sm:hidden">Ec</span>
                    <span className="hidden sm:inline">Econ</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {innings.bowlers.map((bowler) => {
                  const isEditing =
                    editingTarget?.role === 'bowler' && editingTarget.id === bowler.id;
                  return (
                    <tr key={bowler.id}>
                      <td className="py-2.5 sm:py-3 pl-3 pr-1 sm:px-5 font-medium text-slate-900 dark:text-white max-w-[130px] sm:max-w-none">
                        {isEditing ? (
                          <form
                            onSubmit={commitEdit}
                            className="flex items-center gap-1"
                          >
                            <input
                              type="text"
                              autoFocus
                              maxLength={50}
                              value={draftName}
                              onChange={(e) => setDraftName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') cancelEdit();
                              }}
                              className="w-20 sm:w-40 min-w-0 px-2 py-1 text-[11px] sm:text-xs bg-white dark:bg-[#070E20] text-slate-900 dark:text-white border border-blue-700 rounded-md focus:outline-none"
                            />
                            <button
                              type="submit"
                              aria-label="Save bowler name"
                              className="p-1 rounded-md bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white transition-colors shrink-0"
                            >
                              <Check className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={cancelEdit}
                              aria-label="Cancel edit"
                              className="p-1 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-300 transition-colors shrink-0"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </form>
                        ) : (
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="truncate">{bowler.name}</span>
                            {onEditPlayerName && (
                              <button
                                type="button"
                                onClick={() =>
                                  startEdit('bowler', bowler.id, bowler.name)
                                }
                                aria-label={`Edit ${bowler.name}`}
                                title="Edit player name"
                                className="p-0.5 rounded text-slate-400 hover:text-[#0A1D3D] dark:hover:text-blue-300 hover:bg-blue-100/70 dark:hover:bg-slate-700 transition-colors shrink-0"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 sm:py-3 px-1.5 sm:px-3 text-right font-mono text-slate-700 dark:text-slate-200 tabular-nums">
                        {formatOvers(bowler.legalBalls)}
                      </td>
                      <td className="py-2.5 sm:py-3 px-1.5 sm:px-3 text-right font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                        {bowler.maidens}
                      </td>
                      <td className="py-2.5 sm:py-3 px-1.5 sm:px-3 text-right font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                        {bowler.runs}
                      </td>
                      <td className="py-2.5 sm:py-3 px-1.5 sm:px-3 text-right font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                        {bowler.wickets}
                      </td>
                      <td className="py-2.5 sm:py-3 pl-1.5 pr-3 sm:px-5 text-right font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                        {calcEconomy(bowler.runs, bowler.legalBalls)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>

          {/* Fall of Wickets Table */}
          {innings.fallOfWickets.length > 0 && (
            <section className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
              <div className="px-4 sm:px-5 py-3.5 sm:py-4 bg-slate-50 dark:bg-[#0D2144] border-b border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white">
                <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  Fall of Wickets
                </h3>
              </div>
              <table className="w-full text-[11px] sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070E20] text-[10px] sm:text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pl-3 pr-2 sm:px-5 text-left font-medium">Batter</th>
                    <th className="py-2.5 px-2 sm:px-4 text-right font-medium">Score</th>
                    <th className="py-2.5 pl-2 pr-3 sm:px-5 text-right font-medium">Over</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {innings.fallOfWickets.map((fow) => (
                    <tr key={fow.wicketNumber}>
                      <td className="py-2.5 sm:py-3 pl-3 pr-2 sm:px-5 font-medium text-slate-900 dark:text-white truncate max-w-[160px] sm:max-w-none">
                        {fow.batterName}
                      </td>
                      <td className="py-2.5 sm:py-3 px-2 sm:px-4 text-right font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                        {fow.score}/{fow.wicketNumber}
                      </td>
                      <td className="py-2.5 sm:py-3 pl-2 pr-3 sm:px-5 text-right font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                        {fow.overDisplay}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {/* Over-by-Over Log Section */}
          <section className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
            <div className="px-5 py-3.5 bg-slate-50 dark:bg-[#0D2144] border-b border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Over-by-Over Log
              </h3>
              <span className="text-xs font-mono text-slate-500 dark:text-blue-100 tabular-nums">
                {getOverSummaries(innings.balls).length} {getOverSummaries(innings.balls).length === 1 ? 'over' : 'overs'}
              </span>
            </div>

            <div className="relative px-5 sm:px-6">
              {(() => {
                const overSummaries = getOverSummaries(innings.balls);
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
              })()}
            </div>
          </section>

          {/* Extras Breakdown */}
          <section className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
            <div className="px-5 py-3.5 bg-slate-50 dark:bg-[#0D2144] border-b border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white">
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
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
