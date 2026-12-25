import { CheckCircle2, ClipboardList } from 'lucide-react';
import { motion } from 'motion/react';
import { CricketMatch } from '../types/cricket';
import {
  formatInningsScore,
  formatOvers,
  getAllInningsList,
  getFormatDisplayLabel,
  getInningsLabel,
  isTestMatch,
} from '../utils/scoringEngine';
import { getMatchTeamShortCode, getTeamOutcome } from './MatchCardList';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';

interface MatchCompletedModalProps {
  isOpen: boolean;
  match: CricketMatch;
  syncNotice?: string | null;
  onContinue: () => void;
  onViewScorecard: () => void;
}

export function MatchCompletedModal({
  isOpen,
  match,
  syncNotice,
  onContinue,
  onViewScorecard,
}: MatchCompletedModalProps) {
  useBodyScrollLock(isOpen);

  if (!isOpen) return null;

  const testMode = isTestMatch(match);
  const inningsList = getAllInningsList(match);
  const { inn1Faded, inn2Faded } = getTeamOutcome(match);
  const headerMeta = testMode
    ? `${getFormatDisplayLabel('TEST')} | ${match.testConfig?.totalDays ?? 5} Days`
    : `${getFormatDisplayLabel(match.format)} | ${match.oversLimit} Overs`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="match-completed-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm"
    >
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="px-6 py-5 bg-gradient-to-r from-blue-800 via-blue-700 to-blue-900 border-b border-blue-500/40 text-white flex items-start gap-3">
          <CheckCircle2 className="w-6 h-6 text-white shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-medium text-blue-100">{headerMeta}</p>
            <h2 id="match-completed-title" className="font-display text-xl font-bold text-white">
              Match Completed
            </h2>
          </div>
        </div>

        <div className="p-6 space-y-5">
          <div className="space-y-1">
            <p className="font-display text-lg font-bold text-[#0A1D3D] dark:text-white">
              {match.resultText}
            </p>
            {match.venue && (
              <p className="text-xs text-slate-400 dark:text-slate-500">
                {match.venue}
              </p>
            )}
          </div>

          {/* Final Score Summary */}
          <div className="p-4 rounded-xl bg-blue-50/60 dark:bg-[#07132B] border border-blue-200/80 dark:border-blue-900/50 space-y-2">
            {inningsList.map(({ number, innings: inn }) => {
              const short = getMatchTeamShortCode(match, inn.battingTeam);
              const isInn1Side =
                inn.battingTeam.trim().toLowerCase() ===
                match.innings1.battingTeam.trim().toLowerCase();
              const faded = !testMode
                ? isInn1Side
                  ? inn1Faded
                  : inn2Faded
                : false;
              return (
                <div
                  key={number}
                  className={`flex items-baseline justify-between gap-4 ${
                    faded
                      ? 'text-slate-400 dark:text-slate-500 font-medium'
                      : 'text-[#0A1D3D] dark:text-white font-bold'
                  }`}
                >
                  <span className="font-display text-sm sm:text-base">
                    {short}
                    {testMode ? (
                      <span className="ml-1.5 text-[11px] font-sans font-normal opacity-75">
                        {getInningsLabel(number)}
                        {inn.isDeclared ? ' · d' : ''}
                      </span>
                    ) : null}
                  </span>
                  <div className="flex items-baseline gap-2 font-mono tabular-nums">
                    <span className="text-sm sm:text-base">
                      {formatInningsScore(match, inn)}
                    </span>
                    <span className="text-xs font-normal opacity-80">
                      {formatOvers(inn.legalBalls)} ov
                    </span>
                  </div>
                </div>
              );
            })}
            {!testMode && !match.innings2 && (
              <div className="flex items-baseline justify-between gap-4 text-slate-400 dark:text-slate-500 font-medium">
                <span className="font-display text-sm sm:text-base">
                  {getMatchTeamShortCode(match, match.innings1.bowlingTeam)}
                </span>
                <span className="text-xs font-normal">Did not bat</span>
              </div>
            )}
          </div>

          {syncNotice && (
            <p className="text-xs text-amber-700 dark:text-amber-300 font-medium">
              {syncNotice}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onContinue}
              className="min-h-[44px] px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[#0A1D3D] dark:text-slate-100 text-sm font-semibold rounded-xl transition-colors whitespace-nowrap"
            >
              Continue
            </button>
            <button
              type="button"
              onClick={onViewScorecard}
              className="min-h-[44px] px-4 py-2.5 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <ClipboardList className="w-4 h-4 shrink-0" />
              <span>View Scorecard</span>
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
