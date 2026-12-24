import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Crown,
  Languages,
  Loader2,
  Lock,
  MessageSquareText,
  RotateCcw,
  RotateCw,
  Sparkles,
} from 'lucide-react';
import {
  BallEvent,
  CommentaryEntry,
  CommentaryEventType,
  CricketMatch,
  InningsData,
  InningsNumber,
} from '../types/cricket';
import { buildCommentaryPayload } from '../utils/commentaryStats';
import {
  COMMENTARY_LANGUAGES,
  getSavedCommentaryLanguage,
  saveCommentaryLanguage,
} from '../utils/commentaryLanguages';
import { buildEndOfOverSummaries, EndOfOverSummary } from '../utils/overSummaries';
import {
  deleteLocalCommentary,
  deleteMatchCommentary,
  getCommentaryEntryId,
  loadLocalCommentary,
  saveLocalCommentary,
  saveMatchCommentary,
  subscribeMatchCommentary,
} from '../services/commentaryService';
import { setMatchAiEnabledInFirestore } from '../services/matchService';
import { getAuthorizedJsonHeaders, useSubscriptionAccess } from '../utils/admin';

const AUTO_TOGGLE_STORAGE_KEY = 'pavilion_ai_commentary_auto';
const INITIAL_VISIBLE_ITEMS = 6;
const BATTER_MILESTONES = [300, 250, 200, 150, 100, 50] as const;

const DEMO_BLUR_COMMENTARY_ENTRIES: CommentaryEntry[] = [
  {
    id: 'demo-blur-1',
    matchId: 'demo',
    ownerId: 'demo',
    inningsNumber: 1,
    ballId: 'b1',
    overDisplay: '14.3',
    ballLabel: '4',
    eventType: 'boundary',
    text: 'Crisp crack of willow! Driven delightfully through the covers for a boundary, pure class from the batter.',
    createdAtMs: Date.now() - 30000,
  },
  {
    id: 'demo-blur-2',
    matchId: 'demo',
    ownerId: 'demo',
    inningsNumber: 1,
    ballId: 'b2',
    overDisplay: '14.2',
    ballLabel: 'W',
    eventType: 'wicket',
    text: 'Gone! Up goes the finger and the bowling dugout erupts! Brilliant deception through the air to break the partnership.',
    createdAtMs: Date.now() - 60000,
  },
  {
    id: 'demo-blur-3',
    matchId: 'demo',
    ownerId: 'demo',
    inningsNumber: 1,
    ballId: 'b3',
    overDisplay: '14.1',
    ballLabel: '0',
    eventType: 'dot',
    text: 'Tight probing line outside off stump, defended solidly right onto the pitch without any fuss.',
    createdAtMs: Date.now() - 90000,
  },
];

interface AICommentaryPanelProps {
  match: CricketMatch;
  innings: InningsData;
  allMatches: CricketMatch[];
  readOnly?: boolean;
  isSharedView?: boolean;
  isPartnerView?: boolean;
  canWrite?: boolean;
  onUndoBall?: () => void;
  onOpenSubscription?: () => void;
}

interface PendingError {
  entryId: string;
  message: string;
  inningsNumber: InningsNumber;
  ball: BallEvent;
  snapshotMatch: CricketMatch;
  snapshotInnings: InningsData;
}

interface BallBadgeMeta {
  milestones: string[];
  isSix: boolean;
  isFour: boolean;
  isWicket: boolean;
  isRetiredHurt: boolean;
  isExtra: boolean;
}

type FeedItem =
  | {
      kind: 'over-summary';
      key: string;
      overIndex: number;
      summary: EndOfOverSummary;
    }
  | {
      kind: 'commentary';
      key: string;
      overIndex: number;
      entry: CommentaryEntry;
    };

