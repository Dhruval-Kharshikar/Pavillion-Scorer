import { User } from 'firebase/auth';
import { ArrowRight, History, Play, PlusCircle, Radio, Swords, Trophy } from 'lucide-react';
import { CricketMatch } from '../types/cricket';
import { formatOvers } from '../utils/scoringEngine';
import { getMatchTeamShortCode, getTeamOutcome } from './MatchCardList';

interface HomeDashboardProps {
  user: User | null;
  ongoingMatches: CricketMatch[];
  completedMatches: CricketMatch[];
  loading: boolean;
  onStartMatch: () => void;
  onContinueScoring: (match: CricketMatch) => void;
  onViewScorecard: (match: CricketMatch) => void;
  onViewAllHistory: () => void;
  onViewRivalries: () => void;
}

export function HomeDashboard({
  user,
  ongoingMatches,
  completedMatches,
  loading,
  onStartMatch,
  onContinueScoring,
  onViewScorecard,
  onViewAllHistory,
  onViewRivalries,
}: HomeDashboardProps) {
  const firstName = user?.displayName ? user.displayName.split(' ')[0] : null;
  const recentCompleted = completedMatches.slice(0, 4);

  // Compute aggregate stats across user matches
  const allMatches = [...ongoingMatches, ...completedMatches];
  const totalRuns = allMatches.reduce((acc, m) => {
    const r1 = m.innings1?.runs || 0;
    const r2 = m.innings2?.runs || 0;
    return acc + r1 + r2;
  }, 0);
  const totalWickets = allMatches.reduce((acc, m) => {
    const w1 = m.innings1?.wickets || 0;
    const w2 = m.innings2?.wickets || 0;
    return acc + w1 + w2;
  }, 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10 pb-24 md:pb-12 space-y-8">
      {/* 1. Header & Personalized Welcome Banner */}
      <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-sm">
        <div className="space-y-1.5 max-w-xl">
          <div className="flex items-center gap-2 text-xs font-semibold text-blue-700 dark:text-blue-400 uppercase tracking-wider">
            <span>Cricket Match Dashboard</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#0A1D3D] dark:text-white">
            {firstName ? `Welcome back, ${firstName}` : 'Welcome to Pavilion Scorer'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Your centralized console for real-time ball scoring, live spectator sharing, and complete match histories.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onStartMatch}
            className="min-h-[44px] px-5 py-2.5 bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-2 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            <PlusCircle className="w-4 h-4 shrink-0" />
            <span>Start a Match</span>
          </button>
          <button
            type="button"
            onClick={onViewAllHistory}
            className="min-h-[44px] px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-sm font-medium rounded-xl transition-colors inline-flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            <History className="w-4 h-4 shrink-0" />
            <span>Match History</span>
          </button>
        </div>
      </div>

      {/* 2. Key Metrics Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Ongoing Matches</p>
          <p className="mt-1 font-mono text-2xl sm:text-3xl font-bold text-[#0A1D3D] dark:text-white tabular-nums">
            {ongoingMatches.length}
          </p>
          <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">Live ball-by-ball</p>
        </div>

        <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Completed Games</p>
          <p className="mt-1 font-mono text-2xl sm:text-3xl font-bold text-[#0A1D3D] dark:text-white tabular-nums">
            {completedMatches.length}
          </p>
          <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">Archived scorecards</p>
        </div>

        <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Runs Scored</p>
          <p className="mt-1 font-mono text-2xl sm:text-3xl font-bold text-[#0A1D3D] dark:text-white tabular-nums">
            {totalRuns}
          </p>
          <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">Across recorded innings</p>
        </div>

        <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Wickets</p>
          <p className="mt-1 font-mono text-2xl sm:text-3xl font-bold text-[#0A1D3D] dark:text-white tabular-nums">
            {totalWickets}
          </p>
          <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">Bowled, caught & run outs</p>
        </div>
      </div>

      {/* 3. Ongoing Matches Section */}
      <section aria-labelledby="ongoing-matches-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h2 id="ongoing-matches-heading" className="font-display text-lg sm:text-xl font-bold text-[#0A1D3D] dark:text-white">
              Ongoing Matches
            </h2>
            {ongoingMatches.length > 0 && (
              <span className="text-xs font-mono font-bold text-slate-500 dark:text-slate-400">
                ({ongoingMatches.length})
              </span>
            )}
          </div>
        </div>

        {loading && ongoingMatches.length === 0 ? (
          <div className="space-y-3">
            {[1, 2].map((n) => (
              <div
                key={n}
                className="h-28 bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl animate-pulse p-6"
              />
            ))}
          </div>
        ) : ongoingMatches.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {ongoingMatches.map((match) => {
              const currentInn = match.currentInnings === 1 ? match.innings1 : match.innings2;
              const currentBatTeam = currentInn ? currentInn.battingTeam : match.teamAName;
              const currentBowlTeam = currentInn ? currentInn.bowlingTeam : match.teamBName;
              const batShort = getMatchTeamShortCode(match, currentBatTeam);
              const bowlShort = getMatchTeamShortCode(match, currentBowlTeam);
              const runs = currentInn?.runs || 0;
              const wickets = currentInn?.wickets || 0;
              const overs = currentInn ? formatOvers(currentInn.legalBalls) : '0.0';

              return (
                <div
                  key={match.id}
                  className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-sm hover:border-blue-400 dark:hover:border-blue-600 transition-colors"
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-blue-700 dark:text-blue-400">
                          {match.format === 'CUSTOM' ? 'Custom' : match.format} · {match.oversLimit} Overs
                        </span>
                        {match.venue && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate max-w-[120px] sm:max-w-[160px]">{match.venue}</span>
                          </>
                        )}
                      </div>
                      <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800">
                        {match.currentInnings === 1 ? '1st Innings' : '2nd Innings'}
                      </span>
                    </div>

                    <div>
                      <h3 className="font-display text-base sm:text-lg font-bold text-[#0A1D3D] dark:text-white">
                        {match.title}
                      </h3>
                      <div className="mt-2 flex items-baseline justify-between font-mono tabular-nums">
                        <div className="text-slate-900 dark:text-white">
                          <span className="font-display font-bold text-base sm:text-lg mr-2">{batShort}</span>
                          <span className="text-xl sm:text-2xl font-black">{runs}/{wickets}</span>
                          <span className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-normal ml-2">
                            ({overs} ov)
                          </span>
                        </div>
                        <span className="text-xs text-slate-500 dark:text-slate-400 font-display">
                          vs {bowlShort}
                        </span>
                      </div>
                    </div>

                    {match.resultText && (
                      <p className="text-xs font-medium text-blue-700 dark:text-blue-300">
                        {match.resultText}
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Updated {new Date(match.updatedAtMs || match.createdAtMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <button
                      type="button"
                      onClick={() => onContinueScoring(match)}
                      className="min-h-[38px] px-4 py-1.5 bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Continue Scoring</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              No matches currently in progress
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              Start a new cricket match to begin live ball-by-ball recording, bowler rotation, and full scorecard tracking.
            </p>
            <button
              type="button"
              onClick={onStartMatch}
              className="mt-2 min-h-[40px] px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-blue-100 hover:text-[#0A1D3D] dark:hover:bg-blue-900/60 dark:hover:text-blue-100 text-[#0A1D3D] dark:text-slate-200 text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Configure New Match</span>
            </button>
          </div>
        )}
      </section>

      {/* 4. Recently Completed Matches Section */}
      <section aria-labelledby="recent-matches-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <h2 id="recent-matches-heading" className="font-display text-lg sm:text-xl font-bold text-[#0A1D3D] dark:text-white">
              Recently Completed Matches
            </h2>
          </div>
          {completedMatches.length > 0 && (
            <button
              type="button"
              onClick={onViewAllHistory}
              className="text-xs sm:text-sm font-semibold text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
            >
              <span>View All ({completedMatches.length})</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {recentCompleted.length > 0 ? (
          <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden shadow-sm">
            {recentCompleted.map((match) => {
              const inn1Short = getMatchTeamShortCode(match, match.innings1.battingTeam);
              const inn2TeamName = match.innings2 ? match.innings2.battingTeam : match.innings1.bowlingTeam;
              const inn2Short = getMatchTeamShortCode(match, inn2TeamName);
              const { inn1Faded, inn2Faded } = getTeamOutcome(match);
              const dateStr = new Date(match.updatedAtMs || match.createdAtMs).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              });

              return (
                <div
                  key={match.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-[#0E1B38] transition-colors"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>{dateStr}</span>
                      <span aria-hidden="true">·</span>
                      <span>{match.venue || (match.format === 'CUSTOM' ? 'Custom' : match.format)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-600 dark:text-slate-300 font-medium">Final</span>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6">
                      <div className="flex items-center gap-3 font-mono tabular-nums">
                        <span className={`font-display text-sm sm:text-base ${inn1Faded ? 'text-slate-400 dark:text-slate-500' : 'font-bold text-[#0A1D3D] dark:text-white'}`}>
                          {inn1Short} {match.innings1.runs}/{match.innings1.wickets}
                        </span>
                        <span className="text-slate-300 dark:text-slate-600">vs</span>
                        <span className={`font-display text-sm sm:text-base ${inn2Faded ? 'text-slate-400 dark:text-slate-500' : 'font-bold text-[#0A1D3D] dark:text-white'}`}>
                          {inn2Short} {match.innings2 ? `${match.innings2.runs}/${match.innings2.wickets}` : '—'}
                        </span>
                      </div>
                    </div>

                    {match.resultText && (
                      <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        {match.resultText}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onViewScorecard(match)}
                      className="min-h-[38px] px-4 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-blue-100 hover:text-[#0A1D3D] dark:hover:bg-blue-900/60 dark:hover:text-blue-100 text-slate-800 dark:text-slate-200 text-xs sm:text-sm font-semibold rounded-xl transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                    >
                      View Scorecard
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-2">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              No completed matches recorded yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              Once an innings concludes or a match reaches its result, archived scorecards and TV summaries will be available here.
            </p>
          </div>
        )}
      </section>

      {/* 5. Team Rivalries Spotlight Card */}
      <section className="bg-gradient-to-r from-blue-900/10 via-slate-100 to-blue-900/10 dark:from-[#0B1A3A] dark:via-[#0B152C] dark:to-[#0B1A3A] border border-blue-200 dark:border-blue-900/50 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Swords className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <h3 className="font-display text-base font-bold text-[#0A1D3D] dark:text-white">
              Team Rivalries &amp; Head-to-Head
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Compare win rates, historical encounters, and player head-to-head records across recurring club matchups.
          </p>
        </div>
        <button
          type="button"
          onClick={onViewRivalries}
          className="min-h-[40px] px-4 py-2 bg-white dark:bg-slate-900 hover:bg-blue-50 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[#0A1D3D] dark:text-white text-xs font-semibold rounded-xl transition-colors whitespace-nowrap inline-flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          <span>Open Rivalries</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </section>
    </div>
  );
}
