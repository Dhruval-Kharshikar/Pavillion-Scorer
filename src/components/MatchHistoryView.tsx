import { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { ArrowLeft, ArrowRight, Calendar, Filter, LogIn, PlusCircle, Search } from 'lucide-react';
import { motion } from 'motion/react';
import { CricketMatch, MatchFormat } from '../types/cricket';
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

type DateRangeFilter = 'all' | '7days' | '30days' | 'this_year';
type SortOrder = 'newest' | 'oldest';

const PAGE_SIZE = 8;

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
  const [statusFilter, setStatusFilter] = useState<'completed' | 'in_progress' | 'all'>('completed');
  const [formatFilter, setFormatFilter] = useState<'all' | MatchFormat>('all');
  const [dateFilter, setDateFilter] = useState<DateRangeFilter>('all');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const [currentPage, setCurrentPage] = useState(1);

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 pb-24">
        <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 sm:p-10 text-center shadow-sm">
          <h1 className="font-display text-2xl font-bold text-[#0A1D3D] dark:text-white">
            Sign in to view your Match History
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
            Your scored matches, ball-by-ball logs, and archived scorecards are
            saved securely to your cloud account.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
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

  const filteredMatches = useMemo(() => {
    const now = Date.now();
    const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;
    const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;
    const startOfYear = new Date(new Date().getFullYear(), 0, 1).getTime();

    return matches
      .filter((m) => {
        // Status filter
        if (statusFilter !== 'all' && m.status !== statusFilter) return false;

        // Format filter
        if (formatFilter !== 'all' && m.format !== formatFilter) return false;

        // Date range filter
        const matchTime = m.updatedAtMs || m.createdAtMs;
        if (dateFilter === '7days' && matchTime < sevenDaysAgo) return false;
        if (dateFilter === '30days' && matchTime < thirtyDaysAgo) return false;
        if (dateFilter === 'this_year' && matchTime < startOfYear) return false;

        // Search term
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
        const timeA = a.updatedAtMs || a.createdAtMs;
        const timeB = b.updatedAtMs || b.createdAtMs;
        return sortOrder === 'newest' ? timeB - timeA : timeA - timeB;
      });
  }, [matches, statusFilter, formatFilter, dateFilter, searchTerm, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filteredMatches.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedMatches = filteredMatches.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10 pb-24 md:pb-12 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0A1D3D] dark:text-white">
            Match History
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Archived match scorecards, television summaries, and past game records.
          </p>
        </div>

        <button
          type="button"
          onClick={onNewMatch}
          className="min-h-[40px] px-4 py-2 bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto shadow-sm"
        >
          <PlusCircle className="w-4 h-4 shrink-0" />
          <span>Start a Match</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Status Tabs */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/90 rounded-xl w-full sm:w-fit">
            {(
              [
                { id: 'completed', label: 'Completed Matches' },
                { id: 'in_progress', label: 'Ongoing' },
                { id: 'all', label: 'All Records' },
              ] as const
            ).map((tab) => {
              const isActive = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab.id);
                    setCurrentPage(1);
                  }}
                  className={`relative px-3 sm:px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    isActive
                      ? 'text-[#0A1D3D] dark:text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-[#0A1D3D] dark:hover:text-white'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="history-status-pill"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      className="absolute inset-0 bg-white dark:bg-[#070E20] rounded-lg shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Search Input */}
          <div className="relative w-full md:w-64">
            <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search teams or venue..."
              className="w-full pl-9 pr-3.5 py-2 text-xs sm:text-sm bg-white dark:bg-[#070E20] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-800 dark:focus:border-blue-500"
            />
          </div>
        </div>

        {/* Secondary Filters: Format, Date Range, Sort */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
              <Filter className="w-3.5 h-3.5" />
              <span>Filters:</span>
            </span>

            {/* Format Filter */}
            <select
              value={formatFilter}
              onChange={(e) => {
                setFormatFilter(e.target.value as 'all' | MatchFormat);
                setCurrentPage(1);
              }}
              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none"
            >
              <option value="all">All Formats</option>
              <option value="T10">T10 (10 Overs)</option>
              <option value="T20">T20 (20 Overs)</option>
              <option value="ODI">ODI (50 Overs)</option>
              <option value="CUSTOM">Custom Overs</option>
            </select>

            {/* Date Range Filter */}
            <select
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value as DateRangeFilter);
                setCurrentPage(1);
              }}
              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none"
            >
              <option value="all">All Time</option>
              <option value="7days">Last 7 Days</option>
              <option value="30days">Last 30 Days</option>
              <option value="this_year">This Year</option>
            </select>
          </div>

          {/* Sort Order */}
          <div className="flex items-center gap-1.5 ml-auto">
            <span className="text-slate-500 dark:text-slate-400">Sort:</span>
            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as SortOrder)}
              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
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
            {matches.length === 0
              ? 'No match records saved yet'
              : 'No matches found matching your filters'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-sm mx-auto">
            {matches.length === 0
              ? 'Start scoring cricket matches with live ball tracking; finished matches will be automatically archived here.'
              : 'Try clearing your search query or selecting "All Time" and "All Formats".'}
          </p>
          {matches.length === 0 && (
            <button
              type="button"
              onClick={onNewMatch}
              className="mt-3 min-h-[44px] px-5 py-2.5 bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-2 shadow-sm"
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
          />

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 px-1">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filteredMatches.length)} of {filteredMatches.length} matches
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
