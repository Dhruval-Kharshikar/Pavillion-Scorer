import { User } from 'firebase/auth';
import {
  ArrowLeft,
  History,
  LogIn,
  LogOut,
  Moon,
  PlusCircle,
  Radio,
  Share2,
  Sun,
} from 'lucide-react';
import { motion } from 'motion/react';

export type AppSection = 'scorer' | 'history' | 'new_match';

interface TopNavProps {
  activeSection: AppSection;
  hasActiveMatch: boolean;
  user: User | null;
  authLoading: boolean;
  theme: 'light' | 'dark';
  isShareActive?: boolean;
  isSpectatorMode?: boolean;
  onToggleTheme: () => void;
  onOpenShare: () => void;
  onExitSpectator?: () => void;
  onNavigate: (section: AppSection) => void;
  onOpenAuth: () => void;
  onSignOut: () => void;
}

const NAV_ITEMS: { id: AppSection; label: string; icon: typeof PlusCircle }[] = [
  { id: 'new_match', label: 'New Match', icon: PlusCircle },
  { id: 'scorer', label: 'Live Match', icon: Radio },
  { id: 'history', label: 'Match History', icon: History },
];

export function TopNav({
  activeSection,
  hasActiveMatch,
  user,
  authLoading,
  theme,
  isShareActive = false,
  isSpectatorMode = false,
  onToggleTheme,
  onOpenShare,
  onExitSpectator,
  onNavigate,
  onOpenAuth,
  onSignOut,
}: TopNavProps) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#070E20]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 transition-colors duration-150">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-12 md:h-16 flex items-center justify-between gap-3 md:gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => {
            if (isSpectatorMode && onExitSpectator) {
              onExitSpectator();
            } else {
              onNavigate(hasActiveMatch ? 'scorer' : 'new_match');
            }
          }}
          className="font-display text-base sm:text-xl font-bold tracking-tight text-[#0A1D3D] dark:text-white hover:text-[#1A3F7A] dark:hover:text-blue-300 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-800 rounded"
        >
          Pavilion Scorer
        </button>

        {/* Zone 2: Clean single-line text nav links with sliding active indicator (Desktop) */}
        {!isSpectatorMode && (
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-2 text-sm font-medium"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`relative px-3.5 py-2 rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'text-[#0A1D3D] dark:text-white font-semibold'
                      : 'text-slate-600 dark:text-slate-300 hover:text-[#0A1D3D] dark:hover:text-blue-200 hover:bg-blue-50/70 dark:hover:bg-blue-950/60'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="desktop-nav-pill"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      className="absolute inset-0 bg-blue-50 dark:bg-blue-950/80 border-b-2 border-[#0A1D3D] dark:border-blue-400 rounded-lg"
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                </button>
              );
            })}
          </nav>
        )}

        {/* Zone 3: Live Share + Theme Icon Toggle + Primary Account / Exit Spectator Action */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenShare}
            aria-label="Live Share"
            title={isShareActive ? 'Live Sharing On — View Share Link' : 'Share Live Match'}
            className={`inline-flex items-center justify-center gap-1.5 h-9 px-2.5 sm:h-10 sm:px-3.5 rounded-xl text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isShareActive
                ? 'bg-lime-50 text-lime-800 border border-lime-300 hover:bg-lime-100 dark:bg-lime-950/60 dark:text-lime-300 dark:border-lime-700/70 dark:hover:bg-lime-900/60'
                : 'bg-slate-100 dark:bg-slate-800 text-[#0A1D3D] dark:text-slate-100 hover:bg-blue-100 hover:text-[#0A1D3D] dark:hover:bg-blue-900/70 dark:hover:text-blue-100'
            }`}
          >
            <Share2 className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Live Share</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={
              theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
            }
            title={
              theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
            }
            className="inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#0A1D3D] dark:text-slate-100 hover:bg-blue-100 hover:text-[#0A1D3D] dark:hover:bg-blue-900/70 dark:hover:text-blue-100 transition-colors shrink-0 cursor-pointer"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 shrink-0" />
            ) : (
              <Moon className="w-4 h-4 shrink-0" />
            )}
          </button>

          {isSpectatorMode ? (
            <button
              type="button"
              onClick={onExitSpectator}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-4 sm:py-2 text-xs sm:text-sm font-medium text-white bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[36px] sm:min-h-[40px]"
            >
              <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>Open Scorer</span>
            </button>
          ) : authLoading ? (
            <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
              Loading...
            </span>
          ) : user ? (
            <button
              type="button"
              onClick={onSignOut}
              title={`Signed in as ${user.email || user.displayName}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs sm:text-sm font-medium text-[#0A1D3D] dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-blue-100 hover:text-[#0A1D3D] dark:hover:bg-blue-900/70 dark:hover:text-blue-100 rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[36px] sm:min-h-[40px]"
            >
              <span className="max-w-[92px] sm:max-w-[160px] truncate">
                {user.displayName || user.email?.split('@')[0] || 'Account'}
              </span>
              <LogOut className="w-3.5 h-3.5 sm:w-4 sm:h-4 opacity-70 shrink-0" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 sm:px-4 sm:py-2 text-xs sm:text-sm font-medium text-white bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[36px] sm:min-h-[40px]"
            >
              <LogIn className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>Sign in</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Navigation Tab Strip with sliding active indicator */}
      {!isSpectatorMode && (
        <nav
          aria-label="Mobile Navigation"
          className="md:hidden border-t border-slate-200 dark:border-slate-800 grid grid-cols-3 h-10 bg-slate-50/90 dark:bg-[#0B152C]"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative flex items-center justify-center gap-1.5 h-full text-xs font-semibold transition-colors whitespace-nowrap ${
                  isActive
                    ? 'text-[#0A1D3D] dark:text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#0A1D3D] dark:hover:text-blue-200 hover:bg-blue-50/60 dark:hover:bg-slate-800/70'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="mobile-nav-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-0 bg-white dark:bg-[#070E20] border-b-2 border-[#0A1D3D] dark:border-blue-400"
                  />
                )}
                <Icon className="relative z-10 w-3.5 h-3.5 shrink-0" />
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}
