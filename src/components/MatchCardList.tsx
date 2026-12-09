import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { CricketMatch } from '../types/cricket';
import { deriveShortCode, formatOvers } from '../utils/scoringEngine';

export function getMatchTeamShortCode(match: CricketMatch, teamName: string): string {
  if (teamName === match.teamAName && match.teamAShort.trim()) {
    return match.teamAShort.trim();
  }
  if (teamName === match.teamBName && match.teamBShort.trim()) {
    return match.teamBShort.trim();
  }
  return deriveShortCode(teamName) || teamName.slice(0, 3).toUpperCase();
}

export function getTeamOutcome(match: CricketMatch): {
  inn1Faded: boolean;
  inn2Faded: boolean;
} {
  if (match.status !== 'completed' || !match.innings2) {
    return { inn1Faded: false, inn2Faded: false };
  }
  if (match.innings1.runs > match.innings2.runs) {
    return { inn1Faded: false, inn2Faded: true };
  }
  if (match.innings2.runs > match.innings1.runs) {
    return { inn1Faded: true, inn2Faded: false };
  }
  return { inn1Faded: false, inn2Faded: false };
}

interface MatchCardListProps {
  matches: CricketMatch[];
  activeMatchId?: string | null;
  resumeLabel?: string;
  clickableCards?: boolean;
  onOpenMatch: (match: CricketMatch, initialTab: 'live' | 'scorecard') => void;
  onDeleteMatch?: (matchId: string) => void;
}

