import { FormEvent, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Globe,
  Handshake,
  History,
  LayoutDashboard,
  Link2,
  Lock,
  LogIn,
  PauseCircle,
  PlayCircle,
  Radio,
  RefreshCw,
  Search,
  Swords,
  Trophy,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  subscribeToPartnerPublicMatches,
  subscribeToPartnerRivalries,
} from '../services/matchService';
import {
  getOrCreatePartnerInvite,
  getPartnerSummary,
  joinPartnershipByCode,
  normalizeInviteCode,
  PartnerProfileSummary,
  regeneratePartnerInvite,
  removePartnership,
  togglePartnerInviteActive,
} from '../services/partnershipService';
import { CricketMatch, MatchFormat, PartnerInvite, Partnership, Rivalry } from '../types/cricket';
import {
  getAllInningsList,
  getRivalryDisplayHeading,
  getTeamTotalRuns,
} from '../utils/scoringEngine';
import { MatchCardList } from './MatchCardList';
import { RivalryComparisonView } from './RivalryComparisonView';

type PartnerTab = 'dashboard' | 'live' | 'history' | 'rivalries';

interface PartnershipsViewProps {
  user: User | null;
  partnerships: Partnership[];
  partnershipsLoading: boolean;
  partnershipsError?: string | null;
  selectedPartner: PartnerProfileSummary | null;
  initialInviteCode?: string | null;
  onConsumeInitialInviteCode?: () => void;
  onSelectPartner: (partner: PartnerProfileSummary | null) => void;
  onCoScoreMatch: (match: CricketMatch, initialTab: 'live' | 'scorecard') => void;
  onViewCompletedMatch: (match: CricketMatch, initialTab: 'live' | 'scorecard') => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onBack: () => void;
}

function PartnerAvatar({
  name,
  photoURL,
  size = 'md',
}: {
  name: string;
  photoURL?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const [imgError, setImgError] = useState(false);
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'P';

  const dim =
    size === 'lg'
      ? 'w-12 h-12 text-base'
      : size === 'sm'
        ? 'w-8 h-8 text-xs'
        : 'w-10 h-10 text-sm';

  if (photoURL && !imgError) {
    return (
      <img
        src={photoURL}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${dim} rounded-xl object-cover border border-blue-200 dark:border-blue-800 shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${dim} rounded-xl bg-blue-600 dark:bg-blue-700 text-white font-display font-bold flex items-center justify-center shrink-0 shadow-xs`}
    >
      {initials}
    </div>
  );
}

function extractCodeFromInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    if (trimmed.includes('partner=')) {
      const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://x.local/?${trimmed.split('?').pop() || trimmed}`);
      const param = parsed.searchParams.get('partner');
      if (param) return normalizeInviteCode(param);
    }
  } catch {
    // Fallback to raw code normalization
  }
  return normalizeInviteCode(trimmed);
}

