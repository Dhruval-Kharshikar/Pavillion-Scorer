import { useState } from 'react';
import { Globe, Lock, Share2, Trash2 } from 'lucide-react';
import { CricketMatch, MatchVisibility } from '../types/cricket';
import {
  deriveShortCode,
  formatInningsScore,
  formatOvers,
  getFormatDisplayLabel,
  getTeamInningsList,
  getTeamTotalRuns,
  isTestMatch,
} from '../utils/scoringEngine';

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
  const team1Name = match.innings1.battingTeam;
  const team2Name = match.innings1.bowlingTeam;
  const team2Innings = getTeamInningsList(match, team2Name);

  if (match.status !== 'completed') {
    const team1Latest = getTeamInningsList(match, team1Name).at(-1);
    const team2Latest = team2Innings.at(-1);
    const team1Batting = match.innings1 && !team1Latest?.isCompleted && (
      match.currentInnings === 1 ||
      (match.innings3?.battingTeam === team1Name && match.currentInnings === 3) ||
      (match.innings4?.battingTeam === team1Name && match.currentInnings === 4)
    );
    const team2Batting = Boolean(
      team2Latest && !team2Latest.isCompleted && (
        (match.innings2?.battingTeam === team2Name && match.currentInnings === 2) ||
        (match.innings3?.battingTeam === team2Name && match.currentInnings === 3) ||
        (match.innings4?.battingTeam === team2Name && match.currentInnings === 4)
      )
    );
    return {
      inn1Faded: !team1Batting && Boolean(team1Latest?.isCompleted || match.innings2),
      inn2Faded: !team2Batting,
    };
  }

  if (
    match.matchOutcome === 'draw' ||
    match.matchOutcome === 'tie' ||
    match.matchOutcome === 'no_result' ||
    match.matchOutcome === 'abandoned'
  ) {
    return { inn1Faded: false, inn2Faded: false };
  }

  if (team2Innings.length === 0) {
    return { inn1Faded: false, inn2Faded: true };
  }

  const total1 = getTeamTotalRuns(match, team1Name);
  const total2 = getTeamTotalRuns(match, team2Name);
  if (total1 > total2) {
    return { inn1Faded: false, inn2Faded: true };
  }
  if (total2 > total1) {
    return { inn1Faded: true, inn2Faded: false };
  }
  return { inn1Faded: false, inn2Faded: false };
}

interface MatchCardListProps {
  matches: CricketMatch[];
  activeMatchId?: string | null;
  resumeLabel?: string;
  clickableCards?: boolean;
  showVisibilityBadge?: boolean;
  onOpenMatch: (match: CricketMatch, initialTab: 'live' | 'scorecard') => void;
  onDeleteMatch?: (matchId: string) => void;
  onShareMatch?: (match: CricketMatch) => void;
  onToggleVisibility?: (match: CricketMatch, nextVisibility: MatchVisibility) => void;
}

