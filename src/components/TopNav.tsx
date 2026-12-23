import { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeft,
  Crown,
  Handshake,
  History,
  Home,
  LogIn,
  LogOut,
  Moon,
  PlusCircle,
  Sparkles,
  Sun,
  Swords,
  User as UserIcon,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { isAdminUser, useSubscriptionAccess } from '../utils/admin';

export type AppSection =
  | 'home'
  | 'start_match'
  | 'history'
  | 'rivalries'
  | 'rivalry_comparison'
  | 'partnerships'
  | 'scorer';

interface TopNavProps {
  activeSection: AppSection;
  user: User | null;
  authLoading: boolean;
  theme: 'light' | 'dark';
  isSpectatorMode?: boolean;
  onToggleTheme: () => void;
  onExitSpectator?: () => void;
  onNavigate: (section: AppSection) => void;
  onOpenAuth: () => void;
  onSignOut: () => void;
  onOpenSubscription?: () => void;
}

const NAV_ITEMS: { id: Exclude<AppSection, 'scorer' | 'rivalry_comparison'>; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'start_match', label: 'Start Match', icon: PlusCircle },
  { id: 'history', label: 'Match History', icon: History },
  { id: 'rivalries', label: 'Rivalries', icon: Swords },
  { id: 'partnerships', label: 'Partnership', icon: Handshake },
];

