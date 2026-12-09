import { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeft,
  History,
  Home,
  LogIn,
  LogOut,
  Menu,
  Moon,
  PlusCircle,
  Radio,
  Share2,
  Sun,
  Swords,
  User as UserIcon,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export type AppSection = 'home' | 'start_match' | 'history' | 'rivalries' | 'scorer';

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

const NAV_ITEMS: { id: Exclude<AppSection, 'scorer'>; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'start_match', label: 'Start Match', icon: PlusCircle },
  { id: 'history', label: 'Match History', icon: History },
  { id: 'rivalries', label: 'Rivalries', icon: Swords },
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const hamburgerButtonRef = useRef<HTMLButtonElement | null>(null);
  const mobileDrawerRef = useRef<HTMLDivElement | null>(null);

  // Close mobile drawer automatically when crossing above 768px
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 769px)');
    const handleMediaChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setMobileMenuOpen(false);
      }
    };
    if (mq.matches) {
      setMobileMenuOpen(false);
    }
    mq.addEventListener('change', handleMediaChange);
    return () => mq.removeEventListener('change', handleMediaChange);
  }, []);

  // Lock background scrolling when mobile drawer is open
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileMenuOpen]);

  // Close on Escape key, close on outside click, and manage focus
  useEffect(() => {
    if (!mobileMenuOpen) return;

    const firstFocusable = mobileDrawerRef.current?.querySelector<HTMLElement>(
      'button:not(:disabled), [href], [tabindex]:not([tabindex="-1"])'
    );
    firstFocusable?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMobileMenuOpen(false);
        hamburgerButtonRef.current?.focus();
      }
    };

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (
        mobileDrawerRef.current?.contains(target) ||
        hamburgerButtonRef.current?.contains(target)
      ) {
        return;
      }
      setMobileMenuOpen(false);
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [mobileMenuOpen]);

  const handleMobileNavigate = (section: AppSection) => {
    setMobileMenuOpen(false);
    onNavigate(section);
  };

  const handleBrandClick = () => {
    setMobileMenuOpen(false);
    if (isSpectatorMode && onExitSpectator) {
      onExitSpectator();
    } else {
      onNavigate('home');
    }
  };

  return (
    <>
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#070E20]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 transition-colors duration-150">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 min-[769px]:h-16 flex items-center justify-between gap-3 min-[769px]:gap-6">
          {/* Left: Brand Logo / Wordmark */}
          <button
            type="button"
            onClick={handleBrandClick}
            className="font-display text-base sm:text-xl font-bold tracking-tight text-[#0A1D3D] dark:text-white hover:text-[#1A3F7A] dark:hover:text-blue-300 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 rounded"
          >
            Pavilion Scorer
          </button>

          {/* Center (Desktop > 768px): Horizontal 4-link Navigation */}
          {!isSpectatorMode && (
            <nav
              aria-label="Primary Navigation"
              className="hidden min-[769px]:flex items-center gap-1.5 lg:gap-2 text-sm font-medium"
            >
              {NAV_ITEMS.map((item) => {
                const isActive = activeSection === item.id;
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => onNavigate(item.id)}
                    className={`relative inline-flex items-center gap-1.5 px-3 lg:px-3.5 py-2 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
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
                    <Icon className="relative z-10 w-4 h-4 shrink-0" />
                    <span className="relative z-10">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          )}

          {/* Right (Desktop > 768px): Share, Theme Toggle, and Account Controls */}
          <div className="hidden min-[769px]:flex items-center gap-2.5 shrink-0">
            {hasActiveMatch && activeSection !== 'scorer' && (
              <button
                type="button"
                onClick={() => onNavigate('scorer')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-blue-50 text-[#0A1D3D] dark:bg-blue-950/70 dark:text-blue-200 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900 transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
              >
                <Radio className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>Resume Scoring</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenShare}
              aria-label="Live Share"
              title={isShareActive ? 'Live Sharing On — View Share Link' : 'Share Live Match'}
              className={`inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                isShareActive
                  ? 'bg-lime-50 text-lime-800 border border-lime-300 hover:bg-lime-100 dark:bg-lime-950/60 dark:text-lime-300 dark:border-lime-700/70 dark:hover:bg-lime-900/60'
                  : 'bg-slate-100 dark:bg-slate-800 text-[#0A1D3D] dark:text-slate-100 hover:bg-blue-100 hover:text-[#0A1D3D] dark:hover:bg-blue-900/70 dark:hover:text-blue-100'
              }`}
            >
              <Share2 className="w-4 h-4 shrink-0" />
              <span>Live Share</span>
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
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#0A1D3D] dark:text-slate-100 hover:bg-blue-100 hover:text-[#0A1D3D] dark:hover:bg-blue-900/70 dark:hover:text-blue-100 transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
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
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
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
                title={`Signed in as ${user.email || user.displayName} — Click to sign out`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#0A1D3D] dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-blue-100 hover:text-[#0A1D3D] dark:hover:bg-blue-900/70 dark:hover:text-blue-100 rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                <span className="max-w-[140px] truncate">
                  {user.displayName || user.email?.split('@')[0] || 'Account'}
                </span>
                <LogOut className="w-4 h-4 opacity-70 shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span>Sign in</span>
              </button>
            )}
          </div>

          {/* Right (Mobile <= 768px): Theme Toggle + Hamburger Toggle */}
          <div className="flex min-[769px]:hidden items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={
                theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
              }
              title={
                theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
              }
              className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#0A1D3D] dark:text-slate-100 hover:bg-blue-100 hover:text-[#0A1D3D] dark:hover:bg-blue-900/70 dark:hover:text-blue-100 transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
              >
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                <span>Open Scorer</span>
              </button>
            ) : (
              <button
                ref={hamburgerButtonRef}
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                aria-expanded={mobileMenuOpen}
                aria-controls="mobile-navigation-drawer"
                aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#0A1D3D] dark:text-slate-100 hover:bg-blue-100 hover:text-[#0A1D3D] dark:hover:bg-blue-900/70 dark:hover:text-blue-100 transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                {mobileMenuOpen ? (
                  <X className="w-5 h-5 shrink-0" />
                ) : (
                  <Menu className="w-5 h-5 shrink-0" />
                )}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer (<= 768px) */}
      <AnimatePresence>
        {!isSpectatorMode && mobileMenuOpen && (
          <>
            {/* Backdrop Overlay */}
            <motion.div
              key="mobile-nav-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              aria-hidden="true"
              className="fixed inset-x-0 top-14 bottom-0 z-30 bg-slate-950/50 backdrop-blur-[2px] min-[769px]:hidden"
            />

            {/* Slide-Over Navigation Drawer */}
            <motion.div
              key="mobile-nav-drawer"
              ref={mobileDrawerRef}
              id="mobile-navigation-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="Mobile Navigation"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 420, damping: 38 }}
              className="fixed top-14 bottom-0 right-0 z-40 w-72 max-w-[85vw] bg-white dark:bg-[#070E20] border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col justify-between overflow-y-auto min-[769px]:hidden"
            >
              <nav aria-label="Mobile Navigation Links" className="p-3 space-y-1">
                {hasActiveMatch && activeSection !== 'scorer' && (
                  <button
                    type="button"
                    onClick={() => handleMobileNavigate('scorer')}
                    className="w-full flex items-center gap-3 px-3.5 py-3 mb-2 rounded-xl text-sm font-semibold text-blue-900 dark:text-blue-200 bg-blue-50 dark:bg-blue-950/70 border border-blue-200 dark:border-blue-800 transition-colors text-left"
                  >
                    <Radio className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>Resume Live Match</span>
                  </button>
                )}
                {NAV_ITEMS.map((item) => {
                  const isActive = activeSection === item.id;
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => handleMobileNavigate(item.id)}
                      className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-semibold transition-colors text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                        isActive
                          ? 'bg-blue-50 dark:bg-blue-950/80 text-[#0A1D3D] dark:text-white border-l-4 border-[#0A1D3D] dark:border-blue-400'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-[#0A1D3D] dark:hover:text-white'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive
                            ? 'text-[#0A1D3D] dark:text-blue-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>

              <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0B152C]/70 space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenShare();
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                    isShareActive
                      ? 'bg-lime-50 text-lime-800 border border-lime-300 dark:bg-lime-950/60 dark:text-lime-300 dark:border-lime-700/70'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Share2 className="w-4 h-4 shrink-0" />
                  <span>{isShareActive ? 'Live Share (On)' : 'Live Share'}</span>
                </button>

                {authLoading ? (
                  <div className="px-3.5 py-2.5 text-xs text-slate-500 dark:text-slate-400">
                    Checking account...
                  </div>
                ) : user ? (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <UserIcon className="w-4 h-4 text-[#0A1D3D] dark:text-blue-400 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0A1D3D] dark:text-white truncate">
                          {user.displayName || user.email?.split('@')[0] || 'Account'}
                        </p>
                        {user.email && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {user.email}
                          </p>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onSignOut();
                      }}
                      className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-red-700 dark:text-red-300 bg-red-50/80 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-900/50 transition-colors text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                    >
                      <LogOut className="w-4 h-4 shrink-0" />
                      <span>Logout</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenAuth();
                    }}
                    className="w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-semibold text-white bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 transition-colors text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                  >
                    <LogIn className="w-4 h-4 shrink-0" />
                    <span>Account / Sign in</span>
                  </button>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
