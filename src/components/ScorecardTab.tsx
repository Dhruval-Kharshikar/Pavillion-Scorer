import { useState, FormEvent } from 'react';
import { Check, Pencil, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { CricketMatch, InningsData, InningsNumber } from '../types/cricket';
import {
  calcEconomy,
  calcRunRate,
  calcStrikeRate,
  formatInningsScore,
  formatOvers,
  getAllInningsList,
  getInningsByNumber,
  getInningsLabel,
  getInningsMaxWickets,
  getInningsPartnerships,
  isTestMatch,
} from '../utils/scoringEngine';

interface ScorecardTabProps {
  match: CricketMatch;
  onEditPlayerName?: (
    inningsNum: InningsNumber,
    role: 'batter' | 'bowler',
    playerId: string,
    newName: string
  ) => void;
}

export function ScorecardTab({ match, onEditPlayerName }: ScorecardTabProps) {
  const inningsList = getAllInningsList(match);
  const [selectedInnings, setSelectedInnings] = useState<InningsNumber>(
    inningsList.length > 1 ? match.currentInnings : 1
  );

  const [editingTarget, setEditingTarget] = useState<{
    role: 'batter' | 'bowler';
    id: string;
  } | null>(null);
  const [draftName, setDraftName] = useState('');

  const resolvedInningsNum: InningsNumber = getInningsByNumber(match, selectedInnings)
    ? selectedInnings
    : 1;
  const innings: InningsData | null = getInningsByNumber(match, resolvedInningsNum);

  if (!innings) return null;

  const isTest = isTestMatch(match);
  const maxWickets = getInningsMaxWickets(match, innings);

  const totalExtras =
    innings.extras.wides +
    innings.extras.noBalls +
    innings.extras.byes +
    innings.extras.legByes;

  const partnerships = getInningsPartnerships(innings);

  const slideDirection = resolvedInningsNum >= 2 ? 1 : -1;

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
      onEditPlayerName(resolvedInningsNum, editingTarget.role, editingTarget.id, cleaned);
    }
    setEditingTarget(null);
    setDraftName('');
  };

  return (
    <div className="w-full space-y-4">
      {/* Innings Switcher with Sliding Active Pill (compact width, left/right margins) */}
      {inningsList.length > 1 && (
        <div className="w-full md:max-w-7xl md:mx-auto px-3 md:px-6 overflow-x-auto">
          <div
            role="tablist"
            aria-label="Innings Scorecard Views"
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
                    cancelEdit();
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
                      layoutId="innings-switch-pill"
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
          <div className="w-full space-y-0 overflow-hidden md:rounded-2xl md:border md:border-blue-200/80 dark:md:border-slate-800 md:shadow-xs">
          {/* Batting Scorecard Table */}
          <section className="w-full bg-white dark:bg-[#0D2144] border-t md:border-t-0 border-b-0 border-x-0 border-blue-200/80 dark:border-slate-800 rounded-none overflow-hidden shadow-xs md:shadow-none">
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 bg-sky-200/90 dark:bg-[#070E20] border-b border-sky-300/90 dark:border-slate-800 text-slate-900 dark:text-white flex flex-wrap items-baseline justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                  {innings.battingTeam} Batting
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                  <span>{getInningsLabel(resolvedInningsNum)}</span>
                  <span aria-hidden="true" className="text-slate-400 dark:text-sky-200">|</span>
                  <span className="font-mono tabular-nums">
                    {isTest
                      ? `${formatOvers(innings.legalBalls)} overs`
                      : `${formatOvers(innings.legalBalls)} / ${match.oversLimit} overs`}
                  </span>
                  {innings.isDeclared && (
                    <>
                      <span aria-hidden="true" className="text-slate-400 dark:text-sky-200">|</span>
                      <span className="font-semibold">Declared</span>
                    </>
                  )}
                  {innings.isFollowOn && (
                    <>
                      <span aria-hidden="true" className="text-slate-400 dark:text-sky-200">|</span>
                      <span className="font-semibold">Follow-on</span>
                    </>
                  )}
                  {innings.isCompleted && !innings.isDeclared && innings.wickets >= maxWickets && (
                    <>
                      <span aria-hidden="true" className="text-slate-400 dark:text-sky-200">|</span>
                      <span className="font-semibold">
                        {innings.wickets === 10 ? 'All out' : `All out (${innings.wickets} wkts)`}
                      </span>
                    </>
                  )}
                </p>
              </div>
              <div className="font-mono text-lg sm:text-xl font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                {formatInningsScore(match, innings)}
              </div>
            </div>

            <table className="w-full text-[11px] sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#0A1735] text-[10px] sm:text-xs text-slate-600 dark:text-slate-300">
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
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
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
                              {batter.dismissalText || (batter.isOut ? 'out' : 'not out')}
                            </div>
                          </>
                        )}
                      </td>
                      <td className="hidden sm:table-cell py-3 px-4 text-xs text-slate-500 dark:text-slate-400">
                        {batter.dismissalText || (batter.isOut ? 'out' : 'not out')}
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
              <tfoot className="bg-slate-100 dark:bg-[#0A1735] border-t border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
                <tr>
                  <td className="py-2.5 sm:py-3 pl-3 pr-1.5 sm:px-5 text-left font-semibold text-slate-900 dark:text-white">
                    Extras
                  </td>
                  <td className="hidden sm:table-cell py-3 px-4" />
                  <td
                    colSpan={5}
                    className="py-2.5 sm:py-3 pl-1 pr-3 sm:pl-3 sm:pr-5 text-left font-mono tabular-nums"
                  >
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {totalExtras}
                    </span>{' '}
                    <span className="font-normal text-slate-500 dark:text-slate-400">
                      (b {innings.extras.byes}, lb {innings.extras.legByes}, w{' '}
                      {innings.extras.wides}, nb {innings.extras.noBalls})
                    </span>
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 sm:py-3 pl-3 pr-1.5 sm:px-5 text-left font-semibold text-slate-900 dark:text-white">
                    Total
                  </td>
                  <td className="hidden sm:table-cell py-3 px-4" />
                  <td
                    colSpan={5}
                    className="py-2.5 sm:py-3 pl-1 pr-3 sm:pl-3 sm:pr-5 text-left font-mono tabular-nums"
                  >
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {formatInningsScore(match, innings)}
                    </span>{' '}
                    <span className="font-normal text-slate-500 dark:text-slate-400">
                      ({formatOvers(innings.legalBalls)} Overs, RR:{' '}
                      {calcRunRate(innings.runs, innings.legalBalls)})
                    </span>
                  </td>
                </tr>
              </tfoot>
            </table>
          </section>

          {/* Bowling Scorecard Table — NB and WD columns removed */}
          <section
            className={`w-full bg-white dark:bg-[#0D2144] border-t border-x-0 ${
              innings.fallOfWickets.length > 0 || partnerships.length > 0
                ? 'border-b-0'
                : 'border-b md:border-b-0'
            } border-blue-200/80 dark:border-slate-800 rounded-none overflow-hidden shadow-xs md:shadow-none`}
          >
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 bg-sky-200/90 dark:bg-[#070E20] border-b border-sky-300/90 dark:border-slate-800 text-slate-900 dark:text-white">
              <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                {innings.bowlingTeam} Bowling
              </h3>
            </div>
            <table className="w-full text-[11px] sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#0A1735] text-[10px] sm:text-xs text-slate-600 dark:text-slate-300">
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
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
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
            <section
              className={`w-full bg-white dark:bg-[#0D2144] border-t ${
                partnerships.length > 0 ? 'border-b-0' : 'border-b md:border-b-0'
              } border-x-0 border-blue-200/80 dark:border-slate-800 rounded-none overflow-hidden shadow-xs md:shadow-none`}
            >
              <div className="px-4 sm:px-5 py-3.5 sm:py-4 bg-sky-200/90 dark:bg-[#070E20] border-b border-sky-300/90 dark:border-slate-800 text-slate-900 dark:text-white">
                <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  Fall of Wickets
                </h3>
              </div>
              <table className="w-full text-[11px] sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#0A1735] text-[10px] sm:text-xs text-slate-600 dark:text-slate-300">
                    <th className="py-2.5 pl-3 pr-2 sm:px-5 text-left font-medium">Batter</th>
                    <th className="py-2.5 px-2 sm:px-4 text-right font-medium">Score</th>
                    <th className="py-2.5 pl-2 pr-3 sm:px-5 text-right font-medium">Over</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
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

          {/* Partnerships Section */}
          {partnerships.length > 0 && (
            <section className="w-full bg-white dark:bg-[#0D2144] border-y md:border-b-0 border-x-0 border-blue-200/80 dark:border-slate-800 rounded-none overflow-hidden shadow-xs md:shadow-none">
              <div className="px-4 sm:px-5 py-3.5 sm:py-4 bg-sky-200/90 dark:bg-[#070E20] border-b border-sky-300/90 dark:border-slate-800 text-slate-900 dark:text-white flex items-center justify-between gap-2">
                <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  Partnerships
                </h3>
                <span className="text-[11px] sm:text-xs font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                  {partnerships.length} {partnerships.length === 1 ? 'stand' : 'stands'}
                </span>
              </div>

              <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-4 px-3 sm:px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#0A1735] text-[10px] sm:text-xs text-slate-600 dark:text-slate-300 font-medium">
                <span className="text-left">Batter 1</span>
                <span className="text-center">Partnership</span>
                <span className="text-right">Batter 2</span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-700/60">
                {partnerships.map((p) => {
                  const batTotal = p.batter1Runs + p.batter2Runs;
                  const p1Pct =
                    batTotal > 0 ? Math.round((p.batter1Runs / batTotal) * 100) : 50;
                  return (
                    <div
                      key={`partnership-${p.wicketNumber}`}
                      className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-4 px-3 sm:px-5 py-3 text-[11px] sm:text-sm"
                    >
                      {/* Left: Player 1 run(ball) */}
                      <div className="min-w-0 flex flex-wrap items-baseline justify-start gap-x-1.5 gap-y-0.5 text-left">
                        <span className="font-medium text-slate-900 dark:text-white truncate max-w-full">
                          {p.batter1Name}
                        </span>
                        <span className="font-mono text-[10px] sm:text-xs text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                          {p.batter1Runs}({p.batter1Balls})
                        </span>
                      </div>

                      {/* Center: partnership_run(ball) + split bar */}
                      <div className="flex flex-col items-center justify-center text-center shrink-0 px-1">
                        <div className="font-mono font-bold text-xs sm:text-sm text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                          {p.runs}({p.balls})
                          {p.isUnbroken && !innings.isCompleted && (
                            <span className="ml-0.5 text-emerald-600 dark:text-emerald-400">*</span>
                          )}
                        </div>
                        <div className="mt-1.5 h-1 w-24 sm:w-44 md:w-56 rounded-full bg-orange-500/80 overflow-hidden flex">
                          <div
                            className="h-full bg-blue-600 transition-all"
                            style={{ width: `${p1Pct}%` }}
                          />
                        </div>
                      </div>

                      {/* Right: run(ball) Player 2 */}
                      <div className="min-w-0 flex flex-wrap items-baseline justify-end gap-x-1.5 gap-y-0.5 text-right">
                        <span className="font-mono text-[10px] sm:text-xs text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                          {p.batter2Runs}({p.batter2Balls})
                        </span>
                        <span className="font-medium text-slate-900 dark:text-white truncate max-w-full">
                          {p.batter2Name}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
