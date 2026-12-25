import React from 'react';
import { CalendarCheck, ArrowRight, FileText, X, Flag } from 'lucide-react';
import { CricketMatch, MatchOutcome } from '../types/cricket';
import {
  formatInningsScore,
  formatOvers,
  getAllInningsList,
  getInningsLabel,
  getLeadTrailText,
} from '../utils/scoringEngine';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';

interface DayCompletedModalProps {
  match: CricketMatch;
  onStartNextDay: () => void;
  onFinishOutcome: (outcome: MatchOutcome) => void;
  onViewScorecard: () => void;
  onClose: () => void;
}

export const DayCompletedModal: React.FC<DayCompletedModalProps> = ({
  match,
  onStartNextDay,
  onFinishOutcome,
  onViewScorecard,
  onClose,
}) => {
  useBodyScrollLock(true);

  const totalDays = match.testConfig?.totalDays ?? 5;
  const currentDay = match.currentDay ?? 1;
  const isFinalDay = currentDay >= totalDays;
  const oversPerDay = match.testConfig?.oversPerDay ?? match.oversLimit;
  const dayProgress = (match.dayHistory || []).find((d) => d.dayNumber === currentDay);
  const inningsList = getAllInningsList(match);
  const leadTrail = getLeadTrailText(match);
  const drawEnabled = match.testConfig?.drawEnabled !== false;
  const tieEnabled = match.testConfig?.tieEnabled !== false;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="day-completed-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400">
              <CalendarCheck className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="day-completed-title"
                className="text-base font-bold text-slate-900 dark:text-white"
              >
                {isFinalDay ? `Stumps · Final Day (${currentDay} of ${totalDays})` : `Stumps · Day ${currentDay} Complete`}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {match.title} · Progress saved automatically
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close day completed dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4">
          {/* Today summary metrics */}
          <div className="grid grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
            <div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Today&apos;s Overs
              </div>
              <div className="text-sm font-mono tabular-nums font-bold text-slate-900 dark:text-white mt-0.5">
                {formatOvers(dayProgress?.legalBallsBowled ?? match.dayBallsBowled ?? 0)} / {oversPerDay}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Runs Today
              </div>
              <div className="text-sm font-mono tabular-nums font-bold text-slate-900 dark:text-white mt-0.5">
                {dayProgress?.runsScored ?? 0}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Wickets Today
              </div>
              <div className="text-sm font-mono tabular-nums font-bold text-slate-900 dark:text-white mt-0.5">
                {dayProgress?.wicketsFallen ?? 0}
              </div>
            </div>
          </div>

          {/* Match status lines */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Match Position
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-800">
              {inningsList.map(({ number, innings: inn }) => (
                <div
                  key={number}
                  className="flex items-center justify-between px-3 py-2 text-xs"
                >
                  <span className="text-slate-600 dark:text-slate-300">
                    {inn.battingTeam} · {getInningsLabel(number)}
                    {inn.isDeclared ? ' · Declared' : ''}
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                    {formatInningsScore(match, inn)} ({formatOvers(inn.legalBalls)} ov)
                  </span>
                </div>
              ))}
            </div>
            {leadTrail && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 pt-1">
                {leadTrail}
              </p>
            )}
          </div>

          {/* Session breakdown */}
          {dayProgress && dayProgress.sessions.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Day {currentDay} Sessions
              </div>
              <div className="space-y-1">
                {dayProgress.sessions.map((s) => (
                  <div
                    key={s.sessionIndex}
                    className="flex items-center justify-between text-xs py-1 border-b border-slate-100 dark:border-slate-800/70 last:border-0"
                  >
                    <span className="text-slate-600 dark:text-slate-300">{s.name}</span>
                    <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                      {s.runsScored}/{s.wicketsFallen} · {formatOvers(s.legalBallsBowled)}/{s.scheduledOvers} ov
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-4 bg-slate-50/80 dark:bg-slate-800/40 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-2">
          {!isFinalDay && (
            <button
              type="button"
              onClick={onStartNextDay}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors"
            >
              Start Day {currentDay + 1}
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          {isFinalDay && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {drawEnabled && (
                <button
                  type="button"
                  onClick={() => onFinishOutcome('draw')}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90"
                >
                  <Flag className="w-3.5 h-3.5" /> End as Draw
                </button>
              )}
              {tieEnabled && (
                <button
                  type="button"
                  onClick={() => onFinishOutcome('tie')}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  End as Tie
                </button>
              )}
              <button
                type="button"
                onClick={() => onFinishOutcome('abandoned')}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-400 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30"
              >
                Abandon
              </button>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={onViewScorecard}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700/60"
            >
              <FileText className="w-3.5 h-3.5" /> View Scorecard
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded-xl text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            >
              Stay on Summary
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
