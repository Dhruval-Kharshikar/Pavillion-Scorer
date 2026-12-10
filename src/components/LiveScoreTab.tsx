import { useEffect, useMemo, useRef, useState, FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  UserPlus,
  Users,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { AutocompleteInput } from './AutocompleteInput';
import { FormErrorBanner } from './FormErrorBanner';
import {
  BallEvent,
  BowlerStats,
  CricketMatch,
  DismissalType,
  ExtraType,
} from '../types/cricket';
import {
  calcEconomy,
  calcRunRate,
  calcStrikeRate,
  formatOvers,
  getOverSummaries,
  getTeamPlayerHistory,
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
    openingBowler: string
  ) => void;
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
];

function getAllowedDismissals(extraMode: ExtraType): DismissalType[] {
  switch (extraMode) {
    case 'none':
      return ['caught', 'bowled', 'lbw', 'run_out', 'stumped', 'hit_wicket'];
    case 'wide':
      return ['run_out', 'stumped', 'hit_wicket'];
    case 'noball':
    case 'bye':
    case 'legbye':
      return ['run_out'];
    default:
      return ['caught', 'bowled', 'lbw', 'run_out', 'stumped', 'hit_wicket'];
  }
}

function getDismissalRuleNote(extraMode: ExtraType): string | null {
  switch (extraMode) {
    case 'wide':
      return 'Wide delivery: Bowled, LBW, and Caught are not allowed.';
    case 'noball':
      return 'No Ball delivery: Bowled, LBW, Caught, Stumped, and Hit Wicket are not allowed (Run Out only).';
    case 'bye':
      return 'Bye delivery: Bowled, LBW, Caught, Stumped, and Hit Wicket are not allowed (Run Out only).';
    case 'legbye':
      return 'Leg Bye delivery: Bowled, LBW, Caught, Stumped, and Hit Wicket are not allowed (Run Out only).';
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

const INITIAL_VISIBLE_OVERS = 4;
const OVERS_PAGE_STEP = 20;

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
  onViewScorecard,
  onNewMatch,
}: LiveScoreTabProps) {
  const innings = match.currentInnings === 1 ? match.innings1 : match.innings2;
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

  // 2nd innings starter inputs
  const [inn2Opener1, setInn2Opener1] = useState('');
  const [inn2Opener2, setInn2Opener2] = useState('');
  const [inn2Bowler, setInn2Bowler] = useState('');
  const [inn2Error, setInn2Error] = useState<string | null>(null);
  const [inn2Shake, setInn2Shake] = useState(0);

  const bowlerSectionRef = useRef<HTMLDivElement | null>(null);
  const statusLineRef = useRef<HTMLDivElement | null>(null);
  const [visibleOversLimit, setVisibleOversLimit] = useState(INITIAL_VISIBLE_OVERS);

  useEffect(() => {
    setVisibleOversLimit(INITIAL_VISIBLE_OVERS);
  }, [match.id, match.currentInnings]);

  const needsBowler =
    !readOnly &&
    Boolean(innings) &&
    !innings!.isCompleted &&
    match.status !== 'completed' &&
    !innings!.bowlerId;

  const isBowlerChooserOpen = Boolean(
    !readOnly &&
      innings &&
      !innings.isCompleted &&
      match.status !== 'completed' &&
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

  const inn2BattingTeam = match.innings1.bowlingTeam;
  const inn2BowlingTeam = match.innings1.battingTeam;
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
    const existingBatters = new Set(
      (innings?.batters || []).map((b) => b.name.trim().toLowerCase())
    );
    return battingTeamHistory.batters
      .filter((name) => !existingBatters.has(name.trim().toLowerCase()))
      .map((name) => ({ value: name }));
  }, [battingTeamHistory.batters, innings?.batters]);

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
    (!innings.strikerId || !innings.nonStrikerId);

  const overSummaries = getOverSummaries(innings.balls);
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

  const target = match.currentInnings === 2 ? match.innings1.runs + 1 : null;
  const ballsRemaining = Math.max(0, match.oversLimit * 6 - innings.legalBalls);
  const runsRequired = target !== null ? Math.max(0, target - innings.runs) : null;
  const requiredRunRate =
    runsRequired !== null && ballsRemaining > 0
      ? ((runsRequired / ballsRemaining) * 6).toFixed(2)
      : '0.00';

  let chaseRequirementText: string | null = null;
  if (
    match.currentInnings === 2 &&
    target !== null &&
    !innings.isCompleted &&
    match.status !== 'completed' &&
    runsRequired !== null &&
    runsRequired > 0
  ) {
    const runUnit = runsRequired === 1 ? 'run' : 'runs';
    if (ballsRemaining < 15 * 6) {
      const ballUnit = ballsRemaining === 1 ? 'ball' : 'balls';
      chaseRequirementText = `${innings.battingTeam} need ${runsRequired} ${runUnit} in ${ballsRemaining} ${ballUnit}`;
    } else {
      const remWholeOvers = Math.floor(ballsRemaining / 6);
      const remPartBalls = ballsRemaining % 6;
      const oversText =
        remPartBalls === 0 ? `${remWholeOvers}` : `${remWholeOvers}.${remPartBalls}`;
      chaseRequirementText = `${innings.battingTeam} need ${runsRequired} ${runUnit} in ${oversText} overs`;
    }
  }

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
    if (readOnly || !onRecordBall || needsNextBatter || innings.isCompleted || match.status === 'completed') return;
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
    if (readOnly || needsNextBatter || innings.isCompleted || match.status === 'completed') return;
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

    const completedRuns = dismissalType === 'run_out' ? Math.max(0, wicketRuns) : 0;
    const dismissedBatterId =
      dismissalType === 'run_out' && runOutTarget === 'non_striker'
        ? innings.nonStrikerId
        : innings.strikerId;

    let batsmanRuns = 0;
    let extraRuns = 0;
    if (extraMode === 'wide') {
      batsmanRuns = 0;
      extraRuns = 1 + completedRuns;
    } else if (extraMode === 'noball') {
      batsmanRuns = completedRuns;
      extraRuns = 1;
    } else if (extraMode === 'bye' || extraMode === 'legbye') {
      batsmanRuns = 0;
      extraRuns = completedRuns;
    } else {
      batsmanRuns = completedRuns;
      extraRuns = 0;
    }

    onRecordBall?.({
      batsmanRuns,
      extraType: extraMode,
      extraRuns,
      isWicket: true,
      dismissalType,
      dismissedBatterId,
      fielderName: fielderName.trim(),
    });

    setShowWicketForm(false);
    setFielderName('');
    setWicketRuns(0);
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
      inn2Bowler.trim()
    );
  };

  const isScoringActive = !readOnly && !innings.isCompleted && match.status !== 'completed';
  const activeExtraObj =
    EXTRA_MODES.find((m) => m.id === extraMode) || EXTRA_MODES[0];

  const statusLineText = bowlerError
    ? `${bowlerError} — choose a bowler above before scoring.`
    : needsBowler
      ? 'Over complete — select the next bowler above.'
      : needsNextBatter
        ? 'Wicket fallen — send next batter to crease above.'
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
            className="fixed bottom-0 left-0 right-0 z-40 m-0 p-0"
          >
            <section
              aria-label="Record Delivery Console"
              className="w-full bg-white dark:bg-[#07132B] border-t-2 border-blue-600 dark:border-blue-500 shadow-[0_-8px_28px_rgba(10,29,61,0.18)] overflow-hidden"
            >
              {/* Console Header + Sliding Extras Bar */}
              <div className="bg-sky-100/80 dark:bg-sky-950/80 border-b border-sky-200 dark:border-blue-900/50 text-slate-900 dark:text-white">
                <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 sm:py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-blue-900 dark:text-blue-100 whitespace-nowrap">
                      Record Delivery
                    </h3>
                    {innings.balls.length > 0 && (
                      <button
                        type="button"
                        onClick={onUndoBall}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium text-slate-700 hover:text-blue-700 bg-white hover:bg-blue-50 border border-slate-200 dark:border-transparent dark:text-blue-100 dark:hover:text-white dark:bg-white/10 dark:hover:bg-white/20 transition-colors whitespace-nowrap"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Undo</span>
                      </button>
                    )}
                  </div>

                  {/* Extras Mode Segmented Bar with sliding highlight */}
                  <div className="grid grid-cols-5 sm:flex items-center gap-1 p-0.5 sm:p-1 bg-slate-200/80 dark:bg-black/25 rounded-xl w-full sm:w-auto">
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
                              : 'text-slate-600 hover:text-slate-900 dark:text-blue-100 dark:hover:text-white'
                          }`}
                        >
                          {isActive && (
                            <motion.span
                              layoutId="extras-mode-pill"
                              transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                              className="absolute inset-0 bg-white rounded-lg shadow-sm border border-slate-200/70 dark:border-transparent"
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

                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 sm:gap-2">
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

                      {dismissalType === 'run_out' && (
                        <>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Who Got Out?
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
                        </>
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

  return (
    <>
      <div
        className={`grid grid-cols-1 lg:grid-cols-12 gap-6 items-start ${
          isScoringActive ? 'pb-48 sm:pb-40' : 'pb-6'
        }`}
      >
        {/* Left Column (7 cols): Live Scoreboard & Crease Matchup */}
        <div className="lg:col-span-7 space-y-6">
          {/* Main Scoreboard Strip: Vibrant Cricket Pavilion Royal Blue */}
          <section className="bg-gradient-to-br from-[#061536] via-[#0B255E] to-[#1D4ED8] border border-blue-400/25 rounded-2xl overflow-hidden shadow-md text-white">
            <div className="p-4 sm:p-6 text-white">
              <div className="flex flex-wrap items-baseline justify-between gap-3 sm:gap-4">
                <div className="min-w-0">
                  <p className="text-[11px] sm:text-xs font-semibold text-blue-200 tracking-wide truncate">
                    {match.currentInnings === 1 ? '1st Innings' : '2nd Innings'}
                    <span aria-hidden="true" className="text-blue-300/60"> | </span>
                    <span className="text-white font-bold">{innings.battingTeam}</span>
                  </p>
                  <div className="mt-1 flex items-baseline gap-2 sm:gap-3">
                    <span className="font-mono text-3xl sm:text-5xl font-extrabold tracking-tight text-white tabular-nums">
                      {innings.runs}/{innings.wickets}
                    </span>
                    <span className="font-mono text-xs sm:text-lg font-medium text-blue-100/90 tabular-nums">
                      ({formatOvers(innings.legalBalls)} / {match.oversLimit} ov)
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-4 sm:gap-6 text-right">
                  <div>
                    <p className="text-[10px] sm:text-xs text-blue-200/80 font-medium">CRR</p>
                    <p className="font-mono text-sm sm:text-base font-bold text-white tabular-nums">
                      {calcRunRate(innings.runs, innings.legalBalls)}
                    </p>
                  </div>
                  {target !== null && match.status !== 'completed' && (
                    <div>
                      <p className="text-[10px] sm:text-xs text-sky-200/90 font-medium">RRR</p>
                      <p className="font-mono text-sm sm:text-base font-bold text-sky-300 tabular-nums">
                        {requiredRunRate}
                      </p>
                    </div>
                  )}
                  {target !== null && (
                    <div>
                      <p className="text-[10px] sm:text-xs text-blue-200/80 font-medium">Target</p>
                      <p className="font-mono text-sm sm:text-base font-bold text-white tabular-nums">
                        {target}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {chaseRequirementText && (
                <p className="mt-3 pt-2.5 border-t border-blue-400/30 text-xs sm:text-sm font-medium text-sky-200 tabular-nums">
                  {chaseRequirementText}
                </p>
              )}
            </div>
          </section>

          {/* Match Completed Banner */}
          {match.status === 'completed' && (
            <section className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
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

          {/* Transition to 2nd Innings Prompt (or Innings Break notice in spectator mode) */}
          {match.currentInnings === 1 && match.innings1.isCompleted && match.status !== 'completed' && (
            readOnly ? (
              <section className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#0A1D3D] dark:text-white">
                  Innings Break
                </h3>
                <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                  {match.innings1.bowlingTeam} need{' '}
                  <span className="font-mono font-semibold text-[#0A1D3D] dark:text-white tabular-nums">
                    {match.innings1.runs + 1}
                  </span>{' '}
                  runs in {match.oversLimit} overs to win. Waiting for 2nd innings to begin.
                </p>
              </section>
            ) : (
            <section className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
              <div className="px-5 sm:px-6 py-4 bg-slate-50 dark:bg-[#0D2144] rounded-t-2xl border-b border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white">
                <h3 className="font-display text-lg font-bold">
                  1st Innings Complete — Start 2nd Innings
                </h3>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-blue-100">
                  {match.innings1.bowlingTeam} need{' '}
                  <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                    {match.innings1.runs + 1}
                  </span>{' '}
                  runs in {match.oversLimit} overs.
                </p>
              </div>
              <form
                onSubmit={handleStartSecondInningsSubmit}
                noValidate
                className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-3 gap-3"
              >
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
                    Start 2nd Innings
                  </button>
                </div>
              </form>
            </section>
            )
          )}

          {/* Next Batter Prompt After Wicket — Mobile Responsive */}
          {needsNextBatter && !readOnly && (
            <section className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-2xl p-4 sm:p-5 space-y-3">
              <div>
                <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-amber-100">
                  Wicket Fallen — Send Next Batter to Crease
                </h3>
                <p className="text-xs text-slate-600 dark:text-amber-200/80 mt-0.5">
                  Enter the incoming batter&apos;s name to resume scoring.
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
              </form>
            </section>
          )}

          {/* On-Crease Batters & Current Bowler Table */}
          <section className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
            <div className="px-4 sm:px-5 py-3 sm:py-3.5 bg-sky-100/70 dark:bg-sky-950/80 rounded-t-2xl border-b border-sky-200/80 dark:border-slate-800 text-slate-900 dark:text-white flex items-center justify-between gap-4">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                Batters at Crease
              </h3>
              {!readOnly && striker && nonStriker && !innings.isCompleted && (
                <button
                  type="button"
                  onClick={onSwapStrike}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium text-blue-700 hover:text-blue-800 hover:bg-blue-100/70 dark:text-blue-100 dark:hover:text-white dark:hover:bg-white/15 transition-colors whitespace-nowrap"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  <span>Swap Strike</span>
                </button>
              )}
            </div>

            <table className="w-full text-[11px] sm:text-sm">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] sm:text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2 sm:py-2.5 pl-3 pr-1 sm:px-5 text-left font-medium">Batter</th>
                  <th className="py-2 sm:py-2.5 px-1 sm:px-3 text-right font-medium">R</th>
                  <th className="py-2 sm:py-2.5 px-1 sm:px-3 text-right font-medium">B</th>
                  <th className="py-2 sm:py-2.5 px-1 sm:px-3 text-right font-medium">4s</th>
                  <th className="py-2 sm:py-2.5 px-1 sm:px-3 text-right font-medium">6s</th>
                  <th className="py-2 sm:py-2.5 pl-1 pr-3 sm:px-5 text-right font-medium">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {[striker, nonStriker].filter(Boolean).map((batter, idx) => (
                  <tr
                    key={batter!.id}
                    className="hover:bg-blue-50/60 dark:hover:bg-slate-800/70 transition-colors"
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

            {/* Current Bowler Row */}
            <div
              ref={bowlerSectionRef}
              className="px-4 sm:px-5 py-3 sm:py-3.5 bg-sky-100/70 dark:bg-sky-950/80 border-y border-sky-200/80 dark:border-slate-800 text-slate-900 dark:text-white flex items-center justify-between gap-2 sm:gap-4"
            >
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                Current Bowler
                {needsBowler && (
                  <span className="ml-1.5 text-amber-700 dark:text-amber-300 font-semibold">
                    | Choose bowler for Over {currentOverNumber + 1}
                  </span>
                )}
              </h3>
              {!readOnly && !innings.isCompleted && !needsBowler && (
                <button
                  type="button"
                  onClick={() => setShowBowlerPicker((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-medium text-blue-700 hover:text-blue-800 hover:bg-blue-100/70 dark:text-blue-100 dark:hover:text-white dark:hover:bg-white/15 transition-colors whitespace-nowrap shrink-0"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>{showBowlerPicker ? 'Close Picker' : 'Change Bowler'}</span>
                </button>
              )}
            </div>

            {currentBowler ? (
              <table className="w-full text-[11px] sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] sm:text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-2 sm:py-2.5 pl-3 pr-1 sm:px-5 text-left font-medium">Bowler</th>
                    <th className="py-2 sm:py-2.5 px-1 sm:px-3 text-right font-medium">O</th>
                    <th className="py-2 sm:py-2.5 px-1 sm:px-3 text-right font-medium">M</th>
                    <th className="py-2 sm:py-2.5 px-1 sm:px-3 text-right font-medium">R</th>
                    <th className="py-2 sm:py-2.5 px-1 sm:px-3 text-right font-medium">W</th>
                    <th className="py-2 sm:py-2.5 pl-1 pr-3 sm:px-5 text-right font-medium">
                      <span className="sm:hidden">Ec</span>
                      <span className="hidden sm:inline">Econ</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="hover:bg-blue-50/60 dark:hover:bg-slate-800/70 transition-colors">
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
              <div className="px-4 sm:px-5 py-3 text-xs text-slate-600 dark:text-slate-300 bg-blue-50/40 dark:bg-[#081022]">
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
              <div className="p-4 bg-slate-50 dark:bg-[#070E20] border-t border-slate-200 dark:border-slate-800 rounded-b-2xl space-y-3">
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
            <section
              aria-label="Current Over Timeline"
              className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm"
            >
              <div className="px-3.5 py-2.5 sm:px-5 sm:py-3 bg-sky-100/70 dark:bg-sky-950/80 border-b border-sky-200/80 dark:border-slate-800 text-slate-900 dark:text-white flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                  {justFinishedOver
                    ? 'This Over'
                    : `This Over (${currentOverNumber + 1})`}
                </span>
              </div>
              <div className="px-3.5 py-3 sm:px-5 sm:py-3.5 flex items-center flex-nowrap gap-1.5 sm:gap-2 overflow-x-auto thin-scrollbar w-full">
                {displayOverBalls.length === 0 ? (
                  <span className="text-xs text-slate-400 dark:text-slate-500 whitespace-nowrap">
                    No deliveries bowled yet
                  </span>
                ) : (
                  displayOverBalls.map((ball) => (
                    <span
                      key={ball.id}
                      className={`inline-flex items-center justify-center min-w-[32px] sm:min-w-[36px] h-7 sm:h-8 px-1.5 sm:px-2 rounded-lg font-mono text-[11px] sm:text-xs font-semibold tabular-nums shrink-0 whitespace-nowrap ${
                        ball.isWicket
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

              {!readOnly && match.status === 'in_progress' && innings.balls.length > 0 && (
                <div className="flex items-center">
                  <button
                    type="button"
                    onClick={onUndoBall}
                    className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-[#0A1D3D] dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <RotateCcw className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                    <span>Undo</span>
                  </button>
                </div>
              )}
            </section>
          )}
        </div>

        {/* Right Column (5 cols): Over-by-Over Feed & Innings Snapshot */}
        <aside className="lg:col-span-5 space-y-6">
          <section className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
            <div className="px-5 py-3.5 bg-sky-100/70 dark:bg-sky-950/80 border-b border-sky-200/80 dark:border-slate-800 text-slate-900 dark:text-white flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Over-by-Over Log
              </h3>
              <span className="text-xs font-mono text-slate-500 dark:text-blue-100 tabular-nums">
                {overSummaries.length} {overSummaries.length === 1 ? 'over' : 'overs'}
              </span>
            </div>

            <div className="relative px-5 sm:px-6">
              {overSummaries.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  Deliveries will appear here as each over is bowled.
                </p>
              ) : (
                (() => {
                  const visibleOvers = overSummaries.slice(0, visibleOversLimit);
                  const hasMoreOvers = overSummaries.length > visibleOversLimit;
                  const nextLimit =
                    visibleOversLimit < OVERS_PAGE_STEP
                      ? OVERS_PAGE_STEP
                      : visibleOversLimit + OVERS_PAGE_STEP;
                  const isExpanded = visibleOversLimit > INITIAL_VISIBLE_OVERS;

                  return (
                    <>
                      <div className="divide-y divide-slate-100 dark:divide-slate-800 py-2">
                        {visibleOvers.map((ov) => (
                          <div key={ov.overNumber} className="py-3.5 space-y-2">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-[#0A1D3D] dark:text-white">
                                Over {ov.overNumber + 1}
                              </span>
                              <span className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                                {ov.runs} {ov.runs === 1 ? 'run' : 'runs'}
                                {ov.wickets > 0 ? ` | ${ov.wickets} wkt` : ''}
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {ov.balls.map((ball) => (
                                <span
                                  key={ball.id}
                                  className={`inline-flex items-center justify-center min-w-[28px] h-7 px-1.5 rounded-md font-mono text-xs font-medium tabular-nums ${
                                    ball.isWicket
                                      ? 'bg-red-700 text-white'
                                      : ball.batsmanRuns === 4 || ball.batsmanRuns === 6
                                        ? 'bg-blue-600 dark:bg-blue-700 text-white'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                                  }`}
                                >
                                  {ball.label}
                                </span>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>

                      {(hasMoreOvers || isExpanded) && (
                        <div className="relative -mx-5 sm:-mx-6 px-5 sm:px-6 pt-3 pb-3.5 border-t border-slate-100 dark:border-slate-800 bg-gradient-to-b from-slate-50/70 to-white dark:from-slate-900/40 dark:to-[#0B152C] flex items-center justify-center gap-2.5 flex-wrap">
                          {hasMoreOvers && (
                            <button
                              type="button"
                              onClick={() => setVisibleOversLimit(nextLimit)}
                              className="group inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/90 border border-blue-200/80 dark:border-blue-800/80 text-xs font-semibold text-blue-700 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-900/80 transition-colors"
                            >
                              <span>
                                Scroll for earlier overs (up to{' '}
                                {Math.min(overSummaries.length, nextLimit)} of{' '}
                                {overSummaries.length})
                              </span>
                              <ChevronDown className="w-3.5 h-3.5 group-hover:translate-y-0.5 transition-transform" />
                            </button>
                          )}
                          {isExpanded && (
                            <button
                              type="button"
                              onClick={() => setVisibleOversLimit(INITIAL_VISIBLE_OVERS)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-[#0A1D3D] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            >
                              <span>Show fewer</span>
                              <ChevronUp className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </>
                  );
                })()
              )}
            </div>
          </section>

          {/* Extras Breakdown */}
          <section className="bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
            <div className="px-5 py-3.5 bg-slate-50 dark:bg-[#0D2144] border-b border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Innings Extras &amp; Summary
              </h3>
            </div>
            <div className="p-5 sm:px-6 grid grid-cols-2 gap-3 text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">Wides</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {innings.extras.wides}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">No Balls</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {innings.extras.noBalls}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-500 dark:text-slate-400">Byes</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {innings.extras.byes}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-500 dark:text-slate-400">Leg Byes</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {innings.extras.legByes}
                </span>
              </div>
            </div>
          </section>
        </aside>
      </div>

      {recordDeliveryDock}
    </>
  );
}
