import { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Filter,
  LogIn,
  PlusCircle,
  Search,
} from 'lucide-react';
import { CricketMatch, MatchFormat, MatchVisibility } from '../types/cricket';
import { MatchCardList } from './MatchCardList';

interface MatchHistoryViewProps {
  user: User | null;
  matches: CricketMatch[];
  loading: boolean;
  error?: string | null;
  onOpenMatch: (match: CricketMatch, initialTab: 'live' | 'scorecard') => void;
  onDeleteMatch: (matchId: string) => void;
  onShareMatch?: (match: CricketMatch) => void;
  onToggleVisibility?: (match: CricketMatch, nextVisibility: MatchVisibility) => void;
  onNewMatch: () => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onBack: () => void;
}

type DateRangeFilter = 'all' | '7days' | '30days' | 'this_year';
type SortOrder = 'newest' | 'oldest';

const PAGE_SIZE = 8;

export function MatchHistoryView({
  user,
  matches,
  loading,
  error = null,
  onOpenMatch,
  onDeleteMatch,
  onShareMatch,
  onToggleVisibility,
  onNewMatch,
  onOpenAuth,
  onBack,
}: MatchHistoryViewProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [formatFilter, setFormatFilter] = useState<'all' | MatchFormat>('all');
  const [dateFilter, setDateFilter] = useState<DateRangeFilter>('all');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const [currentPage, setCurrentPage] = useState(1);

  const completedMatches = useMemo(
    () => matches.filter((m) => m.status === 'completed'),
    [matches]
  );

  const filteredMatches = useMemo(() => {
    const now = Date.now();
    const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;
    const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;
    const startOfYear = new Date(new Date().getFullYear(), 0, 1).getTime();

    return completedMatches
      .filter((m) => {
        if (formatFilter !== 'all' && m.format !== formatFilter) return false;

        const matchTime = m.createdAtMs || m.updatedAtMs;
        if (dateFilter === '7days' && matchTime < sevenDaysAgo) return false;
        if (dateFilter === '30days' && matchTime < thirtyDaysAgo) return false;
        if (dateFilter === 'this_year' && matchTime < startOfYear) return false;

        const q = searchTerm.trim().toLowerCase();
        if (!q) return true;
        return (
          m.title.toLowerCase().includes(q) ||
          m.teamAName.toLowerCase().includes(q) ||
          m.teamBName.toLowerCase().includes(q) ||
          m.teamAShort.toLowerCase().includes(q) ||
          m.teamBShort.toLowerCase().includes(q) ||
          (m.venue && m.venue.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        const timeA = a.createdAtMs || a.updatedAtMs;
        const timeB = b.createdAtMs || b.updatedAtMs;
        return sortOrder === 'newest' ? timeB - timeA : timeA - timeB;
      });
  }, [completedMatches, formatFilter, dateFilter, searchTerm, sortOrder]);

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-12 pb-24 space-y-4">
        <button
          type="button"
          onClick={onBack}
          aria-label="Go back"
          title="Go back"
          className="p-1.5 -ml-1.5 bg-transparent border-0 inline-flex items-center justify-center text-black hover:text-slate-600 dark:text-white dark:hover:text-slate-300 transition-colors focus:outline-none"
        >
          <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>
        <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 sm:p-10 text-center shadow-sm">
          <h1 className="font-display text-2xl font-bold text-[#0A1D3D] dark:text-white">
            Sign in to view your Match History
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
            Your completed matches, full innings scorecards, and archived summaries are saved
            privately to your account.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="min-h-[44px] px-5 py-2.5 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-2"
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

  const totalPages = Math.max(1, Math.ceil(filteredMatches.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedMatches = filteredMatches.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-4 sm:py-10 pb-24 md:pb-12 space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div>
          <button
            type="button"
            onClick={onBack}
            aria-label="Go back"
            title="Go back"
            className="mb-1.5 p-1.5 -ml-1.5 bg-transparent border-0 inline-flex items-center justify-center text-black hover:text-slate-600 dark:text-white dark:hover:text-slate-300 transition-colors focus:outline-none"
          >
            <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
          <h1 className="font-display text-xl sm:text-3xl font-bold tracking-tight text-[#0A1D3D] dark:text-white">
            Match History
          </h1>
          <p className="mt-0.5 sm:mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            Completed matches, full innings scorecards, and historical results.
          </p>
        </div>

        <button
          type="button"
          onClick={onNewMatch}
          className="min-h-[38px] sm:min-h-[40px] px-3.5 sm:px-4 py-1.5 sm:py-2 bg-amber-400 hover:bg-amber-300 dark:bg-amber-400 dark:hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-bold rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto shadow-md"
        >
          <PlusCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          <span>Start Match</span>
        </button>
      </div>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-2xl p-3.5 sm:p-4 flex items-center gap-3 text-xs sm:text-sm text-red-800 dark:text-red-200"
        >
          <AlertCircle className="w-4 h-4 sm:w-5 sm:h-5 shrink-0 text-red-600 dark:text-red-400" />
          <p>{error}</p>
        </div>
      )}

      {/* Search and Filter Controls — Stacked on mobile, single-line row on tablet/desktop */}
      <div className="bg-white dark:bg-[#0A1735] border border-blue-200/80 dark:border-blue-900/50 rounded-2xl p-2.5 sm:p-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-2.5 w-full">
          <div className="relative w-full sm:flex-1 min-w-0">
            <Search className="w-4 h-4 text-blue-500 dark:text-blue-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search teams, venue, or match..."
              aria-label="Search matches by team or venue"
              className="w-full pl-9 pr-3.5 py-2 text-xs sm:text-sm bg-blue-50/40 dark:bg-[#07132B] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-blue-200/80 dark:border-blue-900/60 rounded-xl focus:outline-none focus:border-blue-600 dark:focus:border-blue-400 focus:bg-white"
            />
          </div>

          <div className="grid grid-cols-3 sm:flex items-center gap-1.5 sm:gap-2.5 w-full sm:w-auto shrink-0">
            <span className="hidden md:inline-flex font-semibold text-xs text-blue-700 dark:text-blue-300 items-center gap-1 shrink-0">
              <Filter className="w-3.5 h-3.5" />
              <span>Filter:</span>
            </span>

            <select
              aria-label="Filter by match format"
              value={formatFilter}
              onChange={(e) => {
                setFormatFilter(e.target.value as 'all' | MatchFormat);
                setCurrentPage(1);
              }}
              className="w-full sm:w-auto shrink-0 px-2 sm:px-2.5 py-2 text-xs bg-blue-50/70 dark:bg-blue-950/60 text-blue-900 dark:text-blue-100 border border-blue-200/80 dark:border-blue-900/60 rounded-lg focus:outline-none font-medium"
            >
              <option value="all">Format</option>
              <option value="T10">T10</option>
              <option value="T20">T20</option>
              <option value="ODI">ODI</option>
              <option value="TEST">Test Match</option>
              <option value="CUSTOM">Custom</option>
            </select>

            <select
              aria-label="Filter by date range"
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value as DateRangeFilter);
                setCurrentPage(1);
              }}
              className="w-full sm:w-auto shrink-0 px-2 sm:px-2.5 py-2 text-xs bg-blue-50/70 dark:bg-blue-950/60 text-blue-900 dark:text-blue-100 border border-blue-200/80 dark:border-blue-900/60 rounded-lg focus:outline-none font-medium"
            >
              <option value="all">All Time</option>
              <option value="7days">7 Days</option>
              <option value="30days">30 Days</option>
              <option value="this_year">This Year</option>
            </select>

            <select
              aria-label="Sort matches"
              value={sortOrder}
              onChange={(e) => {
                setSortOrder(e.target.value as SortOrder);
                setCurrentPage(1);
              }}
              className="w-full sm:w-auto shrink-0 px-2 sm:px-2.5 py-2 text-xs bg-blue-50/70 dark:bg-blue-950/60 text-blue-900 dark:text-blue-100 border border-blue-200/80 dark:border-blue-900/60 rounded-lg focus:outline-none font-medium"
            >
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
            </select>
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
        <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl p-10 sm:p-12 text-center space-y-3 shadow-sm">
          <Calendar className="w-10 h-10 text-slate-400 dark:text-slate-500 mx-auto" />
          <h2 className="font-display text-lg font-bold text-[#0A1D3D] dark:text-white">
            {completedMatches.length === 0
              ? 'No completed matches saved yet'
              : 'No completed matches match your filters'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-sm mx-auto">
            {completedMatches.length === 0
              ? 'Once a scored match finishes, its complete scorecard and summary will appear here.'
              : 'Try clearing your search term or resetting the format and date filters.'}
          </p>
          {completedMatches.length === 0 && (
            <button
              type="button"
              onClick={onNewMatch}
              className="mt-3 min-h-[44px] px-5 py-2.5 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-2 shadow-sm"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Start First Match</span>
            </button>
          )}
        </div>
      )}

      {/* Match List */}
      {!loading && paginatedMatches.length > 0 && (
        <div className="space-y-4">
          <MatchCardList
            matches={paginatedMatches}
            onOpenMatch={onOpenMatch}
            onDeleteMatch={onDeleteMatch}
            onShareMatch={onShareMatch}
            onToggleVisibility={onToggleVisibility}
          />

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 px-1">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                Showing {(safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, filteredMatches.length)} of {filteredMatches.length}{' '}
                matches
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B152C] text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors inline-flex items-center gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>
                <span className="text-xs font-mono font-semibold text-slate-700 dark:text-slate-300 px-2">
                  Page {safePage} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B152C] text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors inline-flex items-center gap-1"
                >
                  <span>Next</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
