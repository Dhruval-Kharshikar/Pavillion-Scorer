import { useEffect, useMemo, useRef, useState, FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  RotateCcw,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AutocompleteInput } from './AutocompleteInput';
import {
  CricketGroundAnimation,
  getDeliveryAnimationDurationSec,
  ShotOutcome,
} from './CricketGroundAnimation';
import { FormErrorBanner } from './FormErrorBanner';
import {
  BallEvent,
  BowlerStats,
  CricketMatch,
  DismissalType,
  ExtraType,
  MatchOutcome,
} from '../types/cricket';
import {
  calcEconomy,
  calcStrikeRate,
  formatOvers,
  getActiveInnings,
  getFollowOnDeficit,
  getInningsLabel,
  getLeadTrailText,
  getMaxTotalInnings,
  getNextInningsTeams,
  getTeamPlayerHistory,
  isTestMatch,
  RecordBallInput,
} from '../utils/scoringEngine';

interface LiveScoreTabProps {
  match: CricketMatch;
  matches?: CricketMatch[];
  readOnly?: boolean;
  onRecordBall?: (input: RecordBallInput) => void;
  onUndoBall?: () => void;
  onSwapStrike?: () => void;
  onAddBatter?: (name: string) => void;
  onSelectBowler?: (bowlerIdOrName: string, isNew: boolean) => void;
  onStartSecondInnings?: (
    opener1: string,
    opener2: string,
    openingBowler: string,
    enforceFollowOn?: boolean
  ) => void;
  onDeclareInnings?: () => void;
  onEndInnings?: () => void;
  onAdvanceSession?: () => void;
  onEndDay?: () => void;
  onStartNextDay?: () => void;
  onOpenDaySummary?: () => void;
  onFinishMatchOutcome?: (outcome: MatchOutcome) => void;
  onViewScorecard: () => void;
  onNewMatch?: () => void;
}

const DISMISSAL_OPTIONS: { value: DismissalType; label: string }[] = [
  { value: 'caught', label: 'Caught' },
  { value: 'bowled', label: 'Bowled' },
  { value: 'lbw', label: 'LBW' },
  { value: 'run_out', label: 'Run Out' },
  { value: 'stumped', label: 'Stumped' },
  { value: 'hit_wicket', label: 'Hit Wicket' },
  { value: 'retired_hurt', label: 'Retired Hurt' },
  { value: 'retired_out', label: 'Retired Out' },
];

function getAllowedDismissals(extraMode: ExtraType): DismissalType[] {
  switch (extraMode) {
    case 'none':
      return [
        'caught',
        'bowled',
        'lbw',
        'run_out',
        'stumped',
        'hit_wicket',
        'retired_hurt',
        'retired_out',
      ];
    case 'wide':
      return ['run_out', 'stumped', 'hit_wicket', 'retired_hurt', 'retired_out'];
    case 'noball':
    case 'bye':
    case 'legbye':
      return ['run_out', 'retired_hurt', 'retired_out'];
    default:
      return [
        'caught',
        'bowled',
        'lbw',
        'run_out',
        'stumped',
        'hit_wicket',
        'retired_hurt',
        'retired_out',
      ];
  }
}

function getDismissalRuleNote(extraMode: ExtraType): string | null {
  switch (extraMode) {
    case 'wide':
      return 'Wide delivery: Bowled, LBW, and Caught are not allowed.';
    case 'noball':
      return 'No Ball delivery: Bowled, LBW, Caught, Stumped, and Hit Wicket are not allowed.';
    case 'bye':
      return 'Bye delivery: Bowled, LBW, Caught, Stumped, and Hit Wicket are not allowed.';
    case 'legbye':
      return 'Leg Bye delivery: Bowled, LBW, Caught, Stumped, and Hit Wicket are not allowed.';
    default:
      return null;
  }
}

const EXTRA_MODES: { id: ExtraType; label: string; hint: string }[] = [
  {
    id: 'none',
    label: 'Normal',
    hint: 'Normal delivery: tap runs scored off the bat or OUT.',
  },
  {
    id: 'wide',
    label: 'Wide',
    hint: 'Wide: tap extra runs (0 = 1wd, 1 = 2wd, 4 = 5wd).',
  },
  {
    id: 'noball',
    label: 'No Ball',
    hint: 'No Ball: tap bat runs (0 = 1nb, 4 = 5nb, 6 = 7nb).',
  },
  {
    id: 'bye',
    label: 'Bye',
    hint: 'Bye: tap bye runs taken (1–6).',
  },
  {
    id: 'legbye',
    label: 'Leg Bye',
    hint: 'Leg Bye: tap leg bye runs taken (1–6).',
  },
];

type DeliveryPopupVariant = 'normal' | 'four' | 'six' | 'wicket';

interface DeliveryPopupState {
  id: number;
  outcome: ShotOutcome;
  dismissalType?: DismissalType;
  staticGround?: boolean;
  displayValue: string;
  variant: DeliveryPopupVariant;
  subtitle?: string;
}

const DISMISSAL_LABELS: Record<DismissalType, string> = {
  caught: 'CAUGHT',
  bowled: 'BOWLED',
  lbw: 'LBW',
  run_out: 'RUN OUT',
  stumped: 'STUMPED',
  hit_wicket: 'HIT WICKET',
  retired_hurt: 'RETIRED HURT',
  retired_out: 'RETIRED OUT',
};

const CELEBRATION_SPARKLES_FOUR = [
  { angle: -150, dist: 76, color: 'bg-amber-300', size: 'w-2 h-2' },
  { angle: -115, dist: 86, color: 'bg-yellow-200', size: 'w-2.5 h-2.5' },
  { angle: -65, dist: 86, color: 'bg-amber-400', size: 'w-2 h-2' },
  { angle: -30, dist: 76, color: 'bg-orange-300', size: 'w-2.5 h-2.5' },
  { angle: 25, dist: 78, color: 'bg-amber-300', size: 'w-2 h-2' },
  { angle: 70, dist: 84, color: 'bg-yellow-300', size: 'w-2 h-2' },
  { angle: 115, dist: 84, color: 'bg-orange-400', size: 'w-2.5 h-2.5' },
  { angle: 155, dist: 78, color: 'bg-amber-200', size: 'w-2 h-2' },
];

const CELEBRATION_SPARKLES_SIX = [
  { angle: -160, dist: 84, color: 'bg-cyan-300', size: 'w-2.5 h-2.5' },
  { angle: -125, dist: 94, color: 'bg-fuchsia-400', size: 'w-2 h-2' },
  { angle: -90, dist: 96, color: 'bg-sky-300', size: 'w-2.5 h-2.5' },
  { angle: -55, dist: 94, color: 'bg-cyan-200', size: 'w-2 h-2' },
  { angle: -20, dist: 84, color: 'bg-fuchsia-300', size: 'w-2.5 h-2.5' },
  { angle: 20, dist: 84, color: 'bg-cyan-400', size: 'w-2 h-2' },
  { angle: 55, dist: 92, color: 'bg-violet-300', size: 'w-2.5 h-2.5' },
  { angle: 125, dist: 92, color: 'bg-sky-300', size: 'w-2 h-2' },
  { angle: 160, dist: 84, color: 'bg-fuchsia-400', size: 'w-2.5 h-2.5' },
];

function getExtraTag(extraType: ExtraType): string {
  switch (extraType) {
    case 'wide':
      return 'WIDE';
    case 'noball':
      return 'NO BALL';
    case 'bye':
      return 'BYE';
    case 'legbye':
      return 'LEG BYE';
    default:
      return '';
  }
}

function getDeliveryPopupData(ball: BallEvent): Omit<DeliveryPopupState, 'id'> | null {
  const totalRuns = ball.batsmanRuns + ball.extraRuns;
  const extraTag = getExtraTag(ball.extraType);

  if (ball.isWicket) {
    const dismissalText = ball.dismissalType ? DISMISSAL_LABELS[ball.dismissalType] : 'WICKET';
    const isRetirement =
      ball.dismissalType === 'retired_hurt' || ball.dismissalType === 'retired_out';
    return {
      outcome: 'W',
      dismissalType: ball.dismissalType,
      staticGround: isRetirement,
      displayValue: dismissalText,
      variant: 'wicket',
    };
  }

  if (ball.extraType === 'wide') {
    return {
      outcome: '0',
      staticGround: true,
      displayValue: ball.extraRuns > 1 ? `${ball.extraRuns}wd` : 'wd',
      variant: 'normal',
    };
  }

  if (ball.extraType === 'legbye') {
    return {
      outcome: '0',
      staticGround: true,
      displayValue: `${ball.extraRuns}lb`,
      variant: 'normal',
    };
  }

  if (ball.extraType === 'bye') {
    return {
      outcome: '0',
      staticGround: true,
      displayValue: `${ball.extraRuns}b`,
      variant: 'normal',
    };
  }

  if (ball.batsmanRuns === 6 || totalRuns === 6) {
    return {
      outcome: '6',
      displayValue: '6',
      variant: 'six',
      subtitle: extraTag ? `MAXIMUM · ${extraTag}` : 'MAXIMUM · SIX!',
    };
  }

  if (ball.batsmanRuns === 4 || totalRuns === 4) {
    return {
      outcome: '4',
      displayValue: '4',
      variant: 'four',
      subtitle: extraTag ? `BOUNDARY · ${extraTag}` : 'BOUNDARY · FOUR!',
    };
  }

  if (totalRuns === 5) {
    return {
      outcome: '5',
      displayValue: '+5',
      variant: 'normal',
      subtitle: extraTag ? `5 RUNS · ${extraTag}` : '5 RUNS',
    };
  }

  if (totalRuns === 1 || totalRuns === 2 || totalRuns === 3) {
    const runLabel = totalRuns === 1 ? '1 RUN' : `${totalRuns} RUNS`;
    return {
      outcome: String(totalRuns) as ShotOutcome,
      displayValue: String(totalRuns),
      variant: 'normal',
      subtitle: extraTag ? `${runLabel} · ${extraTag}` : runLabel,
    };
  }

  if (totalRuns > 0) {
    const runLabel = `${totalRuns} RUNS`;
    return {
      outcome: '5',
      displayValue: `+${totalRuns}`,
      variant: 'normal',
      subtitle: extraTag ? `${runLabel} · ${extraTag}` : runLabel,
    };
  }

  return {
    outcome: '0',
    displayValue: '0',
    variant: 'normal',
    subtitle: extraTag ? `DOT BALL · ${extraTag}` : 'DOT BALL',
  };
}