export function MatchCardList({
  matches,
  activeMatchId,
  resumeLabel = 'Resume Scoring',
  clickableCards = false,
  showVisibilityBadge = true,
  onOpenMatch,
  onDeleteMatch,
  onShareMatch,
  onToggleVisibility,
}: MatchCardListProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  return (
    <div className="bg-white dark:bg-[#0A1735] border border-blue-200/80 dark:border-blue-900/50 rounded-2xl divide-y divide-blue-50 dark:divide-blue-950/70 overflow-hidden shadow-xs">
      {matches.map((m) => {
        const isTest = isTestMatch(m);
        const dateStr = new Date(m.createdAtMs || m.updatedAtMs).toLocaleDateString(
          undefined,
          { month: 'short', day: 'numeric', year: 'numeric' }
        );
        const team1Name = m.innings1.battingTeam;
        const team2Name = m.innings1.bowlingTeam;
        const inn1Short = getMatchTeamShortCode(m, team1Name);
        const inn2Short = getMatchTeamShortCode(m, team2Name);
        const team1Innings = getTeamInningsList(m, team1Name);
        const team2Innings = getTeamInningsList(m, team2Name);
        const team1ScoreText = team1Innings.map((i) => formatInningsScore(m, i)).join(' & ');
        const team2ScoreText = team2Innings.map((i) => formatInningsScore(m, i)).join(' & ');
        const team1Last = team1Innings.at(-1);
        const team2Last = team2Innings.at(-1);
        const { inn1Faded, inn2Faded } = getTeamOutcome(m);
        const isCurrentActive = Boolean(activeMatchId && activeMatchId === m.id);
        const defaultTab = m.status === 'in_progress' ? 'live' : 'scorecard';
        const formatLabel = getFormatDisplayLabel(isTest ? 'TEST' : m.format);

        return (
          <div
            key={m.id}
            onClick={clickableCards ? () => onOpenMatch(m, defaultTab) : undefined}
            className={`p-3.5 sm:p-6 flex flex-col gap-2.5 sm:gap-3 transition-colors ${
              isCurrentActive
                ? 'bg-blue-50/70 dark:bg-blue-950/50 ring-1 ring-inset ring-blue-300 dark:ring-blue-700/60'
                : ''
            } ${
              clickableCards
                ? 'cursor-pointer hover:bg-blue-50/40 dark:hover:bg-[#0E2048]'
                : ''
            }`}
          >
            {/* Top Row: Eyebrow + Top-Right Share Button */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center flex-nowrap gap-1.5 sm:gap-2 text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap overflow-hidden min-w-0">
                <span className="shrink-0">{dateStr}</span>
                <span aria-hidden="true" className="shrink-0 text-slate-400 dark:text-slate-500">|</span>
                <span className="font-medium text-slate-700 dark:text-slate-300 min-w-0 truncate">
                  {m.venue?.trim() ? m.venue.trim() : formatLabel}
                </span>
                <span aria-hidden="true" className="shrink-0 text-slate-400 dark:text-slate-500">|</span>
                <span className="shrink-0">
                  {isTest
                    ? m.status === 'completed'
                      ? `${m.testConfig?.totalDays ?? 5}D Test · ${m.testConfig?.oversPerDay ?? m.oversLimit} Ov/d`
                      : `Day ${m.currentDay ?? 1}${m.isDayCompleted ? ' · Stumps' : ''}`
                    : `${m.oversLimit} Ov`}
                </span>
                {m.status === 'in_progress' && (
                  <>
                    <span aria-hidden="true" className="shrink-0 text-slate-400 dark:text-slate-500">|</span>
                    <span className="inline-flex items-center px-2 py-0.5 text-[10px] sm:text-[11px] font-bold rounded-md shrink-0 whitespace-nowrap bg-emerald-500 text-white shadow-[0_0_10px_rgba(16,185,129,0.5)] border border-emerald-300">
                      {isTest && m.isDayCompleted ? 'Stumps' : 'Live'}
                    </span>
                  </>
                )}
                {isCurrentActive && (
                  <>
                    <span aria-hidden="true" className="shrink-0 text-slate-400 dark:text-slate-500">|</span>
                    <span className="inline-flex items-center px-1.5 sm:px-2 py-0.5 text-[10px] sm:text-[11px] font-semibold rounded-md border shrink-0 whitespace-nowrap bg-blue-600 text-white border-blue-500">
                      Active
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {showVisibilityBadge &&
                  (() => {
                    const isPrivate = m.visibility === 'private';
                    const nextVis: MatchVisibility = isPrivate ? 'public' : 'private';
                    if (onToggleVisibility) {
                      return (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleVisibility(m, nextVis);
                          }}
                          title={
                            isPrivate
                              ? 'Private match (hidden from partners) — Click to make Public'
                              : 'Public match (visible to partners) — Click to make Private'
                          }
                          aria-label={`Set ${m.title} to ${nextVis}`}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] sm:text-[11px] font-semibold transition-colors whitespace-nowrap ${
                            isPrivate
                              ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 dark:border-slate-700'
                              : 'bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 dark:text-blue-300 dark:border-blue-800/80'
                          }`}
                        >
                          {isPrivate ? (
                            <Lock className="w-3 h-3 shrink-0" />
                          ) : (
                            <Globe className="w-3 h-3 shrink-0" />
                          )}
                          <span>{isPrivate ? 'Private' : 'Public'}</span>
                        </button>
                      );
                    }
                    return (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] sm:text-[11px] font-semibold whitespace-nowrap ${
                          isPrivate
                            ? 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                            : 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/80'
                        }`}
                      >
                        {isPrivate ? (
                          <Lock className="w-3 h-3 shrink-0" />
                        ) : (
                          <Globe className="w-3 h-3 shrink-0" />
                        )}
                        <span>{isPrivate ? 'Private' : 'Public'}</span>
                      </span>
                    );
                  })()}

                {onShareMatch && (
                  <button
                    type="button"
                    aria-label={`Share ${m.title}`}
                    title={m.isShared ? 'Public link active — Share match' : 'Share match'}
                    onClick={(e) => {
                      e.stopPropagation();
                      onShareMatch(m);
                    }}
                    className="p-1.5 bg-transparent border-0 inline-flex items-center justify-center text-slate-700 hover:text-blue-600 dark:text-slate-300 dark:hover:text-blue-400 transition-colors shrink-0 focus:outline-none"
                  >
                    <Share2 className="w-4 h-4 sm:w-[18px] sm:h-[18px] shrink-0" />
                  </button>
                )}
              </div>
            </div>

            {/* Bottom Content + Action Buttons */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-4">
              <div className="space-y-1.5 sm:space-y-2 min-w-0 flex-1">
                {/* Lines 2 & 3: Cricbuzz-style Stacked Team Scores */}
                <div className="space-y-1 sm:space-y-1.5 w-full lg:max-w-lg">
                  {/* Team 1 */}
                  <div
                    className={`flex items-baseline justify-between gap-3 sm:gap-5 ${
                      inn1Faded
                        ? 'text-slate-400 dark:text-slate-500 font-medium'
                        : 'text-[#0A1D3D] dark:text-white font-bold'
                    }`}
                  >
                    <span
                      className="font-display text-[15px] sm:text-lg tracking-tight truncate"
                      title={team1Name}
                    >
                      {inn1Short}
                    </span>
                    <div className="flex items-baseline gap-1.5 sm:gap-2 font-mono tabular-nums shrink-0">
                      <span className="text-[15px] sm:text-lg">
                        {team1ScoreText}
                      </span>
                      {team1Last && team1Innings.length === 1 && (
                        <span
                          className={`text-[11px] sm:text-xs ${
                            inn1Faded
                              ? 'text-slate-400 dark:text-slate-500'
                              : 'text-slate-500 dark:text-slate-400 font-normal'
                          }`}
                        >
                          {formatOvers(team1Last.legalBalls)} overs
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Team 2 */}
                  <div
                    className={`flex items-baseline justify-between gap-3 sm:gap-5 ${
                      team2Innings.length === 0
                        ? 'text-slate-400 dark:text-slate-500 font-medium'
                        : inn2Faded
                          ? 'text-slate-400 dark:text-slate-500 font-medium'
                          : 'text-[#0A1D3D] dark:text-white font-bold'
                    }`}
                  >
                    <span
                      className="font-display text-[15px] sm:text-lg tracking-tight truncate"
                      title={team2Name}
                    >
                      {inn2Short}
                    </span>
                    {team2Innings.length > 0 ? (
                      <div className="flex items-baseline gap-1.5 sm:gap-2 font-mono tabular-nums shrink-0">
                        <span className="text-[15px] sm:text-lg">
                          {team2ScoreText}
                        </span>
                        {team2Last && team2Innings.length === 1 && (
                          <span
                            className={`text-[11px] sm:text-xs ${
                              inn2Faded
                                ? 'text-slate-400 dark:text-slate-500'
                                : 'text-slate-500 dark:text-slate-400 font-normal'
                            }`}
                          >
                            {formatOvers(team2Last.legalBalls)} overs
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-[11px] sm:text-xs font-normal text-slate-400 dark:text-slate-500">
                        {m.status === 'completed' ? 'Did not bat' : 'Yet to bat'}
                      </span>
                    )}
                  </div>
                </div>

                {/* Result / Live Status */}
                {m.resultText && (
                  <p
                    className={`text-[11px] sm:text-xs leading-snug ${
                      m.status === 'completed'
                        ? 'font-medium text-slate-600 dark:text-slate-300'
                        : 'font-medium text-blue-800 dark:text-blue-300'
                    }`}
                  >
                    {m.resultText}
                  </p>
                )}
              </div>

              {/* Actions — Compact single-line row */}
              <div
                className="flex flex-nowrap items-center justify-end lg:justify-start gap-1.5 w-full lg:w-auto shrink-0"
                onClick={clickableCards ? (e) => e.stopPropagation() : undefined}
              >
                {m.status === 'in_progress' && (
                  <button
                    type="button"
                    onClick={() => onOpenMatch(m, 'live')}
                    className={`${
                      confirmDeleteId === m.id ? 'hidden sm:inline-flex' : 'inline-flex'
                    } items-center justify-center min-w-0 min-h-[28px] sm:min-h-[30px] px-2.5 py-1 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-[11px] font-medium rounded-lg transition-colors whitespace-nowrap truncate`}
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
                  } items-center justify-center min-w-0 min-h-[28px] sm:min-h-[30px] px-2.5 py-1 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 hover:text-blue-950 dark:hover:bg-blue-900/60 dark:hover:text-white text-blue-800 dark:text-blue-200 border border-blue-200/80 dark:border-blue-800/80 text-[11px] font-semibold rounded-lg transition-colors whitespace-nowrap truncate`}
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
                        className="min-h-[28px] sm:min-h-[30px] px-2.5 py-1 bg-red-700 hover:bg-red-600 text-white text-[11px] font-medium rounded-lg transition-colors whitespace-nowrap"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[28px] sm:min-h-[30px] px-2.5 py-1 bg-white dark:bg-[#070E20] border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      aria-label={`Delete ${m.title}`}
                      onClick={() => setConfirmDeleteId(m.id)}
                      className="min-h-[28px] sm:min-h-[30px] min-w-[28px] sm:min-w-[30px] shrink-0 flex items-center justify-center text-slate-400 dark:text-slate-500 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/60 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  ))}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
