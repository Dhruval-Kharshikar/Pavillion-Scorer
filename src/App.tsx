import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  ArrowLeft,
  Flag,
  Globe,
  Handshake,
  Lock,
  LogIn,
  MoreVertical,
  Pencil,
  PlusCircle,
  Share2,
  Square,
  Trash2,
  Trophy,
} from 'lucide-react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { AuthGateModal } from './components/AuthGateModal';
import { DayCompletedModal } from './components/DayCompletedModal';
import { EditMatchModal } from './components/EditMatchModal';
import { HomeDashboard } from './components/HomeDashboard';
import { LandingPage } from './components/LandingPage';
import { LiveScoreTab } from './components/LiveScoreTab';
import { MatchCardList } from './components/MatchCardList';
import { MatchCompletedModal } from './components/MatchCompletedModal';
import { MatchHistoryView } from './components/MatchHistoryView';
import { MatchInsightsTab } from './components/MatchInsightsTab';
import { MatchSummaryTab } from './components/MatchSummaryTab';
import { MvpTab } from './components/MvpTab';
import { NewMatchSetup } from './components/NewMatchSetup';
import { PartnershipsView } from './components/PartnershipsView';
import { ProfileView } from './components/ProfileView';
import { RivalriesView } from './components/RivalriesView';
import { RivalryComparisonView } from './components/RivalryComparisonView';
import { ScorecardTab } from './components/ScorecardTab';
import { ShareMatchModal } from './components/ShareMatchModal';
import { SubscriptionModal } from './components/SubscriptionModal';
import { AppSection, TopNav } from './components/TopNav';
import { auth, googleProvider } from './services/firebase';
import { subscribeToUserProfile } from './services/profileService';
import { useSubscriptionAccess } from './utils/admin';
import { UserProfileData } from './utils/profilePresets';
import {
  backfillOwnerMatchesVisibility,
  createMatchInFirestore,
  createRivalryInFirestore,
  deleteMatchFromFirestore,
  deleteRivalryFromFirestore,
  getMatchCloudState,
  migrateMatchInFirestore,
  setMatchSharingInFirestore,
  setMatchVisibilityInFirestore,
  subscribeToLiveMatchById,
  subscribeToSharedMatch,
  subscribeToUserMatches,
  subscribeToUserRivalries,
  syncUserProfile,
  updateMatchInFirestore,
} from './services/matchService';
import {
  PartnerProfileSummary,
  subscribeToUserPartnerships,
} from './services/partnershipService';
import {
  CricketMatch,
  InningsData,
  InningsNumber,
  MatchOutcome,
  MatchVisibility,
  NewMatchConfig,
  Partnership,
  Rivalry,
} from './types/cricket';
import {
  advanceSession,
  applyBallToMatch,
  calcRunRate,
  completeMatchWithOutcome,
  computeLiveResultText,
  createBatter,
  createBowler,
  createNewMatch,
  declareCurrentInnings,
  EditMatchDetailsInput,
  endCurrentDay,
  endCurrentInnings,
  formatInningsScore,
  formatOvers,
  getActiveInnings,
  getFormatDisplayLabel,
  getLeadTrailText,
  getOversLimitForInnings,
  getShortTeamName,
  getTargetScoreForInnings,
  isTestMatch,
  makeId,
  RecordBallInput,
  renamePlayerInMatch,
  setInningsOnMatch,
  startNextDay,
  startNextInnings,
  undoLastBallInMatch,
  updateMatchDetails,
} from './utils/scoringEngine';

type ScoringTab = 'live' | 'scorecard' | 'insights' | 'mvp';
type SpectatorTab = 'live' | 'scorecard' | 'insights' | 'mvp';
type ArchivedTab = 'summary' | 'scorecard' | 'insights' | 'mvp';
type ThemeMode = 'light' | 'dark';

const LOCAL_MATCH_STORAGE_KEY = 'pavilion_scorer_guest_match_v1';
const LOCAL_RIVALRIES_STORAGE_KEY = 'pavilion_scorer_rivalries_guest_v1';
const THEME_STORAGE_KEY = 'pavilion_scorer_theme_v1';

function getSpectatorMatchIdFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('live') || params.get('share');
  return raw && raw.trim() ? raw.trim() : null;
}

function getComparisonRivalryIdFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('rivalry');
  return raw && raw.trim() ? raw.trim() : null;
}

function getPartnerInviteCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('partner');
  return raw && raw.trim() ? raw.trim().toUpperCase() : null;
}

const SECTION_ORDER: Record<AppSection, number> = {
  home: 0,
  start_match: 1,
  history: 2,
  rivalries: 3,
  rivalry_comparison: 4,
  partnerships: 5,
  profile: 6,
  scorer: 7,
};

const SCORING_TAB_ORDER: Record<ScoringTab, number> = {
  live: 0,
  scorecard: 1,
  insights: 2,
  mvp: 3,
};

const SPECTATOR_TAB_ORDER: Record<SpectatorTab, number> = {
  live: 0,
  scorecard: 1,
  insights: 2,
  mvp: 3,
};