function parseOverIndex(overDisplay: string): number {
  const dotIdx = overDisplay.indexOf('.');
  const raw = dotIdx >= 0 ? overDisplay.slice(0, dotIdx) : overDisplay;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function getBallChipClass(meta: {
  isRetiredHurt?: boolean;
  isWicket?: boolean;
  isSix?: boolean;
  isFour?: boolean;
  isExtra?: boolean;
}): string {
  if (meta.isRetiredHurt) {
    return 'bg-amber-500 text-white shadow-xs';
  }
  if (meta.isWicket) {
    return 'bg-red-600 text-white shadow-xs';
  }
  if (meta.isSix) {
    return 'bg-emerald-600 text-white shadow-xs';
  }
  if (meta.isFour) {
    return 'bg-blue-600 text-white shadow-xs';
  }
  if (meta.isExtra) {
    return 'bg-orange-500 text-white shadow-xs';
  }
  return 'bg-slate-200/90 dark:bg-slate-800 text-slate-800 dark:text-slate-100';
}

function getBallEventChipClass(ball: BallEvent): string {
  const isRetiredHurt = ball.isWicket && ball.dismissalType === 'retired_hurt';
  const isWicket = ball.isWicket && !isRetiredHurt;
  const isSix = ball.batsmanRuns === 6 && ball.extraType === 'none';
  const isFour = ball.batsmanRuns === 4 && ball.extraType === 'none';
  const isExtra = ball.extraType !== 'none';
  return getBallChipClass({ isRetiredHurt, isWicket, isSix, isFour, isExtra });
}

function getEntryChipMeta(
  entry: CommentaryEntry,
  ballMeta?: BallBadgeMeta
): {
  isRetiredHurt: boolean;
  isWicket: boolean;
  isSix: boolean;
  isFour: boolean;
  isExtra: boolean;
} {
  if (ballMeta) {
    return {
      isRetiredHurt: ballMeta.isRetiredHurt,
      isWicket: ballMeta.isWicket,
      isSix: ballMeta.isSix,
      isFour: ballMeta.isFour,
      isExtra: ballMeta.isExtra,
    };
  }
  const lower = entry.ballLabel.trim().toLowerCase();
  const isRetiredHurt = lower.includes('rh') || lower.includes('ret');
  const isWicket = !isRetiredHurt && (entry.eventType === 'wicket' || lower === 'w' || lower.includes('w'));
  const isSix = lower === '6';
  const isFour = lower === '4';
  const isExtra = entry.eventType === 'extra' || lower.includes('wd') || lower.includes('nb') || lower.endsWith('b');
  return { isRetiredHurt, isWicket, isSix, isFour, isExtra };
}

function getMilestoneBadgeClass(badge: string): string {
  if (badge === 'HAT-TRICK' || badge.endsWith('W')) {
    return 'bg-purple-600 text-white';
  }
  if (badge === '100' || badge === '150' || badge === '200' || badge === '250' || badge === '300') {
    return 'bg-amber-500 text-slate-950';
  }
  return 'bg-amber-400 text-slate-950';
}

function getEntryRowHighlightClass(
  eventType: CommentaryEventType,
  meta: { isWicket: boolean; isRetiredHurt: boolean; isSix: boolean; isFour: boolean },
  milestones: string[],
  isLatest: boolean
): string {
  if (milestones.length > 0 || eventType === 'milestone') {
    return 'bg-amber-50/75 dark:bg-amber-950/25 border-l-4 border-l-amber-500';
  }
  if (meta.isWicket) {
    return 'bg-red-50/65 dark:bg-red-950/25 border-l-4 border-l-red-600';
  }
  if (meta.isRetiredHurt) {
    return 'bg-amber-50/55 dark:bg-amber-950/20 border-l-4 border-l-amber-500';
  }
  if (meta.isSix) {
    return 'bg-emerald-50/60 dark:bg-emerald-950/20 border-l-4 border-l-emerald-600';
  }
  if (meta.isFour) {
    return 'bg-blue-50/65 dark:bg-blue-950/25 border-l-4 border-l-blue-600';
  }
  return isLatest ? 'bg-blue-50/30 dark:bg-[#0A1735]/55' : '';
}

/**
 * Replays innings.balls to attach exact delivery flags and milestone badges
 * (50, 100, 150, 200, 250, 300, 3W, 5W, Hat-trick) so badges stay accurate in
 * every commentary language.
 */
function buildBallMetaMap(balls: BallEvent[]): Map<string, BallBadgeMeta> {
  const map = new Map<string, BallBadgeMeta>();
  const batterRuns = new Map<string, number>();
  const bowlerWickets = new Map<string, number>();
  const bowlerRecentWicketStreak = new Map<string, number>();

  for (const ball of balls) {
    const isRetiredHurt = ball.isWicket && ball.dismissalType === 'retired_hurt';
    const isRetirement =
      ball.dismissalType === 'retired_hurt' || ball.dismissalType === 'retired_out';
    const isWicket = ball.isWicket && !isRetiredHurt;
    const isSix = ball.batsmanRuns === 6 && ball.extraType === 'none';
    const isFour = ball.batsmanRuns === 4 && ball.extraType === 'none';
    const isExtra = ball.extraType !== 'none';
    const milestones: string[] = [];

    if (!isRetirement) {
      const prevBat = batterRuns.get(ball.strikerId) ?? 0;
      const nextBat = prevBat + ball.batsmanRuns;
      batterRuns.set(ball.strikerId, nextBat);

      for (const threshold of BATTER_MILESTONES) {
        if (prevBat < threshold && nextBat >= threshold) {
          milestones.push(String(threshold));
          break;
        }
      }

      const prevBowlerWkts = bowlerWickets.get(ball.bowlerId) ?? 0;
      const bowlerCreditWicket = ball.isWicket && ball.dismissalType !== 'run_out';
      if (bowlerCreditWicket) {
        const nextBowlerWkts = prevBowlerWkts + 1;
        bowlerWickets.set(ball.bowlerId, nextBowlerWkts);
        if (nextBowlerWkts === 3 || nextBowlerWkts === 5) {
          milestones.push(`${nextBowlerWkts}W`);
        }
        const streak = (bowlerRecentWicketStreak.get(ball.bowlerId) ?? 0) + 1;
        bowlerRecentWicketStreak.set(ball.bowlerId, streak);
        if (streak === 3) {
          milestones.push('HAT-TRICK');
        }
      } else if (ball.isLegal) {
        bowlerRecentWicketStreak.set(ball.bowlerId, 0);
      }
    }

    map.set(ball.id, {
      milestones,
      isSix,
      isFour,
      isWicket,
      isRetiredHurt,
      isExtra,
    });
  }

  return map;
}

export function AICommentaryPanel({
  match,
  innings,
  allMatches,
  readOnly = false,
  isSharedView = false,
  isPartnerView = false,
  canWrite = false,
  onUndoBall,
  onOpenSubscription,
}: AICommentaryPanelProps) {
  const { user, isPro } = useSubscriptionAccess();
  const isCloudMatch = match.ownerId !== 'local' && Boolean(match.ownerId);
  const isSpectatorView = !isPartnerView && Boolean(readOnly || isSharedView);
  const isMatchAiEnabled = Boolean(match.aiEnabled);
  const canReadCloudCommentary = isPro || (isSpectatorView && isMatchAiEnabled);
  const markedAiMatchRef = useRef<Set<string>>(new Set());
  const inningsNumber: InningsNumber = innings.inningsNumber ?? match.currentInnings;

  const [entries, setEntries] = useState<CommentaryEntry[]>(() =>
    !isCloudMatch && isPro ? loadLocalCommentary(match.id) : []
  );
  const [autoEnabled, setAutoEnabled] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(AUTO_TOGGLE_STORAGE_KEY);
      return saved !== 'false';
    } catch {
      return true;
    }
  });
  const [language, setLanguage] = useState<string>(() => getSavedCommentaryLanguage());
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [pendingEntryIds, setPendingEntryIds] = useState<string[]>([]);
  const [errorState, setErrorState] = useState<PendingError | null>(null);
  const [showAll, setShowAll] = useState(false);

  const langMenuRef = useRef<HTMLDivElement>(null);
  const allMatchesRef = useRef(allMatches);
  allMatchesRef.current = allMatches;

  const languageRef = useRef(language);
  languageRef.current = language;

  const inFlightSetRef = useRef<Set<string>>(new Set());
  const prevTrackerRef = useRef<{
    matchId: string;
    inningsNumber: InningsNumber;
    ballIds: string[];
  } | null>(null);

  const toggleAuto = () => {
    setAutoEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(AUTO_TOGGLE_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleLanguageChange = (nextLang: string) => {
    setLanguage(nextLang);
    saveCommentaryLanguage(nextLang);
    setLangMenuOpen(false);
  };

  useEffect(() => {
    if (!langMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(event.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLangMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [langMenuOpen]);

  // Sync AI-enabled broadcast flag onto matches owned by a Pro/Admin scorer
  useEffect(() => {
    if (!isCloudMatch || !isPro || !user || readOnly || !canWrite) return;
    if (match.ownerId !== user.uid || match.aiEnabled === true) return;
    if (markedAiMatchRef.current.has(match.id)) return;
    markedAiMatchRef.current.add(match.id);
    void setMatchAiEnabledInFirestore(match.id, true).catch(() => {
      markedAiMatchRef.current.delete(match.id);
    });
  }, [isCloudMatch, isPro, user, readOnly, canWrite, match.id, match.ownerId, match.aiEnabled]);

  // Subscribe to saved commentary for Pro/Admin users OR non-partner spectators on a Pro-enabled shared match
  useEffect(() => {
    setErrorState(null);
    setPendingEntryIds([]);
    inFlightSetRef.current.clear();

    if (!isCloudMatch) {
      setEntries(isPro ? loadLocalCommentary(match.id) : []);
      return;
    }

    if (!canReadCloudCommentary) {
      setEntries([]);
      return;
    }

    const unsubscribe = subscribeMatchCommentary(
      match.id,
      (cloudEntries) => {
        setEntries(cloudEntries);
      },
      () => {
        // Surface silently if empty spectator/offline; actual write errors show inline
      }
    );

    return () => {
      unsubscribe();
    };
  }, [match.id, isCloudMatch, isPro, canReadCloudCommentary]);

  const requestCommentaryForBall = useCallback(
    async (
      targetMatch: CricketMatch,
      targetInnings: InningsData,
      targetInningsNum: InningsNumber,
      ball: BallEvent
    ) => {
      const entryId = getCommentaryEntryId(targetInningsNum, ball.id);
      if (inFlightSetRef.current.has(entryId)) return;

      inFlightSetRef.current.add(entryId);
      setPendingEntryIds((prev) => (prev.includes(entryId) ? prev : [...prev, entryId]));
      setErrorState((prev) => (prev?.entryId === entryId ? null : prev));

      try {
        const built = buildCommentaryPayload(
          targetMatch,
          targetInnings,
          ball,
          allMatchesRef.current
        );

        const authHeaders = await getAuthorizedJsonHeaders();
        const response = await fetch('/api/commentary', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            facts: built.facts,
            language: languageRef.current,
          }),
        });

        const rawText = await response.text();
        let data: { text?: string; error?: string } = {};
        let isJson = false;
        if (rawText) {
          try {
            const parsed = JSON.parse(rawText) as unknown;
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
              data = parsed as typeof data;
              isJson = true;
            }
          } catch {
            isJson = false;
          }
        }

        if (!response.ok || !data.text) {
          if (data.error) {
            throw new Error(data.error);
          }
          const snippet = !isJson
            ? rawText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120)
            : '';
          throw new Error(
            `AI commentary request failed (HTTP ${response.status}${snippet ? `: ${snippet}` : ''}).`
          );
        }

        const entry: CommentaryEntry = {
          id: entryId,
          matchId: targetMatch.id,
          ownerId: targetMatch.ownerId || 'local',
          inningsNumber: targetInningsNum,
          ballId: ball.id,
          overDisplay: built.overDisplay,
          ballLabel: ball.label,
          eventType: built.eventType,
          text: data.text.trim(),
          createdAtMs: Date.now(),
        };

        if (targetMatch.ownerId !== 'local' && targetMatch.ownerId) {
          await saveMatchCommentary(entry);
        } else {
          const updated = saveLocalCommentary(entry);
          setEntries(updated);
        }
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to generate AI commentary right now. Tap Retry to try again.';
        setErrorState({
          entryId,
          message,
          inningsNumber: targetInningsNum,
          ball,
          snapshotMatch: targetMatch,
          snapshotInnings: targetInnings,
        });
      } finally {
        inFlightSetRef.current.delete(entryId);
        setPendingEntryIds((prev) => prev.filter((id) => id !== entryId));
      }
    },
    []
  );

  // Detect newly bowled balls and undone balls cleanly without re-generating historical balls on mount
  useEffect(() => {
    const currentBallIds = innings.balls.map((b) => b.id);
    const prev = prevTrackerRef.current;

    if (!prev || prev.matchId !== match.id || prev.inningsNumber !== inningsNumber) {
      prevTrackerRef.current = {
        matchId: match.id,
        inningsNumber,
        ballIds: currentBallIds,
      };
      return;
    }

    const prevLen = prev.ballIds.length;
    const currLen = currentBallIds.length;

    if (currLen < prevLen && !readOnly && canWrite) {
      const currentSet = new Set(currentBallIds);
      const removedIds = prev.ballIds.filter((id) => !currentSet.has(id));
      removedIds.forEach((removedBallId) => {
        const entryId = getCommentaryEntryId(inningsNumber, removedBallId);
        setErrorState((e) => (e?.entryId === entryId ? null : e));
        if (isCloudMatch) {
          void deleteMatchCommentary(match.id, inningsNumber, removedBallId).catch(() => {
            // Ignore missing-doc deletion errors
          });
        } else {
          setEntries(deleteLocalCommentary(match.id, entryId));
        }
      });
    } else if (
      currLen > prevLen &&
      !readOnly &&
      canWrite &&
      isPro &&
      autoEnabled &&
      match.status === 'in_progress'
    ) {
      const prevSet = new Set(prev.ballIds);
      const addedBalls = innings.balls.filter((b) => !prevSet.has(b.id));
      addedBalls.forEach((addedBall) => {
        void requestCommentaryForBall(match, innings, inningsNumber, addedBall);
      });
    }

    prevTrackerRef.current = {
      matchId: match.id,
      inningsNumber,
      ballIds: currentBallIds,
    };
  }, [
    match,
    innings,
    inningsNumber,
    readOnly,
    canWrite,
    isPro,
    autoEnabled,
    isCloudMatch,
    requestCommentaryForBall,
  ]);

  const ballMetaMap = useMemo(() => buildBallMetaMap(innings.balls), [innings.balls]);

  const overSummaries = useMemo(
    () => buildEndOfOverSummaries(match, innings),
    [match, innings]
  );

  const inningsEntries = useMemo(() => {
    return entries
      .filter((e) => e.inningsNumber === inningsNumber)
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [entries, inningsNumber]);

  // Interleave End-of-Over summaries directly at the top of each completed over inside the commentary feed
  const feedItems = useMemo<FeedItem[]>(() => {
    const summaryByOver = new Map<number, EndOfOverSummary>();
    overSummaries.forEach((s) => summaryByOver.set(s.overNumberZeroBased, s));

    const entriesByOver = new Map<number, CommentaryEntry[]>();
    inningsEntries.forEach((entry) => {
      const overIdx = parseOverIndex(entry.overDisplay);
      const list = entriesByOver.get(overIdx) ?? [];
      list.push(entry);
      entriesByOver.set(overIdx, list);
    });

    const overIndices = new Set<number>([
      ...summaryByOver.keys(),
      ...entriesByOver.keys(),
    ]);
    const sortedOvers = Array.from(overIndices).sort((a, b) => b - a);

    const items: FeedItem[] = [];
    for (const overIdx of sortedOvers) {
      const summary = summaryByOver.get(overIdx);
      if (summary) {
        items.push({
          kind: 'over-summary',
          key: `over-summary-${inningsNumber}-${overIdx}`,
          overIndex: overIdx,
          summary,
        });
      }
      const list = entriesByOver.get(overIdx) ?? [];
      for (const entry of list) {
        items.push({
          kind: 'commentary',
          key: entry.id,
          overIndex: overIdx,
          entry,
        });
      }
    }
    return items;
  }, [overSummaries, inningsEntries, inningsNumber]);

  const canViewCommentary =
    isPro || (isSpectatorView && (isMatchAiEnabled || entries.length > 0));
  const visibleItems = showAll ? feedItems : feedItems.slice(0, INITIAL_VISIBLE_ITEMS);
  const isGenerating = pendingEntryIds.length > 0;
  const hasMore = feedItems.length > INITIAL_VISIBLE_ITEMS;
  const showUndo =
    !readOnly && canWrite && match.status === 'in_progress' && innings.balls.length > 0 && Boolean(onUndoBall);

  return (
    <section aria-label="AI Live Commentary">
      {/* Section heading bar */}
      <div className="px-4 sm:px-5 py-3 sm:py-3.5 bg-sky-200/90 dark:bg-[#070E20] border-y border-sky-300/90 dark:border-slate-800 text-slate-900 dark:text-white flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex items-center gap-2 min-w-0">
          <MessageSquareText className="w-4 h-4 text-blue-700 dark:text-sky-300 shrink-0" />
          <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
            AI Commentary
          </h3>
          {isGenerating && (
            <Loader2
              aria-label="Generating commentary"
              className="w-3.5 h-3.5 text-blue-700 dark:text-sky-300 animate-spin shrink-0"
            />
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!readOnly && canWrite && !isPro && match.status !== 'completed' && onOpenSubscription && (
            <button
              type="button"
              onClick={onOpenSubscription}
              className="h-6 sm:h-7 inline-flex items-center gap-1 px-2.5 rounded-md text-[10px] sm:text-[11px] font-bold leading-none bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-amber-200 text-slate-950 transition-all whitespace-nowrap shrink-0 shadow-xs active:scale-95"
            >
              <Sparkles className="w-3 h-3 text-slate-950" />
              <span>Unlock AI (Pro)</span>
            </button>
          )}

          {!readOnly && canWrite && isPro && match.status !== 'completed' && (
            <div ref={langMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setLangMenuOpen((open) => !open)}
                aria-haspopup="listbox"
                aria-expanded={langMenuOpen}
                aria-label="Commentary language"
                className="h-6 sm:h-7 inline-flex items-center gap-1 px-2 sm:px-2.5 rounded-md text-[10px] sm:text-[11px] font-semibold leading-none bg-white/90 hover:bg-white border border-sky-300/80 text-slate-800 dark:bg-[#0F244A] dark:hover:bg-[#173366] dark:border-slate-700 dark:text-slate-100 transition-colors whitespace-nowrap shrink-0"
              >
                <Languages
                  aria-hidden="true"
                  className="w-3 h-3 text-blue-700 dark:text-sky-300 shrink-0"
                />
                <span className="max-w-[76px] sm:max-w-[96px] truncate">{language}</span>
                <ChevronDown
                  aria-hidden="true"
                  className={`w-3 h-3 text-slate-500 dark:text-slate-300 shrink-0 transition-transform ${
                    langMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {langMenuOpen && (
                <div
                  role="listbox"
                  aria-label="Select commentary language"
                  className="absolute left-0 sm:left-auto sm:right-0 mt-1.5 w-[264px] sm:w-[310px] max-h-52 overflow-y-auto thin-scrollbar rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D2144] shadow-2xl p-1.5 z-50 grid grid-cols-2 gap-0.5"
                >
                  {COMMENTARY_LANGUAGES.map((opt) => {
                    const selected = opt.id === language;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => handleLanguageChange(opt.id)}
                        className={`w-full px-2 py-1.5 rounded-lg text-left text-[11px] flex items-center justify-between gap-1 transition-colors ${
                          selected
                            ? 'bg-blue-50 text-blue-800 font-semibold dark:bg-blue-600/40 dark:text-white'
                            : 'text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-[#1A3B78]'
                        }`}
                      >
                        <span className="truncate leading-tight">
                          {opt.label}
                          {opt.nativeLabel !== opt.label && (
                            <span className="block text-[10px] font-normal text-slate-500 dark:text-sky-200/80 truncate">
                              {opt.nativeLabel}
                            </span>
                          )}
                        </span>
                        {selected && (
                          <Check className="w-3 h-3 text-blue-600 dark:text-sky-300 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {showUndo && (
            <button
              type="button"
              onClick={onUndoBall}
              className="h-6 sm:h-7 inline-flex items-center gap-1 px-2 sm:px-2.5 rounded-md text-[10px] sm:text-[11px] font-semibold leading-none text-blue-800 hover:text-blue-950 bg-white/90 hover:bg-white border border-sky-300/80 dark:border-slate-700 dark:text-slate-100 dark:bg-[#0F244A] dark:hover:bg-[#173366] transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
              <span>Undo</span>
            </button>
          )}

          {!readOnly && canWrite && isPro && match.status !== 'completed' && (
            <button
              type="button"
              onClick={toggleAuto}
              aria-pressed={autoEnabled}
              className={`h-6 sm:h-7 px-2 sm:px-2.5 rounded-md text-[10px] sm:text-[11px] font-semibold leading-none border transition-colors whitespace-nowrap shrink-0 ${
                autoEnabled
                  ? 'bg-blue-600 border-blue-700 text-white hover:bg-blue-700 dark:bg-blue-700 dark:border-blue-600 dark:hover:bg-blue-600'
                  : 'bg-white/90 border-sky-300/80 text-slate-700 hover:bg-white dark:bg-[#0F244A] dark:border-slate-700 dark:text-slate-200 dark:hover:bg-[#173366]'
              }`}
            >
              {autoEnabled ? 'Auto: On' : 'Auto: Off'}
            </button>
          )}
        </div>
      </div>

      <div className="relative overflow-hidden bg-white dark:bg-[#0D2144] min-h-[220px]">
        {/* Underneath content: blurred when !canViewCommentary */}
        <div
          className={`divide-y divide-slate-100 dark:divide-slate-800/80 transition-all duration-500 ${
            !canViewCommentary ? 'filter blur-md select-none pointer-events-none opacity-60' : ''
          }`}
        >
          {!canViewCommentary && feedItems.length === 0 ? (
            DEMO_BLUR_COMMENTARY_ENTRIES.map((entry) => (
              <article
                key={entry.id}
                className="p-3.5 sm:px-5 sm:py-3.5 flex items-start gap-3 text-xs bg-white dark:bg-[#0D2144]"
              >
                <div className="flex flex-col items-start gap-1 shrink-0 font-mono text-[11px] tabular-nums">
                  <span className="font-bold text-slate-800 dark:text-slate-100">
                    {entry.overDisplay}
                  </span>
                  <span
                    className={`inline-flex items-center justify-center min-w-[28px] h-6 px-1.5 rounded-full font-bold text-white ${
                      entry.eventType === 'boundary'
                        ? 'bg-blue-600'
                        : entry.eventType === 'wicket'
                          ? 'bg-red-700'
                          : 'bg-slate-400'
                    }`}
                  >
                    {entry.ballLabel}
                  </span>
                </div>
                <p className="text-xs sm:text-[13px] leading-relaxed text-slate-700 dark:text-slate-200">
                  {entry.text}
                </p>
              </article>
            ))
          ) : (
            <>
              {errorState && (
                <div
                  role="alert"
                  className="px-4 sm:px-5 py-3 flex items-start justify-between gap-3 bg-red-50/80 dark:bg-red-950/35 text-xs text-red-800 dark:text-red-200"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
                    <p className="leading-relaxed">{errorState.message}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void requestCommentaryForBall(
                        errorState.snapshotMatch,
                        errorState.snapshotInnings,
                        errorState.inningsNumber,
                        errorState.ball
                      )
                    }
                    disabled={isGenerating}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg bg-white dark:bg-red-900/50 border border-red-200 dark:border-red-700 text-red-800 dark:text-red-100 font-semibold text-[11px] hover:bg-red-100 dark:hover:bg-red-900/80 disabled:opacity-60 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    <RotateCw className="w-3 h-3" />
                    <span>Retry</span>
                  </button>
                </div>
              )}

              {isGenerating && feedItems.length === 0 && (
                <div className="px-4 sm:px-5 py-4 text-xs sm:text-sm text-slate-500 dark:text-slate-300 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-600 dark:text-sky-400 shrink-0" />
                  <span>Writing live commentary...</span>
                </div>
              )}

              {!isGenerating && feedItems.length === 0 && !errorState && (
                <div className="px-4 sm:px-5 py-4 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {isSpectatorView
                    ? 'Waiting for the scorer’s next delivery — live AI commentary will appear here automatically.'
                    : autoEnabled
                      ? 'Bowl the next delivery for playful live commentary—stats jump in only on milestones, tense moments, and fun quirks.'
                      : 'Auto commentary is paused. Turn Auto On to generate commentary after each delivery.'}
                </div>
              )}
            </>
          )}

        {visibleItems.map((item, idx) => {
          if (item.kind === 'over-summary') {
            const { summary } = item;
            return (
              <div
                key={item.key}
                aria-label={`End of Over ${summary.displayOverNumber} Summary`}
                className="bg-slate-50/90 dark:bg-[#0A1735]"
              >
                {/* End-of-Over Header Strip */}
                <div className="px-4 sm:px-5 py-2 bg-sky-100/90 dark:bg-[#071126] border-b border-sky-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
                  <div className="flex items-center gap-2 font-mono tabular-nums">
                    <span className="font-sans font-bold text-[#0A1D3D] dark:text-sky-200">
                      End of Over {summary.displayOverNumber}
                    </span>
                    <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">
                      ·
                    </span>
                    <span className="font-semibold text-slate-800 dark:text-white">
                      {summary.overRuns} {summary.overRuns === 1 ? 'run' : 'runs'}
                      {summary.overWickets > 0
                        ? ` · ${summary.overWickets} ${summary.overWickets === 1 ? 'wkt' : 'wkts'}`
                        : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {summary.totalRuns}/{summary.totalWickets}
                    </span>
                    <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">
                      ·
                    </span>
                    <span>CRR {summary.runRate}</span>
                  </div>
                </div>

                {/* Main End-of-Over Body */}
                <div className="px-3.5 sm:px-5 py-3 space-y-2.5 text-xs">
                  {/* Over Balls */}
                  <div className="flex items-center flex-nowrap gap-1.5 overflow-x-auto thin-scrollbar">
                    {summary.balls.map((ball) => (
                      <span
                        key={ball.id}
                        className={`inline-flex items-center justify-center min-w-[28px] sm:min-w-[32px] h-6 sm:h-7 px-1.5 rounded-full font-mono text-[11px] font-bold tabular-nums shrink-0 whitespace-nowrap ${getBallEventChipClass(
                          ball
                        )}`}
                      >
                        {ball.label}
                      </span>
                    ))}
                    {summary.equationText && (
                      <span className="ml-auto pl-2 font-mono text-[11px] font-semibold text-blue-800 dark:text-sky-300 whitespace-nowrap shrink-0 tabular-nums">
                        {summary.equationText}
                      </span>
                    )}
                  </div>

                  {/* Bowler & Batters Stats */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-800/80">
                    {summary.batters.length > 0 && (
                      <div className="space-y-1">
                        {summary.batters.map((bat) => (
                          <div
                            key={bat.id}
                            className="flex items-center justify-between gap-2 text-[11px] sm:text-xs"
                          >
                            <span className="font-medium text-slate-800 dark:text-slate-100 truncate">
                              {bat.name}
                              {!bat.isOut ? '*' : ''}
                            </span>
                            <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
                              <strong className="text-slate-900 dark:text-white">
                                {bat.runs}
                              </strong>
                              ({bat.balls}) · SR {bat.strikeRate}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {summary.bowler && (
                      <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs sm:border-l sm:border-slate-200/80 sm:dark:border-slate-800/80 sm:pl-3">
                        <span className="font-medium text-slate-800 dark:text-slate-100 truncate">
                          {summary.bowler.name}
                        </span>
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
                          <strong className="text-slate-900 dark:text-white">
                            {summary.bowler.wickets}-{summary.bowler.runs}
                          </strong>{' '}
                          ({summary.bowler.overs} ov, {summary.bowler.maidens}m) · Ec{' '}
                          {summary.bowler.economy}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          }

          const { entry } = item;
          const ballMeta = ballMetaMap.get(entry.ballId);
          const chipMeta = getEntryChipMeta(entry, ballMeta);
          const milestones = ballMeta?.milestones ?? [];
          if (milestones.length === 0 && entry.eventType === 'milestone') {
            milestones.push('MILESTONE');
          }
          const isLatest = idx === 0;
          const rowHighlight = getEntryRowHighlightClass(
            entry.eventType,
            chipMeta,
            milestones,
            isLatest
          );

          return (
            <article
              key={item.key}
              className={`px-3.5 sm:px-5 py-3 transition-colors ${rowHighlight}`}
            >
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono tabular-nums">
                <span className="font-bold text-[#0A1D3D] dark:text-white mr-0.5">
                  {entry.overDisplay}
                </span>
                <span
                  className={`inline-flex items-center justify-center min-w-[24px] h-5 px-2 rounded-full text-[11px] font-bold leading-none ${getBallChipClass(
                    chipMeta
                  )}`}
                >
                  {entry.ballLabel}
                </span>
                {milestones.map((badge) => (
                  <span
                    key={badge}
                    className={`inline-flex items-center justify-center h-5 px-2 rounded-full text-[10px] font-sans font-extrabold tracking-wide leading-none shadow-xs ${getMilestoneBadgeClass(
                      badge
                    )}`}
                  >
                    {badge}
                  </span>
                ))}
              </div>
              <p
                className={`mt-1.5 leading-relaxed text-slate-800 dark:text-slate-100 ${
                  isLatest
                    ? 'text-xs sm:text-sm font-medium'
                    : 'text-xs text-slate-700 dark:text-slate-300'
                }`}
              >
                {entry.text}
              </p>
            </article>
          );
        })}

        {hasMore && canViewCommentary && (
          <div className="px-4 sm:px-5 py-2 flex justify-center bg-slate-50/70 dark:bg-[#0A1735]/40">
            <button
              type="button"
              onClick={() => setShowAll((prev) => !prev)}
              className="min-h-[32px] px-3 py-1 rounded-lg text-xs font-semibold text-blue-700 dark:text-sky-300 hover:bg-blue-50 dark:hover:bg-slate-800/70 transition-colors inline-flex items-center gap-1"
            >
              {showAll ? (
                <>
                  <span>Show Recent</span>
                  <ChevronUp className="w-3.5 h-3.5" />
                </>
              ) : (
                <>
                  <span>Show Earlier ({feedItems.length - INITIAL_VISIBLE_ITEMS})</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Big "Subscribe to Unlock" Division overlay when user lacks Pro */}
      {!canViewCommentary && (
        <div className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-slate-950/20 dark:bg-slate-950/40 backdrop-blur-xs">
          <div className="max-w-md w-full bg-white/95 dark:bg-[#0A1735]/95 backdrop-blur-md border-2 border-amber-400 dark:border-amber-500/70 rounded-2xl shadow-2xl p-6 sm:p-7 text-center space-y-4 my-auto">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-500 text-slate-950 flex items-center justify-center mx-auto shadow-md">
              <Lock className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 font-extrabold text-[10px] sm:text-[11px] uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5" />
                Pavilion Pro Feature
              </span>
              <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0A1D3D] dark:text-white tracking-tight">
                Subscribe to Unlock
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-sm mx-auto">
                {isPartnerView
                  ? 'Partner co-scoring is free, while AI Live Commentary requires your own Pavilion Pro subscription (even when the match host has Pro).'
                  : isSpectatorView
                    ? 'Live AI commentary isn’t enabled on this shared match yet. Subscribe to Pavilion Pro to unlock 24-language AI commentary on all matches you score.'
                    : 'Live AI ball-by-ball commentary banter across 24 languages (English, Hinglish + 22 Indian regional languages).'}
              </p>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={onOpenSubscription}
                className="w-full py-3 px-6 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 hover:from-amber-400 hover:to-amber-300 text-slate-950 font-extrabold text-sm shadow-lg transition-transform active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Crown className="w-4 h-4 text-slate-950" />
                <span>Start Autopay — ₹149/mo</span>
              </button>
              <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                Auto-renews · Cancel anytime · AI MVP Ratings included
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  </section>
);
}