export function PartnershipsView({
  user,
  partnerships,
  partnershipsLoading,
  partnershipsError = null,
  selectedPartner,
  initialInviteCode = null,
  onConsumeInitialInviteCode,
  onSelectPartner,
  onCoScoreMatch,
  onViewCompletedMatch,
  onOpenAuth,
  onBack,
}: PartnershipsViewProps) {
  const [myInvite, setMyInvite] = useState<PartnerInvite | null>(null);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);

  const [joinInput, setJoinInput] = useState(initialInviteCode || '');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinSuccess, setJoinSuccess] = useState<{
    message: string;
    partner: PartnerProfileSummary;
  } | null>(null);

  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  // Selected partner detail state
  const [partnerTab, setPartnerTab] = useState<PartnerTab>('dashboard');
  const [partnerMatches, setPartnerMatches] = useState<CricketMatch[]>([]);
  const [partnerMatchesLoading, setPartnerMatchesLoading] = useState(false);
  const [partnerMatchesError, setPartnerMatchesError] = useState<string | null>(null);
  const [partnerRivalries, setPartnerRivalries] = useState<Rivalry[]>([]);
  const [partnerRivalriesLoading, setPartnerRivalriesLoading] = useState(false);
  const [partnerRivalriesError, setPartnerRivalriesError] = useState<string | null>(null);
  const [selectedPartnerRivalry, setSelectedPartnerRivalry] = useState<Rivalry | null>(null);
  const [historySearch, setHistorySearch] = useState('');
  const [historyFormat, setHistoryFormat] = useState<'all' | MatchFormat>('all');

  useEffect(() => {
    if (initialInviteCode) {
      setJoinInput(initialInviteCode);
      setJoinError(null);
      onConsumeInitialInviteCode?.();
    }
  }, [initialInviteCode, onConsumeInitialInviteCode]);

  // Load or generate current user's personal invite code
  useEffect(() => {
    if (!user) {
      setMyInvite(null);
      return;
    }
    let cancelled = false;
    setInviteLoading(true);
    setInviteError(null);
    getOrCreatePartnerInvite(user)
      .then((inv) => {
        if (!cancelled) {
          setMyInvite(inv);
          setInviteLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setInviteError('Unable to load your partnership invite code right now.');
          setInviteLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const partnerSummaries = useMemo(() => {
    if (!user) return [];
    return partnerships.map((p) => getPartnerSummary(p, user.uid));
  }, [partnerships, user]);

  // If the selected partner is removed (by either user), deselect cleanly
  useEffect(() => {
    if (!selectedPartner) return;
    const stillExists = partnerSummaries.some(
      (p) => p.partnershipId === selectedPartner.partnershipId
    );
    if (!stillExists && !partnershipsLoading) {
      onSelectPartner(null);
    }
  }, [partnerSummaries, selectedPartner, partnershipsLoading, onSelectPartner]);

  // Real-time subscription to selected partner's PUBLIC matches only
  useEffect(() => {
    if (!user || !selectedPartner) {
      setPartnerMatches([]);
      setPartnerMatchesLoading(false);
      setPartnerMatchesError(null);
      return;
    }
    setPartnerMatchesLoading(true);
    setPartnerMatchesError(null);
    const unsub = subscribeToPartnerPublicMatches(
      selectedPartner.partnerUid,
      (items) => {
        setPartnerMatches(items);
        setPartnerMatchesError(null);
        setPartnerMatchesLoading(false);
      },
      () => {
        setPartnerMatchesLoading(false);
        setPartnerMatchesError(
          `Unable to load ${selectedPartner.partnerName}'s public matches right now.`
        );
      }
    );
    return unsub;
  }, [user, selectedPartner]);

  // Real-time subscription to selected partner's rivalries
  useEffect(() => {
    if (!user || !selectedPartner) {
      setPartnerRivalries([]);
      setPartnerRivalriesLoading(false);
      setPartnerRivalriesError(null);
      setSelectedPartnerRivalry(null);
      return;
    }
    setPartnerRivalriesLoading(true);
    setPartnerRivalriesError(null);
    setSelectedPartnerRivalry(null);
    const unsub = subscribeToPartnerRivalries(
      selectedPartner.partnerUid,
      (items) => {
        setPartnerRivalries(items);
        setPartnerRivalriesError(null);
        setPartnerRivalriesLoading(false);
      },
      () => {
        setPartnerRivalriesLoading(false);
        setPartnerRivalriesError(
          `Unable to load ${selectedPartner.partnerName}'s rivalries right now.`
        );
      }
    );
    return unsub;
  }, [user, selectedPartner]);

  const activePartnerRivalry = useMemo(() => {
    if (!selectedPartnerRivalry) return null;
    return partnerRivalries.find((r) => r.id === selectedPartnerRivalry.id) || null;
  }, [selectedPartnerRivalry, partnerRivalries]);

  const getPartnerRivalryStats = (r: Rivalry) => {
    const tA = r.teamA.toLowerCase();
    const tB = r.teamB.toLowerCase();

    const rivalryMatches = partnerMatches
      .filter((m) => {
        const mA = m.teamAName.toLowerCase();
        const mB = m.teamBName.toLowerCase();
        return (mA === tA && mB === tB) || (mA === tB && mB === tA);
      })
      .sort((a, b) => (b.createdAtMs || b.updatedAtMs) - (a.createdAtMs || a.updatedAtMs));

    let winsA = 0;
    let winsB = 0;
    let ties = 0;
    let highA = 0;
    let highB = 0;

    rivalryMatches.forEach((m) => {
      if (m.status !== 'completed') return;

      const list = getAllInningsList(m);
      list.forEach(({ innings }) => {
        const team = innings.battingTeam.toLowerCase();
        if (team === tA) highA = Math.max(highA, innings.runs);
        if (team === tB) highB = Math.max(highB, innings.runs);
      });

      if (m.matchOutcome === 'draw' || m.matchOutcome === 'tie') {
        ties++;
        return;
      }
      if (m.matchOutcome === 'no_result' || m.matchOutcome === 'abandoned') {
        return;
      }
      if (!m.innings2) return;

      const totalA = getTeamTotalRuns(m, r.teamA);
      const totalB = getTeamTotalRuns(m, r.teamB);
      if (totalA > totalB) winsA++;
      else if (totalB > totalA) winsB++;
      else ties++;
    });

    return {
      totalPlayed: rivalryMatches.length,
      completedCount: winsA + winsB + ties,
      winsA,
      winsB,
      ties,
      highA,
      highB,
    };
  };

  const partnerLiveMatches = useMemo(
    () => partnerMatches.filter((m) => m.status === 'in_progress'),
    [partnerMatches]
  );

  const partnerCompletedMatches = useMemo(
    () => partnerMatches.filter((m) => m.status === 'completed'),
    [partnerMatches]
  );

  const filteredPartnerHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return partnerCompletedMatches.filter((m) => {
      if (historyFormat !== 'all' && m.format !== historyFormat) return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.teamAName.toLowerCase().includes(q) ||
        m.teamBName.toLowerCase().includes(q) ||
        m.teamAShort.toLowerCase().includes(q) ||
        m.teamBShort.toLowerCase().includes(q) ||
        (m.venue && m.venue.toLowerCase().includes(q))
      );
    });
  }, [partnerCompletedMatches, historySearch, historyFormat]);

  const inviteLink = useMemo(() => {
    if (!myInvite || typeof window === 'undefined') return '';
    return `${window.location.origin}${window.location.pathname}?partner=${encodeURIComponent(myInvite.code)}`;
  }, [myInvite]);

  const handleCopy = async (text: string, type: 'code' | 'link') => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      window.setTimeout(() => setCopiedType((prev) => (prev === type ? null : prev)), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleToggleInviteActive = async () => {
    if (!myInvite || inviteBusy) return;
    setInviteBusy(true);
    setInviteError(null);
    try {
      const updated = await togglePartnerInviteActive(myInvite, !myInvite.isActive);
      setMyInvite(updated);
    } catch {
      setInviteError('Could not update invite status. Please try again.');
    } finally {
      setInviteBusy(false);
    }
  };

  const handleRegenerateInvite = async () => {
    if (!user || inviteBusy) return;
    setInviteBusy(true);
    setInviteError(null);
    try {
      const created = await regeneratePartnerInvite(user, myInvite?.code);
      setMyInvite(created);
    } catch {
      setInviteError('Could not generate a new invite code right now.');
    } finally {
      setInviteBusy(false);
    }
  };

  const handleJoinSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || joining) return;
    const extracted = extractCodeFromInput(joinInput);
    if (!extracted) {
      setJoinError('Enter a partner invite code or paste an invite link.');
      return;
    }

    setJoining(true);
    setJoinError(null);
    setJoinSuccess(null);
    try {
      const { partnership, alreadyConnected } = await joinPartnershipByCode(user, extracted);
      const summary = getPartnerSummary(partnership, user.uid);
      setJoinInput('');
      setJoinSuccess({
        message: alreadyConnected
          ? `You are already partnered with ${summary.partnerName}.`
          : `Connected with ${summary.partnerName}! You can now watch their public matches and co-score live.`,
        partner: summary,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to join partnership right now.';
      setJoinError(msg.startsWith('{') ? 'Unable to join with that code right now.' : msg);
    } finally {
      setJoining(false);
    }
  };

  const handleRemovePartner = async (partnershipId: string) => {
    if (removingId) return;
    setRemovingId(partnershipId);
    try {
      await removePartnership(partnershipId);
      setConfirmRemoveId(null);
      if (selectedPartner?.partnershipId === partnershipId) {
        onSelectPartner(null);
      }
    } catch {
      setJoinError('Could not remove this partnership right now.');
    } finally {
      setRemovingId(null);
    }
  };

  // Signed-out gate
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

        <div className="bg-white dark:bg-[#0B152C] border border-blue-200/80 dark:border-blue-900/50 rounded-2xl p-8 sm:p-10 text-center shadow-sm space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/70 border border-blue-200 dark:border-blue-800 flex items-center justify-center mx-auto">
            <Handshake className="w-6 h-6 text-blue-600 dark:text-blue-400" />
          </div>

          <div className="space-y-2">
            <h1 className="font-display text-2xl font-bold text-[#0A1D3D] dark:text-white">
              Collaborate with Partnership
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
              Sign in to share your Partnership invite link, connect with fellow scorers, browse their public dashboards, rivalries, and history, and co-score live matches together.
            </p>
          </div>

          {joinInput && (
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs font-medium text-amber-900 dark:text-amber-200">
              <span>Invite code detected:</span>
              <span className="font-mono font-bold">{joinInput}</span>
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="min-h-[44px] px-5 py-2.5 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-2"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign in with Google</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="min-h-[44px] px-5 py-2.5 bg-white dark:bg-[#070E20] border border-slate-300 dark:border-slate-700 hover:bg-blue-50 hover:border-blue-800 dark:hover:bg-slate-800 text-[#0A1D3D] dark:text-slate-100 text-sm font-semibold rounded-xl transition-colors"
            >
              Create Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Partner Rivalry Player Comparison View (computed strictly from partner's public matches)
  if (selectedPartner && activePartnerRivalry) {
    return (
      <RivalryComparisonView
        rivalry={activePartnerRivalry}
        matches={partnerMatches}
        loading={partnerMatchesLoading && partnerMatches.length === 0}
        onBack={() => setSelectedPartnerRivalry(null)}
      />
    );
  }

  // Partner Detail Workspace (Dashboard / Live Matches / Match History / Rivalries)
  if (selectedPartner) {
    const totalRuns = partnerMatches.reduce(
      (acc, m) => acc + getAllInningsList(m).reduce((s, e) => s + e.innings.runs, 0),
      0
    );
    const totalWickets = partnerMatches.reduce(
      (acc, m) => acc + getAllInningsList(m).reduce((s, e) => s + e.innings.wickets, 0),
      0
    );
    const connectedDateStr = new Date(selectedPartner.connectedAtMs).toLocaleDateString(
      undefined,
      { month: 'short', day: 'numeric', year: 'numeric' }
    );

    return (
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-4 sm:py-8 pb-24 md:pb-12 space-y-5 sm:space-y-6">
        {/* Partner Workspace Header Card */}
        <div className="bg-white dark:bg-[#0A1735] border border-blue-200/80 dark:border-blue-900/50 rounded-2xl overflow-hidden shadow-xs">
          <div className="p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  onSelectPartner(null);
                  setPartnerTab('dashboard');
                  setSelectedPartnerRivalry(null);
                  setHistorySearch('');
                  setHistoryFormat('all');
                }}
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-blue-700 dark:text-blue-300 hover:underline focus:outline-none"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>All Partners</span>
              </button>

              {confirmRemoveId === selectedPartner.partnershipId ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={removingId === selectedPartner.partnershipId}
                    onClick={() => handleRemovePartner(selectedPartner.partnershipId)}
                    className="min-h-[30px] px-2.5 py-1 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-colors"
                  >
                    {removingId === selectedPartner.partnershipId ? 'Removing...' : 'Confirm Remove'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRemoveId(null)}
                    className="min-h-[30px] px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmRemoveId(selectedPartner.partnershipId)}
                  className="min-h-[32px] px-2.5 py-1 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50/80 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-900/50 border border-red-200/80 dark:border-red-900/60 rounded-lg inline-flex items-center gap-1.5 transition-colors"
                >
                  <UserMinus className="w-3.5 h-3.5" />
                  <span>Leave Partnership</span>
                </button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <PartnerAvatar
                  name={selectedPartner.partnerName}
                  photoURL={selectedPartner.partnerPhotoURL}
                  size="lg"
                />
                <div className="min-w-0">
                  <div className="flex items-center flex-wrap gap-2">
                    <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0A1D3D] dark:text-white truncate">
                      {selectedPartner.partnerName}
                    </h1>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-md bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                      <Handshake className="w-3 h-3" />
                      <span>Partner</span>
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center flex-wrap gap-x-2 gap-y-0.5">
                    <span>Connected {connectedDateStr}</span>
                    <span aria-hidden="true">•</span>
                    <span className="inline-flex items-center gap-1">
                      <Globe className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                      Showing public matches only (private matches are hidden)
                    </span>
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Tab Navigation: Dashboard / Live Matches / Match History / Rivalries */}
          <div
            role="tablist"
            aria-label="Partner Workspace Views"
            className="flex items-center border-t border-blue-100 dark:border-blue-900/50 bg-blue-50/40 dark:bg-[#07122B] px-2 sm:px-4 overflow-x-auto"
          >
            {(
              [
                { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, count: null },
                { id: 'live', label: 'Live Matches', icon: Radio, count: partnerLiveMatches.length },
                {
                  id: 'history',
                  label: 'Match History',
                  icon: History,
                  count: partnerCompletedMatches.length,
                },
                {
                  id: 'rivalries',
                  label: 'Rivalries',
                  icon: Swords,
                  count: partnerRivalries.length,
                },
              ] as const
            ).map((tab) => {
              const isActive = partnerTab === tab.id;
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setPartnerTab(tab.id);
                    setSelectedPartnerRivalry(null);
                  }}
                  className={`relative inline-flex items-center gap-1.5 py-3 px-3.5 sm:px-5 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors focus:outline-none ${
                    isActive
                      ? 'text-blue-700 dark:text-blue-300'
                      : 'text-slate-600 hover:text-[#0A1D3D] dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                  {tab.count !== null && (
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold ${
                        tab.id === 'live' && tab.count > 0
                          ? 'bg-emerald-500 text-white'
                          : 'bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                  {isActive && (
                    <motion.span
                      layoutId="partner-detail-tab-underline"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      className="absolute bottom-0 left-2 right-2 h-[2.5px] bg-blue-600 dark:bg-blue-400 rounded-full"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {partnerMatchesError && (
          <div
            role="alert"
            className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-2xl p-4 flex items-center gap-3 text-xs sm:text-sm text-red-800 dark:text-red-200"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" />
            <p>{partnerMatchesError}</p>
          </div>
        )}

        {/* Tab Panel Content */}
        <AnimatePresence mode="wait" initial={false}>
          {partnerTab === 'dashboard' && (
            <motion.div
              key="partner-tab-dashboard"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.16 }}
              className="space-y-6"
            >
              {/* KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-4">
                <div className="bg-white dark:bg-[#0B1838] border border-blue-200/90 dark:border-blue-900/60 rounded-2xl p-3.5 sm:p-5 shadow-xs">
                  <p className="text-[11px] sm:text-xs font-semibold text-blue-700 dark:text-blue-300">
                    Ongoing Public
                  </p>
                  <p className="mt-1 font-mono text-2xl sm:text-3xl font-extrabold text-[#0A1D3D] dark:text-white tabular-nums">
                    {partnerMatchesLoading && partnerMatches.length === 0
                      ? '—'
                      : partnerLiveMatches.length}
                  </p>
                  <p className="mt-0.5 text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400">
                    Ready to co-score
                  </p>
                </div>

                <div className="bg-white dark:bg-[#0B1838] border border-blue-200/90 dark:border-blue-900/60 rounded-2xl p-3.5 sm:p-5 shadow-xs">
                  <p className="text-[11px] sm:text-xs font-semibold text-blue-700 dark:text-blue-300">
                    Completed Public
                  </p>
                  <p className="mt-1 font-mono text-2xl sm:text-3xl font-extrabold text-[#0A1D3D] dark:text-white tabular-nums">
                    {partnerMatchesLoading && partnerMatches.length === 0
                      ? '—'
                      : partnerCompletedMatches.length}
                  </p>
                  <p className="mt-0.5 text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400">
                    Saved scorecards
                  </p>
                </div>

                <div className="bg-white dark:bg-[#0B1838] border border-blue-200/90 dark:border-blue-900/60 rounded-2xl p-3.5 sm:p-5 shadow-xs">
                  <p className="text-[11px] sm:text-xs font-semibold text-blue-700 dark:text-blue-300">
                    Total Runs
                  </p>
                  <p className="mt-1 font-mono text-2xl sm:text-3xl font-extrabold text-blue-800 dark:text-blue-200 tabular-nums">
                    {partnerMatchesLoading && partnerMatches.length === 0 ? '—' : totalRuns}
                  </p>
                  <p className="mt-0.5 text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400">
                    Across public innings
                  </p>
                </div>

                <div className="bg-white dark:bg-[#0B1838] border border-blue-200/90 dark:border-blue-900/60 rounded-2xl p-3.5 sm:p-5 shadow-xs">
                  <p className="text-[11px] sm:text-xs font-semibold text-blue-700 dark:text-blue-300">
                    Total Wickets
                  </p>
                  <p className="mt-1 font-mono text-2xl sm:text-3xl font-extrabold text-blue-800 dark:text-blue-200 tabular-nums">
                    {partnerMatchesLoading && partnerMatches.length === 0 ? '—' : totalWickets}
                  </p>
                  <p className="mt-0.5 text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400">
                    Public dismissals
                  </p>
                </div>
              </div>

              {/* Ongoing Public Matches */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Radio className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <h2 className="font-display text-base sm:text-xl font-bold text-[#0A1D3D] dark:text-white">
                      Live Matches ({partnerLiveMatches.length})
                    </h2>
                  </div>
                  {partnerLiveMatches.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPartnerTab('live')}
                      className="text-xs sm:text-sm font-semibold text-blue-700 dark:text-blue-300 hover:underline inline-flex items-center gap-1"
                    >
                      <span>View All</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {partnerMatchesLoading && partnerMatches.length === 0 ? (
                  <div className="h-32 bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl animate-pulse" />
                ) : partnerLiveMatches.length > 0 ? (
                  <MatchCardList
                    matches={partnerLiveMatches}
                    resumeLabel="Score Live"
                    clickableCards
                    showVisibilityBadge
                    onOpenMatch={onCoScoreMatch}
                  />
                ) : (
                  <div className="bg-white/90 dark:bg-[#0A1735] border border-blue-100 dark:border-blue-900/50 rounded-2xl p-6 text-center">
                    <p className="text-sm font-semibold text-[#0A1D3D] dark:text-white">
                      No public live matches right now
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      When {selectedPartner.partnerName} starts a public match, it will appear here for live viewing and co-scoring.
                    </p>
                  </div>
                )}
              </section>

              {/* Recent Public Completed Matches */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <h2 className="font-display text-base sm:text-xl font-bold text-[#0A1D3D] dark:text-white">
                      Recent Public Matches
                    </h2>
                  </div>
                  {partnerCompletedMatches.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPartnerTab('history')}
                      className="text-xs sm:text-sm font-semibold text-blue-700 dark:text-blue-300 hover:underline inline-flex items-center gap-1"
                    >
                      <span>Full History</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {partnerMatchesLoading && partnerMatches.length === 0 ? (
                  <div className="h-32 bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl animate-pulse" />
                ) : partnerCompletedMatches.length > 0 ? (
                  <MatchCardList
                    matches={partnerCompletedMatches.slice(0, 4)}
                    clickableCards
                    showVisibilityBadge
                    onOpenMatch={onViewCompletedMatch}
                  />
                ) : (
                  <div className="bg-white/90 dark:bg-[#0A1735] border border-blue-100 dark:border-blue-900/50 rounded-2xl p-6 text-center">
                    <p className="text-sm font-semibold text-[#0A1D3D] dark:text-white">
                      No public completed matches yet
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Completed public matches from {selectedPartner.partnerName} will appear here.
                    </p>
                  </div>
                )}
              </section>

              {/* Partner Team Rivalries Preview */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Swords className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <h2 className="font-display text-base sm:text-xl font-bold text-[#0A1D3D] dark:text-white">
                      Team Rivalries ({partnerRivalries.length})
                    </h2>
                  </div>
                  {partnerRivalries.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPartnerTab('rivalries')}
                      className="text-xs sm:text-sm font-semibold text-blue-700 dark:text-blue-300 hover:underline inline-flex items-center gap-1"
                    >
                      <span>View All</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {partnerRivalriesLoading && partnerRivalries.length === 0 ? (
                  <div className="h-32 bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl animate-pulse" />
                ) : partnerRivalries.length > 0 ? (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {partnerRivalries.slice(0, 2).map((r) => {
                      const stats = getPartnerRivalryStats(r);
                      const displayHeading = getRivalryDisplayHeading(r, partnerMatches);
                      return (
                        <div
                          key={r.id}
                          className="bg-white dark:bg-[#0A1735] border border-blue-200/80 dark:border-blue-900/50 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3 shadow-xs"
                        >
                          <div className="min-w-0">
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                              {stats.totalPlayed} Public Match{stats.totalPlayed !== 1 ? 'es' : ''}
                            </p>
                            <p className="font-display text-sm sm:text-base font-bold text-[#0A1D3D] dark:text-white truncate mt-0.5">
                              {displayHeading}
                            </p>
                            <p className="text-xs font-mono text-slate-600 dark:text-slate-300 mt-1 truncate">
                              {r.teamA}{' '}
                              <span className="font-bold text-blue-700 dark:text-blue-400">{stats.winsA}</span>
                              {' – '}
                              <span className="font-bold text-orange-600 dark:text-orange-400">{stats.winsB}</span>{' '}
                              {r.teamB}
                              {stats.ties > 0 ? ` (${stats.ties} tie${stats.ties > 1 ? 's' : ''})` : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setSelectedPartnerRivalry(r)}
                            className="min-h-[34px] px-3 py-1.5 bg-slate-100 hover:bg-blue-100 hover:text-[#0A1D3D] dark:bg-slate-800 dark:hover:bg-blue-900/60 dark:hover:text-blue-100 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                          >
                            <BarChart3 className="w-3.5 h-3.5" />
                            <span>Stats</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="bg-white/90 dark:bg-[#0A1735] border border-blue-100 dark:border-blue-900/50 rounded-2xl p-6 text-center">
                    <p className="text-sm font-semibold text-[#0A1D3D] dark:text-white">
                      No rivalries tracked yet
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      When {selectedPartner.partnerName} tracks team rivalries, their head-to-head records and top performers will appear here.
                    </p>
                  </div>
                )}
              </section>
            </motion.div>
          )}

          {partnerTab === 'live' && (
            <motion.div
              key="partner-tab-live"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.16 }}
              className="space-y-4"
            >
              <div className="bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-900/60 rounded-2xl px-4 py-3 text-xs sm:text-sm text-blue-900 dark:text-blue-200 flex items-center gap-2.5">
                <Radio className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <p>
                  Click <span className="font-bold">Score Live</span> on any ongoing public match to co-score ball-by-ball with {selectedPartner.partnerName} in real time.
                </p>
              </div>

              {partnerMatchesLoading && partnerMatches.length === 0 ? (
                <div className="space-y-3">
                  {[1, 2].map((n) => (
                    <div
                      key={n}
                      className="h-32 bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl animate-pulse"
                    />
                  ))}
                </div>
              ) : partnerLiveMatches.length > 0 ? (
                <MatchCardList
                  matches={partnerLiveMatches}
                  resumeLabel="Score Live"
                  clickableCards
                  showVisibilityBadge
                  onOpenMatch={onCoScoreMatch}
                />
              ) : (
                <div className="bg-white dark:bg-[#0A1735] border border-blue-200/70 dark:border-blue-900/50 rounded-2xl p-10 text-center space-y-2">
                  <Radio className="w-8 h-8 text-slate-400 mx-auto" />
                  <h2 className="font-display text-lg font-bold text-[#0A1D3D] dark:text-white">
                    No Ongoing Public Matches
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                    {selectedPartner.partnerName} has no public matches currently in progress. Private matches are always hidden.
                  </p>
                </div>
              )}
            </motion.div>
          )}

          {partnerTab === 'history' && (
            <motion.div
              key="partner-tab-history"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.16 }}
              className="space-y-4"
            >
              {/* Search & Format Filter */}
              <div className="bg-white dark:bg-[#0A1735] border border-blue-200/80 dark:border-blue-900/50 rounded-2xl p-3 sm:p-4 flex flex-col sm:flex-row gap-2.5 shadow-xs">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-blue-500 dark:text-blue-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder={`Search ${selectedPartner.partnerName}'s public matches...`}
                    className="w-full pl-9 pr-3.5 py-2 text-xs sm:text-sm bg-blue-50/40 dark:bg-[#07132B] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-blue-200/80 dark:border-blue-900/60 rounded-xl focus:outline-none focus:border-blue-600 dark:focus:border-blue-400"
                  />
                </div>
                <select
                  aria-label="Filter partner history by format"
                  value={historyFormat}
                  onChange={(e) => setHistoryFormat(e.target.value as 'all' | MatchFormat)}
                  className="px-3 py-2 text-xs bg-blue-50/70 dark:bg-blue-950/60 text-blue-900 dark:text-blue-100 border border-blue-200/80 dark:border-blue-900/60 rounded-xl focus:outline-none font-medium"
                >
                  <option value="all">All Formats</option>
                  <option value="T10">T10</option>
                  <option value="T20">T20</option>
                  <option value="ODI">ODI</option>
                  <option value="TEST">Test Match</option>
                  <option value="CUSTOM">Custom</option>
                </select>
              </div>

              {partnerMatchesLoading && partnerMatches.length === 0 ? (
                <div className="space-y-3">
                  {[1, 2].map((n) => (
                    <div
                      key={n}
                      className="h-32 bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl animate-pulse"
                    />
                  ))}
                </div>
              ) : filteredPartnerHistory.length > 0 ? (
                <MatchCardList
                  matches={filteredPartnerHistory}
                  clickableCards
                  showVisibilityBadge
                  onOpenMatch={onViewCompletedMatch}
                />
              ) : (
                <div className="bg-white dark:bg-[#0A1735] border border-blue-200/70 dark:border-blue-900/50 rounded-2xl p-10 text-center space-y-2">
                  <History className="w-8 h-8 text-slate-400 mx-auto" />
                  <h2 className="font-display text-lg font-bold text-[#0A1D3D] dark:text-white">
                    {partnerCompletedMatches.length === 0
                      ? 'No Public Completed Matches'
                      : 'No Matches Fit Your Search'}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                    {partnerCompletedMatches.length === 0
                      ? `${selectedPartner.partnerName} has no public finished matches yet.`
                      : 'Try clearing your search or selecting another format.'}
                  </p>
                </div>
              )}
            </motion.div>
          )}

          {partnerTab === 'rivalries' && (
            <motion.div
              key="partner-tab-rivalries"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.16 }}
              className="space-y-4"
            >
              <div className="bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-900/60 rounded-2xl px-4 py-3 text-xs sm:text-sm text-blue-900 dark:text-blue-200 flex items-center gap-2.5">
                <Swords className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <p>
                  Viewing {selectedPartner.partnerName}&apos;s tracked rivalries. Head-to-head records and player comparisons reflect public matches only.
                </p>
              </div>

              {partnerRivalriesError && (
                <div
                  role="alert"
                  className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-2xl p-4 flex items-center gap-3 text-xs sm:text-sm text-red-800 dark:text-red-200"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" />
                  <p>{partnerRivalriesError}</p>
                </div>
              )}

              {partnerRivalriesLoading && partnerRivalries.length === 0 ? (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
                  {[1, 2].map((n) => (
                    <div
                      key={n}
                      className="h-64 bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl animate-pulse"
                    />
                  ))}
                </div>
              ) : partnerRivalries.length > 0 ? (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
                  {partnerRivalries.map((r) => {
                    const stats = getPartnerRivalryStats(r);
                    const displayHeading = getRivalryDisplayHeading(r, partnerMatches);
                    const totalGames = stats.completedCount || 1;
                    const winPctA = Math.round((stats.winsA / totalGames) * 100);
                    const winPctB = Math.round((stats.winsB / totalGames) * 100);

                    return (
                      <div
                        key={r.id}
                        className="bg-white dark:bg-[#0A1735] border border-blue-200/80 dark:border-blue-900/50 rounded-2xl p-4 sm:p-6 flex flex-col justify-between gap-4 sm:gap-5 shadow-xs hover:border-blue-300 dark:hover:border-blue-700 transition-colors"
                      >
                        <div className="space-y-3.5 sm:space-y-4">
                          <div>
                            <span className="text-[10px] sm:text-[11px] font-semibold tracking-wider uppercase text-blue-700 dark:text-blue-300">
                              {stats.totalPlayed} Public Match{stats.totalPlayed !== 1 ? 'es' : ''} Recorded
                            </span>
                            <h3 className="font-display text-base sm:text-xl font-bold text-[#0A1D3D] dark:text-white mt-0.5">
                              {displayHeading}
                            </h3>
                            {r.description && (
                              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-1">
                                {r.description}
                              </p>
                            )}
                          </div>

                          <div className="bg-blue-50/50 dark:bg-[#07132B] border border-blue-100 dark:border-blue-900/50 rounded-xl p-3 sm:p-4 space-y-2.5 sm:space-y-3">
                            <div className="grid grid-cols-2 gap-3 sm:gap-4">
                              <div className="space-y-0.5 sm:space-y-1">
                                <p className="font-display text-xs sm:text-base font-bold text-[#0A1D3D] dark:text-white truncate">
                                  {r.teamA}
                                </p>
                                <p className="font-mono text-xl sm:text-2xl font-black text-blue-700 dark:text-blue-400 tabular-nums">
                                  {stats.winsA}{' '}
                                  <span className="text-[11px] sm:text-xs font-normal text-slate-500">wins</span>
                                </p>
                                <p className="text-[10px] sm:text-[11px] text-slate-500 font-mono">
                                  High: {stats.highA || '—'}
                                </p>
                              </div>

                              <div className="space-y-0.5 sm:space-y-1 text-right">
                                <p className="font-display text-xs sm:text-base font-bold text-[#0A1D3D] dark:text-white truncate">
                                  {r.teamB}
                                </p>
                                <p className="font-mono text-xl sm:text-2xl font-black text-orange-600 dark:text-orange-400 tabular-nums">
                                  {stats.winsB}{' '}
                                  <span className="text-[11px] sm:text-xs font-normal text-slate-500">wins</span>
                                </p>
                                <p className="text-[10px] sm:text-[11px] text-slate-500 font-mono">
                                  High: {stats.highB || '—'}
                                </p>
                              </div>
                            </div>

                            {stats.completedCount > 0 ? (
                              <div className="space-y-1">
                                <div className="h-2.5 w-full bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden flex">
                                  <div
                                    style={{ width: `${winPctA}%` }}
                                    className="bg-blue-600 dark:bg-blue-500 transition-all duration-300"
                                    title={`${r.teamA}: ${winPctA}%`}
                                  />
                                  <div
                                    style={{ width: `${winPctB}%` }}
                                    className="bg-orange-500 dark:bg-orange-400 transition-all duration-300"
                                    title={`${r.teamB}: ${winPctB}%`}
                                  />
                                </div>
                                <div className="flex justify-between text-[10px] font-mono">
                                  <span className="font-semibold text-blue-700 dark:text-blue-400">{winPctA}%</span>
                                  {stats.ties > 0 && (
                                    <span className="text-slate-500 dark:text-slate-400">
                                      {stats.ties} tie{stats.ties > 1 ? 's' : ''}
                                    </span>
                                  )}
                                  <span className="font-semibold text-orange-600 dark:text-orange-400">{winPctB}%</span>
                                </div>
                              </div>
                            ) : (
                              <p className="text-[11px] text-slate-400 dark:text-slate-500 text-center">
                                No completed public matches recorded yet between these teams.
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="pt-3 sm:pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2.5 sm:gap-3">
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            Public head-to-head
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedPartnerRivalry(r)}
                            className="min-h-[36px] sm:min-h-[38px] px-3.5 sm:px-4 py-1.5 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-[11px] sm:text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs"
                          >
                            <BarChart3 className="w-3.5 h-3.5" />
                            <span>Player Comparison</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="bg-white dark:bg-[#0A1735] border border-blue-200/70 dark:border-blue-900/50 rounded-2xl p-10 text-center space-y-2">
                  <Swords className="w-8 h-8 text-slate-400 mx-auto" />
                  <h2 className="font-display text-lg font-bold text-[#0A1D3D] dark:text-white">
                    No Rivalries Tracked Yet
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                    {selectedPartner.partnerName} hasn&apos;t created any team rivalries yet.
                  </p>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  // Main Partnership Directory & Invite/Join Hub
  return (
    <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-4 sm:py-8 pb-24 md:pb-12 space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="space-y-1.5">
        <button
          type="button"
          onClick={onBack}
          aria-label="Go back"
          title="Go back"
          className="mb-1 p-1.5 -ml-1.5 bg-transparent border-0 inline-flex items-center justify-center text-black hover:text-slate-600 dark:text-white dark:hover:text-slate-300 transition-colors focus:outline-none"
        >
          <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>
        <div className="flex items-center gap-2.5">
          <Handshake className="w-6 h-6 sm:w-7 sm:h-7 text-blue-600 dark:text-blue-400 shrink-0" />
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0A1D3D] dark:text-white">
            Partnership
          </h1>
        </div>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
          Share your invite code so collaborators can join your scoring repository, watch your public matches, and co-score live. Click any partner below to view their dashboard, live matches, match history, and rivalries.
        </p>
      </div>

      {/* Invite + Join GitHub-style Collaboration Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        {/* Card 1: Your Partnership Invite */}
        <div className="bg-white dark:bg-[#0A1735] border border-blue-200/80 dark:border-blue-900/50 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-[#0A1D3D] dark:text-white flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Invite a Partner</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Share this code or link so another scorer can join you as a partner.
                </p>
              </div>
              {myInvite && (
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border shrink-0 ${
                    myInvite.isActive
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                      : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                  }`}
                >
                  {myInvite.isActive ? 'Accepting Joins' : 'Paused'}
                </span>
              )}
            </div>

            {inviteLoading && !myInvite ? (
              <div className="h-14 rounded-xl bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
            ) : myInvite ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-blue-50/70 dark:bg-[#07132B] border border-blue-200/80 dark:border-blue-900/60">
                  <span className="font-mono text-base sm:text-lg font-bold tracking-wider text-[#0A1D3D] dark:text-white select-all">
                    {myInvite.code}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopy(myInvite.code, 'code')}
                      className="min-h-[34px] px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0B1838] hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-blue-200 dark:border-blue-800 text-xs font-semibold text-blue-800 dark:text-blue-200 inline-flex items-center gap-1 transition-colors"
                    >
                      {copiedType === 'code' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Code</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy(inviteLink, 'link')}
                      className="min-h-[34px] px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                    >
                      {copiedType === 'link' ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Link Copied</span>
                        </>
                      ) : (
                        <>
                          <Link2 className="w-3.5 h-3.5" />
                          <span>Copy Link</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={inviteBusy}
                    onClick={handleToggleInviteActive}
                    className="min-h-[34px] px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-60 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors"
                  >
                    {myInvite.isActive ? (
                      <>
                        <PauseCircle className="w-3.5 h-3.5" />
                        <span>Pause Invite</span>
                      </>
                    ) : (
                      <>
                        <PlayCircle className="w-3.5 h-3.5" />
                        <span>Resume Invite</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={inviteBusy}
                    onClick={handleRegenerateInvite}
                    className="min-h-[34px] px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-60 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${inviteBusy ? 'animate-spin' : ''}`} />
                    <span>Regenerate Code</span>
                  </button>
                </div>
              </div>
            ) : null}

            {inviteError && (
              <p className="text-xs text-red-600 dark:text-red-400 font-medium">{inviteError}</p>
            )}
          </div>

          <div className="pt-3 border-t border-blue-100 dark:border-blue-900/40 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <Lock className="w-3.5 h-3.5 shrink-0 text-slate-400" />
            <span>
              Matches marked <strong className="text-slate-700 dark:text-slate-200">Private</strong> are strictly hidden from all partners.
            </span>
          </div>
        </div>

        {/* Card 2: Join via Invite Code */}
        <div className="bg-white dark:bg-[#0A1735] border border-blue-200/80 dark:border-blue-900/50 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-[#0A1D3D] dark:text-white flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Join a Partnership</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Paste a friend&apos;s invite code or link to connect and co-score their public live matches.
              </p>
            </div>

            <form onSubmit={handleJoinSubmit} className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={joinInput}
                  onChange={(e) => {
                    setJoinInput(e.target.value);
                    if (joinError) setJoinError(null);
                    if (joinSuccess) setJoinSuccess(null);
                  }}
                  placeholder="Enter invite code (e.g. PAV-7K3M9X)"
                  aria-label="Partner invite code or link"
                  className="flex-1 min-w-0 px-3.5 py-2.5 text-sm font-mono bg-white dark:bg-[#070E20] text-slate-900 dark:text-white placeholder:font-sans placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-700 dark:focus:border-blue-400"
                />
                <button
                  type="submit"
                  disabled={joining || !joinInput.trim()}
                  className="min-h-[42px] px-5 py-2.5 bg-amber-400 hover:bg-amber-300 dark:bg-amber-400 dark:hover:bg-amber-300 disabled:opacity-55 disabled:cursor-not-allowed text-slate-950 font-bold text-xs sm:text-sm rounded-xl shadow-xs transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{joining ? 'Joining...' : 'Join Partnership'}</span>
                </button>
              </div>

              {joinError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{joinError}</span>
                </div>
              )}

              {joinSuccess && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>{joinSuccess.message}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectPartner(joinSuccess.partner);
                      setPartnerTab('dashboard');
                      setJoinSuccess(null);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold whitespace-nowrap shrink-0"
                  >
                    Open
                  </button>
                </div>
              )}
            </form>
          </div>

          <div className="pt-3 border-t border-blue-100 dark:border-blue-900/40 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <Globe className="w-3.5 h-3.5 shrink-0 text-blue-500" />
            <span>
              Partnerships are mutual — both scorers can browse each other&apos;s public matches here.
            </span>
          </div>
        </div>
      </div>

      {/* Connected Partners Directory */}
      <section aria-labelledby="partners-list-heading" className="space-y-3 sm:space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600 dark:text-blue-400 shrink-0" />
            <h2
              id="partners-list-heading"
              className="font-display text-lg sm:text-xl font-bold text-[#0A1D3D] dark:text-white"
            >
              Your Partners
            </h2>
            <span className="text-xs font-mono font-bold text-slate-500 dark:text-slate-400">
              ({partnerSummaries.length})
            </span>
          </div>
        </div>

        {partnershipsError && (
          <div
            role="alert"
            className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-2xl p-4 flex items-center gap-3 text-xs sm:text-sm text-red-800 dark:text-red-200"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" />
            <p>{partnershipsError}</p>
          </div>
        )}

        {partnershipsLoading && partnerSummaries.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
            {[1, 2].map((n) => (
              <div
                key={n}
                className="h-24 bg-white dark:bg-[#0A1735] border border-blue-100 dark:border-blue-900/50 rounded-2xl animate-pulse"
              />
            ))}
          </div>
        ) : partnerSummaries.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
            {partnerSummaries.map((partner) => {
              const dateStr = new Date(partner.connectedAtMs).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              });
              const isConfirming = confirmRemoveId === partner.partnershipId;

              return (
                <div
                  key={partner.partnershipId}
                  onClick={() => {
                    onSelectPartner(partner);
                    setPartnerTab('dashboard');
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectPartner(partner);
                      setPartnerTab('dashboard');
                    }
                  }}
                  className="group bg-white dark:bg-[#0A1735] border border-blue-200/80 dark:border-blue-900/50 hover:border-blue-500 dark:hover:border-blue-500 rounded-2xl p-4 sm:p-5 shadow-xs hover:shadow-md transition-all cursor-pointer flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <PartnerAvatar
                      name={partner.partnerName}
                      photoURL={partner.partnerPhotoURL}
                    />
                    <div className="min-w-0">
                      <p className="font-display text-sm sm:text-base font-bold text-[#0A1D3D] dark:text-white group-hover:text-blue-700 dark:group-hover:text-blue-300 truncate transition-colors">
                        {partner.partnerName}
                      </p>
                      <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        Connected {dateStr} • Dashboard, Live, History &amp; Rivalries
                      </p>
                    </div>
                  </div>

                  <div
                    className="flex items-center gap-1.5 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {isConfirming ? (
                      <>
                        <button
                          type="button"
                          disabled={removingId === partner.partnershipId}
                          onClick={() => handleRemovePartner(partner.partnershipId)}
                          className="min-h-[30px] px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold rounded-lg transition-colors"
                        >
                          {removingId === partner.partnershipId ? '...' : 'Remove'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveId(null)}
                          className="min-h-[30px] px-2 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-medium rounded-lg"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          aria-label={`Remove ${partner.partnerName} from partners`}
                          title="Remove partner"
                          onClick={() => setConfirmRemoveId(partner.partnershipId)}
                          className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/50 transition-colors"
                        >
                          <UserMinus className="w-4 h-4" />
                        </button>
                        <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-transform group-hover:translate-x-0.5" />
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-white/90 dark:bg-[#0A1735] border border-blue-100 dark:border-blue-900/50 rounded-2xl p-8 sm:p-10 text-center space-y-2 shadow-xs">
            <Handshake className="w-9 h-9 text-blue-400 dark:text-blue-500 mx-auto" />
            <h3 className="font-display text-base sm:text-lg font-bold text-[#0A1D3D] dark:text-white">
              No partners connected yet
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Share your invite code above or paste a friend&apos;s code to connect. Once linked, click any partner here to explore their public matches and co-score live.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