export function LiveScoreTab({
  match,
  matches = [],
  readOnly = false,
  onRecordBall,
  onUndoBall,
  onSwapStrike,
  onAddBatter,
  onSelectBowler,
  onStartSecondInnings,
  onEndInnings,
  onEndDay,
  onStartNextDay,
  onOpenDaySummary,
  onFinishMatchOutcome,
  onViewScorecard,
  onNewMatch,
}: LiveScoreTabProps) {
  const innings = getActiveInnings(match);
  const testMode = isTestMatch(match);
  const maxTotalInnings = getMaxTotalInnings(match);
  const [extraMode, setExtraMode] = useState<ExtraType>('none');
  const [extraSlideDir, setExtraSlideDir] = useState<1 | -1>(1);
  const [showWicketForm, setShowWicketForm] = useState(false);
  const [dismissalType, setDismissalType] = useState<DismissalType>('caught');
  const [fielderName, setFielderName] = useState('');
  const [wicketRuns, setWicketRuns] = useState(0);
  const [runOutTarget, setRunOutTarget] = useState<'striker' | 'non_striker'>('striker');

  // Inline batter & bowler selection state
  const [nextBatterName, setNextBatterName] = useState('');
  const [nextBatterError, setNextBatterError] = useState<string | null>(null);
  const [nextBatterShake, setNextBatterShake] = useState(0);
  const [showBowlerPicker, setShowBowlerPicker] = useState(false);
  const [selectedBowlerId, setSelectedBowlerId] = useState<string | null>(null);
  const [newBowlerName, setNewBowlerName] = useState('');
  const [bowlerError, setBowlerError] = useState<string | null>(null);
  const [bowlerErrorShake, setBowlerErrorShake] = useState(0);
  const [sameBowlerWarning, setSameBowlerWarning] = useState<{
    idOrName: string;
    isNew: boolean;
    name: string;
  } | null>(null);

  // Next innings starter inputs
  const [inn2Opener1, setInn2Opener1] = useState('');
  const [inn2Opener2, setInn2Opener2] = useState('');
  const [inn2Bowler, setInn2Bowler] = useState('');
  const [enforceFollowOn, setEnforceFollowOn] = useState(false);
  const [showEndDayConfirm, setShowEndDayConfirm] = useState(false);
  const [tenWicketDismissedKey, setTenWicketDismissedKey] = useState<string | null>(null);
  const [inn2Error, setInn2Error] = useState<string | null>(null);
  const [inn2Shake, setInn2Shake] = useState(0);

  const bowlerSectionRef = useRef<HTMLDivElement | null>(null);
  const statusLineRef = useRef<HTMLDivElement | null>(null);

  const prefersReducedMotion = useReducedMotion();

  // Live Run / Wicket Ground Animation Pop-Up State
  const [activeDeliveryPopup, setActiveDeliveryPopup] = useState<DeliveryPopupState | null>(null);
  const [showPopupNumber, setShowPopupNumber] = useState(false);
  const popupCounterRef = useRef(0);
  const prevDeliveryTrackerRef = useRef<{
    matchId: string;
    inningsNum: number;
    count: number;
    lastBallId?: string;
  } | null>(null);

  const ballsCount = innings?.balls.length ?? 0;
  const latestBallEvent = ballsCount > 0 ? innings!.balls[ballsCount - 1] : undefined;
  const latestBallId = latestBallEvent?.id;

  useEffect(() => {
    setInn2Opener1('');
    setInn2Opener2('');
    setInn2Bowler('');
    setEnforceFollowOn(false);
    setShowEndDayConfirm(false);
    setTenWicketDismissedKey(null);
  }, [match.id, match.currentInnings]);

  // Detect newly appended run/wicket delivery (for scorer, co-scorer, and live spectator)
  useEffect(() => {
    if (!innings) {
      prevDeliveryTrackerRef.current = null;
      setActiveDeliveryPopup(null);
      return;
    }

    const prev = prevDeliveryTrackerRef.current;
    if (!prev || prev.matchId !== match.id || prev.inningsNum !== match.currentInnings) {
      prevDeliveryTrackerRef.current = {
        matchId: match.id,
        inningsNum: match.currentInnings,
        count: ballsCount,
        lastBallId: latestBallId,
      };
      setActiveDeliveryPopup(null);
      return;
    }

    if (ballsCount < prev.count) {
      // Undo or reset happened — dismiss any active popup immediately
      prevDeliveryTrackerRef.current = {
        matchId: match.id,
        inningsNum: match.currentInnings,
        count: ballsCount,
        lastBallId: latestBallId,
      };
      setActiveDeliveryPopup(null);
      return;
    }

    if (ballsCount > prev.count && latestBallEvent && latestBallEvent.id !== prev.lastBallId) {
      prevDeliveryTrackerRef.current = {
        matchId: match.id,
        inningsNum: match.currentInnings,
        count: ballsCount,
        lastBallId: latestBallEvent.id,
      };
      const popupData = getDeliveryPopupData(latestBallEvent);
      if (popupData) {
        popupCounterRef.current += 1;
        setActiveDeliveryPopup({
          id: popupCounterRef.current,
          ...popupData,
        });
      }
      return;
    }

    prevDeliveryTrackerRef.current = {
      matchId: match.id,
      inningsNum: match.currentInnings,
      count: ballsCount,
      lastBallId: latestBallId,
    };
  }, [match.id, match.currentInnings, innings, ballsCount, latestBallId, latestBallEvent]);

  // Wait for ground animation to complete, then pop up number, then auto-dismiss (plus Escape key dismiss)
  useEffect(() => {
    if (!activeDeliveryPopup) {
      setShowPopupNumber(false);
      return;
    }

    const animDurationSec = getDeliveryAnimationDurationSec(
      activeDeliveryPopup.outcome,
      activeDeliveryPopup.dismissalType
    );
    const revealDelayMs = prefersReducedMotion
      ? 0
      : activeDeliveryPopup.staticGround
        ? 380
        : Math.round(animDurationSec * 1000);
    const holdAfterRevealMs = activeDeliveryPopup.variant === 'normal' ? 1200 : 1500;

    setShowPopupNumber(revealDelayMs === 0);

    const revealTimer =
      revealDelayMs > 0
        ? window.setTimeout(() => {
            setShowPopupNumber(true);
          }, revealDelayMs)
        : 0;

    const dismissTimer = window.setTimeout(() => {
      setActiveDeliveryPopup(null);
    }, revealDelayMs + holdAfterRevealMs);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveDeliveryPopup(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      if (revealTimer) window.clearTimeout(revealTimer);
      window.clearTimeout(dismissTimer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeDeliveryPopup, prefersReducedMotion]);

  const isDayDone = testMode && Boolean(match.isDayCompleted);

  const needsBowler =
    !readOnly &&
    Boolean(innings) &&
    !innings!.isCompleted &&
    match.status !== 'completed' &&
    !isDayDone &&
    !innings!.bowlerId;

  const isBowlerChooserOpen = Boolean(
    !readOnly &&
      innings &&
      !innings.isCompleted &&
      match.status !== 'completed' &&
      !isDayDone &&
      (showBowlerPicker || needsBowler)
  );

  // Reset bowler picker selection to empty whenever it opens or an over finishes
  useEffect(() => {
    if (isBowlerChooserOpen) {
      setSelectedBowlerId(null);
      setNewBowlerName('');
      setBowlerError(null);
      setSameBowlerWarning(null);
    }
  }, [isBowlerChooserOpen, innings?.legalBalls]);

  // If user presses Enter while bowler chooser is open and nothing is selected, show "Select a bowler"
  useEffect(() => {
    if (!isBowlerChooserOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter') return;
      const activeTag = document.activeElement?.tagName.toLowerCase();
      if (
        activeTag === 'input' ||
        activeTag === 'button' ||
        activeTag === 'select' ||
        activeTag === 'textarea' ||
        activeTag === 'a'
      ) {
        return;
      }
      if (!selectedBowlerId && !newBowlerName.trim()) {
        e.preventDefault();
        setBowlerError('Select a bowler');
        setBowlerErrorShake((k) => k + 1);
        bowlerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isBowlerChooserOpen, selectedBowlerId, newBowlerName]);

  useEffect(() => {
    const el = statusLineRef.current;
    if (!el || !bowlerError || typeof el.animate !== 'function') return;
    const anim = el.animate(
      [
        { transform: 'translateX(0px)' },
        { transform: 'translateX(-8px)' },
        { transform: 'translateX(8px)' },
        { transform: 'translateX(-5px)' },
        { transform: 'translateX(5px)' },
        { transform: 'translateX(0px)' },
      ],
      { duration: 360, easing: 'cubic-bezier(0.36, 0.07, 0.19, 0.97)' }
    );
    return () => anim.cancel();
  }, [bowlerError, bowlerErrorShake]);

  const allMatchesWithCurrent = useMemo(() => {
    const map = new Map<string, CricketMatch>();
    matches.forEach((m) => map.set(m.id, m));
    map.set(match.id, match);
    return Array.from(map.values());
  }, [matches, match]);

  const battingTeamName = innings?.battingTeam || '';
  const bowlingTeamName = innings?.bowlingTeam || '';

  const battingTeamHistory = useMemo(
    () => getTeamPlayerHistory(allMatchesWithCurrent, battingTeamName),
    [allMatchesWithCurrent, battingTeamName]
  );
  const bowlingTeamHistory = useMemo(
    () => getTeamPlayerHistory(allMatchesWithCurrent, bowlingTeamName),
    [allMatchesWithCurrent, bowlingTeamName]
  );

  const nextInningsNum = Math.min(4, match.currentInnings + 1) as 1 | 2 | 3 | 4;
  const nextTeamsPreview = getNextInningsTeams(
    match,
    nextInningsNum,
    match.followOnPending ? enforceFollowOn : false
  );
  const inn2BattingTeam = nextTeamsPreview.battingTeam;
  const inn2BowlingTeam = nextTeamsPreview.bowlingTeam;
  const inn2BattingHistory = useMemo(
    () => getTeamPlayerHistory(allMatchesWithCurrent, inn2BattingTeam),
    [allMatchesWithCurrent, inn2BattingTeam]
  );
  const inn2BowlingHistory = useMemo(
    () => getTeamPlayerHistory(allMatchesWithCurrent, inn2BowlingTeam),
    [allMatchesWithCurrent, inn2BowlingTeam]
  );

  const inn2Opener1Options = useMemo(() => {
    const other = inn2Opener2.trim().toLowerCase();
    return inn2BattingHistory.batters
      .filter((name) => !other || name.toLowerCase() !== other)
      .map((name) => ({ value: name }));
  }, [inn2BattingHistory.batters, inn2Opener2]);

  const inn2Opener2Options = useMemo(() => {
    const other = inn2Opener1.trim().toLowerCase();
    return inn2BattingHistory.batters
      .filter((name) => !other || name.toLowerCase() !== other)
      .map((name) => ({ value: name }));
  }, [inn2BattingHistory.batters, inn2Opener1]);

  const inn2BowlerOptions = useMemo(
    () => inn2BowlingHistory.bowlers.map((name) => ({ value: name })),
    [inn2BowlingHistory.bowlers]
  );

  const nextBatterOptions = useMemo(() => {
    const batters = innings?.batters || [];
    const atCreaseIds = new Set(
      [innings?.strikerId, innings?.nonStrikerId].filter(Boolean)
    );
    const retiredHurtBatters = batters
      .filter(
        (b) =>
          !b.isOut &&
          !atCreaseIds.has(b.id) &&
          b.dismissalText === 'retired hurt'
      )
      .map((b) => ({ value: b.name, meta: 'Retired Hurt · Resume' }));

    const existingBatters = new Set(
      batters.map((b) => b.name.trim().toLowerCase())
    );
    const historyOptions = battingTeamHistory.batters
      .filter((name) => !existingBatters.has(name.trim().toLowerCase()))
      .map((name) => ({ value: name }));

    return [...retiredHurtBatters, ...historyOptions];
  }, [battingTeamHistory.batters, innings?.batters, innings?.strikerId, innings?.nonStrikerId]);

  const fielderOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: { value: string }[] = [];
    (innings?.bowlers || []).forEach((b) => {
      const cleaned = b.name.trim();
      if (!cleaned) return;
      const key = cleaned.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push({ value: cleaned });
      }
    });
    bowlingTeamHistory.batters.forEach((name) => {
      const key = name.trim().toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push({ value: name });
      }
    });
    return list.sort((a, b) =>
      a.value.localeCompare(b.value, undefined, { sensitivity: 'base' })
    );
  }, [innings?.bowlers, bowlingTeamHistory.batters]);

  const bowlerAutocompleteOptions = useMemo(() => {
    const seen = new Set<string>();
    const options: { value: string; meta?: string }[] = [];

    (innings?.bowlers || []).forEach((b) => {
      const cleaned = b.name.trim();
      if (!cleaned) return;
      const key = cleaned.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      options.push({
        value: cleaned,
        meta: `${formatOvers(b.legalBalls)} Ov`,
      });
    });

    bowlingTeamHistory.bowlers.forEach((name) => {
      const key = name.trim().toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      options.push({ value: name });
    });

    return options.sort((a, b) =>
      a.value.localeCompare(b.value, undefined, { sensitivity: 'base' })
    );
  }, [innings?.bowlers, bowlingTeamHistory.bowlers]);

  if (!innings) return null;

  const striker = innings.batters.find((b) => b.id === innings.strikerId);
  const nonStriker = innings.batters.find((b) => b.id === innings.nonStrikerId);
  const currentBowler = innings.bowlers.find((b) => b.id === innings.bowlerId);
  const previousBowlerId =
    innings.bowlerId || innings.balls[innings.balls.length - 1]?.bowlerId || '';
  const previousBowler = innings.bowlers.find((b) => b.id === previousBowlerId);

  const needsNextBatter =
    !innings.isCompleted &&
    match.status !== 'completed' &&
    !isDayDone &&
    (!innings.strikerId || !innings.nonStrikerId);

  const currentTenWicketKey = latestBallId
    ? `${match.id}:${match.currentInnings}:${latestBallId}`
    : null;
  const showTenWicketPopup =
    !readOnly &&
    needsNextBatter &&
    innings.wickets === 10 &&
    latestBallEvent?.dismissalType !== 'retired_hurt' &&
    currentTenWicketKey !== null &&
    tenWicketDismissedKey !== currentTenWicketKey;

  const currentOverNumber = Math.floor(innings.legalBalls / 6);
  const currentOverBalls: BallEvent[] = innings.balls.filter(
    (b) => b.overNumber === currentOverNumber
  );

  // If 6 legal balls just finished and last ball was in previous over
  const justFinishedOver =
    innings.legalBalls > 0 &&
    innings.legalBalls % 6 === 0 &&
    !innings.isCompleted &&
    currentOverBalls.length === 0;
  const previousOverBalls = justFinishedOver
    ? innings.balls.filter((b) => b.overNumber === currentOverNumber - 1)
    : [];

  const displayOverBalls = justFinishedOver ? previousOverBalls : currentOverBalls;

  const leadTrailText = testMode ? getLeadTrailText(match) : null;
  const followOnDeficit = testMode ? getFollowOnDeficit(match) : null;

  const switchExtraMode = (nextMode: ExtraType) => {
    if (nextMode === extraMode) return;
    const prevIdx = EXTRA_MODES.findIndex((m) => m.id === extraMode);
    const nextIdx = EXTRA_MODES.findIndex((m) => m.id === nextMode);
    setExtraSlideDir(nextIdx >= prevIdx ? 1 : -1);
    setExtraMode(nextMode);
    const allowed = getAllowedDismissals(nextMode);
    if (!allowed.includes(dismissalType)) {
      setDismissalType(allowed[0]);
    }
  };

  const requireBowlerSelected = (): boolean => {
    if (!innings.bowlerId) {
      setBowlerError('Select a bowler');
      setBowlerErrorShake((k) => k + 1);
      bowlerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return false;
    }
    return true;
  };

  const handleRunPress = (runs: number) => {
    if (readOnly || !onRecordBall || needsNextBatter || innings.isCompleted || match.status === 'completed' || isDayDone) return;
    if (!requireBowlerSelected()) return;

    if (extraMode === 'wide') {
      onRecordBall({
        batsmanRuns: 0,
        extraType: 'wide',
        extraRuns: 1 + runs,
      });
      switchExtraMode('none');
      return;
    }

    if (extraMode === 'noball') {
      onRecordBall({
        batsmanRuns: runs,
        extraType: 'noball',
        extraRuns: 1,
      });
      switchExtraMode('none');
      return;
    }

    if (extraMode === 'bye' || extraMode === 'legbye') {
      const running = Math.max(1, runs);
      onRecordBall({
        batsmanRuns: 0,
        extraType: extraMode,
        extraRuns: running,
      });
      switchExtraMode('none');
      return;
    }

    onRecordBall({
      batsmanRuns: runs,
      extraType: 'none',
    });
  };

  const handleOpenWicket = () => {
    if (readOnly || needsNextBatter || innings.isCompleted || match.status === 'completed' || isDayDone) return;
    if (!requireBowlerSelected()) return;
    if (!showWicketForm) {
      const allowed = getAllowedDismissals(extraMode);
      if (!allowed.includes(dismissalType)) {
        setDismissalType(allowed[0]);
      }
    }
    setShowWicketForm((v) => !v);
  };

  const handleWicketSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (readOnly || needsNextBatter || innings.isCompleted || match.status === 'completed') return;
    if (!requireBowlerSelected()) return;

    const allowed = getAllowedDismissals(extraMode);
    if (!allowed.includes(dismissalType)) {
      setDismissalType(allowed[0]);
      return;
    }

    const isRetirement =
      dismissalType === 'retired_hurt' || dismissalType === 'retired_out';
    const completedRuns = dismissalType === 'run_out' ? Math.max(0, wicketRuns) : 0;
    const canSelectTarget = dismissalType === 'run_out' || isRetirement;
    const dismissedBatterId =
      canSelectTarget && runOutTarget === 'non_striker'
        ? innings.nonStrikerId
        : innings.strikerId;

    let batsmanRuns = 0;
    let extraRuns = 0;
    const effectiveExtraMode: ExtraType = isRetirement ? 'none' : extraMode;
    if (effectiveExtraMode === 'wide') {
      batsmanRuns = 0;
      extraRuns = 1 + completedRuns;
    } else if (effectiveExtraMode === 'noball') {
      batsmanRuns = completedRuns;
      extraRuns = 1;
    } else if (effectiveExtraMode === 'bye' || effectiveExtraMode === 'legbye') {
      batsmanRuns = 0;
      extraRuns = completedRuns;
    } else {
      batsmanRuns = completedRuns;
      extraRuns = 0;
    }

    onRecordBall?.({
      batsmanRuns,
      extraType: effectiveExtraMode,
      extraRuns,
      isWicket: true,
      dismissalType,
      dismissedBatterId,
      fielderName: isRetirement ? '' : fielderName.trim(),
    });

    setShowWicketForm(false);
    setFielderName('');
    setWicketRuns(0);
    setRunOutTarget('striker');
    switchExtraMode('none');
  };

  const handleAddBatterSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = nextBatterName.trim();
    if (!cleaned) {
      setNextBatterError("Please enter the incoming batter's name.");
      setNextBatterShake((k) => k + 1);
      return;
    }
    setNextBatterError(null);
    onAddBatter?.(cleaned);
    setNextBatterName('');
  };

  const finalizeBowlerSelection = (idOrName: string, isNew: boolean) => {
    onSelectBowler?.(idOrName, isNew);
    setSelectedBowlerId(null);
    setNewBowlerName('');
    setBowlerError(null);
    setSameBowlerWarning(null);
    setShowBowlerPicker(false);
  };

  const handlePickExistingBowler = (bowler: BowlerStats) => {
    setBowlerError(null);
    setSelectedBowlerId(bowler.id);
    if (previousBowlerId && bowler.id === previousBowlerId) {
      setSameBowlerWarning({
        idOrName: bowler.id,
        isNew: false,
        name: bowler.name,
      });
      return;
    }
    finalizeBowlerSelection(bowler.id, false);
  };

  const handleBowlerFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = newBowlerName.trim();

    if (!cleaned) {
      if (selectedBowlerId) {
        const chosen = innings.bowlers.find((b) => b.id === selectedBowlerId);
        if (chosen) {
          handlePickExistingBowler(chosen);
          return;
        }
      }
      setBowlerError('Select a bowler');
      setBowlerErrorShake((k) => k + 1);
      return;
    }

    const matchedExisting = innings.bowlers.find(
      (b) => b.name.trim().toLowerCase() === cleaned.toLowerCase()
    );

    if (matchedExisting) {
      handlePickExistingBowler(matchedExisting);
      return;
    }

    finalizeBowlerSelection(cleaned, true);
  };

  const handleContinueSameBowler = () => {
    if (!sameBowlerWarning) return;
    finalizeBowlerSelection(sameBowlerWarning.idOrName, sameBowlerWarning.isNew);
  };

  const handleDeclineSameBowler = () => {
    setSelectedBowlerId(null);
    setNewBowlerName('');
    setSameBowlerWarning(null);
    setBowlerError(null);
  };

  const handleStartSecondInningsSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!inn2Opener1.trim() || !inn2Opener2.trim() || !inn2Bowler.trim()) {
      setInn2Error('Please enter striker, non-striker, and opening bowler names.');
      setInn2Shake((k) => k + 1);
      return;
    }
    setInn2Error(null);
    onStartSecondInnings?.(
      inn2Opener1.trim(),
      inn2Opener2.trim(),
      inn2Bowler.trim(),
      match.followOnPending ? enforceFollowOn : false
    );
  };

  const isScoringActive =
    !readOnly && !innings.isCompleted && match.status !== 'completed' && !isDayDone;
  const activeExtraObj =
    EXTRA_MODES.find((m) => m.id === extraMode) || EXTRA_MODES[0];

  const statusLineText = bowlerError
    ? `${bowlerError} — choose a bowler above before scoring.`
    : needsBowler
      ? 'Over complete — select the next bowler above.'
      : needsNextBatter
        ? latestBallEvent?.dismissalType === 'retired_hurt'
          ? 'Batter retired hurt — send next batter to crease above.'
          : 'Wicket fallen — send next batter to crease above.'
        : activeExtraObj.hint;

  const statusLineIsError = Boolean(bowlerError);

  const recordDeliveryDock =
    isScoringActive && typeof document !== 'undefined'
      ? createPortal(
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="fixed bottom-0 left-0 right-0 z-40 m-0 p-0 shadow-[0_-10px_28px_-2px_rgba(10,29,61,0.24),0_-2px_8px_rgba(10,29,61,0.12)] dark:shadow-[0_-14px_34px_-2px_rgba(0,0,0,0.78),0_-4px_12px_rgba(0,0,0,0.55)]"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-full left-0 right-0 h-5 bg-gradient-to-t from-slate-900/15 dark:from-black/60 to-transparent"
            />
            <section
              aria-label="Record Delivery Console"
              className="w-full bg-white dark:bg-[#0D2144] border-t-2 border-blue-600 dark:border-blue-500 overflow-hidden"
            >
              {/* Console Header + Sliding Extras Bar */}
              <div className="bg-sky-200/90 dark:bg-[#070E20] border-b border-sky-300/90 dark:border-slate-800 text-slate-900 dark:text-white">
                <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 sm:py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white whitespace-nowrap">
                      Record Delivery
                    </h3>
                    {innings.balls.length > 0 && (
                      <button
                        type="button"
                        onClick={onUndoBall}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-blue-800 hover:text-blue-950 bg-white/85 hover:bg-white border border-sky-300/80 dark:border-white/25 dark:text-white dark:bg-white/15 dark:hover:bg-white/25 transition-colors whitespace-nowrap"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Undo</span>
                      </button>
                    )}
                  </div>

                  {/* Extras Mode Segmented Bar with sliding highlight */}
                  <div className="grid grid-cols-5 sm:flex items-center gap-1 p-0.5 sm:p-1 bg-white/60 dark:bg-slate-950/35 border border-sky-300/70 dark:border-sky-400/40 rounded-xl w-full sm:w-auto">
                    {EXTRA_MODES.map((mode) => {
                      const isActive = extraMode === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => switchExtraMode(mode.id)}
                          className={`relative px-1 sm:px-3 py-1 text-[10px] sm:text-xs font-semibold rounded-lg transition-colors truncate ${
                            isActive
                              ? 'text-blue-700 dark:text-[#0A1D3D]'
                              : 'text-slate-700 hover:text-slate-950 dark:text-sky-100 dark:hover:text-white'
                          }`}
                        >
                          {isActive && (
                            <motion.span
                              layoutId="extras-mode-pill"
                              transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                              className="absolute inset-0 bg-white rounded-lg shadow-sm border border-sky-200/80 dark:border-transparent"
                            />
                          )}
                          <span className="relative z-10">{mode.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Fixed-Height Sliding Keypad Body — consistent height across Normal/Wide/No Ball/Bye/Leg Bye */}
              <div className="max-w-7xl mx-auto px-3 sm:px-6 pt-2 pb-2.5 sm:py-3">
                {showWicketForm ? (
                  <form
                    onSubmit={handleWicketSubmit}
                    className="space-y-3 max-h-[55vh] overflow-y-auto pr-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <h4 className="font-display text-sm font-bold text-[#0A1D3D] dark:text-white">
                          Record Wicket
                        </h4>
                        {extraMode !== 'none' && (
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/60 text-[#0A1D3D] dark:text-blue-200 border border-blue-200 dark:border-blue-800">
                            {activeExtraObj.label}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowWicketForm(false)}
                        className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-[#0A1D3D] dark:hover:text-white transition-colors"
                      >
                        Cancel
                      </button>
                    </div>

                    {getDismissalRuleNote(extraMode) && (
                      <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                        {getDismissalRuleNote(extraMode)}
                      </p>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2">
                      {DISMISSAL_OPTIONS.map((opt) => {
                        const allowed = getAllowedDismissals(extraMode);
                        const isAllowed = allowed.includes(opt.value);
                        const isSelected = isAllowed && dismissalType === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            disabled={!isAllowed}
                            onClick={() => {
                              if (isAllowed) setDismissalType(opt.value);
                            }}
                            title={
                              isAllowed
                                ? opt.label
                                : `${opt.label} is not allowed on a ${activeExtraObj.label} delivery`
                            }
                            className={`py-2 px-2 text-xs font-medium rounded-lg border transition-colors ${
                              !isAllowed
                                ? 'bg-slate-100 dark:bg-slate-900 text-slate-400 dark:text-slate-600 border-slate-200 dark:border-slate-800 opacity-45 cursor-not-allowed'
                                : isSelected
                                  ? 'bg-red-700 hover:bg-red-600 text-white border-red-700'
                                  : 'bg-white dark:bg-[#070E20] text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-red-50 hover:border-red-300 dark:hover:bg-slate-800'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>

                    {(dismissalType === 'retired_hurt' || dismissalType === 'retired_out') && (
                      <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                        {dismissalType === 'retired_hurt'
                          ? 'Retired Hurt: batter leaves injured without losing a wicket and may return later.'
                          : 'Retired Out: counts as a team wicket (not credited to the bowler).'}
                      </p>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {(dismissalType === 'caught' ||
                        dismissalType === 'stumped' ||
                        dismissalType === 'run_out') && (
                        <div className="space-y-1">
                          <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Fielder / Keeper Name (Optional)
                          </span>
                          <AutocompleteInput
                            maxLength={40}
                            value={fielderName}
                            ariaLabel="Fielder / Keeper Name"
                            options={fielderOptions}
                            openOnFocus
                            placement="up"
                            onChange={(val) => setFielderName(val)}
                            placeholder="Fielder name"
                            inputClassName="w-full px-3 py-2 text-sm bg-white dark:bg-[#070E20] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-800 dark:focus:border-blue-500"
                          />
                        </div>
                      )}

                      {(dismissalType === 'run_out' ||
                        dismissalType === 'retired_hurt' ||
                        dismissalType === 'retired_out') && (
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {dismissalType === 'run_out' ? 'Who Got Out?' : 'Which Batter?'}
                          <select
                            value={runOutTarget}
                            onChange={(e) =>
                              setRunOutTarget(e.target.value as 'striker' | 'non_striker')
                            }
                            className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-[#070E20] text-slate-900 dark:text-white focus:outline-none focus:border-blue-800 dark:focus:border-blue-500"
                          >
                            <option value="striker">
                              {striker?.name || 'Striker'} (Striker)
                            </option>
                            <option value="non_striker">
                              {nonStriker?.name || 'Non-Striker'} (Non-Striker)
                            </option>
                          </select>
                        </label>
                      )}

                      {dismissalType === 'run_out' && (
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Runs Completed Before Run Out
                          <input
                            type="number"
                            min={0}
                            max={4}
                            value={wicketRuns}
                            onChange={(e) => setWicketRuns(Number(e.target.value))}
                            className="mt-1 w-full px-3 py-2 text-sm font-mono bg-white dark:bg-[#070E20] text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-800 dark:focus:border-blue-500"
                          />
                        </label>
                      )}
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        className="min-h-[42px] px-5 py-2 bg-red-700 hover:bg-red-600 text-white text-sm font-semibold rounded-xl transition-colors"
                      >
                        Confirm Wicket
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="h-[116px] sm:h-[78px] overflow-hidden">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={extraMode}
                        initial={{ opacity: 0, x: extraSlideDir * 28 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -extraSlideDir * 28 }}
                        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                        className="h-full flex flex-col justify-between gap-2"
                      >
                        <div
                          ref={statusLineRef}
                          className={`h-5 flex items-center gap-1.5 text-[11px] sm:text-xs font-medium truncate ${
                            statusLineIsError
                              ? 'text-red-700 dark:text-red-300 font-semibold'
                              : 'text-[#0A1D3D] dark:text-blue-200'
                          }`}
                        >
                          {statusLineIsError && (
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span className="truncate">{statusLineText}</span>
                        </div>

                        <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5 sm:gap-2">
                          {[0, 1, 2, 3, 4, 5, 6].map((run) => {
                            const disabled =
                              needsNextBatter ||
                              ((extraMode === 'bye' || extraMode === 'legbye') && run === 0);
                            const isBoundary = run === 4 || run === 6;
                            return (
                              <button
                                key={run}
                                type="button"
                                disabled={disabled}
                                onClick={() => handleRunPress(run)}
                                className={`h-10 sm:h-12 rounded-xl font-mono text-base sm:text-lg font-bold tabular-nums transition-colors active:scale-[0.97] disabled:opacity-40 ${
                                  isBoundary
                                    ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-xs shadow-blue-600/30'
                                    : 'bg-blue-50/80 dark:bg-blue-950/60 hover:bg-blue-100 hover:text-blue-950 dark:hover:bg-blue-900/60 text-blue-950 dark:text-blue-100 border border-blue-200/80 dark:border-blue-900/50'
                                }`}
                              >
                                {run === 5 ? '+5' : run}
                              </button>
                            );
                          })}

                          <button
                            type="button"
                            disabled={needsNextBatter}
                            onClick={handleOpenWicket}
                            className="h-10 sm:h-12 rounded-xl font-mono text-sm sm:text-base font-bold bg-red-700 hover:bg-red-600 text-white transition-colors active:scale-[0.97] disabled:opacity-40"
                          >
                            OUT
                          </button>
                        </div>
                      </motion.div>
                    </AnimatePresence>
                  </div>
                )}
              </div>
            </section>
          </motion.div>,
          document.body
        )
      : null;

  const deliveryPopupOverlay =
    typeof document !== 'undefined'
      ? createPortal(
          <AnimatePresence>
            {activeDeliveryPopup && (
              <motion.div
                key={`delivery-popup-backdrop-${activeDeliveryPopup.id}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                onClick={() => setActiveDeliveryPopup(null)}
                role="status"
                aria-live="polite"
                className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 cursor-pointer"
              >
                <motion.div
                  key={`delivery-popup-card-${activeDeliveryPopup.id}`}
                  initial={{ opacity: 0, scale: 0.88, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.92, y: -8 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className={`relative w-full max-w-md rounded-2xl overflow-hidden shadow-2xl border ${
                    activeDeliveryPopup.variant === 'wicket'
                      ? 'border-red-500/80 shadow-red-950/50'
                      : activeDeliveryPopup.variant === 'six'
                        ? 'border-cyan-400/80 shadow-cyan-950/50'
                        : activeDeliveryPopup.variant === 'four'
                          ? 'border-amber-400/80 shadow-amber-950/50'
                          : 'border-blue-400/60 shadow-slate-950/50'
                  }`}
                >
                  <button
                    type="button"
                    aria-label="Close delivery animation"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveDeliveryPopup(null);
                    }}
                    className="absolute top-2.5 right-2.5 z-20 w-7 h-7 rounded-lg bg-slate-950/45 hover:bg-slate-950/75 text-white/85 hover:text-white flex items-center justify-center transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>

                  <CricketGroundAnimation
                    outcome={activeDeliveryPopup.outcome}
                    dismissalType={activeDeliveryPopup.dismissalType}
                    staticGround={activeDeliveryPopup.staticGround}
                    sequenceId={activeDeliveryPopup.id}
                    containerClassName="relative bg-gradient-to-b from-emerald-900 via-emerald-800 to-emerald-950 dark:from-[#061A17] dark:via-[#082620] dark:to-[#051412] px-4 pt-5 pb-4"
                    svgClassName="w-full h-60 sm:h-64 select-none overflow-visible"
                  >
                    {/* Centered Pop-Up Graphic In Front of Ground Animation (appears right after ground animation finishes) */}
                    {showPopupNumber && (
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                        {activeDeliveryPopup.variant === 'four' && (
                          <>
                            <motion.div
                              initial={{ scale: 0.35, opacity: 0.95 }}
                              animate={{ scale: 2.1, opacity: 0 }}
                              transition={{ duration: 0.9, ease: 'easeOut' }}
                              className="absolute w-28 h-28 rounded-full border-4 border-amber-300/90"
                            />
                            {CELEBRATION_SPARKLES_FOUR.map((p, idx) => {
                              const rad = (p.angle * Math.PI) / 180;
                              const tx = Math.cos(rad) * p.dist;
                              const ty = Math.sin(rad) * p.dist;
                              return (
                                <motion.span
                                  key={`four-spark-${idx}`}
                                  initial={{ x: 0, y: 0, scale: 0.3, opacity: 1 }}
                                  animate={{ x: tx, y: ty, scale: [0.6, 1.3, 0], opacity: [1, 1, 0] }}
                                  transition={{ duration: 0.85, ease: 'easeOut' }}
                                  className={`absolute rounded-full ${p.size} ${p.color}`}
                                />
                              );
                            })}
                          </>
                        )}

                        {activeDeliveryPopup.variant === 'six' && (
                          <>
                            <motion.div
                              initial={{ scale: 0.35, opacity: 0.95 }}
                              animate={{ scale: 2.35, opacity: 0 }}
                              transition={{ duration: 1.0, ease: 'easeOut' }}
                              className="absolute w-28 h-28 rounded-full border-4 border-cyan-300/90"
                            />
                            <motion.div
                              initial={{ scale: 0.3, opacity: 0.85 }}
                              animate={{ scale: 1.9, opacity: 0 }}
                              transition={{ duration: 0.85, delay: 0.08, ease: 'easeOut' }}
                              className="absolute w-24 h-24 rounded-full border-2 border-fuchsia-400/90"
                            />
                            {CELEBRATION_SPARKLES_SIX.map((p, idx) => {
                              const rad = (p.angle * Math.PI) / 180;
                              const tx = Math.cos(rad) * p.dist;
                              const ty = Math.sin(rad) * p.dist;
                              return (
                                <motion.span
                                  key={`six-spark-${idx}`}
                                  initial={{ x: 0, y: 0, scale: 0.3, opacity: 1 }}
                                  animate={{ x: tx, y: ty, scale: [0.7, 1.4, 0], opacity: [1, 1, 0] }}
                                  transition={{ duration: 0.9, ease: 'easeOut' }}
                                  className={`absolute rounded-full ${p.size} ${p.color}`}
                                />
                              );
                            })}
                          </>
                        )}

                        {activeDeliveryPopup.variant === 'wicket' && (
                          <motion.div
                            initial={{ scale: 0.4, opacity: 0.95 }}
                            animate={{ scale: 2.1, opacity: 0 }}
                            transition={{ duration: 0.85, ease: 'easeOut' }}
                            className="absolute w-28 h-28 rounded-full border-4 border-red-500/90"
                          />
                        )}

                        {/* Main Pop-Up Display Value (No Blurry Backing Box) */}
                        <motion.div
                          initial={{ scale: 0.4, opacity: 0, y: 10 }}
                          animate={{
                            scale:
                              activeDeliveryPopup.variant === 'normal'
                                ? [0.55, 1.12, 1]
                                : [0.45, 1.22, 1],
                            opacity: 1,
                            y: 0,
                          }}
                          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                          className="relative z-10 flex flex-col items-center text-center"
                        >
                          <span
                            className={`font-display leading-none tracking-tight tabular-nums select-none ${
                              activeDeliveryPopup.variant === 'wicket'
                                ? `font-black ${
                                    activeDeliveryPopup.displayValue.length <= 4
                                      ? 'text-6xl sm:text-7xl'
                                      : activeDeliveryPopup.displayValue.length >= 11
                                        ? 'text-3xl sm:text-5xl'
                                        : 'text-4xl sm:text-5xl'
                                  } text-red-500 [text-shadow:0_3px_0_rgba(0,0,0,0.95),0_0_10px_rgba(0,0,0,0.95),0_6px_20px_rgba(0,0,0,0.95)]`
                                : activeDeliveryPopup.variant === 'six'
                                  ? 'font-black text-7xl sm:text-8xl text-cyan-300 [text-shadow:0_3px_0_rgba(0,0,0,0.95),0_0_10px_rgba(0,0,0,0.95),0_6px_20px_rgba(0,0,0,0.95),0_0_24px_rgba(34,211,238,0.8)]'
                                  : activeDeliveryPopup.variant === 'four'
                                    ? 'font-black text-7xl sm:text-8xl text-amber-300 [text-shadow:0_3px_0_rgba(0,0,0,0.95),0_0_10px_rgba(0,0,0,0.95),0_6px_20px_rgba(0,0,0,0.95),0_0_24px_rgba(251,191,36,0.8)]'
                                    : 'font-black text-6xl sm:text-7xl text-white [text-shadow:0_3px_0_rgba(0,0,0,0.95),0_0_10px_rgba(0,0,0,0.95),0_6px_20px_rgba(0,0,0,0.95)]'
                            }`}
                          >
                            {activeDeliveryPopup.displayValue}
                          </span>

                          {activeDeliveryPopup.subtitle && (
                            <span
                              className={`mt-1.5 font-mono text-[11px] sm:text-xs font-extrabold tracking-widest uppercase [text-shadow:0_2px_0_rgba(0,0,0,0.98),0_0_6px_rgba(0,0,0,0.98),0_3px_12px_rgba(0,0,0,0.98)] ${
                                activeDeliveryPopup.variant === 'wicket'
                                  ? 'text-red-300'
                                  : activeDeliveryPopup.variant === 'six'
                                    ? 'text-fuchsia-300'
                                    : activeDeliveryPopup.variant === 'four'
                                      ? 'text-amber-200'
                                      : 'text-white'
                              }`}
                            >
                              {activeDeliveryPopup.subtitle}
                            </span>
                          )}
                        </motion.div>
                      </div>
                    )}
                  </CricketGroundAnimation>

                  <div className="bg-[#071A15] border-t border-emerald-800/70 px-4 py-2 text-center">
                    <span className="text-[11px] font-medium text-emerald-200/80">
                      Tap anywhere to continue
                    </span>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )
      : null;

  return (
    <>
    <div className="w-full md:max-w-7xl md:mx-auto md:px-6">
      <div
        className={`space-y-4 sm:space-y-5 ${
          isScoringActive ? 'pb-48 sm:pb-40' : 'pb-6'
        }`}
      >
        {/* Match Completed Banner */}
        {match.status === 'completed' && (
          <section className="bg-white dark:bg-[#0D2144] border-y md:border border-blue-200/80 dark:border-slate-800 rounded-none md:rounded-2xl p-4 sm:p-6 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#0A1D3D] dark:text-blue-400 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-display text-lg font-bold text-[#0A1D3D] dark:text-white">
                      Match Completed
                    </h3>
                    <p className="text-sm text-slate-700 dark:text-slate-300 mt-0.5">
                      {match.resultText}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={onViewScorecard}
                    className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-xs sm:text-sm font-medium rounded-xl transition-colors whitespace-nowrap"
                  >
                    View Scorecard
                  </button>
                  {!readOnly && onNewMatch && (
                    <button
                      type="button"
                      onClick={onNewMatch}
                      className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-blue-100 hover:text-[#0A1D3D] dark:hover:bg-blue-900/60 dark:hover:text-blue-100 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-medium rounded-xl transition-colors whitespace-nowrap"
                    >
                      New Match
                    </button>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* Test Match Day Completed Banner */}
          {testMode && isDayDone && match.status !== 'completed' && (
            <section className="bg-white dark:bg-[#0D2144] border-y md:border border-blue-200/80 dark:border-slate-800 rounded-none md:rounded-2xl overflow-hidden shadow-xs">
              <div className="px-4 sm:px-5 py-3.5 bg-sky-200/90 dark:bg-[#070E20] border-b border-sky-300/90 dark:border-slate-800 text-slate-900 dark:text-white">
                <h3 className="font-display text-base sm:text-lg font-bold">
                  {(match.currentDay ?? 1) >= (match.testConfig?.totalDays ?? 5)
                    ? `Final Day Complete (Day ${match.currentDay ?? 1})`
                    : `Day ${match.currentDay ?? 1} Complete — Stumps`}
                </h3>
              </div>
              <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                  Today: {formatOvers(match.dayBallsBowled ?? 0)} / {match.testConfig?.oversPerDay ?? match.oversLimit} overs
                  {leadTrailText ? ` · ${leadTrailText}` : ''}
                </p>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {onOpenDaySummary && (
                    <button
                      type="button"
                      onClick={onOpenDaySummary}
                      className="px-3.5 py-2 rounded-xl border border-blue-200 dark:border-blue-800/80 bg-blue-50 dark:bg-blue-950/60 text-xs font-semibold text-blue-800 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-900/60 transition-colors"
                    >
                      Day Summary
                    </button>
                  )}
                  {!readOnly && (match.currentDay ?? 1) < (match.testConfig?.totalDays ?? 5) && onStartNextDay && (
                    <button
                      type="button"
                      onClick={onStartNextDay}
                      className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-xs font-semibold transition-colors"
                    >
                      Start Day {(match.currentDay ?? 1) + 1}
                    </button>
                  )}
                  {!readOnly && (match.currentDay ?? 1) >= (match.testConfig?.totalDays ?? 5) && onFinishMatchOutcome && (
                    <>
                      {match.testConfig?.drawEnabled !== false && (
                        <button
                          type="button"
                          onClick={() => onFinishMatchOutcome('draw')}
                          className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-xs font-semibold transition-colors"
                        >
                          End as Draw
                        </button>
                      )}
                      {match.testConfig?.tieEnabled !== false && (
                        <button
                          type="button"
                          onClick={() => onFinishMatchOutcome('tie')}
                          className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          End as Tie
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* Transition to Next Innings Prompt (innings 2, 3, or 4) */}
          {innings.isCompleted &&
            match.currentInnings < maxTotalInnings &&
            match.status !== 'completed' &&
            !isDayDone && (
            readOnly ? (
              <section className="bg-white dark:bg-[#0D2144] border-y md:border border-blue-200/80 dark:border-slate-800 rounded-none md:rounded-2xl overflow-hidden shadow-xs">
                <div className="px-4 sm:px-5 py-3.5 bg-sky-200/90 dark:bg-[#070E20] border-b border-sky-300/90 dark:border-slate-800 text-slate-900 dark:text-white">
                  <h3 className="font-display text-base sm:text-lg font-bold">
                    Innings Break
                  </h3>
                </div>
                <p className="p-4 sm:p-5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                  {testMode
                    ? `${getInningsLabel(match.currentInnings)} complete${innings.isDeclared ? ' (declared)' : ''}. Waiting for ${getInningsLabel((match.currentInnings + 1) as 2 | 3 | 4)} to begin.`
                    : (
                      <>
                        {match.innings1.bowlingTeam} need{' '}
                        <span className="font-mono font-semibold text-[#0A1D3D] dark:text-white tabular-nums">
                          {match.innings1.runs + 1}
                        </span>{' '}
                        runs in {match.oversLimit} overs to win. Waiting for 2nd innings to begin.
                      </>
                    )}
                </p>
              </section>
            ) : (
            <section className="bg-white dark:bg-[#0D2144] border-y md:border border-blue-200/80 dark:border-slate-800 rounded-none md:rounded-2xl overflow-hidden shadow-xs">
              <div className="px-4 sm:px-5 py-3.5 sm:py-4 bg-sky-200/90 dark:bg-[#070E20] border-b border-sky-300/90 dark:border-slate-800 text-slate-900 dark:text-white">
                <h3 className="font-display text-base sm:text-lg font-bold">
                  {getInningsLabel(match.currentInnings)} Complete{innings.isDeclared ? ' (Declared)' : ''} — Start {getInningsLabel((match.currentInnings + 1) as 2 | 3 | 4)}
                </h3>
                <p className="mt-0.5 text-[11px] sm:text-xs text-slate-700 dark:text-sky-100">
                  {testMode ? (
                    <>
                      Batting next: <span className="font-semibold">{inn2BattingTeam}</span>
                      {leadTrailText ? ` · ${leadTrailText}` : ''}
                    </>
                  ) : (
                    <>
                      {match.innings1.bowlingTeam} need{' '}
                      <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                        {match.innings1.runs + 1}
                      </span>{' '}
                      runs in {match.oversLimit} overs.
                    </>
                  )}
                </p>
              </div>
              <form
                onSubmit={handleStartSecondInningsSubmit}
                noValidate
                className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-3 gap-3"
              >
                {testMode && match.followOnPending && (
                  <div className="sm:col-span-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/70 space-y-2">
                    <p className="text-xs font-semibold text-slate-900 dark:text-amber-100">
                      Follow-on Available ({followOnDeficit ?? 0} run deficit)
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-amber-200/80">
                      {match.innings1.battingTeam} can bat again normally, or enforce the follow-on so {match.innings2?.battingTeam} bat again immediately.
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setEnforceFollowOn(false)}
                        className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                          !enforceFollowOn
                            ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        Normal ({match.innings1.battingTeam} bat)
                      </button>
                      <button
                        type="button"
                        onClick={() => setEnforceFollowOn(true)}
                        className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                          enforceFollowOn
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        Enforce Follow-on ({match.innings2?.battingTeam})
                      </button>
                    </div>
                  </div>
                )}

                {inn2Error && (
                  <div className="sm:col-span-3">
                    <FormErrorBanner
                      message={inn2Error}
                      shakeKey={inn2Shake}
                      compact
                      onDismiss={() => setInn2Error(null)}
                    />
                  </div>
                )}
                <div className="space-y-1">
                  <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Striker
                  </span>
                  <AutocompleteInput
                    maxLength={50}
                    value={inn2Opener1}
                    ariaLabel="Striker"
                    options={inn2Opener1Options}
                    openOnFocus
                    onChange={(val) => {
                      setInn2Opener1(val);
                      if (inn2Error) setInn2Error(null);
                    }}
                    placeholder="Striker name"
                    inputClassName="w-full px-3 py-2 text-sm bg-white dark:bg-[#070E20] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-800 dark:focus:border-blue-500"
                  />
                </div>
                <div className="space-y-1">
                  <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Non-Striker
                  </span>
                  <AutocompleteInput
                    maxLength={50}
                    value={inn2Opener2}
                    ariaLabel="Non-Striker"
                    options={inn2Opener2Options}
                    openOnFocus
                    onChange={(val) => {
                      setInn2Opener2(val);
                      if (inn2Error) setInn2Error(null);
                    }}
                    placeholder="Non-striker name"
                    inputClassName="w-full px-3 py-2 text-sm bg-white dark:bg-[#070E20] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-800 dark:focus:border-blue-500"
                  />
                </div>
                <div className="space-y-1">
                  <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Opening Bowler
                  </span>
                  <AutocompleteInput
                    maxLength={50}
                    value={inn2Bowler}
                    ariaLabel="Opening Bowler"
                    options={inn2BowlerOptions}
                    openOnFocus
                    onChange={(val) => {
                      setInn2Bowler(val);
                      if (inn2Error) setInn2Error(null);
                    }}
                    placeholder="Bowler name"
                    inputClassName="w-full px-3 py-2 text-sm bg-white dark:bg-[#070E20] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-800 dark:focus:border-blue-500"
                  />
                </div>
                <div className="sm:col-span-3 flex justify-end pt-2">
                  <button
                    type="submit"
                    className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-sm font-semibold rounded-xl transition-colors"
                  >
                    Start {getInningsLabel((match.currentInnings + 1) as 2 | 3 | 4)}
                  </button>
                </div>
              </form>
            </section>
            )
          )}

          {/* Next Batter Prompt After Wicket — Mobile Responsive */}
          {needsNextBatter && !readOnly && (
            <section className="bg-amber-50 dark:bg-amber-950/40 border-y md:border border-amber-200 dark:border-amber-800 rounded-none md:rounded-2xl p-4 sm:p-5 space-y-3">
              <div>
                <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-amber-100">
                  {latestBallEvent?.dismissalType === 'retired_hurt'
                    ? 'Batter Retired Hurt — Send Next Batter to Crease'
                    : 'Wicket Fallen — Send Next Batter to Crease'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-amber-200/80 mt-0.5">
                  Enter the incoming batter&apos;s name (or select a retired hurt batter) to resume scoring.
                </p>
              </div>
              <FormErrorBanner
                message={nextBatterError}
                shakeKey={nextBatterShake}
                compact
                onDismiss={() => setNextBatterError(null)}
              />
              <form
                onSubmit={handleAddBatterSubmit}
                noValidate
                className="flex flex-col sm:flex-row gap-2.5"
              >
                <div className="w-full min-w-0 sm:flex-1">
                  <AutocompleteInput
                    maxLength={50}
                    autoFocus
                    value={nextBatterName}
                    ariaLabel={`Batter ${innings.batters.length + 1} name`}
                    options={nextBatterOptions}
                    openOnFocus
                    onChange={(val) => {
                      setNextBatterName(val);
                      if (nextBatterError) setNextBatterError(null);
                    }}
                    placeholder={`Batter ${innings.batters.length + 1} name`}
                    inputClassName="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#070E20] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-800 dark:focus:border-blue-500"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <UserPlus className="w-4 h-4 shrink-0" />
                  <span>Send to Crease</span>
                </button>
                {innings.wickets >= 10 && onEndInnings && (
                  <button
                    type="button"
                    onClick={onEndInnings}
                    className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 bg-red-600 hover:bg-red-700 dark:bg-red-700 dark:hover:bg-red-600 text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0"
                  >
                    End Innings
                  </button>
                )}
              </form>
            </section>
          )}

          {/* Unified Crease Matchup, Current Over & Extras Card — matched to Scorecard & Insights UI */}
          <div className="w-full space-y-0 overflow-hidden md:rounded-2xl border-y md:border border-blue-200/80 dark:border-slate-800 bg-white dark:bg-[#0D2144] md:shadow-xs">
            {/* On-Crease Batters Table */}
            <section>
              <div className="px-4 sm:px-5 py-3 sm:py-3.5 bg-sky-200/90 dark:bg-[#070E20] border-b border-sky-300/90 dark:border-slate-800 text-slate-900 dark:text-white flex items-center justify-between gap-4">
                <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  Batters at Crease
                </h3>
                {!readOnly && striker && nonStriker && !innings.isCompleted && (
                  <button
                    type="button"
                    onClick={onSwapStrike}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold text-blue-800 hover:text-blue-950 bg-white/85 hover:bg-white border border-sky-300/80 dark:border-white/25 dark:text-white dark:bg-white/15 dark:hover:bg-white/25 transition-colors whitespace-nowrap"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    <span>Swap Strike</span>
                  </button>
                )}
              </div>

              <table className="w-full text-[11px] sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#0A1735] text-[10px] sm:text-xs text-slate-600 dark:text-slate-300">
                    <th className="py-2.5 pl-3 pr-1 sm:px-5 text-left font-medium">Batter</th>
                    <th className="py-2.5 px-1 sm:px-3 text-right font-medium">R</th>
                    <th className="py-2.5 px-1 sm:px-3 text-right font-medium">B</th>
                    <th className="py-2.5 px-1 sm:px-3 text-right font-medium">4s</th>
                    <th className="py-2.5 px-1 sm:px-3 text-right font-medium">6s</th>
                    <th className="py-2.5 pl-1 pr-3 sm:px-5 text-right font-medium">SR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60 bg-white dark:bg-[#0D2144]">
                  {[striker, nonStriker].filter(Boolean).map((batter, idx) => (
                    <tr
                      key={batter!.id}
                      className="hover:bg-blue-50/40 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 sm:py-3 pl-3 pr-1 sm:px-5 font-medium text-slate-900 dark:text-white max-w-[115px] sm:max-w-none">
                        <div className="flex items-center">
                          <span className="truncate">{batter!.name}</span>
                          {idx === 0 && (
                            <span
                              className="ml-1 font-mono text-blue-700 dark:text-blue-400 font-bold shrink-0"
                              title="On Strike"
                            >
                              *
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 sm:py-3 px-1 sm:px-3 text-right font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                        {batter!.runs}
                      </td>
                      <td className="py-2.5 sm:py-3 px-1 sm:px-3 text-right font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                        {batter!.balls}
                      </td>
                      <td className="py-2.5 sm:py-3 px-1 sm:px-3 text-right font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                        {batter!.fours}
                      </td>
                      <td className="py-2.5 sm:py-3 px-1 sm:px-3 text-right font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                        {batter!.sixes}
                      </td>
                      <td className="py-2.5 sm:py-3 pl-1 pr-3 sm:px-5 text-right font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                        {calcStrikeRate(batter!.runs, batter!.balls)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            {/* Current Bowler Table */}
            <section>
              <div
                ref={bowlerSectionRef}
                className="px-4 sm:px-5 py-3 sm:py-3.5 bg-sky-200/90 dark:bg-[#070E20] border-y border-sky-300/90 dark:border-slate-800 text-slate-900 dark:text-white flex items-center justify-between gap-2 sm:gap-4"
              >
                <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                  Current Bowler
                  {needsBowler && (
                    <span className="ml-1.5 text-xs sm:text-sm text-amber-900 dark:text-amber-200 font-semibold">
                      | Choose bowler for Over {currentOverNumber + 1}
                    </span>
                  )}
                </h3>
                {!readOnly && !innings.isCompleted && !needsBowler && (
                  <button
                    type="button"
                    onClick={() => setShowBowlerPicker((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-semibold text-blue-800 hover:text-blue-950 bg-white/85 hover:bg-white border border-sky-300/80 dark:border-white/25 dark:text-white dark:bg-white/15 dark:hover:bg-white/25 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>{showBowlerPicker ? 'Close Picker' : 'Change Bowler'}</span>
                  </button>
                )}
              </div>

              {currentBowler ? (
                <table className="w-full text-[11px] sm:text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#0A1735] text-[10px] sm:text-xs text-slate-600 dark:text-slate-300">
                      <th className="py-2.5 pl-3 pr-1 sm:px-5 text-left font-medium">Bowler</th>
                      <th className="py-2.5 px-1 sm:px-3 text-right font-medium">O</th>
                      <th className="py-2.5 px-1 sm:px-3 text-right font-medium">M</th>
                      <th className="py-2.5 px-1 sm:px-3 text-right font-medium">R</th>
                      <th className="py-2.5 px-1 sm:px-3 text-right font-medium">W</th>
                      <th className="py-2.5 pl-1 pr-3 sm:px-5 text-right font-medium">
                        <span className="sm:hidden">Ec</span>
                        <span className="hidden sm:inline">Econ</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white dark:bg-[#0D2144]">
                    <tr className="hover:bg-blue-50/40 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-2.5 sm:py-3 pl-3 pr-1 sm:px-5 font-medium text-slate-900 dark:text-white max-w-[115px] sm:max-w-none truncate">
                        {currentBowler.name}
                      </td>
                      <td className="py-2.5 sm:py-3 px-1 sm:px-3 text-right font-mono text-slate-700 dark:text-slate-200 tabular-nums">
                        {formatOvers(currentBowler.legalBalls)}
                      </td>
                      <td className="py-2.5 sm:py-3 px-1 sm:px-3 text-right font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                        {currentBowler.maidens}
                      </td>
                      <td className="py-2.5 sm:py-3 px-1 sm:px-3 text-right font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                        {currentBowler.runs}
                      </td>
                      <td className="py-2.5 sm:py-3 px-1 sm:px-3 text-right font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                        {currentBowler.wickets}
                      </td>
                      <td className="py-2.5 sm:py-3 pl-1 pr-3 sm:px-5 text-right font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                        {calcEconomy(currentBowler.runs, currentBowler.legalBalls)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              ) : (
                <div className="px-4 sm:px-5 py-3 text-xs text-slate-600 dark:text-slate-300 bg-white dark:bg-[#0D2144]">
                  No bowler selected for Over {currentOverNumber + 1}.
                  {previousBowler && (
                    <span className="ml-1 text-slate-500 dark:text-slate-400">
                      (Previous over: {previousBowler.name})
                    </span>
                  )}
                </div>
              )}

              {/* Choose Bowler Panel */}
              {isBowlerChooserOpen && (
                <div className="p-4 bg-slate-100 dark:bg-[#0A1735] border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <p className="text-xs font-semibold text-[#0A1D3D] dark:text-blue-200">
                    Choose Bowler
                  </p>

                  {/* Same Bowler Warning Confirmation */}
                  {sameBowlerWarning && (
                    <div
                      role="alert"
                      className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 space-y-2.5"
                    >
                      <div className="flex items-start gap-2 text-xs font-medium text-amber-950 dark:text-amber-100">
                        <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        <span>
                          You have chosen the same bowler ({sameBowlerWarning.name}), do you want to continue anyway?
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleContinueSameBowler}
                          className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-xs font-semibold transition-colors"
                        >
                          Continue anyway
                        </button>
                        <button
                          type="button"
                          onClick={handleDeclineSameBowler}
                          className="px-3.5 py-1.5 rounded-lg bg-white dark:bg-[#0B152C] border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold transition-colors"
                        >
                          No, Let me change
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Empty Enter Error */}
                  <FormErrorBanner
                    message={bowlerError}
                    shakeKey={bowlerErrorShake}
                    compact
                    onDismiss={() => setBowlerError(null)}
                  />

                  {/* Add / Confirm Bowler Form with Autocomplete */}
                  <form
                    onSubmit={handleBowlerFormSubmit}
                    className="flex flex-col sm:flex-row gap-2"
                  >
                    <div className="w-full min-w-0 sm:flex-1">
                      <AutocompleteInput
                        maxLength={50}
                        value={newBowlerName}
                        ariaLabel="Bowler name"
                        options={bowlerAutocompleteOptions}
                        openOnFocus
                        onChange={(val) => {
                          setNewBowlerName(val);
                          setSelectedBowlerId(null);
                          if (bowlerError) setBowlerError(null);
                          if (sameBowlerWarning) setSameBowlerWarning(null);
                        }}
                        onSelectOption={(opt) => {
                          const matched = innings.bowlers.find(
                            (b) => b.name.trim().toLowerCase() === opt.value.trim().toLowerCase()
                          );
                          if (matched) {
                            setSelectedBowlerId(matched.id);
                          }
                        }}
                        placeholder="Type bowler name..."
                        inputClassName="w-full px-3 py-2 text-xs sm:text-sm bg-white dark:bg-[#0B152C] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-800 dark:focus:border-blue-500"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full sm:w-auto min-h-[40px] px-4 py-2 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0"
                    >
                      Confirm Bowler
                    </button>
                  </form>
                </div>
              )}
            </section>

            {/* Current / End of Over Ball-by-Ball Timeline (hidden after match completed) */}
            {match.status !== 'completed' && (
              <section aria-label="Current Over Timeline">
                <div className="px-4 sm:px-5 py-3 sm:py-3.5 bg-sky-200/90 dark:bg-[#070E20] border-y border-sky-300/90 dark:border-slate-800 text-slate-900 dark:text-white flex items-center justify-between gap-2">
                  <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white whitespace-nowrap">
                    {justFinishedOver
                      ? 'This Over'
                      : `This Over (${currentOverNumber + 1})`}
                  </h3>
                  {!readOnly && match.status === 'in_progress' && innings.balls.length > 0 && (
                    <button
                      type="button"
                      onClick={onUndoBall}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-semibold text-blue-800 hover:text-blue-950 bg-white/85 hover:bg-white border border-sky-300/80 dark:border-white/25 dark:text-white dark:bg-white/15 dark:hover:bg-white/25 transition-colors whitespace-nowrap"
                    >
                      <RotateCcw className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                      <span>Undo</span>
                    </button>
                  )}
                </div>
                <div className="px-4 sm:px-5 py-3 sm:py-3.5 bg-white dark:bg-[#0D2144] flex items-center flex-nowrap gap-1.5 sm:gap-2 overflow-x-auto thin-scrollbar w-full">
                  {displayOverBalls.length === 0 ? (
                    <span className="text-xs text-slate-400 dark:text-slate-500 whitespace-nowrap">
                      No deliveries bowled yet
                    </span>
                  ) : (
                    displayOverBalls.map((ball) => (
                      <span
                        key={ball.id}
                        className={`inline-flex items-center justify-center min-w-[32px] sm:min-w-[36px] h-7 sm:h-8 px-1.5 sm:px-2 rounded-lg font-mono text-[11px] sm:text-xs font-semibold tabular-nums shrink-0 whitespace-nowrap ${
                          ball.isWicket && ball.dismissalType === 'retired_hurt'
                            ? 'bg-amber-600 text-white'
                            : ball.isWicket
                              ? 'bg-red-700 text-white'
                              : ball.batsmanRuns === 4 || ball.batsmanRuns === 6
                                ? 'bg-blue-600 dark:bg-blue-700 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                        }`}
                      >
                        {ball.label}
                      </span>
                    ))
                  )}
                </div>
              </section>
            )}

            {/* Innings Extras & Summary */}
            <section>
              <div className="px-4 sm:px-5 py-3 sm:py-3.5 bg-sky-200/90 dark:bg-[#070E20] border-y border-sky-300/90 dark:border-slate-800 text-slate-900 dark:text-white">
                <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  Innings Extras &amp; Summary
                </h3>
              </div>
              <div className="p-4 sm:p-5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-white dark:bg-[#0D2144]">
                <div className="flex items-center justify-between p-3 rounded-xl bg-slate-100 dark:bg-[#0A1735] border border-slate-200 dark:border-slate-700/70">
                  <span className="text-slate-600 dark:text-slate-300">Wides</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                    {innings.extras.wides}
                  </span>
                </div>
                <div className="flex items-center justify-between p-3 rounded-xl bg-slate-100 dark:bg-[#0A1735] border border-slate-200 dark:border-slate-700/70">
                  <span className="text-slate-600 dark:text-slate-300">No Balls</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                    {innings.extras.noBalls}
                  </span>
                </div>
                <div className="flex items-center justify-between p-3 rounded-xl bg-slate-100 dark:bg-[#0A1735] border border-slate-200 dark:border-slate-700/70">
                  <span className="text-slate-600 dark:text-slate-300">Byes</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                    {innings.extras.byes}
                  </span>
                </div>
                <div className="flex items-center justify-between p-3 rounded-xl bg-slate-100 dark:bg-[#0A1735] border border-slate-200 dark:border-slate-700/70">
                  <span className="text-slate-600 dark:text-slate-300">Leg Byes</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                    {innings.extras.legByes}
                  </span>
                </div>
              </div>
            </section>
          </div>

          {testMode && !readOnly && match.status !== 'completed' && !isDayDone && (
            <div className="px-4 sm:px-5 py-2.5 bg-slate-100 dark:bg-[#0A1735] border-y md:border border-slate-200 dark:border-slate-800 rounded-none md:rounded-2xl flex flex-wrap items-center justify-between gap-2 text-xs md:shadow-xs">
              <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                Day {match.currentDay ?? 1} of {match.testConfig?.totalDays ?? 5}
                {' · '}
                {formatOvers(match.dayBallsBowled ?? 0)} / {match.testConfig?.oversPerDay ?? match.oversLimit} ov today
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {onEndDay && (
                  showEndDayConfirm ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="text-slate-600 dark:text-slate-300 font-medium">Call stumps?</span>
                      <button
                        type="button"
                        onClick={() => {
                          setShowEndDayConfirm(false);
                          onEndDay();
                        }}
                        className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold transition-colors"
                      >
                        End Day {match.currentDay ?? 1}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowEndDayConfirm(false)}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#070E20] border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
                      >
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowEndDayConfirm(true)}
                      className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#070E20] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold transition-colors"
                    >
                      End Day
                    </button>
                  )
                )}
              </div>
            </div>
          )}
      </div>

      {recordDeliveryDock}
      {deliveryPopupOverlay}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {showTenWicketPopup && (
              <motion.div
                key="ten-wicket-overlay"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                role="dialog"
                aria-modal="true"
                aria-labelledby="ten-wicket-title"
                className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
              >
                <motion.div
                  initial={{ opacity: 0, y: 12, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.97 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  className="w-full max-w-sm bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden"
                >
                  <div className="p-5 space-y-4">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                        <AlertTriangle className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3
                          id="ten-wicket-title"
                          className="font-display text-base font-bold text-slate-900 dark:text-white"
                        >
                          10 Wickets Fallen
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                          {innings.battingTeam} have lost 10 wickets (
                          <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                            {innings.runs}/{innings.wickets}
                          </span>{' '}
                          in {formatOvers(innings.legalBalls)} ov). End the innings now, or continue batting with another batter?
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col-reverse sm:flex-row gap-2 sm:justify-end pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (currentTenWicketKey) {
                            setTenWicketDismissedKey(currentTenWicketKey);
                          }
                        }}
                        className="w-full sm:w-auto min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-sm font-semibold transition-colors"
                      >
                        Continue Batting
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (currentTenWicketKey) {
                            setTenWicketDismissedKey(currentTenWicketKey);
                          }
                          onEndInnings?.();
                        }}
                        className="w-full sm:w-auto min-h-[42px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-500 text-white text-sm font-semibold transition-colors"
                      >
                        End Innings
                      </button>
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
    </>
  );
}
