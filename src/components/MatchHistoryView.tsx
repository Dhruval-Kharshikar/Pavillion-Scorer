import { useState } from 'react';
import { User } from 'firebase/auth';
import { LogIn, PlusCircle, Search } from 'lucide-react';
import { motion } from 'motion/react';
import { CricketMatch } from '../types/cricket';
import { MatchCardList } from './MatchCardList';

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
      m.teamAShort.toLowerCase().includes(q) ||
      m.teamBShort.toLowerCase().includes(q) ||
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
        <MatchCardList
          matches={filteredMatches}
          onOpenMatch={onOpenMatch}
          onDeleteMatch={onDeleteMatch}
        />
      )}
    </div>
  );
}