const ARCHIVED_TAB_ORDER: Record<ArchivedTab, number> = {
  summary: 0,
  scorecard: 1,
  insights: 2,
  mvp: 3,
};

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
      if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
        return 'dark';
      }
    } catch {
      // Ignore storage access errors
    }
    return 'light';
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfileData | null>(null);
  const { isPro } = useSubscriptionAccess();
  const [authReady, setAuthReady] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup'>('login');
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [completionModalOpen, setCompletionModalOpen] = useState(false);
  const [dayCompletedModalOpen, setDayCompletedModalOpen] = useState(false);
  const [showTestFinishOptions, setShowTestFinishOptions] = useState(false);
  const [confirmDeleteActive, setConfirmDeleteActive] = useState(false);
  const [isDeletingActive, setIsDeletingActive] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [confirmDeclareInMenu, setConfirmDeclareInMenu] = useState(false);
  const headerMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!headerMenuOpen) {
      setShowTestFinishOptions(false);
      setConfirmDeleteActive(false);
      setConfirmDeclareInMenu(false);
      return;
    }
    const handlePointerDown = (event: MouseEvent) => {
      if (
        headerMenuRef.current &&
        !headerMenuRef.current.contains(event.target as Node)
      ) {
        setHeaderMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setHeaderMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [headerMenuOpen]);

  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareSelectedMatchId, setShareSelectedMatchId] = useState<string | null>(null);
  const [shareUpdating, setShareUpdating] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);

  const [spectatorMatchId, setSpectatorMatchId] = useState<string | null>(() =>
    getSpectatorMatchIdFromUrl()
  );
  const [spectatorMatch, setSpectatorMatch] = useState<CricketMatch | null>(null);
  const [spectatorLoading, setSpectatorLoading] = useState(false);
  const [spectatorError, setSpectatorError] = useState<string | null>(null);
  const [spectatorTab, setSpectatorTab] = useState<SpectatorTab>('live');
  const [spectatorTabDirection, setSpectatorTabDirection] = useState<1 | -1>(1);

  const [comparisonRivalryId, setComparisonRivalryId] = useState<string | null>(() =>
    getSpectatorMatchIdFromUrl() ? null : getComparisonRivalryIdFromUrl()
  );

  const [pendingPartnerCode, setPendingPartnerCode] = useState<string | null>(() =>
    getSpectatorMatchIdFromUrl() ? null : getPartnerInviteCodeFromUrl()
  );

  const [activeSection, setActiveSection] = useState<AppSection>(() => {
    if (!getSpectatorMatchIdFromUrl() && getComparisonRivalryIdFromUrl()) {
      return 'rivalry_comparison';
    }
    if (!getSpectatorMatchIdFromUrl() && getPartnerInviteCodeFromUrl()) {
      return 'partnerships';
    }
    return 'home';
  });
  const [sectionDirection, setSectionDirection] = useState<1 | -1>(1);
  const [scoringTab, setScoringTab] = useState<ScoringTab>('live');
  const [tabDirection, setTabDirection] = useState<1 | -1>(1);

  const [viewingArchivedMatch, setViewingArchivedMatch] =
    useState<CricketMatch | null>(null);
  const [archivedTab, setArchivedTab] = useState<ArchivedTab>('summary');
  const [archivedTabDirection, setArchivedTabDirection] = useState<1 | -1>(1);
  const [sectionHistory, setSectionHistory] = useState<AppSection[]>([]);

  const scrollPositionsRef = useRef<Partial<Record<AppSection, number>>>({});
  const archivedReturnRef = useRef<{ section: AppSection; scrollY: number } | null>(null);
  const pendingScrollTargetRef = useRef<number | null>(null);
  const prevSectionForScrollRef = useRef<AppSection>(activeSection);

  const applyScrollPosition = useCallback((targetY: number) => {
    if (typeof window === 'undefined') return;
    window.scrollTo({ top: targetY, left: 0, behavior: 'auto' });
    document.documentElement.scrollTop = targetY;
    document.body.scrollTop = targetY;
  }, []);

  const scrollToTop = useCallback(() => {
    applyScrollPosition(0);
  }, [applyScrollPosition]);

  const flushPendingScroll = useCallback(() => {
    if (typeof window === 'undefined') return;
    const target = pendingScrollTargetRef.current ?? 0;
    applyScrollPosition(target);
    window.requestAnimationFrame(() => {
      applyScrollPosition(target);
      window.requestAnimationFrame(() => {
        applyScrollPosition(target);
        pendingScrollTargetRef.current = null;
      });
    });
  }, [applyScrollPosition]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    scrollToTop();
  }, [scrollToTop]);

  useEffect(() => {
    const sectionChanged = prevSectionForScrollRef.current !== activeSection;
    prevSectionForScrollRef.current = activeSection;

    if (!sectionChanged) {
      flushPendingScroll();
      return;
    }

    const fallbackId = window.setTimeout(() => {
      if (pendingScrollTargetRef.current !== null) {
        flushPendingScroll();
      }
    }, 280);
    return () => window.clearTimeout(fallbackId);
  }, [activeSection, viewingArchivedMatch?.id, spectatorMatchId, comparisonRivalryId, flushPendingScroll]);

  const navigateSection = useCallback(
    (
      next: AppSection,
      options?: {
        preserveArchivedMatch?: boolean;
        isBack?: boolean;
        resetHistoryToHome?: boolean;
        restoreScrollY?: number;
      }
    ) => {
      if (typeof window !== 'undefined' && !options?.isBack && next !== activeSection) {
        scrollPositionsRef.current[activeSection] = window.scrollY;
      }
      if (options?.isBack) {
        pendingScrollTargetRef.current =
          options.restoreScrollY ?? scrollPositionsRef.current[next] ?? 0;
      } else if (next !== activeSection) {
        pendingScrollTargetRef.current = 0;
      }
      if (next === 'history' && !options?.preserveArchivedMatch) {
        setViewingArchivedMatch(null);
      }
      if (next !== 'rivalry_comparison') {
        setComparisonRivalryId(null);
        if (typeof window !== 'undefined' && getComparisonRivalryIdFromUrl()) {
          window.history.pushState({}, '', window.location.pathname);
        }
      }
      if (!options?.isBack && next === activeSection) {
        scrollToTop();
      }
      if (next === 'home') {
        setSectionHistory([]);
      } else if (options?.resetHistoryToHome) {
        setSectionHistory(['home']);
      } else if (!options?.isBack && next !== activeSection) {
        setSectionHistory((prev) =>
          prev[prev.length - 1] === activeSection ? prev : [...prev, activeSection]
        );
      }
      if (next === activeSection) return;
      setSectionDirection(SECTION_ORDER[next] >= SECTION_ORDER[activeSection] ? 1 : -1);
      setActiveSection(next);
    },
    [activeSection, scrollToTop]
  );

  const handleOpenRivalryComparison = useCallback(
    (rivalry: Rivalry) => {
      if (typeof window !== 'undefined') {
        scrollPositionsRef.current[activeSection] = window.scrollY;
      }
      pendingScrollTargetRef.current = 0;
      setComparisonRivalryId(rivalry.id);
      if (typeof window !== 'undefined') {
        const nextUrl = `${window.location.pathname}?rivalry=${encodeURIComponent(rivalry.id)}`;
        window.history.pushState({ rivalryId: rivalry.id }, '', nextUrl);
      }
      if (activeSection !== 'rivalry_comparison') {
        setSectionHistory((prev) =>
          prev[prev.length - 1] === activeSection ? prev : [...prev, activeSection]
        );
      }
      setSectionDirection(1);
      setActiveSection('rivalry_comparison');
    },
    [activeSection]
  );

  useEffect(() => {
    const handlePopState = () => {
      const nextSpecId = getSpectatorMatchIdFromUrl();
      setSpectatorMatchId(nextSpecId);
      if (nextSpecId) return;

      const nextRivalryId = getComparisonRivalryIdFromUrl();
      if (nextRivalryId) {
        setComparisonRivalryId(nextRivalryId);
        setSectionDirection(1);
        setActiveSection('rivalry_comparison');
      } else {
        setComparisonRivalryId(null);
        setActiveSection((prev) => {
          if (prev === 'rivalry_comparison') {
            setSectionDirection(-1);
            return 'rivalries';
          }
          return prev;
        });
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const switchScoringTab = useCallback(
    (next: ScoringTab) => {
      if (next === scoringTab) return;
      setTabDirection(SCORING_TAB_ORDER[next] >= SCORING_TAB_ORDER[scoringTab] ? 1 : -1);
      setScoringTab(next);
    },
    [scoringTab]
  );

  const switchSpectatorTab = useCallback(
    (next: SpectatorTab) => {
      if (next === spectatorTab) return;
      setSpectatorTabDirection(
        SPECTATOR_TAB_ORDER[next] >= SPECTATOR_TAB_ORDER[spectatorTab] ? 1 : -1
      );
      setSpectatorTab(next);
    },
    [spectatorTab]
  );

  const switchArchivedTab = useCallback(
    (next: ArchivedTab) => {
      if (next === archivedTab) return;
      setArchivedTabDirection(
        ARCHIVED_TAB_ORDER[next] >= ARCHIVED_TAB_ORDER[archivedTab] ? 1 : -1
      );
      setArchivedTab(next);
    },
    [archivedTab]
  );

  const enterSpectatorView = useCallback((matchId: string) => {
    if (typeof window !== 'undefined') {
      scrollPositionsRef.current[activeSection] = window.scrollY;
    }
    pendingScrollTargetRef.current = 0;
    const nextUrl = `${window.location.pathname}?live=${encodeURIComponent(matchId)}`;
    window.history.replaceState({}, '', nextUrl);
    setSpectatorTab('live');
    setSpectatorTabDirection(-1);
    setSpectatorMatchId(matchId);
  }, [activeSection]);

  const exitSpectatorView = useCallback(() => {
    pendingScrollTargetRef.current = scrollPositionsRef.current[activeSection] ?? 0;
    window.history.replaceState({}, '', window.location.pathname);
    setSpectatorMatchId(null);
  }, [activeSection]);

  const handleGoBack = useCallback(() => {
    if (spectatorMatchId) {
      exitSpectatorView();
      return;
    }
    if (activeSection === 'history' && viewingArchivedMatch) {
      const returnInfo = archivedReturnRef.current;
      archivedReturnRef.current = null;
      if (returnInfo && returnInfo.section !== 'history') {
        setViewingArchivedMatch(null);
        setSectionHistory((prev) =>
          prev[prev.length - 1] === returnInfo.section ? prev.slice(0, -1) : prev
        );
        navigateSection(returnInfo.section, {
          isBack: true,
          restoreScrollY: returnInfo.scrollY,
        });
        return;
      }
      pendingScrollTargetRef.current =
        returnInfo?.scrollY ?? scrollPositionsRef.current.history ?? 0;
      setViewingArchivedMatch(null);
      return;
    }
    if (sectionHistory.length > 0) {
      const target = sectionHistory[sectionHistory.length - 1];
      setSectionHistory((prev) => prev.slice(0, -1));
      navigateSection(target, { isBack: true });
      return;
    }
    if (activeSection === 'rivalry_comparison') {
      navigateSection('rivalries', { isBack: true });
      return;
    }
    navigateSection('home', { isBack: true });
  }, [
    spectatorMatchId,
    exitSpectatorView,
    activeSection,
    viewingArchivedMatch,
    sectionHistory,
    navigateSection,
  ]);

  const [activeMatch, setActiveMatch] = useState<CricketMatch | null>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_MATCH_STORAGE_KEY);
      if (!saved) return null;
      const parsed = JSON.parse(saved) as CricketMatch;
      return parsed.status === 'completed' ? null : parsed;
    } catch {
      return null;
    }
  });

  const [matchesHistory, setMatchesHistory] = useState<CricketMatch[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [rivalries, setRivalries] = useState<Rivalry[]>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_RIVALRIES_STORAGE_KEY);
      if (saved) return JSON.parse(saved) as Rivalry[];
    } catch {
      // Ignore parse errors
    }
    return [];
  });
  const [rivalriesLoading, setRivalriesLoading] = useState(false);
  const [rivalriesError, setRivalriesError] = useState<string | null>(null);
  const [partnerships, setPartnerships] = useState<Partnership[]>([]);
  const [partnershipsLoading, setPartnershipsLoading] = useState(false);
  const [partnershipsError, setPartnershipsError] = useState<string | null>(null);
  const [selectedPartner, setSelectedPartner] = useState<PartnerProfileSummary | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const activeMatchRef = useRef<CricketMatch | null>(activeMatch);
  const cloudMatchIdsRef = useRef<Set<string>>(new Set());
  const pendingCreatedIdsRef = useRef<Set<string>>(new Set());
  const lockedCloudIdsRef = useRef<Set<string>>(new Set());
  const legacyMismatchIdsRef = useRef<Set<string>>(new Set());
  const historyLoadedRef = useRef(false);
  const backfilledOwnerUidRef = useRef<string | null>(null);
  const lastLocalScoreMutationMsRef = useRef<number>(0);
  const writeQueueRef = useRef<Map<string, Promise<void>>>(new Map());
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    activeMatchRef.current = activeMatch;
  }, [activeMatch]);

  useEffect(() => {
    setConfirmDeleteActive(false);
  }, [activeMatch?.id, activeSection]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          await syncUserProfile(nextUser);
        } catch (err) {
          console.error('Failed to sync profile:', err);
        }
      } else {
        setUserProfile(null);
        setMatchesHistory([]);
        setHistoryError(null);
        setRivalriesError(null);
        setPartnerships([]);
        setPartnershipsError(null);
        setSelectedPartner(null);
        backfilledOwnerUidRef.current = null;
        cloudMatchIdsRef.current.clear();
        pendingCreatedIdsRef.current.clear();
        lockedCloudIdsRef.current.clear();
        legacyMismatchIdsRef.current.clear();
        historyLoadedRef.current = false;
        try {
          const saved = localStorage.getItem(LOCAL_RIVALRIES_STORAGE_KEY);
          setRivalries(saved ? (JSON.parse(saved) as Rivalry[]) : []);
        } catch {
          setRivalries([]);
        }
      }
    });
    return unsub;
  }, []);

  // Real-time User Profile subscription (custom username and avatar)
  useEffect(() => {
    if (!authReady || !user) return;
    const unsub = subscribeToUserProfile(
      user.uid,
      (profile) => {
        setUserProfile(profile);
      },
      () => {
        // Non-fatal; fallback to Firebase Auth identity
      }
    );
    return unsub;
  }, [authReady, user]);

  // Real-time Match History subscription (only when authenticated)
  useEffect(() => {
    if (!authReady || !user) return;
    setHistoryLoading(true);
    setHistoryError(null);
    const unsub = subscribeToUserMatches(
      user.uid,
      (items, schemaMismatchIds) => {
        const ids = new Set<string>();
        const locked = new Set<string>();
        items.forEach((m) => {
          ids.add(m.id);
          pendingCreatedIdsRef.current.delete(m.id);
          if (m.status === 'completed') locked.add(m.id);
        });
        pendingCreatedIdsRef.current.forEach((id) => ids.add(id));
        cloudMatchIdsRef.current = ids;
        locked.forEach((id) => lockedCloudIdsRef.current.add(id));
        legacyMismatchIdsRef.current = schemaMismatchIds;
        historyLoadedRef.current = true;
        setMatchesHistory(items);
        setHistoryError(null);
        setHistoryLoading(false);

        // If the active match was already completed in Firestore, sync local state so no further writes attempt to mutate a locked match
        setActiveMatch((prev) => {
          if (!prev) return prev;
          const cloudCopy = items.find((m) => m.id === prev.id);
          if (cloudCopy && cloudCopy.status === 'completed' && prev.status !== 'completed') {
            return cloudCopy;
          }
          return prev;
        });
        // Keep archived match view synchronized with cloud fields (e.g., isShared)
        setViewingArchivedMatch((prev) => {
          if (!prev) return prev;
          const cloudCopy = items.find((m) => m.id === prev.id);
          return cloudCopy || prev;
        });
      },
      () => {
        setHistoryLoading(false);
        setHistoryError('Unable to load your matches from Firebase right now. Please try again.');
      }
    );
    return unsub;
  }, [authReady, user]);

  // Real-time Rivalries subscription (only when authenticated)
  useEffect(() => {
    if (!authReady || !user) return;
    setRivalriesLoading(true);
    setRivalriesError(null);
    const unsub = subscribeToUserRivalries(
      user.uid,
      (items) => {
        setRivalries(items);
        setRivalriesError(null);
        setRivalriesLoading(false);
      },
      () => {
        setRivalriesLoading(false);
        setRivalriesError('Unable to load your rivalries from Firebase right now.');
      }
    );
    return unsub;
  }, [authReady, user]);

  // Persist guest rivalries locally when signed out
  useEffect(() => {
    if (user) return;
    try {
      localStorage.setItem(LOCAL_RIVALRIES_STORAGE_KEY, JSON.stringify(rivalries));
    } catch {
      // Ignore storage quota errors
    }
  }, [rivalries, user]);

  // Real-time read-only spectator subscription for ?live=<matchId> links
  useEffect(() => {
    if (!spectatorMatchId) {
      setSpectatorMatch(null);
      setSpectatorLoading(false);
      setSpectatorError(null);
      return;
    }
    setSpectatorLoading(true);
    setSpectatorError(null);
    const unsub = subscribeToSharedMatch(
      spectatorMatchId,
      (match, unavailableReason) => {
        setSpectatorMatch(match);
        setSpectatorError(unavailableReason || null);
        setSpectatorLoading(false);
      }
    );
    return unsub;
  }, [spectatorMatchId]);

  // Real-time Partnerships subscription & one-time match visibility backfill
  useEffect(() => {
    if (!authReady || !user) return;
    setPartnershipsLoading(true);
    setPartnershipsError(null);

    if (backfilledOwnerUidRef.current !== user.uid) {
      backfilledOwnerUidRef.current = user.uid;
      void backfillOwnerMatchesVisibility(user.uid);
    }

    const unsub = subscribeToUserPartnerships(
      user.uid,
      (items) => {
        setPartnerships(items);
        setPartnershipsError(null);
        setPartnershipsLoading(false);
      },
      () => {
        setPartnershipsLoading(false);
        setPartnershipsError('Unable to load your partnerships right now.');
      }
    );
    return unsub;
  }, [authReady, user]);

  // Real-time live match sync (keeps owner and co-scoring partners synced ball-by-ball)
  const activeCloudMatchId =
    activeSection === 'scorer' && user && activeMatch && activeMatch.ownerId !== 'local'
      ? activeMatch.id
      : null;

  useEffect(() => {
    if (!activeCloudMatchId || !user) return;
    const unsub = subscribeToLiveMatchById(
      activeCloudMatchId,
      (remoteMatch) => {
        if (!remoteMatch) {
          if (
            activeMatchRef.current &&
            activeMatchRef.current.ownerId !== 'local' &&
            activeMatchRef.current.ownerId !== user.uid
          ) {
            lockedCloudIdsRef.current.add(activeCloudMatchId);
            setSyncNotice('This partner match is no longer available.');
          }
          return;
        }

        const isRecentlyMutatedLocally =
          saveTimerRef.current !== null ||
          Date.now() - lastLocalScoreMutationMsRef.current < 1600;

        setActiveMatch((prev) => {
          if (!prev || prev.id !== remoteMatch.id) return prev;
          if (remoteMatch.status === 'completed') {
            lockedCloudIdsRef.current.add(remoteMatch.id);
            activeMatchRef.current = remoteMatch;
            return remoteMatch;
          }
          if (isRecentlyMutatedLocally) return prev;

          const sameState =
            prev.updatedAtMs === remoteMatch.updatedAtMs &&
            prev.status === remoteMatch.status &&
            prev.currentInnings === remoteMatch.currentInnings &&
            prev.resultText === remoteMatch.resultText &&
            prev.matchOutcome === remoteMatch.matchOutcome &&
            prev.visibility === remoteMatch.visibility &&
            prev.isShared === remoteMatch.isShared &&
            prev.currentDay === remoteMatch.currentDay &&
            prev.currentSessionIndex === remoteMatch.currentSessionIndex &&
            prev.isDayCompleted === remoteMatch.isDayCompleted &&
            prev.dayBallsBowled === remoteMatch.dayBallsBowled &&
            prev.followOnPending === remoteMatch.followOnPending &&
            prev.innings1.balls.length === remoteMatch.innings1.balls.length &&
            (prev.innings2?.balls.length ?? -1) === (remoteMatch.innings2?.balls.length ?? -1) &&
            (prev.innings3?.balls.length ?? -1) === (remoteMatch.innings3?.balls.length ?? -1) &&
            (prev.innings4?.balls.length ?? -1) === (remoteMatch.innings4?.balls.length ?? -1);
          if (sameState) return prev;

          activeMatchRef.current = remoteMatch;
          return remoteMatch;
        });
      },
      () => {
        if (
          activeMatchRef.current &&
          activeMatchRef.current.ownerId !== 'local' &&
          activeMatchRef.current.ownerId !== user.uid
        ) {
          lockedCloudIdsRef.current.add(activeCloudMatchId);
          setSyncNotice(
            'Live co-scoring access ended. This match may now be Private or the partnership was removed.'
          );
        }
      }
    );
    return unsub;
  }, [activeCloudMatchId, user]);

  // Persist guest match locally when signed out (never cache a partner's match locally)
  useEffect(() => {
    if (!activeMatch) return;
    if (user && activeMatch.ownerId !== 'local' && activeMatch.ownerId !== user.uid) {
      return;
    }
    try {
      localStorage.setItem(LOCAL_MATCH_STORAGE_KEY, JSON.stringify(activeMatch));
    } catch {
      // Ignore storage quota errors
    }
  }, [activeMatch, user]);

  // Serialized cloud save helper (prevents out-of-order writes and post-completion writes)
  const persistMatchToCloud = useCallback(
    async (matchToSave: CricketMatch, immediate = false, includeMetadata = false) => {
      if (!user) return;
      if (lockedCloudIdsRef.current.has(matchToSave.id)) return;

      const isCompleting = matchToSave.status === 'completed';
      const isPartnerMatch =
        matchToSave.ownerId !== 'local' && matchToSave.ownerId !== user.uid;

      const executeSave = async () => {
        const runWrite = async () => {
          if (lockedCloudIdsRef.current.has(matchToSave.id)) return;
          try {
            if (isPartnerMatch) {
              await updateMatchInFirestore(matchToSave, isCompleting, false);
              if (isCompleting) {
                lockedCloudIdsRef.current.add(matchToSave.id);
              }
              setSyncNotice(null);
              return;
            }
            if (legacyMismatchIdsRef.current.has(matchToSave.id)) {
              const replacementId = makeId('match');
              const migrated = await migrateMatchInFirestore(
                matchToSave,
                user.uid,
                replacementId
              );
              legacyMismatchIdsRef.current.delete(matchToSave.id);
              lockedCloudIdsRef.current.add(matchToSave.id);
              pendingCreatedIdsRef.current.add(replacementId);
              cloudMatchIdsRef.current.add(replacementId);
              if (isCompleting) {
                lockedCloudIdsRef.current.add(replacementId);
              }
              setActiveMatch((prev) =>
                prev && prev.id === matchToSave.id ? migrated : prev
              );
            } else if (!cloudMatchIdsRef.current.has(matchToSave.id)) {
              const cloudState =
                !historyLoadedRef.current || cloudMatchIdsRef.current.size >= 100
                  ? await getMatchCloudState(matchToSave.id)
                  : { exists: false as const, accessible: true };
              if (cloudState.exists) {
                if (!cloudState.accessible) {
                  const forkedId = makeId('match');
                  const forked: CricketMatch = {
                    ...matchToSave,
                    id: forkedId,
                    ownerId: user.uid,
                  };
                  await createMatchInFirestore(forked, user.uid);
                  pendingCreatedIdsRef.current.add(forkedId);
                  cloudMatchIdsRef.current.add(forkedId);
                  lockedCloudIdsRef.current.add(matchToSave.id);
                  if (isCompleting) {
                    lockedCloudIdsRef.current.add(forkedId);
                  }
                  setActiveMatch((prev) =>
                    prev && prev.id === matchToSave.id ? forked : prev
                  );
                  setSyncNotice(null);
                  return;
                }
                cloudMatchIdsRef.current.add(matchToSave.id);
                if (cloudState.status === 'completed') {
                  lockedCloudIdsRef.current.add(matchToSave.id);
                  setSyncNotice(null);
                  return;
                }
                if (cloudState.hasSchemaMismatch) {
                  const replacementId = makeId('match');
                  const migrated = await migrateMatchInFirestore(
                    matchToSave,
                    user.uid,
                    replacementId
                  );
                  lockedCloudIdsRef.current.add(matchToSave.id);
                  pendingCreatedIdsRef.current.add(replacementId);
                  cloudMatchIdsRef.current.add(replacementId);
                  if (isCompleting) {
                    lockedCloudIdsRef.current.add(replacementId);
                  }
                  setActiveMatch((prev) =>
                    prev && prev.id === matchToSave.id ? migrated : prev
                  );
                } else {
                  await updateMatchInFirestore(matchToSave, isCompleting, includeMetadata);
                }
              } else {
                await createMatchInFirestore(matchToSave, user.uid);
                pendingCreatedIdsRef.current.add(matchToSave.id);
                cloudMatchIdsRef.current.add(matchToSave.id);
              }
            } else {
              await updateMatchInFirestore(matchToSave, isCompleting, includeMetadata);
            }
            if (isCompleting) {
              lockedCloudIdsRef.current.add(matchToSave.id);
            }
            setSyncNotice(null);
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            if (isPartnerMatch) {
              if (msg.includes('Missing or insufficient permissions')) {
                lockedCloudIdsRef.current.add(matchToSave.id);
                setSyncNotice(
                  'Unable to co-score this match. It may be Private, already completed, or the partnership ended.'
                );
              } else {
                setSyncNotice('Could not sync latest ball to partner match.');
              }
              return;
            }
            const isNotFound =
              msg.includes('No document to update') || msg.includes('not-found');

            if (isNotFound) {
              try {
                await createMatchInFirestore(matchToSave, user.uid);
                pendingCreatedIdsRef.current.add(matchToSave.id);
                cloudMatchIdsRef.current.add(matchToSave.id);
                if (isCompleting) {
                  lockedCloudIdsRef.current.add(matchToSave.id);
                }
                setSyncNotice(null);
                return;
              } catch (recreateErr) {
                console.error('Cloud recreate after not-found error:', recreateErr);
              }
            }

            if (msg.includes('Missing or insufficient permissions')) {
              try {
                await user.getIdToken(true);
              } catch {
                // Ignore token refresh errors and proceed with cloud state recovery
              }
              const cloudState = await getMatchCloudState(matchToSave.id);
              if (cloudState.exists && cloudState.accessible && cloudState.status === 'completed') {
                lockedCloudIdsRef.current.add(matchToSave.id);
                setSyncNotice(null);
                return;
              }
              if (!cloudState.exists && cloudState.accessible) {
                try {
                  await createMatchInFirestore(matchToSave, user.uid);
                  pendingCreatedIdsRef.current.add(matchToSave.id);
                  cloudMatchIdsRef.current.add(matchToSave.id);
                  if (isCompleting) {
                    lockedCloudIdsRef.current.add(matchToSave.id);
                  }
                  setSyncNotice(null);
                  return;
                } catch (createErr) {
                  console.error('Cloud recreate error:', createErr);
                }
              }
              if (cloudState.exists && cloudState.accessible) {
                if (!cloudState.hasSchemaMismatch) {
                  try {
                    await updateMatchInFirestore(matchToSave, isCompleting, includeMetadata);
                    cloudMatchIdsRef.current.add(matchToSave.id);
                    if (isCompleting) {
                      lockedCloudIdsRef.current.add(matchToSave.id);
                    }
                    setSyncNotice(null);
                    return;
                  } catch (retryUpdateErr) {
                    console.error('Cloud retry update error:', retryUpdateErr);
                  }
                } else {
                  try {
                    const replacementId = makeId('match');
                    const migrated = await migrateMatchInFirestore(
                      matchToSave,
                      user.uid,
                      replacementId
                    );
                    legacyMismatchIdsRef.current.delete(matchToSave.id);
                    lockedCloudIdsRef.current.add(matchToSave.id);
                    pendingCreatedIdsRef.current.add(replacementId);
                    cloudMatchIdsRef.current.add(replacementId);
                    if (isCompleting) {
                      lockedCloudIdsRef.current.add(replacementId);
                    }
                    setActiveMatch((prev) =>
                      prev && prev.id === matchToSave.id ? migrated : prev
                    );
                    setSyncNotice(null);
                    return;
                  } catch (migrateErr) {
                    console.error('Cloud migration error:', migrateErr);
                  }
                }
              }
              if (cloudState.exists && !cloudState.accessible) {
                try {
                  const forkedId = makeId('match');
                  const forked: CricketMatch = {
                    ...matchToSave,
                    id: forkedId,
                    ownerId: user.uid,
                  };
                  await createMatchInFirestore(forked, user.uid);
                  pendingCreatedIdsRef.current.add(forkedId);
                  cloudMatchIdsRef.current.add(forkedId);
                  lockedCloudIdsRef.current.add(matchToSave.id);
                  if (isCompleting) {
                    lockedCloudIdsRef.current.add(forkedId);
                  }
                  setActiveMatch((prev) =>
                    prev && prev.id === matchToSave.id ? forked : prev
                  );
                  setSyncNotice(null);
                  return;
                } catch (forkErr) {
                  console.error('Cloud fork error:', forkErr);
                }
              }
            }
            console.error('Cloud save error:', err);
            let opLabel = '';
            try {
              const parsed = JSON.parse(msg) as { operationType?: string };
              if (parsed?.operationType) opLabel = ` (${parsed.operationType})`;
            } catch {
              // Ignore non-JSON error messages
            }
            if (msg.includes('Quota exceeded') || msg.includes('resource-exhausted')) {
              setSyncNotice(
                'Cloud sync paused: daily Firestore quota exceeded. Your match is saved locally.'
              );
            } else if (
              msg.includes('client is offline') ||
              msg.includes('unavailable') ||
              msg.includes('network')
            ) {
              setSyncNotice(
                'Unable to reach cloud sync right now. Check your connection; your match is saved locally.'
              );
            } else if (msg.includes('Missing or insufficient permissions')) {
              setSyncNotice(
                `Cloud sync permission denied${opLabel}. Please sign out and sign back in to refresh your session.`
              );
            } else {
              setSyncNotice(
                isCompleting
                  ? 'Match completed locally, but could not sync final result to cloud.'
                  : 'Could not sync latest ball to cloud.'
              );
            }
          }
        };

        const prevTail = writeQueueRef.current.get(matchToSave.id) || Promise.resolve();
        const nextTail = prevTail.then(runWrite, runWrite);
        writeQueueRef.current.set(matchToSave.id, nextTail);
        await nextTail;
      };

      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }

      if (immediate || isCompleting || includeMetadata) {
        await executeSave();
      } else {
        saveTimerRef.current = window.setTimeout(() => {
          void executeSave();
        }, 1200);
      }
    },
    [user]
  );

  // If user signs in while holding an unsynced local match, save it to Firestore
  useEffect(() => {
    if (!user || !activeMatch) return;
    if (
      activeMatch.ownerId === 'local' &&
      !cloudMatchIdsRef.current.has(activeMatch.id)
    ) {
      const claimed: CricketMatch = { ...activeMatch, ownerId: user.uid };
      activeMatchRef.current = claimed;
      setActiveMatch(claimed);
      void persistMatchToCloud(claimed, true);
    }
  }, [user, activeMatch, persistMatchToCloud]);

  const handleOpenAuth = (mode: 'login' | 'signup' = 'login') => {
    setAuthModalMode(mode);
    setAuthError(null);
    setAuthModalOpen(true);
  };

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      setAuthModalOpen(false);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to complete Google sign-in.';
      setAuthError(msg);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setSyncNotice(null);
    } catch (err) {
      console.error('Sign out failed:', err);
    }
  };

  const handleAccountDeleted = () => {
    setSyncNotice(null);
    setActiveMatch(null);
    activeMatchRef.current = null;
    try {
      localStorage.removeItem(LOCAL_MATCH_STORAGE_KEY);
    } catch {
      // Ignore storage cleanup error
    }
    navigateSection('home', { resetHistoryToHome: true });
  };

  const handleStartMatch = (config: NewMatchConfig) => {
    const baseMatch = createNewMatch(config, user?.uid || 'local');
    const newMatch: CricketMatch =
      user && isPro ? { ...baseMatch, aiEnabled: true } : baseMatch;
    setSyncNotice(null);
    setCompletionModalOpen(false);
    setDayCompletedModalOpen(false);
    setShowTestFinishOptions(false);
    setViewingArchivedMatch(null);
    activeMatchRef.current = newMatch;
    setActiveMatch(newMatch);
    setScoringTab('live');
    setTabDirection(-1);
    navigateSection('scorer', { resetHistoryToHome: true });
    if (user) {
      setMatchesHistory((prev) =>
        [newMatch, ...prev.filter((m) => m.id !== newMatch.id)].sort(
          (a, b) => (b.createdAtMs || b.updatedAtMs) - (a.createdAtMs || a.updatedAtMs)
        )
      );
      void persistMatchToCloud(newMatch, true);
    }
  };

  const updateActiveAndSync = (
    updater: (prev: CricketMatch) => CricketMatch,
    immediate = false,
    includeMetadata = false
  ) => {
    const prev = activeMatchRef.current;
    if (!prev) return;
    const next = updater(prev);
    if (prev === next) return;
    lastLocalScoreMutationMsRef.current = Date.now();
    activeMatchRef.current = next;
    setActiveMatch(next);
    if (prev.status !== 'completed' && next.status === 'completed') {
      setEditModalOpen(false);
      setDayCompletedModalOpen(false);
      setShowTestFinishOptions(false);
      setScoringTab('live');
      setCompletionModalOpen(true);
    } else if (
      isTestMatch(next) &&
      !prev.isDayCompleted &&
      next.isDayCompleted &&
      next.status !== 'completed'
    ) {
      setDayCompletedModalOpen(true);
    } else if (prev.isDayCompleted && !next.isDayCompleted) {
      setDayCompletedModalOpen(false);
    }
    if (user) {
      const isOwnMatch = next.ownerId === 'local' || next.ownerId === user.uid;
      if (next.status === 'completed' && isOwnMatch) {
        setMatchesHistory((prevHist) =>
          [next, ...prevHist.filter((m) => m.id !== next.id)].sort(
            (a, b) => (b.createdAtMs || b.updatedAtMs) - (a.createdAtMs || a.updatedAtMs)
          )
        );
      }
      void persistMatchToCloud(
        next,
        immediate || next.status === 'completed',
        isOwnMatch ? includeMetadata : false
      );
    }
  };

  const handleRecordBall = (input: RecordBallInput) => {
    updateActiveAndSync((prev) => applyBallToMatch(prev, input));
  };

  const handleUndoBall = () => {
    updateActiveAndSync((prev) => undoLastBallInMatch(prev));
  };

  const handleSwapStrike = () => {
    updateActiveAndSync((prev) => {
      const inn = getActiveInnings(prev);
      if (!inn) return prev;
      const updated: InningsData = {
        ...inn,
        strikerId: inn.nonStrikerId,
        nonStrikerId: inn.strikerId,
      };
      return {
        ...setInningsOnMatch(prev, prev.currentInnings, updated),
        updatedAtMs: Date.now(),
      };
    });
  };

  const handleAddBatter = (name: string) => {
    updateActiveAndSync((prev) => {
      const inn = getActiveInnings(prev);
      if (!inn || inn.isCompleted) return prev;

      const cleanedLower = name.trim().toLowerCase();
      // Never allow an already-dismissed batter to return to the crease
      const dismissedBatter = inn.batters.find(
        (b) => b.isOut && b.name.trim().toLowerCase() === cleanedLower
      );
      if (dismissedBatter) {
        setSyncNotice(`${dismissedBatter.name} is already out in this innings.`);
        return prev;
      }

      const returningBatter = inn.batters.find(
        (b) =>
          !b.isOut &&
          b.id !== inn.strikerId &&
          b.id !== inn.nonStrikerId &&
          b.name.trim().toLowerCase() === cleanedLower
      );

      if (returningBatter) {
        const updated: InningsData = {
          ...inn,
          batters: inn.batters.map((b) =>
            b.id === returningBatter.id ? { ...b, dismissalText: 'not out' } : b
          ),
          strikerId: inn.strikerId || returningBatter.id,
          nonStrikerId: inn.strikerId
            ? inn.nonStrikerId || returningBatter.id
            : inn.nonStrikerId,
        };
        return {
          ...setInningsOnMatch(prev, prev.currentInnings, updated),
          updatedAtMs: Date.now(),
        };
      }

      const newBatter = createBatter(name, inn.batters.length + 1);
      const updated: InningsData = {
        ...inn,
        batters: [...inn.batters, newBatter],
        strikerId: inn.strikerId || newBatter.id,
        nonStrikerId: inn.strikerId ? inn.nonStrikerId || newBatter.id : inn.nonStrikerId,
      };
      return {
        ...setInningsOnMatch(prev, prev.currentInnings, updated),
        updatedAtMs: Date.now(),
      };
    });
  };

  const handleSelectBowler = (bowlerIdOrName: string, isNew: boolean) => {
    updateActiveAndSync((prev) => {
      const inn = getActiveInnings(prev);
      if (!inn) return prev;
      let nextBowlers = inn.bowlers;
      let nextBowlerId = bowlerIdOrName;
      if (isNew) {
        const created = createBowler(bowlerIdOrName);
        nextBowlers = [...inn.bowlers, created];
        nextBowlerId = created.id;
      }
      const updated: InningsData = {
        ...inn,
        bowlers: nextBowlers,
        bowlerId: nextBowlerId,
      };
      return {
        ...setInningsOnMatch(prev, prev.currentInnings, updated),
        updatedAtMs: Date.now(),
      };
    });
  };

  const handleEditPlayerName = (
    inningsNum: InningsNumber,
    role: 'batter' | 'bowler',
    playerId: string,
    newName: string
  ) => {
    updateActiveAndSync(
      (prev) => renamePlayerInMatch(prev, inningsNum, role, playerId, newName),
      true
    );
  };

  const handleSaveMatchDetails = (details: EditMatchDetailsInput) => {
    updateActiveAndSync((prev) => updateMatchDetails(prev, details), true, true);
  };

  const handleEndFirstInnings = () => {
    updateActiveAndSync(
      (prev) => {
        if (prev.currentInnings !== 1 || prev.innings1.isCompleted) return prev;
        const completedInn1: InningsData = { ...prev.innings1, isCompleted: true };
        const next: CricketMatch = {
          ...prev,
          innings1: completedInn1,
          updatedAtMs: Date.now(),
        };
        next.resultText = computeLiveResultText(next);
        return next;
      },
      true
    );
  };

  const handleStartSecondInnings = (
    opener1: string,
    opener2: string,
    openingBowler: string,
    enforceFollowOn = false
  ) => {
    updateActiveAndSync(
      (prev) => startNextInnings(prev, opener1, opener2, openingBowler, enforceFollowOn),
      true
    );
  };

  const handleDeclareInnings = () => {
    updateActiveAndSync((prev) => declareCurrentInnings(prev), true);
  };

  const handleEndCurrentInnings = () => {
    updateActiveAndSync((prev) => endCurrentInnings(prev), true);
  };

  const handleAdvanceSession = () => {
    updateActiveAndSync((prev) => advanceSession(prev), true);
  };

  const handleEndDay = () => {
    updateActiveAndSync((prev) => endCurrentDay(prev, true), true);
  };

  const handleStartNextDay = () => {
    updateActiveAndSync((prev) => startNextDay(prev), true);
  };

  const handleFinishMatchOutcome = (outcome: MatchOutcome) => {
    const mapped: 'auto' | 'draw' | 'tie' | 'no_result' | 'abandoned' =
      outcome === 'draw' ||
      outcome === 'tie' ||
      outcome === 'no_result' ||
      outcome === 'abandoned'
        ? outcome
        : 'auto';
    updateActiveAndSync((prev) => completeMatchWithOutcome(prev, mapped), true);
  };

  const handleCompleteMatchEarly = () => {
    updateActiveAndSync(
      (prev) => {
        if (prev.status === 'completed') return prev;
        if (isTestMatch(prev)) {
          return completeMatchWithOutcome(
            prev,
            prev.testConfig?.drawEnabled !== false ? 'draw' : 'abandoned'
          );
        }
        const next: CricketMatch = {
          ...prev,
          status: 'completed',
          innings1: { ...prev.innings1, isCompleted: true },
          innings2: prev.innings2
            ? { ...prev.innings2, isCompleted: true }
            : null,
          updatedAtMs: Date.now(),
        };
        next.resultText = prev.innings2
          ? computeLiveResultText(next)
          : 'No Result';
        next.matchOutcome = prev.innings2 ? next.matchOutcome : 'no_result';
        return next;
      },
      true
    );
  };

  const handleOpenHistoryMatch = (
    match: CricketMatch,
    initialTab: 'live' | 'scorecard'
  ) => {
    setSyncNotice(null);
    setCompletionModalOpen(false);
    if (match.status === 'completed') {
      const currentY = typeof window !== 'undefined' ? window.scrollY : 0;
      archivedReturnRef.current = {
        section: activeSection,
        scrollY: currentY,
      };
      if (activeSection === 'history') {
        scrollPositionsRef.current.history = currentY;
      }
      pendingScrollTargetRef.current = 0;
      setArchivedTab('summary');
      setArchivedTabDirection(-1);
      setViewingArchivedMatch(match);
      navigateSection('history', { preserveArchivedMatch: true });
      return;
    }
    setViewingArchivedMatch(null);
    activeMatchRef.current = match;
    setActiveMatch(match);
    setScoringTab(initialTab);
    setTabDirection(initialTab === 'scorecard' ? 1 : -1);
    navigateSection('scorer');
  };

  const handleOpenScorerMatch = (
    match: CricketMatch,
    initialTab: 'live' | 'scorecard'
  ) => {
    setSyncNotice(null);
    setCompletionModalOpen(false);
    setViewingArchivedMatch(null);
    activeMatchRef.current = match;
    setActiveMatch(match);
    setScoringTab(initialTab);
    setTabDirection(initialTab === 'scorecard' ? 1 : -1);
    navigateSection('scorer');
  };

  const clearCompletedLiveMatch = () => {
    setCompletionModalOpen(false);
    activeMatchRef.current = null;
    setActiveMatch(null);
    setScoringTab('live');
    try {
      localStorage.removeItem(LOCAL_MATCH_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const handleCompletionContinue = () => {
    const completed = activeMatchRef.current;
    const wasPartnerMatch = Boolean(
      completed && user && completed.ownerId !== 'local' && completed.ownerId !== user.uid
    );
    clearCompletedLiveMatch();
    navigateSection(wasPartnerMatch ? 'partnerships' : 'home');
  };

  const handleCompletionViewScorecard = () => {
    const completed = activeMatchRef.current;
    const wasPartnerMatch = Boolean(
      completed && user && completed.ownerId !== 'local' && completed.ownerId !== user.uid
    );
    clearCompletedLiveMatch();
    if (completed) {
      archivedReturnRef.current = {
        section: wasPartnerMatch ? 'partnerships' : 'history',
        scrollY: 0,
      };
      pendingScrollTargetRef.current = 0;
      setArchivedTab('summary');
      setArchivedTabDirection(-1);
      setViewingArchivedMatch(completed);
      navigateSection('history', { preserveArchivedMatch: true });
    } else {
      navigateSection(wasPartnerMatch ? 'partnerships' : 'history');
    }
  };

  const handleDeleteHistoryMatch = async (matchId: string) => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    lockedCloudIdsRef.current.add(matchId);
    const wasActiveScoring =
      activeMatchRef.current?.id === matchId && activeSection === 'scorer';

    try {
      const pendingWrite = writeQueueRef.current.get(matchId);
      if (pendingWrite) {
        await pendingWrite.catch(() => undefined);
      }

      if (user) {
        const knownInCloud =
          cloudMatchIdsRef.current.has(matchId) ||
          matchesHistory.some((m) => m.id === matchId);
        if (knownInCloud) {
          await deleteMatchFromFirestore(matchId);
        } else {
          const cloudState = await getMatchCloudState(matchId);
          if (cloudState.exists && cloudState.accessible) {
            await deleteMatchFromFirestore(matchId);
          }
        }
      }

      pendingCreatedIdsRef.current.delete(matchId);
      cloudMatchIdsRef.current.delete(matchId);
      setMatchesHistory((prev) => prev.filter((m) => m.id !== matchId));
      if (viewingArchivedMatch?.id === matchId) {
        setViewingArchivedMatch(null);
      }
      if (shareSelectedMatchId === matchId) {
        setShareSelectedMatchId(null);
      }
      if (activeMatchRef.current?.id === matchId) {
        clearCompletedLiveMatch();
      }
      setConfirmDeleteActive(false);
      setSyncNotice(null);
      if (wasActiveScoring) {
        navigateSection('home');
      }
    } catch (err) {
      lockedCloudIdsRef.current.delete(matchId);
      console.error('Delete match failed:', err);
      setSyncNotice('Unable to delete match right now. Please try again.');
    }
  };

  const handleToggleMatchShare = async (
    targetMatch: CricketMatch,
    enable: boolean
  ) => {
    if (!user) {
      setShareError('Please sign in first to enable live sharing.');
      return;
    }
    setShareUpdating(true);
    setShareError(null);
    try {
      let resolvedId = targetMatch.id;
      const wasActiveMatch = activeMatchRef.current?.id === targetMatch.id;
      const pendingWrite = writeQueueRef.current.get(targetMatch.id);
      if (pendingWrite) {
        await pendingWrite;
      }
      if (!cloudMatchIdsRef.current.has(targetMatch.id)) {
        await persistMatchToCloud({ ...targetMatch, isShared: enable }, true);
        if (wasActiveMatch && activeMatchRef.current) {
          resolvedId = activeMatchRef.current.id;
        }
      }
      await setMatchSharingInFirestore(resolvedId, enable);

      setActiveMatch((prev) => {
        if (!prev || prev.id !== resolvedId) return prev;
        const updated = { ...prev, isShared: enable };
        activeMatchRef.current = updated;
        return updated;
      });
      setViewingArchivedMatch((prev) =>
        prev && prev.id === resolvedId ? { ...prev, isShared: enable } : prev
      );
      setMatchesHistory((prev) =>
        prev.map((m) => (m.id === resolvedId ? { ...m, isShared: enable } : m))
      );
      setShareSelectedMatchId(resolvedId);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to update live share status.';
      if (msg.includes('Missing or insufficient permissions')) {
        setShareError(
          'Permission denied while updating share settings. Please sign out and sign back in.'
        );
      } else {
        setShareError('Unable to update live share status right now.');
      }
    } finally {
      setShareUpdating(false);
    }
  };

  const handleToggleMatchVisibility = async (
    targetMatch: CricketMatch,
    nextVisibility: MatchVisibility
  ) => {
    if (user && targetMatch.ownerId !== 'local' && targetMatch.ownerId !== user.uid) {
      return;
    }

    const applyLocalVisibility = (id: string) => {
      setActiveMatch((prev) => {
        if (!prev || prev.id !== id) return prev;
        const updated: CricketMatch = { ...prev, visibility: nextVisibility };
        activeMatchRef.current = updated;
        return updated;
      });
      setViewingArchivedMatch((prev) =>
        prev && prev.id === id ? { ...prev, visibility: nextVisibility } : prev
      );
      setMatchesHistory((prev) =>
        prev.map((m) => (m.id === id ? { ...m, visibility: nextVisibility } : m))
      );
    };

    applyLocalVisibility(targetMatch.id);

    if (!user) return;
    try {
      let resolvedId = targetMatch.id;
      const wasActiveMatch = activeMatchRef.current?.id === targetMatch.id;
      const pendingWrite = writeQueueRef.current.get(targetMatch.id);
      if (pendingWrite) {
        await pendingWrite;
      }
      if (!cloudMatchIdsRef.current.has(targetMatch.id)) {
        await persistMatchToCloud({ ...targetMatch, visibility: nextVisibility }, true);
        if (wasActiveMatch && activeMatchRef.current) {
          resolvedId = activeMatchRef.current.id;
        }
      }
      await setMatchVisibilityInFirestore(resolvedId, nextVisibility);
      applyLocalVisibility(resolvedId);
    } catch (err) {
      console.error('Update match visibility failed:', err);
      setSyncNotice('Unable to update match visibility right now. Please try again.');
    }
  };

  const liveMatches = [
    ...matchesHistory.filter((m) => m.status === 'in_progress'),
    ...(activeMatch &&
    activeMatch.status === 'in_progress' &&
    (!user || activeMatch.ownerId === 'local' || activeMatch.ownerId === user.uid) &&
    !matchesHistory.some((m) => m.id === activeMatch.id)
      ? [activeMatch]
      : []),
  ].sort((a, b) => (b.updatedAtMs || b.createdAtMs) - (a.updatedAtMs || a.createdAtMs));

  const completedMatches = matchesHistory
    .filter((m) => m.status === 'completed')
    .sort((a, b) => (b.createdAtMs || b.updatedAtMs) - (a.createdAtMs || a.updatedAtMs));

  const [initialNewMatchTeams, setInitialNewMatchTeams] = useState<{
    teamA: string;
    teamB: string;
  } | null>(null);

  const handleStartMatchWithTeams = (tA: string, tB: string) => {
    setInitialNewMatchTeams({ teamA: tA, teamB: tB });
    navigateSection('start_match');
  };

  const handleCreateRivalry = async (input: {
    name: string;
    teamA: string;
    teamB: string;
    description?: string;
  }) => {
    const teamA = input.teamA.trim();
    const teamB = input.teamB.trim();
    const fallbackName = `${getShortTeamName(teamA, matchesHistory)} vs ${getShortTeamName(teamB, matchesHistory)}`;
    const newRivalry: Rivalry = {
      id: makeId('rivalry'),
      ownerId: user?.uid,
      name: input.name.trim() || fallbackName,
      teamA,
      teamB,
      description: input.description?.trim() || undefined,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
    if (user) {
      await createRivalryInFirestore(newRivalry, user.uid);
    } else {
      setRivalries((prev) => [newRivalry, ...prev]);
    }
  };

  const handleDeleteRivalry = async (rivalryId: string) => {
    if (user) {
      try {
        await deleteRivalryFromFirestore(rivalryId);
      } catch (err) {
        console.error('Delete rivalry failed:', err);
        setRivalriesError('Unable to delete rivalry right now.');
      }
    } else {
      setRivalries((prev) => prev.filter((r) => r.id !== rivalryId));
    }
  };

  const activeLiveMatch = activeMatch;
  const isPartnerActiveMatch = Boolean(
    activeLiveMatch &&
      user &&
      activeLiveMatch.ownerId !== 'local' &&
      activeLiveMatch.ownerId !== user.uid
  );
  const isPartnerArchivedMatch = Boolean(
    viewingArchivedMatch &&
      user &&
      viewingArchivedMatch.ownerId !== 'local' &&
      viewingArchivedMatch.ownerId !== user.uid
  );
  const isSpectatorPartner = Boolean(
    spectatorMatch &&
      user &&
      spectatorMatch.ownerId !== 'local' &&
      spectatorMatch.ownerId !== user.uid &&
      partnerships.some((p) => p.memberIds.includes(spectatorMatch.ownerId))
  );
  const isSpectatorMode = Boolean(spectatorMatchId);

  const shareableMap = new Map<string, CricketMatch>();
  matchesHistory.forEach((m) => shareableMap.set(m.id, m));
  if (activeLiveMatch && !shareableMap.has(activeLiveMatch.id)) {
    shareableMap.set(activeLiveMatch.id, activeLiveMatch);
  }
  if (viewingArchivedMatch && !shareableMap.has(viewingArchivedMatch.id)) {
    shareableMap.set(viewingArchivedMatch.id, viewingArchivedMatch);
  }
  const shareableMatches = Array.from(shareableMap.values()).sort(
    (a, b) => (b.createdAtMs || b.updatedAtMs) - (a.createdAtMs || a.updatedAtMs)
  );
  const activeShareMatch = isSpectatorMode
    ? spectatorMatch
    : shareableMatches.find((m) => m.id === shareSelectedMatchId) || null;

  const [subscriptionModalOpen, setSubscriptionModalOpen] = useState(false);
  const [subscriptionModalMessage, setSubscriptionModalMessage] = useState<string | null>(null);

  const handleOpenSubscription = (msg?: string) => {
    setSubscriptionModalMessage(typeof msg === 'string' ? msg : null);
    setSubscriptionModalOpen(true);
  };

  const handleOpenMatchShare = (targetMatch: CricketMatch) => {
    setShareError(null);
    setShareSelectedMatchId(targetMatch.id);
    setShareModalOpen(true);
    if (user && !targetMatch.isShared && !isSpectatorMode) {
      void handleToggleMatchShare(targetMatch, true);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-gradient-to-b from-[#EBF2FC] via-[#F0F5FD] to-[#EDF3FC] dark:from-[#050B17] dark:via-[#071126] dark:to-[#0A1733] text-slate-900 dark:text-slate-100 transition-colors duration-150 overflow-x-hidden">
        <TopNav
          activeSection={activeSection}
          user={user}
          userProfile={userProfile}
          authLoading={!authReady}
          isSpectatorMode={isSpectatorMode}
          onExitSpectator={exitSpectatorView}
          onNavigate={(next) => {
            if (next === 'partnerships') {
              setSelectedPartner(null);
            }
            navigateSection(next);
          }}
          onOpenAuth={() => handleOpenAuth('login')}
          onSignOut={handleSignOut}
          onOpenSubscription={handleOpenSubscription}
        />

        <main>
          <AnimatePresence mode="wait" initial={false} onExitComplete={flushPendingScroll}>
            {isSpectatorMode && (
              <motion.div
                key="section-spectator"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="w-full"
              >
                {spectatorLoading && !spectatorMatch ? (
                  <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4">
                    <div className="h-36 bg-white dark:bg-[#0A1735] border border-blue-200/80 dark:border-blue-900/50 rounded-2xl p-6 animate-pulse" />
                    <div className="h-64 bg-white dark:bg-[#0A1735] border border-blue-200/80 dark:border-blue-900/50 rounded-2xl p-6 animate-pulse" />
                  </div>
                ) : spectatorError || !spectatorMatch ? (
                  <div className="max-w-xl mx-auto px-3 sm:px-6 py-6 space-y-4">
                    <button
                      type="button"
                      onClick={handleGoBack}
                      aria-label="Go back"
                      title="Go back"
                      className="p-1.5 -ml-1.5 bg-transparent border-0 inline-flex items-center justify-center text-black hover:text-slate-600 dark:text-white dark:hover:text-slate-300 transition-colors focus:outline-none"
                    >
                      <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
                    </button>
                    <div className="bg-white dark:bg-[#0A1735] border border-blue-200/80 dark:border-blue-900/50 rounded-2xl p-8 sm:p-10 text-center">
                      <h1 className="font-display text-xl font-bold text-[#0A1D3D] dark:text-white">
                        Live Share Unavailable
                      </h1>
                      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                        {spectatorError ||
                          'This match is private or no longer shared live.'}
                      </p>
                      <button
                        type="button"
                        onClick={exitSpectatorView}
                        className="mt-6 min-h-[44px] px-5 py-2.5 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-sm font-semibold rounded-xl transition-colors"
                      >
                        Open Pavilion Scorer
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="w-full">
                    <div className="w-full border-b bg-white dark:bg-[#0A1D3D] border-slate-200 dark:border-[#163366] text-slate-900 dark:text-white shadow-sm">
                      <div className="max-w-7xl mx-auto px-4 pt-3.5 pb-3.5 sm:px-6 sm:pt-4 sm:pb-4 space-y-3 sm:space-y-3.5">
                        <div className="flex items-center justify-between gap-2 -mt-1 -mx-1">
                          <button
                            type="button"
                            onClick={handleGoBack}
                            aria-label="Go back"
                            title="Go back"
                            className="p-1.5 bg-transparent border-0 inline-flex items-center justify-center text-black hover:text-slate-600 dark:text-white dark:hover:text-slate-300 transition-colors focus:outline-none"
                          >
                            <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Share ${spectatorMatch.title}`}
                            title="Share match"
                            onClick={() => handleOpenMatchShare(spectatorMatch)}
                            className="p-1.5 bg-transparent border-0 inline-flex items-center justify-center text-black hover:text-slate-600 dark:text-white dark:hover:text-slate-300 transition-colors focus:outline-none"
                          >
                            <Share2 className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                          </button>
                        </div>

                        <div className="min-w-0">
                          {(() => {
                            const specInnings = getActiveInnings(spectatorMatch);
                            const specIsTest = isTestMatch(spectatorMatch);
                            const specOversLimit = getOversLimitForInnings(spectatorMatch);
                            const specTarget =
                              spectatorMatch.currentInnings > 1
                                ? getTargetScoreForInnings(spectatorMatch, spectatorMatch.currentInnings)
                                : undefined;
                            const specBallsRem =
                              specOversLimit !== null && specInnings
                                ? Math.max(0, specOversLimit * 6 - specInnings.legalBalls)
                                : null;
                            const specRunsReq =
                              specTarget !== undefined && specInnings
                                ? Math.max(0, specTarget - specInnings.runs)
                                : null;
                            const specRrr =
                              specRunsReq !== null && specBallsRem !== null && specBallsRem > 0
                                ? ((specRunsReq / specBallsRem) * 6).toFixed(2)
                                : '0.00';
                            let specChaseText: string | null = null;
                            if (
                              specInnings &&
                              specTarget !== undefined &&
                              !specInnings.isCompleted &&
                              spectatorMatch.status !== 'completed' &&
                              specRunsReq !== null &&
                              specRunsReq > 0
                            ) {
                              const runUnit = specRunsReq === 1 ? 'run' : 'runs';
                              if (specBallsRem === null) {
                                specChaseText = `${specInnings.battingTeam} need ${specRunsReq} ${runUnit} to win`;
                              } else if (specBallsRem < 15 * 6) {
                                const ballUnit = specBallsRem === 1 ? 'ball' : 'balls';
                                specChaseText = `${specInnings.battingTeam} need ${specRunsReq} ${runUnit} in ${specBallsRem} ${ballUnit}`;
                              } else {
                                const remW = Math.floor(specBallsRem / 6);
                                const remB = specBallsRem % 6;
                                specChaseText = `${specInnings.battingTeam} need ${specRunsReq} ${runUnit} in ${remB === 0 ? remW : `${remW}.${remB}`} overs`;
                              }
                            }
                            const specLeadTrail =
                              specIsTest && spectatorMatch.currentInnings > 1 && spectatorMatch.status !== 'completed'
                                ? getLeadTrailText(spectatorMatch)
                                : null;

                            return (
                              <>
                                <div className="flex items-center flex-nowrap gap-1.5 sm:gap-2 text-[10px] sm:text-xs text-slate-500 dark:text-blue-100/80 whitespace-nowrap overflow-hidden">
                                  <span className="font-semibold text-[#0A1D3D] dark:text-white shrink-0">
                                    {getFormatDisplayLabel(specIsTest ? 'TEST' : spectatorMatch.format)}
                                  </span>
                                  {spectatorMatch.venue && (
                                    <>
                                      <span aria-hidden="true" className="shrink-0 text-slate-400 dark:text-slate-500">|</span>
                                      <span className="min-w-0 truncate">{spectatorMatch.venue}</span>
                                    </>
                                  )}
                                  <span aria-hidden="true" className="shrink-0 text-slate-400 dark:text-slate-500">|</span>
                                  <span className="shrink-0">
                                    {spectatorMatch.status === 'completed' ? (
                                      'Final'
                                    ) : (
                                      <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-bold rounded-md bg-emerald-500 text-white shadow-[0_0_10px_rgba(16,185,129,0.5)] border border-emerald-300">
                                        Live
                                      </span>
                                    )}
                                  </span>
                                </div>

                                {specInnings && spectatorMatch.status !== 'completed' ? (
                                  <>
                                    <div className="mt-1.5 flex items-baseline justify-between gap-3 flex-wrap sm:flex-nowrap">
                                      <h1 className="min-w-0 flex items-baseline gap-2 truncate">
                                        <span className="font-display text-2xl sm:text-3xl font-bold text-[#0A1D3D] dark:text-white truncate">
                                          {specInnings.battingTeam}
                                        </span>
                                        <span className="text-xs sm:text-sm font-normal text-slate-400 dark:text-slate-400 shrink-0 truncate">
                                          vs {specInnings.bowlingTeam}
                                        </span>
                                      </h1>
                                      <div className="flex items-baseline gap-1.5 font-mono tabular-nums shrink-0">
                                        <span className="text-2xl sm:text-3xl font-extrabold text-[#0A1D3D] dark:text-white">
                                          {formatInningsScore(spectatorMatch, specInnings)}
                                        </span>
                                        <span className="text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400">
                                          ({formatOvers(specInnings.legalBalls)})
                                        </span>
                                      </div>
                                    </div>

                                    <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] sm:text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                      <span>
                                        <span className="font-sans font-medium text-slate-500 dark:text-slate-400 mr-1">CRR</span>
                                        <span className="font-semibold text-[#0A1D3D] dark:text-white">
                                          {calcRunRate(specInnings.runs, specInnings.legalBalls)}
                                        </span>
                                      </span>
                                      {specTarget !== undefined && specBallsRem !== null && specBallsRem > 0 && (
                                        <span>
                                          <span className="font-sans font-medium text-slate-500 dark:text-slate-400 mr-1">RRR</span>
                                          <span className="font-semibold text-blue-700 dark:text-sky-300">
                                            {specRrr}
                                          </span>
                                        </span>
                                      )}
                                      {specTarget !== undefined && (
                                        <span>
                                          <span className="font-sans font-medium text-slate-500 dark:text-slate-400 mr-1">Target</span>
                                          <span className="font-semibold text-[#0A1D3D] dark:text-white">
                                            {specTarget}
                                          </span>
                                        </span>
                                      )}
                                      {specChaseText && (
                                        <span className="font-sans font-semibold text-blue-700 dark:text-sky-300">
                                          {specChaseText}
                                        </span>
                                      )}
                                      {!specChaseText && specLeadTrail && (
                                        <span className="font-sans font-semibold text-blue-700 dark:text-sky-300">
                                          {specLeadTrail}
                                        </span>
                                      )}
                                    </div>
                                  </>
                                ) : (
                                  <>
                                    <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#0A1D3D] dark:text-white truncate">
                                      {spectatorMatch.title}
                                    </h1>
                                    {spectatorMatch.resultText && (
                                      <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-blue-100">
                                        {spectatorMatch.resultText}
                                      </p>
                                    )}
                                  </>
                                )}
                              </>
                            );
                          })()}
                        </div>
                      </div>

                      <div className="border-t border-slate-200 dark:border-[#163366] w-full">
                        <div
                          role="tablist"
                          aria-label="Spectator Match Views"
                          className="max-w-7xl mx-auto flex items-center w-full"
                        >
                          {(
                            [
                              { id: 'live', label: 'Live Score' },
                              { id: 'scorecard', label: 'Scorecard' },
                              { id: 'insights', label: 'Insights' },
                              { id: 'mvp', label: 'MVP' },
                            ] as const
                          ).map((tab) => {
                            const isActive = spectatorTab === tab.id;
                            return (
                              <button
                                key={tab.id}
                                type="button"
                                role="tab"
                                aria-selected={isActive}
                                onClick={() => switchSpectatorTab(tab.id)}
                                className={`relative flex-1 sm:flex-initial py-2.5 px-2 sm:px-6 text-xs font-semibold bg-transparent transition-colors whitespace-nowrap focus:outline-none ${
                                  isActive
                                    ? 'text-blue-600 dark:text-blue-300'
                                    : 'text-slate-500 hover:text-slate-800 dark:text-blue-100/70 dark:hover:text-white'
                                }`}
                              >
                                <span>{tab.label}</span>
                                {isActive && (
                                  <motion.span
                                    layoutId="spectator-tab-underline"
                                    transition={{
                                      type: 'spring',
                                      stiffness: 460,
                                      damping: 36,
                                    }}
                                    className="absolute bottom-0 left-0 right-0 h-[2px] bg-blue-600 dark:bg-blue-400"
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="w-full pt-4 sm:pt-6 pb-10">
                      <AnimatePresence mode="wait" initial={false}>
                        {spectatorTab === 'live' && (
                          <motion.div
                            key="spectator-live"
                            initial={{ opacity: 0, x: spectatorTabDirection * 24 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -spectatorTabDirection * 24 }}
                            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                            className="w-full"
                          >
                            <LiveScoreTab
                              match={spectatorMatch}
                              readOnly
                              isSharedView={!isSpectatorPartner}
                              isPartnerView={isSpectatorPartner}
                              onViewScorecard={() => switchSpectatorTab('scorecard')}
                              onOpenSubscription={handleOpenSubscription}
                            />
                          </motion.div>
                        )}

                        {spectatorTab === 'scorecard' && (
                          <motion.div
                            key="spectator-scorecard"
                            initial={{ opacity: 0, x: spectatorTabDirection * 24 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -spectatorTabDirection * 24 }}
                            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                            className="w-full"
                          >
                            <ScorecardTab match={spectatorMatch} />
                          </motion.div>
                        )}

                        {spectatorTab === 'insights' && (
                          <motion.div
                            key="spectator-insights"
                            initial={{ opacity: 0, x: spectatorTabDirection * 24 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -spectatorTabDirection * 24 }}
                            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                            className="w-full"
                          >
                            <MatchInsightsTab key={spectatorMatch.id} match={spectatorMatch} />
                          </motion.div>
                        )}

                        {spectatorTab === 'mvp' && (
                          <motion.div
                            key="spectator-mvp"
                            initial={{ opacity: 0, x: spectatorTabDirection * 24 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -spectatorTabDirection * 24 }}
                            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                            className="w-full"
                          >
                            <MvpTab
                              key={spectatorMatch.id}
                              match={spectatorMatch}
                              readOnly
                              isSharedView={!isSpectatorPartner}
                              isPartnerView={isSpectatorPartner}
                              onOpenSubscription={handleOpenSubscription}
                            />
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                )}
              </motion.div>
            )}

            {!isSpectatorMode && activeSection === 'home' && (
              <motion.div
                key={`section-home-${authReady ? (user ? 'user' : 'guest') : 'loading'}`}
                initial={{ opacity: 0, x: sectionDirection * 28 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -sectionDirection * 28 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              >
                {!authReady ? (
                  <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-6 sm:py-10 space-y-6">
                    <div className="h-44 bg-white/80 dark:bg-[#0B152C] border border-blue-200/70 dark:border-slate-800 rounded-2xl animate-pulse" />
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      {[1, 2, 3, 4].map((n) => (
                        <div
                          key={n}
                          className="h-24 bg-white/80 dark:bg-[#0B152C] border border-blue-200/70 dark:border-slate-800 rounded-2xl animate-pulse"
                        />
                      ))}
                    </div>
                  </div>
                ) : !user ? (
                  <LandingPage
                    liveMatches={liveMatches}
                    onStartMatch={() => {
                      setInitialNewMatchTeams(null);
                      navigateSection('start_match');
                    }}
                    onContinueMatch={handleOpenScorerMatch}
                    onDeleteMatch={handleDeleteHistoryMatch}
                    onShareMatch={handleOpenMatchShare}
                    onOpenAuth={handleOpenAuth}
                    onOpenSubscription={handleOpenSubscription}
                  />
                ) : (
                  <HomeDashboard
                    user={user}
                    userProfile={userProfile}
                    liveMatches={liveMatches}
                    completedMatches={completedMatches}
                    loading={historyLoading}
                    error={historyError}
                    onStartMatch={() => {
                      setInitialNewMatchTeams(null);
                      navigateSection('start_match');
                    }}
                    onContinueMatch={handleOpenScorerMatch}
                    onViewScorecard={handleOpenHistoryMatch}
                    onDeleteMatch={handleDeleteHistoryMatch}
                    onShareMatch={handleOpenMatchShare}
                    onToggleVisibility={handleToggleMatchVisibility}
                    onViewAllHistory={() => navigateSection('history')}
                    onViewRivalries={() => navigateSection('rivalries')}
                    onOpenAuth={handleOpenAuth}
                  />
                )}
              </motion.div>
            )}

            {!isSpectatorMode && activeSection === 'start_match' && (
              <motion.div
                key="section-start-match"
                initial={{ opacity: 0, x: sectionDirection * 28 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -sectionDirection * 28 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              >
                <NewMatchSetup
                  user={user}
                  matches={shareableMatches}
                  initialTeams={initialNewMatchTeams}
                  onStartMatch={handleStartMatch}
                  onOpenAuth={handleOpenAuth}
                  onBack={handleGoBack}
                />
              </motion.div>
            )}

            {!isSpectatorMode && activeSection === 'rivalries' && (
              <motion.div
                key="section-rivalries"
                initial={{ opacity: 0, x: sectionDirection * 28 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -sectionDirection * 28 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              >
                <RivalriesView
                  user={user}
                  matches={matchesHistory}
                  rivalries={rivalries}
                  loading={historyLoading || rivalriesLoading}
                  error={rivalriesError || historyError}
                  onCreateRivalry={handleCreateRivalry}
                  onDeleteRivalry={handleDeleteRivalry}
                  onStartRivalryMatch={handleStartMatchWithTeams}
                  onOpenComparison={handleOpenRivalryComparison}
                  onOpenAuth={handleOpenAuth}
                  onBack={handleGoBack}
                />
              </motion.div>
            )}

            {!isSpectatorMode && activeSection === 'rivalry_comparison' && (
              <motion.div
                key={`section-rivalry-comparison-${comparisonRivalryId || 'empty'}`}
                initial={{ opacity: 0, x: sectionDirection * 28 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -sectionDirection * 28 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              >
                <RivalryComparisonView
                  rivalry={
                    rivalries.find((r) => r.id === comparisonRivalryId) || null
                  }
                  matches={matchesHistory}
                  loading={historyLoading || rivalriesLoading}
                  onBack={handleGoBack}
                  onOpenMatch={handleOpenHistoryMatch}
                  onDeleteMatch={handleDeleteHistoryMatch}
                  onShareMatch={handleOpenMatchShare}
                  onToggleVisibility={handleToggleMatchVisibility}
                />
              </motion.div>
            )}

            {!isSpectatorMode && activeSection === 'partnerships' && (
              <motion.div
                key="section-partnerships"
                initial={{ opacity: 0, x: sectionDirection * 28 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -sectionDirection * 28 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              >
                <PartnershipsView
                  user={user}
                  partnerships={partnerships}
                  partnershipsLoading={partnershipsLoading}
                  partnershipsError={partnershipsError}
                  selectedPartner={selectedPartner}
                  initialInviteCode={pendingPartnerCode}
                  onConsumeInitialInviteCode={() => {
                    setPendingPartnerCode(null);
                    if (typeof window !== 'undefined' && getPartnerInviteCodeFromUrl()) {
                      window.history.replaceState({}, '', window.location.pathname);
                    }
                  }}
                  onSelectPartner={setSelectedPartner}
                  onCoScoreMatch={handleOpenScorerMatch}
                  onViewCompletedMatch={handleOpenHistoryMatch}
                  onOpenAuth={handleOpenAuth}
                  onBack={handleGoBack}
                />
              </motion.div>
            )}

            {!isSpectatorMode && activeSection === 'profile' && (
              <motion.div
                key="section-profile"
                initial={{ opacity: 0, x: sectionDirection * 28 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -sectionDirection * 28 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              >
                <ProfileView
                  user={user}
                  userProfile={userProfile}
                  theme={theme}
                  onToggleTheme={toggleTheme}
                  onOpenAuth={handleOpenAuth}
                  onSignOut={handleSignOut}
                  onAccountDeleted={handleAccountDeleted}
                  onOpenSubscription={handleOpenSubscription}
                  onBack={handleGoBack}
                />
              </motion.div>
            )}

            {!isSpectatorMode && activeSection === 'history' && (
              <motion.div
                key="section-history"
                initial={{ opacity: 0, x: sectionDirection * 28 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -sectionDirection * 28 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              >
                {viewingArchivedMatch && (
                  <div className="w-full">
                    <div className="w-full border-b bg-white dark:bg-[#0A1D3D] border-slate-200 dark:border-[#163366] text-slate-900 dark:text-white shadow-sm">
                      <div className="max-w-7xl mx-auto px-4 pt-3.5 pb-3.5 sm:px-6 sm:pt-4 sm:pb-4 space-y-3 sm:space-y-3.5">
                        <div className="flex items-center justify-between gap-2 -mt-1 -mx-1">
                          <button
                            type="button"
                            aria-label="Go back"
                            title="Go back"
                            onClick={handleGoBack}
                            className="p-1.5 bg-transparent border-0 inline-flex items-center justify-center text-black hover:text-slate-600 dark:text-white dark:hover:text-slate-300 transition-colors focus:outline-none"
                          >
                            <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
                          </button>
                          {(!user ||
                            viewingArchivedMatch.ownerId === 'local' ||
                            viewingArchivedMatch.ownerId === user.uid) && (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handleToggleMatchVisibility(
                                    viewingArchivedMatch,
                                    viewingArchivedMatch.visibility === 'private'
                                      ? 'public'
                                      : 'private'
                                  )
                                }
                                title={
                                  viewingArchivedMatch.visibility === 'private'
                                    ? 'Private match (hidden from partners) — Click to make Public'
                                    : 'Public match (visible to partners) — Click to make Private'
                                }
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                                  viewingArchivedMatch.visibility === 'private'
                                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 dark:border-slate-700'
                                    : 'bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 dark:text-blue-300 dark:border-blue-800/80'
                                }`}
                              >
                                {viewingArchivedMatch.visibility === 'private' ? (
                                  <Lock className="w-3.5 h-3.5" />
                                ) : (
                                  <Globe className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  {viewingArchivedMatch.visibility === 'private'
                                    ? 'Private'
                                    : 'Public'}
                                </span>
                              </button>
                              <button
                                type="button"
                                aria-label={`Share ${viewingArchivedMatch.title}`}
                                title={viewingArchivedMatch.isShared ? 'Public link active — Share match' : 'Share match'}
                                onClick={() => handleOpenMatchShare(viewingArchivedMatch)}
                                className="p-1.5 bg-transparent border-0 inline-flex items-center justify-center text-black hover:text-slate-600 dark:text-white dark:hover:text-slate-300 transition-colors focus:outline-none"
                              >
                                <Share2 className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center flex-nowrap gap-1.5 sm:gap-2 text-[10px] sm:text-xs text-slate-500 dark:text-blue-100/80 whitespace-nowrap overflow-hidden">
                            <span className="font-semibold text-[#0A1D3D] dark:text-white shrink-0">
                              {getFormatDisplayLabel(
                                isTestMatch(viewingArchivedMatch) ? 'TEST' : viewingArchivedMatch.format
                              )}
                            </span>
                            {viewingArchivedMatch.venue && (
                              <>
                                <span aria-hidden="true" className="shrink-0 text-slate-400 dark:text-slate-500">|</span>
                                <span className="min-w-0 truncate">{viewingArchivedMatch.venue}</span>
                              </>
                            )}
                            <span aria-hidden="true" className="shrink-0 text-slate-400 dark:text-slate-500">|</span>
                            <span className="shrink-0">Final</span>
                          </div>
                          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#0A1D3D] dark:text-white truncate">
                            {viewingArchivedMatch.title}
                          </h1>
                          {viewingArchivedMatch.resultText && (
                            <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-blue-100">
                              {viewingArchivedMatch.resultText}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="border-t border-slate-200 dark:border-[#163366] w-full">
                        <div
                          role="tablist"
                          aria-label="Completed Match Views"
                          className="max-w-7xl mx-auto flex items-center w-full"
                        >
                          {(
                            [
                              { id: 'summary', label: 'Match Summary' },
                              { id: 'scorecard', label: 'Scorecard' },
                              { id: 'insights', label: 'Insights' },
                              { id: 'mvp', label: 'MVP' },
                            ] as const
                          ).map((tab) => {
                            const isActive = archivedTab === tab.id;
                            return (
                              <button
                                key={tab.id}
                                type="button"
                                role="tab"
                                aria-selected={isActive}
                                onClick={() => switchArchivedTab(tab.id)}
                                className={`relative flex-1 sm:flex-initial py-2.5 px-2 sm:px-6 text-xs font-semibold bg-transparent transition-colors whitespace-nowrap focus:outline-none ${
                                  isActive
                                    ? 'text-blue-600 dark:text-blue-300'
                                    : 'text-slate-500 hover:text-slate-800 dark:text-blue-100/70 dark:hover:text-white'
                                }`}
                              >
                                <span>{tab.label}</span>
                                {isActive && (
                                  <motion.span
                                    layoutId="archived-tab-underline"
                                    transition={{
                                      type: 'spring',
                                      stiffness: 460,
                                      damping: 36,
                                    }}
                                    className="absolute bottom-0 left-0 right-0 h-[2px] bg-blue-600 dark:bg-blue-400"
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="w-full pt-4 sm:pt-6 pb-10">
                      <AnimatePresence mode="wait" initial={false}>
                        {archivedTab === 'summary' && (
                          <motion.div
                            key="archived-summary"
                            initial={{ opacity: 0, x: archivedTabDirection * 24 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -archivedTabDirection * 24 }}
                            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                            className="max-w-7xl mx-auto px-3 sm:px-6"
                          >
                            <MatchSummaryTab
                              match={viewingArchivedMatch}
                              onViewScorecard={() => switchArchivedTab('scorecard')}
                            />
                          </motion.div>
                        )}

                        {archivedTab === 'scorecard' && (
                          <motion.div
                            key="archived-scorecard"
                            initial={{ opacity: 0, x: archivedTabDirection * 24 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -archivedTabDirection * 24 }}
                            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                            className="w-full"
                          >
                            <ScorecardTab key={viewingArchivedMatch.id} match={viewingArchivedMatch} />
                          </motion.div>
                        )}

                        {archivedTab === 'insights' && (
                          <motion.div
                            key="archived-insights"
                            initial={{ opacity: 0, x: archivedTabDirection * 24 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -archivedTabDirection * 24 }}
                            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                            className="w-full"
                          >
                            <MatchInsightsTab key={viewingArchivedMatch.id} match={viewingArchivedMatch} />
                          </motion.div>
                        )}

                        {archivedTab === 'mvp' && (
                          <motion.div
                            key="archived-mvp"
                            initial={{ opacity: 0, x: archivedTabDirection * 24 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -archivedTabDirection * 24 }}
                            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                            className="w-full"
                          >
                            <MvpTab
                              key={viewingArchivedMatch.id}
                              match={viewingArchivedMatch}
                              readOnly={isPartnerArchivedMatch}
                              isSharedView={false}
                              isPartnerView={isPartnerArchivedMatch}
                              onOpenSubscription={handleOpenSubscription}
                            />
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                )}
                <div className={viewingArchivedMatch ? 'hidden' : ''}>
                  <MatchHistoryView
                    user={user}
                    matches={matchesHistory}
                    loading={historyLoading}
                    error={historyError}
                    onOpenMatch={handleOpenHistoryMatch}
                    onDeleteMatch={handleDeleteHistoryMatch}
                    onShareMatch={handleOpenMatchShare}
                    onToggleVisibility={handleToggleMatchVisibility}
                    onNewMatch={() => {
                      setInitialNewMatchTeams(null);
                      navigateSection('start_match');
                    }}
                    onOpenAuth={handleOpenAuth}
                    onBack={handleGoBack}
                  />
                </div>
              </motion.div>
            )}

            {!isSpectatorMode && activeSection === 'scorer' && !activeLiveMatch && (
              <motion.div
                key="section-scorer-matches"
                initial={{ opacity: 0, x: sectionDirection * 28 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -sectionDirection * 28 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10 pb-24 md:pb-12 space-y-6"
              >
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div>
                    <button
                      type="button"
                      onClick={handleGoBack}
                      aria-label="Go back"
                      title="Go back"
                      className="mb-1.5 p-1.5 -ml-1.5 bg-transparent border-0 inline-flex items-center justify-center text-black hover:text-slate-600 dark:text-white dark:hover:text-slate-300 transition-colors focus:outline-none"
                    >
                      <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
                    </button>
                    <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0A1D3D] dark:text-white">
                      Live Matches
                    </h1>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                      Select an ongoing match to resume scoring or inspect its live scorecard.
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setInitialNewMatchTeams(null);
                        navigateSection('start_match');
                      }}
                      className="min-h-[40px] px-4 py-2 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <PlusCircle className="w-4 h-4" />
                      <span>Start a new match</span>
                    </button>
                  </div>
                </div>

                {syncNotice && (
                  <p className="text-xs text-amber-700 dark:text-amber-300 font-medium">
                    {syncNotice}
                  </p>
                )}

                {historyLoading && liveMatches.length === 0 ? (
                  <div className="space-y-3">
                    {[1, 2].map((n) => (
                      <div
                        key={n}
                        className="h-28 bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 animate-pulse"
                      />
                    ))}
                  </div>
                ) : liveMatches.length > 0 ? (
                  <MatchCardList
                    matches={liveMatches}
                    onOpenMatch={handleOpenScorerMatch}
                    onDeleteMatch={handleDeleteHistoryMatch}
                    onShareMatch={handleOpenMatchShare}
                    onToggleVisibility={handleToggleMatchVisibility}
                  />
                ) : (
                  <div className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 sm:p-10 text-center">
                    <h2 className="font-display text-xl font-bold text-[#0A1D3D] dark:text-white">
                      No Live Matches Ongoing
                    </h2>
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                      Start a new match to begin ball-by-ball scoring, or return to your dashboard to review matches.
                    </p>
                    <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setInitialNewMatchTeams(null);
                          navigateSection('start_match');
                        }}
                        className="min-h-[44px] px-5 py-2.5 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-sm font-semibold rounded-xl transition-colors"
                      >
                        Start a new match
                      </button>
                      <button
                        type="button"
                        onClick={() => navigateSection('home')}
                        className="min-h-[44px] px-5 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-semibold rounded-xl transition-colors"
                      >
                        Return to Dashboard
                      </button>
                    </div>
                  </div>
                )}
              </motion.div>
            )}

            {!isSpectatorMode && activeSection === 'scorer' && activeLiveMatch && (
              <motion.div
                key="section-scorer-active"
                initial={{ opacity: 0, x: sectionDirection * 28 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -sectionDirection * 28 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="w-full"
              >
                <div className="w-full">
                  {/* Match Context Header — clean 3-item eyebrow, live score, and compact right-corner menu */}
                  <div className="w-full border-b bg-white dark:bg-[#0A1D3D] border-slate-200 dark:border-[#163366] text-slate-900 dark:text-white shadow-sm">
                    {(() => {
                      const activeInnings = getActiveInnings(activeLiveMatch);
                      const activeIsTest = isTestMatch(activeLiveMatch);
                      const oversLimitForInnings = getOversLimitForInnings(activeLiveMatch);
                      const target =
                        activeLiveMatch.currentInnings > 1
                          ? getTargetScoreForInnings(activeLiveMatch, activeLiveMatch.currentInnings)
                          : undefined;
                      const ballsRemaining =
                        oversLimitForInnings !== null && activeInnings
                          ? Math.max(0, oversLimitForInnings * 6 - activeInnings.legalBalls)
                          : null;
                      const runsRequired =
                        target !== undefined && activeInnings
                          ? Math.max(0, target - activeInnings.runs)
                          : null;
                      const requiredRunRate =
                        runsRequired !== null && ballsRemaining !== null && ballsRemaining > 0
                          ? ((runsRequired / ballsRemaining) * 6).toFixed(2)
                          : '0.00';

                      let chaseRequirementText: string | null = null;
                      if (
                        activeInnings &&
                        target !== undefined &&
                        !activeInnings.isCompleted &&
                        activeLiveMatch.status !== 'completed' &&
                        runsRequired !== null &&
                        runsRequired > 0
                      ) {
                        const runUnit = runsRequired === 1 ? 'run' : 'runs';
                        if (ballsRemaining === null) {
                          chaseRequirementText = `${activeInnings.battingTeam} need ${runsRequired} ${runUnit} to win`;
                        } else if (ballsRemaining < 15 * 6) {
                          const ballUnit = ballsRemaining === 1 ? 'ball' : 'balls';
                          chaseRequirementText = `${activeInnings.battingTeam} need ${runsRequired} ${runUnit} in ${ballsRemaining} ${ballUnit}`;
                        } else {
                          const remWholeOvers = Math.floor(ballsRemaining / 6);
                          const remPartBalls = ballsRemaining % 6;
                          const oversText =
                            remPartBalls === 0
                              ? `${remWholeOvers}`
                              : `${remWholeOvers}.${remPartBalls}`;
                          chaseRequirementText = `${activeInnings.battingTeam} need ${runsRequired} ${runUnit} in ${oversText} overs`;
                        }
                      }

                      const leadTrailText =
                        activeIsTest &&
                        activeLiveMatch.currentInnings > 1 &&
                        activeLiveMatch.status !== 'completed'
                          ? getLeadTrailText(activeLiveMatch)
                          : null;

                      const canEndInnings =
                        activeLiveMatch.status !== 'completed' &&
                        Boolean(activeInnings) &&
                        !activeInnings!.isCompleted;
                      const canDeclare =
                        activeIsTest &&
                        Boolean(activeLiveMatch.testConfig?.declarationEnabled) &&
                        canEndInnings;
                      const canEdit =
                        !isPartnerActiveMatch && activeLiveMatch.status !== 'completed';
                      const canFinish = activeLiveMatch.status !== 'completed';
                      const canDelete = !isPartnerActiveMatch;

                      return (
                        <div className="max-w-7xl mx-auto px-4 pt-3.5 pb-3.5 sm:px-6 sm:pt-4 sm:pb-4 space-y-2.5 sm:space-y-3">
                          {/* Top Row: Back button + 3 corner controls (Public, Share, Three-dot menu) */}
                          <div className="flex items-center justify-between gap-2 -mt-1 -mx-1">
                            <div className="flex items-center gap-2 min-w-0">
                              <button
                                type="button"
                                onClick={handleGoBack}
                                aria-label="Go back"
                                title="Go back"
                                className="p-1.5 bg-transparent border-0 inline-flex items-center justify-center text-black hover:text-slate-600 dark:text-white dark:hover:text-slate-300 transition-colors focus:outline-none shrink-0"
                              >
                                <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
                              </button>
                              {isPartnerActiveMatch && (
                                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-400/30 text-[10px] sm:text-[11px] font-semibold whitespace-nowrap">
                                  <Handshake className="w-3 h-3 shrink-0" />
                                  <span className="hidden sm:inline">Co-Scoring Partner&apos;s Match</span>
                                  <span className="sm:hidden">Partner Match</span>
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {/* 1. Public / Private */}
                              {!isPartnerActiveMatch && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleToggleMatchVisibility(
                                      activeLiveMatch,
                                      activeLiveMatch.visibility === 'private' ? 'public' : 'private'
                                    )
                                  }
                                  title={
                                    activeLiveMatch.visibility === 'private'
                                      ? 'Private match (hidden from partners) — Click to make Public'
                                      : 'Public match (visible to partners) — Click to make Private'
                                  }
                                  aria-label={
                                    activeLiveMatch.visibility === 'private'
                                      ? 'Switch match to Public'
                                      : 'Switch match to Private'
                                  }
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors whitespace-nowrap ${
                                    activeLiveMatch.visibility === 'private'
                                      ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300 dark:bg-[#070E20] dark:hover:bg-slate-800 dark:text-slate-200 dark:border-slate-700'
                                      : 'bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 dark:text-blue-300 dark:border-blue-800/80'
                                  }`}
                                >
                                  {activeLiveMatch.visibility === 'private' ? (
                                    <Lock className="w-3.5 h-3.5" />
                                  ) : (
                                    <Globe className="w-3.5 h-3.5" />
                                  )}
                                  <span>
                                    {activeLiveMatch.visibility === 'private' ? 'Private' : 'Public'}
                                  </span>
                                </button>
                              )}

                              {/* 2. Share */}
                              <button
                                type="button"
                                aria-label={`Share ${activeLiveMatch.title}`}
                                title={
                                  activeLiveMatch.isShared
                                    ? 'Public link active — Share live match'
                                    : 'Share live match'
                                }
                                onClick={() => handleOpenMatchShare(activeLiveMatch)}
                                className="p-1.5 rounded-lg bg-transparent hover:bg-slate-100 dark:hover:bg-white/10 inline-flex items-center justify-center text-slate-900 dark:text-white transition-colors focus:outline-none"
                              >
                                <Share2 className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                              </button>

                              {/* 3. Three-dot Match Actions Menu */}
                              <div ref={headerMenuRef} className="relative">
                                <button
                                  type="button"
                                  aria-label="Match actions menu"
                                  aria-haspopup="menu"
                                  aria-expanded={headerMenuOpen}
                                  title="More match options"
                                  onClick={() => setHeaderMenuOpen((v) => !v)}
                                  className={`p-1.5 rounded-lg inline-flex items-center justify-center transition-colors focus:outline-none ${
                                    headerMenuOpen
                                      ? 'bg-slate-200 dark:bg-white/15 text-slate-900 dark:text-white'
                                      : 'bg-transparent hover:bg-slate-100 dark:hover:bg-white/10 text-slate-900 dark:text-white'
                                  }`}
                                >
                                  <MoreVertical className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                                </button>

                                <AnimatePresence>
                                  {headerMenuOpen && (
                                    <motion.nav
                                      key="header-actions-menu"
                                      role="menu"
                                      aria-label="Match actions"
                                      initial={{ opacity: 0, y: -6, scale: 0.97 }}
                                      animate={{ opacity: 1, y: 0, scale: 1 }}
                                      exit={{ opacity: 0, y: -4, scale: 0.97 }}
                                      transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                                      className="absolute right-0 mt-1.5 w-56 rounded-xl bg-white dark:bg-[#0D2144] border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden z-50"
                                    >
                                      <div className="py-1.5 flex flex-col">
                                        {!user && (
                                          <button
                                            type="button"
                                            role="menuitem"
                                            onClick={() => {
                                              setHeaderMenuOpen(false);
                                              handleOpenAuth('login');
                                            }}
                                            className="w-full px-3.5 py-2.5 text-left text-xs font-medium text-blue-700 dark:text-sky-300 hover:bg-slate-100 dark:hover:bg-[#0A1735] flex items-center gap-2.5 transition-colors border-b border-slate-100 dark:border-slate-700/70"
                                          >
                                            <LogIn className="w-3.5 h-3.5 shrink-0" />
                                            <span>Sign in to Save History</span>
                                          </button>
                                        )}

                                        {canEndInnings && (
                                          <button
                                            type="button"
                                            role="menuitem"
                                            onClick={() => {
                                              setHeaderMenuOpen(false);
                                              if (activeLiveMatch.currentInnings === 1) {
                                                handleEndFirstInnings();
                                              } else {
                                                handleEndCurrentInnings();
                                              }
                                            }}
                                            className="w-full px-3.5 py-2.5 text-left text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#0A1735] flex items-center gap-2.5 transition-colors"
                                          >
                                            <Square className="w-3.5 h-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
                                            <span>End Innings</span>
                                          </button>
                                        )}

                                        {canDeclare && (
                                          confirmDeclareInMenu ? (
                                            <div className="px-3.5 py-2 bg-slate-100 dark:bg-[#0A1735] border-y border-slate-200 dark:border-slate-700/70 space-y-2">
                                              <p className="text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                                                Declare this innings?
                                              </p>
                                              <div className="flex items-center gap-1.5">
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    setHeaderMenuOpen(false);
                                                    handleDeclareInnings();
                                                  }}
                                                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold transition-colors"
                                                >
                                                  Confirm
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => setConfirmDeclareInMenu(false)}
                                                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#070E20] border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium transition-colors"
                                                >
                                                  Cancel
                                                </button>
                                              </div>
                                            </div>
                                          ) : (
                                            <button
                                              type="button"
                                              role="menuitem"
                                              onClick={() => {
                                                setShowTestFinishOptions(false);
                                                setConfirmDeleteActive(false);
                                                setConfirmDeclareInMenu(true);
                                              }}
                                              className="w-full px-3.5 py-2.5 text-left text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-slate-100 dark:hover:bg-[#0A1735] flex items-center gap-2.5 transition-colors"
                                            >
                                              <Flag className="w-3.5 h-3.5 shrink-0" />
                                              <span>Declare</span>
                                            </button>
                                          )
                                        )}

                                        {canEdit && (
                                          <button
                                            type="button"
                                            role="menuitem"
                                            onClick={() => {
                                              setHeaderMenuOpen(false);
                                              setEditModalOpen(true);
                                            }}
                                            className="w-full px-3.5 py-2.5 text-left text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#0A1735] flex items-center gap-2.5 transition-colors"
                                          >
                                            <Pencil className="w-3.5 h-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
                                            <span>Edit Match</span>
                                          </button>
                                        )}

                                        {canFinish && (
                                          activeIsTest && showTestFinishOptions ? (
                                            <div className="px-3.5 py-2 bg-slate-100 dark:bg-[#0A1735] border-y border-slate-200 dark:border-slate-700/70 space-y-1.5">
                                              <p className="text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                                                Finish match as
                                              </p>
                                              <div className="flex flex-col gap-1">
                                                {activeLiveMatch.testConfig?.drawEnabled !== false && (
                                                  <button
                                                    type="button"
                                                    onClick={() => {
                                                      setHeaderMenuOpen(false);
                                                      handleFinishMatchOutcome('draw');
                                                    }}
                                                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-semibold text-left transition-colors"
                                                  >
                                                    Draw
                                                  </button>
                                                )}
                                                {activeLiveMatch.testConfig?.tieEnabled !== false && (
                                                  <button
                                                    type="button"
                                                    onClick={() => {
                                                      setHeaderMenuOpen(false);
                                                      handleFinishMatchOutcome('tie');
                                                    }}
                                                    className="w-full px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold text-left transition-colors"
                                                  >
                                                    Tie
                                                  </button>
                                                )}
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    setHeaderMenuOpen(false);
                                                    handleFinishMatchOutcome('abandoned');
                                                  }}
                                                  className="w-full px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold text-left transition-colors"
                                                >
                                                  Abandon
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => setShowTestFinishOptions(false)}
                                                  className="w-full px-2.5 py-1 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 text-[11px] font-medium text-left transition-colors"
                                                >
                                                  Cancel
                                                </button>
                                              </div>
                                            </div>
                                          ) : (
                                            <button
                                              type="button"
                                              role="menuitem"
                                              onClick={() => {
                                                if (activeIsTest) {
                                                  setConfirmDeclareInMenu(false);
                                                  setConfirmDeleteActive(false);
                                                  setShowTestFinishOptions(true);
                                                } else {
                                                  setHeaderMenuOpen(false);
                                                  handleCompleteMatchEarly();
                                                }
                                              }}
                                              className="w-full px-3.5 py-2.5 text-left text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#0A1735] flex items-center gap-2.5 transition-colors"
                                            >
                                              <Trophy className="w-3.5 h-3.5 shrink-0 text-blue-600 dark:text-sky-400" />
                                              <span>Finish Match</span>
                                            </button>
                                          )
                                        )}

                                        {canDelete && (
                                          <>
                                            <div className="my-1 border-t border-slate-100 dark:border-slate-700/70" />
                                            {confirmDeleteActive ? (
                                              <div className="px-3.5 py-2 bg-red-50/70 dark:bg-red-950/30 space-y-2">
                                                <p className="text-[11px] font-semibold text-red-700 dark:text-red-300">
                                                  Delete this match?
                                                </p>
                                                <div className="flex items-center gap-1.5">
                                                  <button
                                                    type="button"
                                                    disabled={isDeletingActive}
                                                    onClick={async () => {
                                                      setIsDeletingActive(true);
                                                      await handleDeleteHistoryMatch(activeLiveMatch.id);
                                                      setIsDeletingActive(false);
                                                      setHeaderMenuOpen(false);
                                                    }}
                                                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-[11px] font-semibold transition-colors"
                                                  >
                                                    {isDeletingActive ? 'Deleting...' : 'Confirm'}
                                                  </button>
                                                  <button
                                                    type="button"
                                                    disabled={isDeletingActive}
                                                    onClick={() => setConfirmDeleteActive(false)}
                                                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#070E20] border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium transition-colors"
                                                  >
                                                    Cancel
                                                  </button>
                                                </div>
                                              </div>
                                            ) : (
                                              <button
                                                type="button"
                                                role="menuitem"
                                                onClick={() => {
                                                  setConfirmDeclareInMenu(false);
                                                  setShowTestFinishOptions(false);
                                                  setConfirmDeleteActive(true);
                                                }}
                                                className="w-full px-3.5 py-2.5 text-left text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/35 flex items-center gap-2.5 transition-colors"
                                              >
                                                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                                <span>Delete Match</span>
                                              </button>
                                            )}
                                          </>
                                        )}

                                        {!canEndInnings && !canDeclare && !canEdit && !canFinish && !canDelete && user && (
                                          <div className="px-3.5 py-2.5 text-[11px] text-slate-500 dark:text-slate-400">
                                            No actions available
                                          </div>
                                        )}
                                      </div>
                                    </motion.nav>
                                  )}
                                </AnimatePresence>
                              </div>
                            </div>
                          </div>

                          {/* Eyebrow (3 items only): Match Type | Venue (if given) | Live/Final */}
                          <div className="min-w-0">
                            <div className="flex items-center flex-nowrap gap-1.5 sm:gap-2 text-[10px] sm:text-xs text-slate-500 dark:text-blue-100/80 whitespace-nowrap overflow-hidden">
                              <span className="font-semibold text-[#0A1D3D] dark:text-white shrink-0">
                                {getFormatDisplayLabel(activeIsTest ? 'TEST' : activeLiveMatch.format)}
                              </span>
                              {activeLiveMatch.venue && (
                                <>
                                  <span aria-hidden="true" className="shrink-0 text-slate-400 dark:text-slate-500">|</span>
                                  <span className="min-w-0 truncate">{activeLiveMatch.venue}</span>
                                </>
                              )}
                              <span aria-hidden="true" className="shrink-0 text-slate-400 dark:text-slate-500">|</span>
                              <span className="shrink-0">
                                {activeLiveMatch.status === 'completed' ? (
                                  'Final'
                                ) : (
                                  <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-bold rounded-md bg-emerald-500 text-white shadow-[0_0_10px_rgba(16,185,129,0.5)] border border-emerald-300">
                                    Live
                                  </span>
                                )}
                              </span>
                            </div>

                            {/* Score & Matchup Row inside main division */}
                            {activeInnings && activeLiveMatch.status !== 'completed' ? (
                              <>
                                <div className="mt-1.5 flex items-baseline justify-between gap-3 flex-wrap sm:flex-nowrap">
                                  <h1 className="min-w-0 flex items-baseline gap-2 truncate">
                                    <span className="font-display text-2xl sm:text-3xl font-bold text-[#0A1D3D] dark:text-white truncate">
                                      {activeInnings.battingTeam}
                                    </span>
                                    <span className="text-xs sm:text-sm font-normal text-slate-400 dark:text-slate-400 shrink-0 truncate">
                                      vs {activeInnings.bowlingTeam}
                                    </span>
                                  </h1>
                                  <div className="flex items-baseline gap-1.5 font-mono tabular-nums shrink-0">
                                    <span className="text-2xl sm:text-3xl font-extrabold text-[#0A1D3D] dark:text-white">
                                      {formatInningsScore(activeLiveMatch, activeInnings)}
                                    </span>
                                    <span className="text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400">
                                      ({formatOvers(activeInnings.legalBalls)})
                                    </span>
                                  </div>
                                </div>

                                {/* Rates, Target (after 1st inn), Runs Required, and Test Lead/Trail */}
                                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] sm:text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                  <span>
                                    <span className="font-sans font-medium text-slate-500 dark:text-slate-400 mr-1">CRR</span>
                                    <span className="font-semibold text-[#0A1D3D] dark:text-white">
                                      {calcRunRate(activeInnings.runs, activeInnings.legalBalls)}
                                    </span>
                                  </span>
                                  {target !== undefined && ballsRemaining !== null && ballsRemaining > 0 && (
                                    <span>
                                      <span className="font-sans font-medium text-slate-500 dark:text-slate-400 mr-1">RRR</span>
                                      <span className="font-semibold text-blue-700 dark:text-sky-300">
                                        {requiredRunRate}
                                      </span>
                                    </span>
                                  )}
                                  {target !== undefined && (
                                    <span>
                                      <span className="font-sans font-medium text-slate-500 dark:text-slate-400 mr-1">Target</span>
                                      <span className="font-semibold text-[#0A1D3D] dark:text-white">
                                        {target}
                                      </span>
                                    </span>
                                  )}
                                  {chaseRequirementText && (
                                    <span className="font-sans font-semibold text-blue-700 dark:text-sky-300">
                                      {chaseRequirementText}
                                    </span>
                                  )}
                                  {!chaseRequirementText && leadTrailText && (
                                    <span className="font-sans font-semibold text-blue-700 dark:text-sky-300">
                                      {leadTrailText}
                                    </span>
                                  )}
                                </div>
                              </>
                            ) : (
                              <>
                                <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#0A1D3D] dark:text-white truncate">
                                  {activeLiveMatch.title}
                                </h1>
                                {activeLiveMatch.resultText && (
                                  <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-blue-100">
                                    {activeLiveMatch.resultText}
                                  </p>
                                )}
                              </>
                            )}
                          </div>

                          {syncNotice && (
                            <p className="text-xs text-amber-700 dark:text-amber-300">{syncNotice}</p>
                          )}
                        </div>
                      );
                    })()}

                    {/* Full-bleed Navigation Bar: Live Score & Scorecard */}
                    <div className="border-t border-slate-200 dark:border-[#163366] w-full">
                      <div
                        role="tablist"
                        aria-label="Match Scoring Views"
                        className="max-w-7xl mx-auto flex items-center w-full"
                      >
                        {(
                          [
                            { id: 'live', label: 'Live Score' },
                            { id: 'scorecard', label: 'Scorecard' },
                            { id: 'insights', label: 'Insights' },
                            { id: 'mvp', label: 'MVP' },
                          ] as const
                        ).map((tab) => {
                          const isActive = scoringTab === tab.id;
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              role="tab"
                              aria-selected={isActive}
                              onClick={() => switchScoringTab(tab.id)}
                              className={`relative flex-1 sm:flex-initial py-2.5 px-2 sm:px-6 text-xs font-semibold bg-transparent transition-colors whitespace-nowrap focus:outline-none ${
                                isActive
                                  ? 'text-blue-600 dark:text-blue-300'
                                  : 'text-slate-500 hover:text-slate-800 dark:text-blue-100/70 dark:hover:text-white'
                              }`}
                            >
                              <span>{tab.label}</span>
                              {isActive && (
                                <motion.span
                                  layoutId="scoring-tab-underline"
                                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                                  className="absolute bottom-0 left-0 right-0 h-[2px] bg-blue-600 dark:bg-blue-400"
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Active Tab Panel with Sliding Content Transition */}
                  <div className="w-full pt-4 sm:pt-6 pb-10">
                    <AnimatePresence mode="wait" initial={false}>
                      {scoringTab === 'live' && (
                        <motion.div
                          key="tab-live"
                          initial={{ opacity: 0, x: tabDirection * 24 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -tabDirection * 24 }}
                          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                          className="w-full"
                        >
                          <LiveScoreTab
                            match={activeLiveMatch}
                            matches={shareableMatches}
                            isSharedView={false}
                            isPartnerView={isPartnerActiveMatch}
                            onRecordBall={handleRecordBall}
                            onUndoBall={handleUndoBall}
                            onSwapStrike={handleSwapStrike}
                            onAddBatter={handleAddBatter}
                            onSelectBowler={handleSelectBowler}
                            onStartSecondInnings={handleStartSecondInnings}
                            onDeclareInnings={handleDeclareInnings}
                            onEndInnings={handleEndCurrentInnings}
                            onAdvanceSession={handleAdvanceSession}
                            onEndDay={handleEndDay}
                            onStartNextDay={handleStartNextDay}
                            onOpenDaySummary={() => setDayCompletedModalOpen(true)}
                            onFinishMatchOutcome={handleFinishMatchOutcome}
                            onViewScorecard={() => switchScoringTab('scorecard')}
                            onNewMatch={() => {
                              setInitialNewMatchTeams(null);
                              navigateSection('start_match');
                            }}
                            onOpenSubscription={handleOpenSubscription}
                          />
                        </motion.div>
                      )}

                      {scoringTab === 'scorecard' && (
                        <motion.div
                          key="tab-scorecard"
                          initial={{ opacity: 0, x: tabDirection * 24 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -tabDirection * 24 }}
                          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                          className="w-full"
                        >
                          <ScorecardTab
                            match={activeLiveMatch}
                            onEditPlayerName={handleEditPlayerName}
                          />
                        </motion.div>
                      )}

                      {scoringTab === 'insights' && (
                        <motion.div
                          key="tab-insights"
                          initial={{ opacity: 0, x: tabDirection * 24 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -tabDirection * 24 }}
                          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                          className="w-full"
                        >
                          <MatchInsightsTab key={activeLiveMatch.id} match={activeLiveMatch} />
                        </motion.div>
                      )}

                      {scoringTab === 'mvp' && (
                        <motion.div
                          key="tab-mvp"
                          initial={{ opacity: 0, x: tabDirection * 24 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -tabDirection * 24 }}
                          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                          className="w-full"
                        >
                          <MvpTab
                            key={activeLiveMatch.id}
                            match={activeLiveMatch}
                            isSharedView={false}
                            isPartnerView={isPartnerActiveMatch}
                            onOpenSubscription={handleOpenSubscription}
                          />
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        <AuthGateModal
          isOpen={authModalOpen}
          mode={authModalMode}
          errorMessage={authError}
          isSigningIn={isSigningIn}
          onClose={() => setAuthModalOpen(false)}
          onGoogleSignIn={handleGoogleSignIn}
          onSwitchMode={(m) => setAuthModalMode(m)}
        />

        {activeLiveMatch && !isPartnerActiveMatch && activeLiveMatch.status !== 'completed' && (
          <EditMatchModal
            isOpen={editModalOpen}
            match={activeLiveMatch}
            onClose={() => setEditModalOpen(false)}
            onSave={handleSaveMatchDetails}
          />
        )}

        {activeLiveMatch && (
          <MatchCompletedModal
            isOpen={completionModalOpen && activeLiveMatch.status === 'completed'}
            match={activeLiveMatch}
            syncNotice={syncNotice}
            onContinue={handleCompletionContinue}
            onViewScorecard={handleCompletionViewScorecard}
          />
        )}

        {activeLiveMatch && isTestMatch(activeLiveMatch) && dayCompletedModalOpen && activeLiveMatch.status !== 'completed' && (
          <DayCompletedModal
            match={activeLiveMatch}
            onStartNextDay={() => {
              setDayCompletedModalOpen(false);
              handleStartNextDay();
            }}
            onFinishOutcome={(outcome) => {
              setDayCompletedModalOpen(false);
              handleFinishMatchOutcome(outcome);
            }}
            onViewScorecard={() => {
              setDayCompletedModalOpen(false);
              switchScoringTab('scorecard');
            }}
            onClose={() => setDayCompletedModalOpen(false)}
          />
        )}

        <ShareMatchModal
          isOpen={shareModalOpen}
          user={user}
          isSpectatorMode={isSpectatorMode}
          match={activeShareMatch}
          isUpdating={shareUpdating}
          errorMessage={shareError}
          onToggleShare={handleToggleMatchShare}
          onPreviewSpectator={enterSpectatorView}
          onOpenAuth={() => handleOpenAuth('login')}
          onClose={() => setShareModalOpen(false)}
        />

        <SubscriptionModal
          isOpen={subscriptionModalOpen}
          onClose={() => setSubscriptionModalOpen(false)}
          onOpenAuth={(mode) => handleOpenAuth(mode || 'login')}
          initialMessage={subscriptionModalMessage}
        />
      </div>
    </MotionConfig>
  );
}
