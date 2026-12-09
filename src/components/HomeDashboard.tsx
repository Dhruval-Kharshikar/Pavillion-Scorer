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
import { CricketMatch } from '../types/cricket';
import { MatchCardList } from './MatchCardList';

interface HomeDashboardProps {
  user: User | null;
  liveMatches: CricketMatch[];
  completedMatches: CricketMatch[];
  loading: boolean;
  error?: string | null;
  onStartMatch: () => void;
  onContinueMatch: (match: CricketMatch, initialTab: 'live' | 'scorecard') => void;
  onViewScorecard: (match: CricketMatch, initialTab: 'live' | 'scorecard') => void;
  onDeleteMatch?: (matchId: string) => void;
  onViewAllHistory: () => void;
  onViewRivalries: () => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
}

export function HomeDashboard({
  user,
  liveMatches,
  completedMatches,
  loading,
  error = null,
  onStartMatch,
  onContinueMatch,
  onViewScorecard,
  onDeleteMatch,
  onViewAllHistory,
  onOpenAuth,
}: HomeDashboardProps) {
  const firstName = user?.displayName ? user.displayName.split(' ')[0] : null;
  const recentCompleted = completedMatches.slice(0, 4);

  const allMatches = [...liveMatches, ...completedMatches];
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
    <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-4 sm:py-10 pb-24 md:pb-12 space-y-5 sm:space-y-8">
      {/* 1. Header & Personalized Welcome */}
      <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6 shadow-sm">
        <div className="space-y-1 max-w-xl">
          <p className="text-[10px] sm:text-xs font-semibold text-blue-700 dark:text-blue-400 uppercase tracking-wider">
            Your cricket dashboard
          </p>
          <h1 className="font-display text-xl sm:text-3xl font-bold tracking-tight text-[#0A1D3D] dark:text-white">
            {firstName ? `Welcome back, ${firstName}` : 'Welcome to Pavilion Scorer'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Resume live scoring, launch a new fixture, or inspect recent completed scorecards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={onStartMatch}
            className="min-h-[38px] sm:min-h-[44px] px-4 sm:px-5 py-2 sm:py-2.5 bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5 sm:gap-2 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            <PlusCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span>Start Match</span>
          </button>
          {!user && (
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="min-h-[38px] sm:min-h-[44px] px-3.5 sm:px-4 py-2 sm:py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-blue-100 hover:text-[#0A1D3D] dark:hover:bg-blue-900/60 dark:hover:text-blue-100 text-slate-800 dark:text-slate-200 text-xs sm:text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              <LogIn className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>Sign in</span>
            </button>
          )}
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

      {/* 2. Compact Analytics Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-xl p-3 sm:p-5">
          <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">Ongoing</p>
          <p className="mt-0.5 sm:mt-1 font-mono text-xl sm:text-3xl font-bold text-[#0A1D3D] dark:text-white tabular-nums">
            {loading && liveMatches.length === 0 ? '—' : liveMatches.length}
          </p>
          <p className="mt-0.5 sm:mt-1 text-[10px] sm:text-[11px] text-slate-400 dark:text-slate-500">Active matches</p>
        </div>

        <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-xl p-3 sm:p-5">
          <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">Completed</p>
          <p className="mt-0.5 sm:mt-1 font-mono text-xl sm:text-3xl font-bold text-[#0A1D3D] dark:text-white tabular-nums">
            {loading && completedMatches.length === 0 ? '—' : completedMatches.length}
          </p>
          <p className="mt-0.5 sm:mt-1 text-[10px] sm:text-[11px] text-slate-400 dark:text-slate-500">Saved scorecards</p>
        </div>

        <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-xl p-3 sm:p-5">
          <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">Total Runs</p>
          <p className="mt-0.5 sm:mt-1 font-mono text-xl sm:text-3xl font-bold text-[#0A1D3D] dark:text-white tabular-nums">
            {loading && allMatches.length === 0 ? '—' : totalRuns}
          </p>
          <p className="mt-0.5 sm:mt-1 text-[10px] sm:text-[11px] text-slate-400 dark:text-slate-500">Across recorded innings</p>
        </div>

        <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-xl p-3 sm:p-5">
          <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">Total Wickets</p>
          <p className="mt-0.5 sm:mt-1 font-mono text-xl sm:text-3xl font-bold text-[#0A1D3D] dark:text-white tabular-nums">
            {loading && allMatches.length === 0 ? '—' : totalWickets}
          </p>
          <p className="mt-0.5 sm:mt-1 text-[10px] sm:text-[11px] text-slate-400 dark:text-slate-500">Recorded dismissals</p>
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
          />
        ) : (
          <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-[#0A1D3D] dark:text-white">
              No ongoing matches right now
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              Start a new match to begin ball-by-ball scoring, bowler rotation, and live spectator sharing.
            </p>
            <button
              type="button"
              onClick={onStartMatch}
              className="mt-2 min-h-[40px] px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-blue-100 hover:text-[#0A1D3D] dark:hover:bg-blue-900/60 dark:hover:text-blue-100 text-[#0A1D3D] dark:text-slate-200 text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5"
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
            <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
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
              className="text-[11px] sm:text-sm font-semibold text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>
                View All{completedMatches.length > 0 ? ` (${completedMatches.length})` : ''}
              </span>
              <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
            </button>
          )}
        </div>

        {loading && completedMatches.length === 0 ? (
          <div className="space-y-2">
            {[1, 2].map((n) => (
              <div
                key={n}
                className="h-32 bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl animate-pulse p-5"
              />
            ))}
          </div>
        ) : !user ? (
          <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-3">
            <History className="w-7 h-7 text-slate-400 dark:text-slate-500 mx-auto" />
            <p className="text-sm font-semibold text-[#0A1D3D] dark:text-white">
              Sign in to sync completed matches
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              Your finished matches, full innings scorecards, and team records are stored privately in your account.
            </p>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="mt-1 min-h-[40px] px-4 py-2 bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5"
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
          />
        ) : (
          <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-2">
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