export function TopNav({
  activeSection,
  user,
  authLoading,
  theme,
  isSpectatorMode = false,
  onToggleTheme,
  onExitSpectator,
  onNavigate,
  onOpenAuth,
  onSignOut,
  onOpenSubscription,
}: TopNavProps) {
  const { isPro, isAdmin } = useSubscriptionAccess();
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
      <header className="sticky top-0 z-45 bg-blue-600 dark:bg-blue-700 backdrop-blur-md border-b border-blue-500/50 dark:border-blue-600/60 shadow-md transition-colors duration-150">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 min-[769px]:h-16 flex items-center justify-between gap-3 min-[769px]:gap-6">
          {/* Left: Brand Logo / Wordmark */}
          <button
            type="button"
            onClick={handleBrandClick}
            className="inline-flex items-center gap-2.5 font-display text-base sm:text-xl font-bold tracking-tight text-white hover:text-blue-100 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white rounded"
          >
            <img
              src="/favicon.svg"
              alt="Pavilion Scorer Logo"
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl shadow-sm border border-white/30 shrink-0 object-contain"
            />
            <span>Pavilion Scorer</span>
          </button>

          {/* Center (Desktop > 768px): Horizontal 4-link Navigation */}
          {!isSpectatorMode && (
            <nav
              aria-label="Primary Navigation"
              className="hidden min-[769px]:flex items-center gap-1 lg:gap-2 text-sm font-medium relative h-full"
            >
              {NAV_ITEMS.map((item) => {
                const isActive =
                  activeSection === item.id ||
                  (item.id === 'rivalries' && activeSection === 'rivalry_comparison');
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => onNavigate(item.id)}
                    className={`relative inline-flex items-center gap-1.5 px-3.5 lg:px-4 py-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                      isActive
                        ? 'text-white font-bold'
                        : 'text-white/80 hover:text-white'
                    }`}
                  >
                    <Icon className="relative z-10 w-4 h-4 shrink-0 text-white" />
                    <span className="relative z-10 text-white">{item.label}</span>
                    {isActive && (
                      <motion.div
                        layoutId="desktop-nav-underline"
                        transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                        className="absolute bottom-0 left-2 right-2 h-1 bg-white rounded-full"
                      />
                    )}
                  </button>
                );
              })}
            </nav>
          )}

          {/* Right (Desktop > 768px): Theme Toggle and Account Controls */}
          <div className="hidden min-[769px]:flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={
                theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
              }
              title={
                theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
              }
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-transparent text-white hover:text-blue-100 hover:bg-white/10 transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 shrink-0" />
              ) : (
                <Moon className="w-4 h-4 shrink-0" />
              )}
            </button>

            {onOpenSubscription && !isSpectatorMode && (
              isAdmin ? (
                <button
                  type="button"
                  onClick={onOpenSubscription}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400/20 text-amber-300 border border-amber-400/40 hover:bg-amber-400/30 font-bold text-xs shadow-xs transition-colors whitespace-nowrap min-h-[40px]"
                  title="Admin Account — Unlimited AI Access"
                >
                  <Crown className="w-3.5 h-3.5 text-amber-300" />
                  <span>Admin</span>
                </button>
              ) : isPro ? (
                <button
                  type="button"
                  onClick={onOpenSubscription}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 hover:bg-emerald-500/30 font-bold text-xs shadow-xs transition-colors whitespace-nowrap min-h-[40px]"
                  title="Pavilion Pro Active"
                >
                  <Crown className="w-3.5 h-3.5 text-emerald-300" />
                  <span>Pro</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenSubscription}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-amber-200 text-slate-950 font-bold text-xs shadow-md transition-all active:scale-95 whitespace-nowrap min-h-[40px]"
                >
                  <Sparkles className="w-3.5 h-3.5 text-slate-950" />
                  <span>Pro Plan</span>
                </button>
              )
            )}

            {isSpectatorMode ? (
              <button
                type="button"
                onClick={onExitSpectator}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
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
                title={`Signed in as ${user.email || user.displayName}${isAdminUser(user) ? ' (Admin)' : ''} — Click to sign out`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 dark:bg-amber-400 dark:hover:bg-amber-300 rounded-xl shadow-md transition-colors whitespace-nowrap shrink-0 min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <span className="max-w-[140px] truncate">
                  {user.displayName || user.email?.split('@')[0] || 'Account'}
                </span>
                <LogOut className="w-4 h-4 text-slate-950/80 shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 dark:bg-amber-400 dark:hover:bg-amber-300 rounded-xl shadow-md transition-colors whitespace-nowrap shrink-0 min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <LogIn className="w-4 h-4 shrink-0 text-slate-950" />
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
              className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-transparent text-white hover:text-blue-100 hover:bg-white/10 transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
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
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-transparent text-white hover:text-blue-100 hover:bg-white/10 transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <svg
                  aria-hidden="true"
                  width="20"
                  height="16"
                  viewBox="0 0 20 16"
                  fill="none"
                  className="overflow-visible shrink-0"
                >
                  <motion.rect
                    x="0"
                    y="1"
                    width="20"
                    height="2"
                    rx="1"
                    fill="currentColor"
                    initial={false}
                    animate={{
                      y: mobileMenuOpen ? 6 : 0,
                      rotate: mobileMenuOpen ? 45 : 0,
                    }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
                  />
                  <motion.rect
                    x="0"
                    y="7"
                    width="20"
                    height="2"
                    rx="1"
                    fill="currentColor"
                    initial={false}
                    animate={{
                      opacity: mobileMenuOpen ? 0 : 1,
                    }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  />
                  <motion.rect
                    x="0"
                    y="13"
                    width="20"
                    height="2"
                    rx="1"
                    fill="currentColor"
                    initial={false}
                    animate={{
                      y: mobileMenuOpen ? -6 : 0,
                      rotate: mobileMenuOpen ? -45 : 0,
                    }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
                  />
                </svg>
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
                {NAV_ITEMS.map((item) => {
                  const isActive =
                    activeSection === item.id ||
                    (item.id === 'rivalries' && activeSection === 'rivalry_comparison');
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => handleMobileNavigate(item.id)}
                      className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-semibold transition-colors text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                        isActive
                          ? 'bg-blue-50 dark:bg-blue-950/80 text-blue-700 dark:text-white border-l-4 border-blue-600 dark:border-blue-400'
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
                          {isAdminUser(user) ? ' · Admin' : ''}
                        </p>
                        {user.email && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {user.email}
                          </p>
                        )}
                      </div>
                    </div>

                    {onOpenSubscription && (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          onOpenSubscription();
                        }}
                        className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-left"
                      >
                        <div className="flex items-center gap-2">
                          <Crown className="w-4 h-4 text-amber-500 shrink-0" />
                          <div>
                            <p className="text-xs font-bold text-[#0A1D3D] dark:text-white">
                              {isAdmin ? 'Admin Account' : isPro ? 'Pavilion Pro Active' : 'Clubhouse (Free)'}
                            </p>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400">
                              {isAdmin ? 'Unlimited AI commentary & MVP' : isPro ? 'AI Commentary & MVP Active' : 'Tap to unlock AI commentary & MVP'}
                            </p>
                          </div>
                        </div>
                        <span className="text-[11px] font-bold text-blue-600 dark:text-sky-400 shrink-0">
                          {isAdmin || isPro ? 'View' : 'Upgrade'}
                        </span>
                      </button>
                    )}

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
                    className="w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 transition-colors text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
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
