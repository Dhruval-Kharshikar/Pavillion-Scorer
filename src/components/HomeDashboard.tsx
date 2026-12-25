import { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowRight,
  History,
  LogIn,
  PlusCircle,
  Radio,
  Trophy,
} from 'lucide-react';
import { CricketMatch, MatchVisibility } from '../types/cricket';
import { resolveUserDisplayName, UserProfileData } from '../utils/profilePresets';
import { getAllInningsList } from '../utils/scoringEngine';
import { MatchCardList } from './MatchCardList';

interface HomeDashboardProps {
  user: User | null;
  userProfile?: UserProfileData | null;
  liveMatches: CricketMatch[];
  completedMatches: CricketMatch[];
  loading: boolean;
  error?: string | null;
  onStartMatch: () => void;
  onContinueMatch: (match: CricketMatch, initialTab: 'live' | 'scorecard') => void;
  onViewScorecard: (match: CricketMatch, initialTab: 'live' | 'scorecard') => void;
  onDeleteMatch?: (matchId: string) => void;
  onShareMatch?: (match: CricketMatch) => void;
  onToggleVisibility?: (match: CricketMatch, nextVisibility: MatchVisibility) => void;
  onViewAllHistory: () => void;
  onViewRivalries: () => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
}

export function HomeDashboard({
  user,
  userProfile = null,
  liveMatches,
  completedMatches,
  loading,
  error = null,
  onStartMatch,
  onContinueMatch,
  onViewScorecard,
  onDeleteMatch,
  onShareMatch,
  onToggleVisibility,
  onViewAllHistory,
  onOpenAuth,
}: HomeDashboardProps) {
  const firstName = user ? resolveUserDisplayName(userProfile, user).split(' ')[0] : null;
  const recentCompleted = completedMatches.slice(0, 4);

  const allMatches = [...liveMatches, ...completedMatches];
  const totalRuns = allMatches.reduce(
    (acc, m) => acc + getAllInningsList(m).reduce((sum, e) => sum + e.innings.runs, 0),
    0
  );
  const totalWickets = allMatches.reduce(
    (acc, m) => acc + getAllInningsList(m).reduce((sum, e) => sum + e.innings.wickets, 0),
    0
  );

  return (
    <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-4 sm:py-8 pb-24 md:pb-12 space-y-6 sm:space-y-8">
      {/* 1. Header Hero Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-5 sm:gap-6">
        <div className="space-y-1.5 max-w-xl">
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-[#0A1D3D] dark:text-white leading-tight">
            {firstName ? `Welcome back, ${firstName}` : 'Welcome to Pavilion Scorer'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Resume live ball-by-ball scoring, launch a new fixture, or inspect recent completed scorecards and rivalries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={onStartMatch}
            className="min-h-[40px] sm:min-h-[44px] px-5 sm:px-6 py-2.5 bg-amber-400 hover:bg-amber-300 dark:bg-amber-400 dark:hover:bg-amber-300 text-slate-950 font-bold text-xs sm:text-sm rounded-xl transition-colors inline-flex items-center gap-2 shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <PlusCircle className="w-4 h-4 shrink-0 text-slate-950" />
            <span>Start Match</span>
          </button>
        </div>
      </div>

      {/* Error State Banner */}
      {error && (
        <div
          role="alert"
          className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-2xl p-3.5 sm:p-4 flex items-center gap-3 text-xs sm:text-sm text-red-800 dark:text-red-200"
        >
          <AlertCircle className="w-4 h-4 sm:w-5 sm:h-5 shrink-0 text-red-600 dark:text-red-400" />
          <p>{error}</p>
        </div>
      )}

      {/* 2. Compact Analytics Summary Strip in Blue-and-White Theme */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="bg-white dark:bg-[#0B1838] border border-blue-200/90 dark:border-blue-900/60 rounded-2xl p-3.5 sm:p-5 shadow-xs hover:border-blue-400 dark:hover:border-blue-700 transition-colors">
          <p className="text-[11px] sm:text-xs font-semibold text-blue-700 dark:text-blue-300">Ongoing</p>
          <p className="mt-1 font-mono text-2xl sm:text-3xl font-extrabold text-[#0A1D3D] dark:text-white tabular-nums">
            {loading && liveMatches.length === 0 ? '—' : liveMatches.length}
          </p>
          <p className="mt-0.5 text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400">Active matches</p>
        </div>

        <div className="bg-white dark:bg-[#0B1838] border border-blue-200/90 dark:border-blue-900/60 rounded-2xl p-3.5 sm:p-5 shadow-xs hover:border-blue-400 dark:hover:border-blue-700 transition-colors">
          <p className="text-[11px] sm:text-xs font-semibold text-blue-700 dark:text-blue-300">Completed</p>
          <p className="mt-1 font-mono text-2xl sm:text-3xl font-extrabold text-[#0A1D3D] dark:text-white tabular-nums">
            {loading && completedMatches.length === 0 ? '—' : completedMatches.length}
          </p>
          <p className="mt-0.5 text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400">Saved scorecards</p>
        </div>

        <div className="bg-white dark:bg-[#0B1838] border border-blue-200/90 dark:border-blue-900/60 rounded-2xl p-3.5 sm:p-5 shadow-xs hover:border-blue-400 dark:hover:border-blue-700 transition-colors">
          <p className="text-[11px] sm:text-xs font-semibold text-blue-700 dark:text-blue-300">Total Runs</p>
          <p className="mt-1 font-mono text-2xl sm:text-3xl font-extrabold text-blue-800 dark:text-blue-200 tabular-nums">
            {loading && allMatches.length === 0 ? '—' : totalRuns}
          </p>
          <p className="mt-0.5 text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400">Across recorded innings</p>
        </div>

        <div className="bg-white dark:bg-[#0B1838] border border-blue-200/90 dark:border-blue-900/60 rounded-2xl p-3.5 sm:p-5 shadow-xs hover:border-blue-400 dark:hover:border-blue-700 transition-colors">
          <p className="text-[11px] sm:text-xs font-semibold text-blue-700 dark:text-blue-300">Total Wickets</p>
          <p className="mt-1 font-mono text-2xl sm:text-3xl font-extrabold text-blue-800 dark:text-blue-200 tabular-nums">
            {loading && allMatches.length === 0 ? '—' : totalWickets}
          </p>
          <p className="mt-0.5 text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400">Recorded dismissals</p>
        </div>
      </div>

      {/* 3. Ongoing Matches Section (Cricbuzz Card Blueprint) */}
      <section aria-labelledby="ongoing-matches-heading" className="space-y-3 sm:space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <Radio className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <h2
              id="ongoing-matches-heading"
              className="font-display text-base sm:text-xl font-bold text-[#0A1D3D] dark:text-white truncate"
            >
              Ongoing Matches
            </h2>
            {liveMatches.length > 0 && (
              <span className="text-[11px] sm:text-xs font-mono font-bold text-slate-500 dark:text-slate-400 shrink-0">
                ({liveMatches.length})
              </span>
            )}
          </div>
        </div>

        {loading && liveMatches.length === 0 ? (
          <div className="space-y-3">
            {[1, 2].map((n) => (
              <div
                key={n}
                className="h-32 bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl animate-pulse p-6"
              />
            ))}
          </div>
        ) : liveMatches.length > 0 ? (
          <MatchCardList
            matches={liveMatches}
            resumeLabel="Continue Scoring"
            clickableCards
            onOpenMatch={onContinueMatch}
            onDeleteMatch={onDeleteMatch}
            onShareMatch={onShareMatch}
            onToggleVisibility={onToggleVisibility}
          />
        ) : (
          <div className="bg-white/90 dark:bg-[#0A1735] border border-blue-100 dark:border-blue-900/50 rounded-2xl p-8 text-center space-y-3 shadow-xs">
            <p className="text-sm font-semibold text-[#0A1D3D] dark:text-white">
              No ongoing matches right now
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              Start a new match to begin ball-by-ball scoring, bowler rotation, and live spectator sharing.
            </p>
            <button
              type="button"
              onClick={onStartMatch}
              className="mt-2 min-h-[40px] px-4 py-2 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 hover:text-blue-900 dark:hover:bg-blue-900/80 text-blue-700 dark:text-blue-200 border border-blue-200 dark:border-blue-800 text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Start a Match</span>
            </button>
          </div>
        )}
      </section>

      {/* 4. Recently Completed Matches Section (Cricbuzz Card Blueprint) */}
      <section aria-labelledby="recent-matches-heading" className="space-y-3 sm:space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <Trophy className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <h2
              id="recent-matches-heading"
              className="font-display text-base sm:text-xl font-bold text-[#0A1D3D] dark:text-white truncate"
            >
              Recently Completed Matches
            </h2>
          </div>
          {user && (
            <button
              type="button"
              onClick={onViewAllHistory}
              className="text-[11px] sm:text-sm font-semibold text-blue-700 dark:text-blue-300 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>View All</span>
              <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
            </button>
          )}
        </div>

        {loading && completedMatches.length === 0 ? (
          <div className="space-y-2">
            {[1, 2].map((n) => (
              <div
                key={n}
                className="h-32 bg-white dark:bg-[#0B1838] border border-blue-100 dark:border-blue-900/50 rounded-2xl animate-pulse p-5"
              />
            ))}
          </div>
        ) : !user ? (
          <div className="bg-white/90 dark:bg-[#0A1735] border border-blue-100 dark:border-blue-900/50 rounded-2xl p-8 text-center space-y-3 shadow-xs">
            <History className="w-7 h-7 text-blue-500 dark:text-blue-400 mx-auto" />
            <p className="text-sm font-semibold text-[#0A1D3D] dark:text-white">
              Sign in to sync completed matches
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              Your finished matches, full innings scorecards, and team records are stored privately in your account.
            </p>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="mt-1 min-h-[40px] px-4 py-2 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5 shadow-xs"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign in with Google</span>
            </button>
          </div>
        ) : recentCompleted.length > 0 ? (
          <MatchCardList
            matches={recentCompleted}
            clickableCards
            onOpenMatch={onViewScorecard}
            onShareMatch={onShareMatch}
            onToggleVisibility={onToggleVisibility}
          />
        ) : (
          <div className="bg-white/90 dark:bg-[#0A1735] border border-blue-100 dark:border-blue-900/50 rounded-2xl p-8 text-center space-y-2 shadow-xs">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              No completed matches recorded yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              Once a match reaches its result, full scorecards and summaries will appear here.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