export function MatchCardList({
  matches,
  activeMatchId,
  resumeLabel = 'Resume Scoring',
  clickableCards = false,
  onOpenMatch,
  onDeleteMatch,
}: MatchCardListProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  return (
    <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden shadow-sm">
      {matches.map((m) => {
        const dateStr = new Date(m.updatedAtMs || m.createdAtMs).toLocaleDateString(
          undefined,
          { month: 'short', day: 'numeric', year: 'numeric' }
        );
        const inn1Short = getMatchTeamShortCode(m, m.innings1.battingTeam);
        const inn2TeamName = m.innings2
          ? m.innings2.battingTeam
          : m.innings1.bowlingTeam;
        const inn2Short = getMatchTeamShortCode(m, inn2TeamName);
        const { inn1Faded, inn2Faded } = getTeamOutcome(m);
        const isCurrentActive = Boolean(activeMatchId && activeMatchId === m.id);
        const defaultTab = m.status === 'in_progress' ? 'live' : 'scorecard';

        return (
          <div
            key={m.id}
            onClick={clickableCards ? () => onOpenMatch(m, defaultTab) : undefined}
            className={`p-3.5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-5 transition-colors ${
              isCurrentActive
                ? 'bg-blue-50/50 dark:bg-blue-950/25'
                : ''
            } ${
              clickableCards
                ? 'cursor-pointer hover:bg-slate-50/75 dark:hover:bg-[#0E1B38]'
                : ''
            }`}
          >
            <div className="space-y-2 sm:space-y-2.5 min-w-0">
              {/* Line 1: Single-line Eyebrow (Date · Venue or Mode · Overs · State) */}
              <div className="flex items-center flex-nowrap gap-1 sm:gap-2 text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap overflow-hidden">
                <span className="shrink-0">{dateStr}</span>
                <span aria-hidden="true" className="shrink-0">·</span>
                <span className="font-medium text-slate-700 dark:text-slate-300 min-w-0 truncate">
                  {m.venue?.trim() ? m.venue.trim() : m.format === 'CUSTOM' ? 'Custom' : m.format}
                </span>
                <span aria-hidden="true" className="shrink-0">·</span>
                <span className="shrink-0">{m.oversLimit} Ov</span>
                <span aria-hidden="true" className="shrink-0">·</span>
                <span
                  className={`inline-flex items-center px-1.5 sm:px-2 py-0.5 text-[10px] sm:text-[11px] font-semibold rounded-md border shrink-0 whitespace-nowrap ${
                    m.status === 'completed'
                      ? 'bg-orange-50 text-orange-700 border-orange-300 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-700/70'
                      : 'bg-lime-50 text-lime-800 border-lime-300 dark:bg-lime-950/50 dark:text-lime-300 dark:border-lime-700/70'
                  }`}
                >
                  {m.status === 'completed'
                    ? 'Completed'
                    : `Ongoing · ${m.currentInnings === 1 ? '1st Inn' : '2nd Inn'}`}
                </span>
                {isCurrentActive && (
                  <>
                    <span aria-hidden="true" className="shrink-0">·</span>
                    <span className="font-semibold text-blue-700 dark:text-blue-300 shrink-0">
                      Active
                    </span>
                  </>
                )}
              </div>

              {/* Lines 2 & 3: Cricbuzz-style Stacked Team Scores */}
              <div className="space-y-0.5 sm:space-y-1 max-w-sm">
                {/* Team 1 */}
                <div
                  className={`flex items-baseline justify-between gap-4 sm:gap-6 ${
                    inn1Faded
                      ? 'text-slate-400 dark:text-slate-500 font-medium'
                      : 'text-[#0A1D3D] dark:text-white font-bold'
                  }`}
                >
                  <span
                    className="font-display text-xs sm:text-base tracking-tight truncate"
                    title={m.innings1.battingTeam}
                  >
                    {inn1Short}
                  </span>
                  <div className="flex items-baseline gap-2 sm:gap-2.5 font-mono tabular-nums shrink-0">
                    <span className="text-xs sm:text-base">
                      {m.innings1.runs}/{m.innings1.wickets}
                    </span>
                    <span
                      className={`text-[10px] sm:text-sm ${
                        inn1Faded
                          ? 'text-slate-400 dark:text-slate-500'
                          : 'text-slate-500 dark:text-slate-400 font-normal'
                      }`}
                    >
                      {formatOvers(m.innings1.legalBalls)} overs
                    </span>
                  </div>
                </div>

                {/* Team 2 */}
                <div
                  className={`flex items-baseline justify-between gap-4 sm:gap-6 ${
                    !m.innings2
                      ? 'text-slate-400 dark:text-slate-500 font-medium'
                      : inn2Faded
                        ? 'text-slate-400 dark:text-slate-500 font-medium'
                        : 'text-[#0A1D3D] dark:text-white font-bold'
                  }`}
                >
                  <span
                    className="font-display text-xs sm:text-base tracking-tight truncate"
                    title={inn2TeamName}
                  >
                    {inn2Short}
                  </span>
                  {m.innings2 ? (
                    <div className="flex items-baseline gap-2 sm:gap-2.5 font-mono tabular-nums shrink-0">
                      <span className="text-xs sm:text-base">
                        {m.innings2.runs}/{m.innings2.wickets}
                      </span>
                      <span
                        className={`text-[10px] sm:text-sm ${
                          inn2Faded
                            ? 'text-slate-400 dark:text-slate-500'
                            : 'text-slate-500 dark:text-slate-400 font-normal'
                        }`}
                      >
                        {formatOvers(m.innings2.legalBalls)} overs
                      </span>
                    </div>
                  ) : (
                    <span className="text-[10px] sm:text-sm font-normal text-slate-400 dark:text-slate-500">
                      {m.status === 'completed' ? 'Did not bat' : 'Yet to bat'}
                    </span>
                  )}
                </div>
              </div>

              {/* Result / Live Status */}
              {m.resultText && (
                <p
                  className={`text-[11px] sm:text-sm leading-snug ${
                    m.status === 'completed'
                      ? 'font-medium text-slate-700 dark:text-slate-200'
                      : 'font-medium text-blue-800 dark:text-blue-300'
                  }`}
                >
                  {m.resultText}
                </p>
              )}
            </div>

            {/* Actions — Single-line row on mobile and desktop */}
            <div
              className="flex flex-nowrap items-center gap-1.5 sm:gap-2.5 w-full lg:w-auto shrink-0"
              onClick={clickableCards ? (e) => e.stopPropagation() : undefined}
            >
              {m.status === 'in_progress' && (
                <button
                  type="button"
                  onClick={() => onOpenMatch(m, 'live')}
                  className={`${
                    confirmDeleteId === m.id ? 'hidden sm:inline-flex' : 'inline-flex'
                  } items-center justify-center flex-1 lg:flex-initial min-w-0 min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-4 py-1.5 sm:py-2 bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-[11px] sm:text-sm font-medium rounded-xl transition-colors whitespace-nowrap truncate`}
                >
                  <span className="truncate">
                    {isCurrentActive ? 'Return to Live Score' : resumeLabel}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenMatch(m, 'scorecard')}
                className={`${
                  confirmDeleteId === m.id ? 'hidden sm:inline-flex' : 'inline-flex'
                } items-center justify-center flex-1 lg:flex-initial min-w-0 min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-4 py-1.5 sm:py-2 bg-slate-100 dark:bg-slate-800 hover:bg-blue-200 hover:text-[#0A1D3D] dark:hover:bg-blue-900/50 dark:hover:text-white text-slate-800 dark:text-slate-100 text-[11px] sm:text-sm font-medium rounded-xl transition-colors whitespace-nowrap truncate`}
              >
                <span className="truncate">View Scorecard</span>
              </button>

              {onDeleteMatch &&
                (confirmDeleteId === m.id ? (
                  <div className="flex items-center flex-nowrap gap-1.5 ml-auto sm:ml-0 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteMatch(m.id);
                        setConfirmDeleteId(null);
                      }}
                      className="min-h-[36px] sm:min-h-[40px] px-3 py-1.5 sm:py-2 bg-red-700 hover:bg-red-600 text-white text-[11px] sm:text-xs font-medium rounded-xl transition-colors whitespace-nowrap"
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="min-h-[36px] sm:min-h-[40px] px-3 py-1.5 sm:py-2 bg-white dark:bg-[#070E20] border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] sm:text-xs font-medium rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    aria-label={`Delete ${m.title}`}
                    onClick={() => setConfirmDeleteId(m.id)}
                    className="min-h-[36px] sm:min-h-[40px] min-w-[36px] sm:min-w-[40px] shrink-0 flex items-center justify-center text-slate-400 dark:text-slate-500 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/60 rounded-xl transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </button>
                ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
