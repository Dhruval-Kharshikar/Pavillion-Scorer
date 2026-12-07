import { useState } from 'react';
import { User } from 'firebase/auth';
import { LogIn, PlusCircle, Search, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { CricketMatch } from '../types/cricket';
import { formatOvers } from '../utils/scoringEngine';

interface MatchHistoryViewProps {
  user: User | null;
  matches: CricketMatch[];
  loading: boolean;
  onOpenMatch: (match: CricketMatch, initialTab: 'live' | 'scorecard') => void;
  onDeleteMatch: (matchId: string) => void;
  onNewMatch: () => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
}

export function MatchHistoryView({
  user,
  matches,
  loading,
  onOpenMatch,
  onDeleteMatch,
  onNewMatch,
  onOpenAuth,
}: MatchHistoryViewProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'in_progress' | 'completed'>(
    'all'
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 pb-24">
        <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center">
          <h1 className="font-display text-2xl font-bold text-[#0A1D3D] dark:text-white">
            Sign in to view your Match History
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
            Your scored matches, live innings progress, and archived scorecards are
            saved securely to your account.
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="min-h-[44px] px-5 py-2.5 bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-2"
            >
              <LogIn className="w-4 h-4" />
              <span>Log in with Google</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="min-h-[44px] px-5 py-2.5 bg-white dark:bg-[#070E20] border border-slate-300 dark:border-slate-700 hover:bg-blue-50 hover:border-blue-800 dark:hover:bg-slate-800 text-[#0A1D3D] dark:text-slate-100 text-sm font-semibold rounded-xl transition-colors"
            >
              Sign up
            </button>
          </div>
        </div>
      </div>
    );
  }

  const filteredMatches = matches.filter((m) => {
    if (statusFilter !== 'all' && m.status !== statusFilter) return false;
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      m.title.toLowerCase().includes(q) ||
      m.teamAName.toLowerCase().includes(q) ||
      m.teamBName.toLowerCase().includes(q) ||
      m.venue.toLowerCase().includes(q)
    );
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10 pb-24 md:pb-12 space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0A1D3D] dark:text-white">
            Match History
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Resume in-progress matches or inspect completed innings scorecards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search teams or venue..."
              className="pl-9 pr-3.5 py-2 text-sm bg-white dark:bg-[#0B152C] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-800 dark:focus:border-blue-500 w-56"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-200/75 dark:bg-slate-800 rounded-xl">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'in_progress', label: 'In Progress' },
                { id: 'completed', label: 'Completed' },
              ] as const
            ).map((tab) => {
              const isActive = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`relative px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    isActive
                      ? 'text-[#0A1D3D] dark:text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-[#0A1D3D] dark:hover:text-white'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="history-filter-pill"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      className="absolute inset-0 bg-white dark:bg-[#070E20] rounded-lg shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Loading Skeletons */}
      {loading && (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-28 bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 animate-pulse"
            />
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && filteredMatches.length === 0 && (
        <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
          <h2 className="font-display text-lg font-bold text-[#0A1D3D] dark:text-white">
            {matches.length === 0
              ? 'No matches recorded yet'
              : 'No matches match your filter'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
            {matches.length === 0
              ? 'Start your first cricket match to see live scores and archived scorecards here.'
              : 'Try clearing your search or switching the status filter.'}
          </p>
          {matches.length === 0 && (
            <button
              type="button"
              onClick={onNewMatch}
              className="mt-5 min-h-[44px] px-5 py-2.5 bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-2"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Start First Match</span>
            </button>
          )}
        </div>
      )}

      {/* Match List */}
      {!loading && filteredMatches.length > 0 && (
        <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
          {filteredMatches.map((m) => {
            const dateStr = new Date(m.updatedAtMs || m.createdAtMs).toLocaleDateString(
              undefined,
              { month: 'short', day: 'numeric', year: 'numeric' }
            );
            return (
              <div
                key={m.id}
                className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5 hover:bg-blue-50/45 dark:hover:bg-slate-800/70 transition-colors"
              >
                <div className="space-y-2">
                  {/* Unboxed Metadata Line */}
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-[#0A1D3D] dark:text-blue-300">
                      {m.status === 'completed' ? 'Completed' : 'In Progress'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{m.format}</span>
                    <span aria-hidden="true">·</span>
                    <span>{m.oversLimit} Overs</span>
                    {m.venue && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{m.venue}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{dateStr}</span>
                  </div>

                  {/* Team Scores */}
                  <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
                    <div className="flex items-baseline gap-2.5">
                      <span className="font-display text-base font-bold text-[#0A1D3D] dark:text-white">
                        {m.innings1.battingTeam}
                      </span>
                      <span className="font-mono text-base font-bold text-[#0A1D3D] dark:text-white tabular-nums">
                        {m.innings1.runs}/{m.innings1.wickets}
                      </span>
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        ({formatOvers(m.innings1.legalBalls)} ov)
                      </span>
                    </div>

                    {m.innings2 && (
                      <div className="flex items-baseline gap-2.5">
                        <span className="text-slate-400 dark:text-slate-500 text-xs">vs</span>
                        <span className="font-display text-base font-bold text-[#0A1D3D] dark:text-white">
                          {m.innings2.battingTeam}
                        </span>
                        <span className="font-mono text-base font-bold text-[#0A1D3D] dark:text-white tabular-nums">
                          {m.innings2.runs}/{m.innings2.wickets}
                        </span>
                        <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          ({formatOvers(m.innings2.legalBalls)} ov)
                        </span>
                      </div>
                    )}
                  </div>

                  <p className="text-sm text-slate-600 dark:text-slate-300">{m.resultText}</p>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {m.status === 'in_progress' && (
                    <button
                      type="button"
                      onClick={() => onOpenMatch(m, 'live')}
                      className="min-h-[40px] px-4 py-2 bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-xs sm:text-sm font-medium rounded-xl transition-colors whitespace-nowrap"
                    >
                      Resume Scoring
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenMatch(m, 'scorecard')}
                    className="min-h-[40px] px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-blue-100 hover:text-[#0A1D3D] dark:hover:bg-blue-900/60 dark:hover:text-blue-100 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-medium rounded-xl transition-colors whitespace-nowrap"
                  >
                    View Scorecard
                  </button>

                  {confirmDeleteId === m.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteMatch(m.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[40px] px-3 py-2 bg-red-700 hover:bg-red-600 text-white text-xs font-medium rounded-xl transition-colors whitespace-nowrap"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[40px] px-3 py-2 bg-white dark:bg-[#070E20] border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      aria-label={`Delete ${m.title}`}
                      onClick={() => setConfirmDeleteId(m.id)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 dark:text-slate-500 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/60 rounded-xl transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
