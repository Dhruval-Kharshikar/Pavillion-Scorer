import {
  BallEvent,
  BatterStats,
  BowlerStats,
  CricketMatch,
  DismissalType,
  ExtraType,
  FallOfWicket,
  InningsData,
  MatchVisibility,
  NewMatchConfig,
  Rivalry,
} from '../types/cricket';

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function formatOvers(legalBalls: number): string {
  const overs = Math.floor(legalBalls / 6);
  const balls = legalBalls % 6;
  return `${overs}.${balls}`;
}

export function formatScore(
  runs: number,
  wickets: number,
  separator: '/' | '-' = '/'
): string {
  return wickets >= 10 ? String(runs) : `${runs}${separator}${wickets}`;
}

export function calcRunRate(runs: number, legalBalls: number): string {
  if (legalBalls === 0) return '0.00';
  return ((runs / legalBalls) * 6).toFixed(2);
}

export function calcStrikeRate(runs: number, balls: number): string {
  if (balls === 0) return '0.0';
  return ((runs / balls) * 100).toFixed(1);
}

export function calcEconomy(runs: number, legalBalls: number): string {
  if (legalBalls === 0) return '0.00';
  return ((runs / legalBalls) * 6).toFixed(2);
}

export function createBatter(name: string, battingOrder: number, id?: string): BatterStats {
  return {
    id: id || makeId('bat'),
    name: name.trim().slice(0, 50) || `Batter ${battingOrder}`,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    isOut: false,
    dismissalText: 'not out',
    battingOrder,
  };
}

export function createBowler(name: string, id?: string): BowlerStats {
  return {
    id: id || makeId('bowl'),
    name: name.trim().slice(0, 50) || 'Bowler',
    legalBalls: 0,
    maidens: 0,
    runs: 0,
    wickets: 0,
    noBalls: 0,
    wides: 0,
  };
}

export function createInitialInnings(
  battingTeam: string,
  bowlingTeam: string,
  opener1Name: string,
  opener2Name: string,
  openingBowlerName: string
): InningsData {
  const batter1 = createBatter(opener1Name, 1);
  const batter2 = createBatter(opener2Name, 2);
  const bowler1 = createBowler(openingBowlerName);

  return {
    battingTeam: battingTeam.trim().slice(0, 60),
    bowlingTeam: bowlingTeam.trim().slice(0, 60),
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0 },
    batters: [batter1, batter2],
    bowlers: [bowler1],
    fallOfWickets: [],
    balls: [],
    strikerId: batter1.id,
    nonStrikerId: batter2.id,
    bowlerId: bowler1.id,
    isCompleted: false,
  };
}

export function deriveShortCode(teamName: string): string {
  const words = teamName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return '';
  if (words.length >= 2) {
    return words
      .map((w) => w[0])
      .join('')
      .toUpperCase()
      .slice(0, 10);
  }
  return words[0].slice(0, 3).toUpperCase();
}

export function createNewMatch(config: NewMatchConfig, ownerId: string): CricketMatch {
  const teamA = config.teamAName.trim().slice(0, 60) || 'Team A';
  const teamB = config.teamBName.trim().slice(0, 60) || 'Team B';
  const teamAShort =
    config.teamAShort.trim().toUpperCase().slice(0, 10) ||
    deriveShortCode(teamA) ||
    'TMA';
  const teamBShort =
    config.teamBShort.trim().toUpperCase().slice(0, 10) ||
    deriveShortCode(teamB) ||
    'TMB';

  const tossWinnerIsA = config.tossWinner === teamA;
  const battingFirst =
    (tossWinnerIsA && config.tossDecision === 'bat') ||
    (!tossWinnerIsA && config.tossDecision === 'bowl')
      ? teamA
      : teamB;
  const bowlingFirst = battingFirst === teamA ? teamB : teamA;

  const innings1 = createInitialInnings(
    battingFirst,
    bowlingFirst,
    config.opener1Name || 'Opener 1',
    config.opener2Name || 'Opener 2',
    config.openingBowlerName || 'Opening Bowler'
  );

  const now = Date.now();
  return {
    id: makeId('match'),
    ownerId: ownerId || 'local',
    title: config.title.trim().slice(0, 120) || `${teamAShort} vs ${teamBShort}`,
    venue: config.venue.trim().slice(0, 120),
    format: config.format,
    oversLimit: Math.max(1, Math.min(100, Math.round(config.oversLimit))),
    teamAName: teamA,
    teamAShort,
    teamBName: teamB,
    teamBShort,
    tossWinner: config.tossWinner || teamA,
    tossDecision: config.tossDecision,
    status: 'in_progress',
    currentInnings: 1,
    resultText: `${battingFirst} won toss & chose to ${config.tossDecision === 'bat' ? 'bat' : 'bowl'}`,
    innings1,
    innings2: null,
    visibility: config.visibility === 'private' ? 'private' : 'public',
    createdAtMs: now,
    updatedAtMs: now,
  };
}

function buildDismissalText(
  dismissalType: DismissalType,
  bowlerName: string,
  fielderName?: string
): string {
  const fielder = fielderName?.trim();
  switch (dismissalType) {
    case 'bowled':
      return `b ${bowlerName}`;
    case 'caught':
      return fielder ? `c ${fielder} b ${bowlerName}` : `c & b ${bowlerName}`;
    case 'lbw':
      return `lbw b ${bowlerName}`;
    case 'stumped':
      return fielder ? `st ${fielder} b ${bowlerName}` : `st b ${bowlerName}`;
    case 'hit_wicket':
      return `hit wicket b ${bowlerName}`;
    case 'run_out':
      return fielder ? `run out (${fielder})` : 'run out';
    case 'retired_hurt':
      return 'retired hurt';
    case 'retired_out':
      return 'retired out';
    default:
      return `b ${bowlerName}`;
  }
}

export function recomputeInningsFromBalls(
  innings: InningsData,
  oversLimit: number,
  targetScore?: number
): InningsData {
  // Reset counters while preserving player rosters
  const battersMap = new Map<string, BatterStats>();
  innings.batters.forEach((b) => {
    battersMap.set(b.id, {
      ...b,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      isOut: false,
      dismissalText: 'not out',
    });
  });

  const bowlersMap = new Map<string, BowlerStats>();
  innings.bowlers.forEach((b) => {
    bowlersMap.set(b.id, {
      ...b,
      legalBalls: 0,
      maidens: 0,
      runs: 0,
      wickets: 0,
      noBalls: 0,
      wides: 0,
    });
  });

  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  const extras = { wides: 0, noBalls: 0, byes: 0, legByes: 0 };
  const fallOfWickets: FallOfWicket[] = [];

  // Track bowler runs & legal balls per overNumber for maiden calculation
  const overBowlerRuns = new Map<string, { bowlerId: string; legalBalls: number; runs: number }>();

  for (const ball of innings.balls) {
    const batter = battersMap.get(ball.strikerId);
    const nonStrikerBatter = battersMap.get(ball.nonStrikerId);
    const bowler = bowlersMap.get(ball.bowlerId);

    // If a retired-hurt batter returns to the crease on a subsequent delivery, mark them not out again
    if (batter && !batter.isOut && batter.dismissalText === 'retired hurt') {
      batter.dismissalText = 'not out';
    }
    if (nonStrikerBatter && !nonStrikerBatter.isOut && nonStrikerBatter.dismissalText === 'retired hurt') {
      nonStrikerBatter.dismissalText = 'not out';
    }

    const isRetirementBall =
      Boolean(ball.isWicket) &&
      (ball.dismissalType === 'retired_hurt' || ball.dismissalType === 'retired_out');

    runs += ball.totalRuns;

    if (ball.extraType === 'wide') {
      extras.wides += ball.extraRuns;
      if (bowler) {
        bowler.wides += 1;
        bowler.runs += ball.extraRuns;
      }
    } else if (ball.extraType === 'noball') {
      extras.noBalls += 1;
      const otherExtras = Math.max(0, ball.extraRuns - 1);
      if (otherExtras > 0) extras.byes += otherExtras;
      if (batter) {
        batter.balls += 1;
        batter.runs += ball.batsmanRuns;
        if (ball.batsmanRuns === 4) batter.fours += 1;
        if (ball.batsmanRuns === 6) batter.sixes += 1;
      }
      if (bowler) {
        bowler.noBalls += 1;
        bowler.runs += 1 + ball.batsmanRuns;
      }
    } else if (ball.extraType === 'bye') {
      extras.byes += ball.extraRuns;
      if (batter) batter.balls += 1;
    } else if (ball.extraType === 'legbye') {
      extras.legByes += ball.extraRuns;
      if (batter) batter.balls += 1;
    } else {
      if (batter && !isRetirementBall) {
        batter.balls += 1;
        batter.runs += ball.batsmanRuns;
        if (ball.batsmanRuns === 4) batter.fours += 1;
        if (ball.batsmanRuns === 6) batter.sixes += 1;
      }
      if (bowler && !isRetirementBall) {
        bowler.runs += ball.batsmanRuns;
      }
    }

    if (ball.isLegal && !isRetirementBall) {
      legalBalls += 1;
      if (bowler) {
        bowler.legalBalls += 1;
      }
    }

    // Track per-over bowler stats for maidens (wides/no-balls/bat runs count against maiden)
    const overKey = `${ball.overNumber}_${ball.bowlerId}`;
    const prevOver = overBowlerRuns.get(overKey) || {
      bowlerId: ball.bowlerId,
      legalBalls: 0,
      runs: 0,
    };
    if (ball.isLegal && !isRetirementBall) prevOver.legalBalls += 1;
    if (ball.extraType === 'wide') prevOver.runs += ball.extraRuns;
    else if (ball.extraType === 'noball') prevOver.runs += 1 + ball.batsmanRuns;
    else if (ball.extraType === 'none' && !isRetirementBall) prevOver.runs += ball.batsmanRuns;
    overBowlerRuns.set(overKey, prevOver);

    if (ball.isWicket) {
      const outId = ball.dismissedBatterId || ball.strikerId;
      const outBatter = battersMap.get(outId);
      const bowlerName = bowler?.name || 'Bowler';

      if (ball.dismissalType === 'retired_hurt') {
        if (outBatter) {
          outBatter.isOut = false;
          outBatter.dismissalText = 'retired hurt';
        }
      } else {
        wickets += 1;
        if (outBatter) {
          outBatter.isOut = true;
          outBatter.dismissalText = buildDismissalText(
            ball.dismissalType || 'bowled',
            bowlerName,
            ball.fielderName
          );
        }
        if (
          bowler &&
          ball.dismissalType !== 'run_out' &&
          ball.dismissalType !== 'retired_out'
        ) {
          bowler.wickets += 1;
        }
        fallOfWickets.push({
          wicketNumber: wickets,
          score: runs,
          overDisplay: formatOvers(legalBalls),
          batterName: outBatter?.name || 'Batter',
        });
      }
    }
  }

  // Assign maidens
  for (const entry of overBowlerRuns.values()) {
    if (entry.legalBalls === 6 && entry.runs === 0) {
      const bowler = bowlersMap.get(entry.bowlerId);
      if (bowler) bowler.maidens += 1;
    }
  }

  const maxBalls = oversLimit * 6;
  const targetReached = targetScore !== undefined && runs >= targetScore;
  const isCompleted = wickets >= 10 || legalBalls >= maxBalls || targetReached;

  return {
    ...innings,
    runs,
    wickets,
    legalBalls,
    extras,
    batters: Array.from(battersMap.values()).sort((a, b) => a.battingOrder - b.battingOrder),
    bowlers: Array.from(bowlersMap.values()),
    fallOfWickets,
    isCompleted,
  };
}

export interface RecordBallInput {
  batsmanRuns: number;
  extraType: ExtraType;
  extraRuns?: number;
  isWicket?: boolean;
  dismissalType?: DismissalType;
  dismissedBatterId?: string;
  fielderName?: string;
}

export function buildBallLabel(input: RecordBallInput): string {
  const { batsmanRuns, extraType, extraRuns = 0, isWicket, dismissalType } = input;
  if (isWicket) {
    if (dismissalType === 'retired_hurt') return 'RH';
    if (dismissalType === 'retired_out') return 'RO';
    const total = batsmanRuns + extraRuns;
    if (extraType === 'wide') return extraRuns > 1 ? `W+${extraRuns}wd` : 'W+wd';
    if (extraType === 'noball') return batsmanRuns > 0 ? `W+${batsmanRuns}nb` : 'W+nb';
    if (extraType === 'bye') return extraRuns > 0 ? `W+${extraRuns}b` : 'W+b';
    if (extraType === 'legbye') return extraRuns > 0 ? `W+${extraRuns}lb` : 'W+lb';
    return total > 0 ? `W+${total}` : 'W';
  }
  if (extraType === 'wide') return extraRuns > 1 ? `${extraRuns}wd` : 'wd';
  if (extraType === 'noball') return batsmanRuns > 0 ? `${batsmanRuns + 1}nb` : 'nb';
  if (extraType === 'bye') return `${extraRuns}b`;
  if (extraType === 'legbye') return `${extraRuns}lb`;
  return String(batsmanRuns);
}

export function applyBallToMatch(match: CricketMatch, input: RecordBallInput): CricketMatch {
  const activeInnings =
    match.currentInnings === 1 ? match.innings1 : match.innings2;
  if (!activeInnings || activeInnings.isCompleted || match.status === 'completed') {
    return match;
  }
  if (!activeInnings.strikerId || !activeInnings.nonStrikerId || !activeInnings.bowlerId) {
    return match;
  }

  const isRetirement =
    Boolean(input.isWicket) &&
    (input.dismissalType === 'retired_hurt' || input.dismissalType === 'retired_out');
  const effectiveExtraType: ExtraType = isRetirement ? 'none' : input.extraType;
  const isLegal =
    !isRetirement &&
    (effectiveExtraType === 'none' || effectiveExtraType === 'bye' || effectiveExtraType === 'legbye');
  const currentOverNumber = Math.floor(activeInnings.legalBalls / 6);
  const currentBallInOver = (activeInnings.legalBalls % 6) + (isLegal ? 1 : 0);

  let extraRuns = input.extraRuns ?? 0;
  let batsmanRuns = input.batsmanRuns;

  if (isRetirement) {
    batsmanRuns = 0;
    extraRuns = 0;
  } else if (effectiveExtraType === 'wide') {
    batsmanRuns = 0;
    extraRuns = Math.max(1, extraRuns || 1);
  } else if (effectiveExtraType === 'noball') {
    extraRuns = Math.max(1, extraRuns || 1);
  } else if (effectiveExtraType === 'bye' || effectiveExtraType === 'legbye') {
    batsmanRuns = 0;
    extraRuns = input.isWicket ? Math.max(0, extraRuns) : Math.max(1, extraRuns || 1);
  } else {
    extraRuns = 0;
  }

  const totalRuns = batsmanRuns + extraRuns;
  const ballEvent: BallEvent = {
    id: makeId('ball'),
    overNumber: currentOverNumber,
    ballInOver: currentBallInOver,
    batsmanRuns,
    extraType: effectiveExtraType,
    extraRuns,
    totalRuns,
    isLegal,
    isWicket: Boolean(input.isWicket),
    ...(input.isWicket && input.dismissalType ? { dismissalType: input.dismissalType } : {}),
    ...(input.isWicket && input.dismissedBatterId
      ? { dismissedBatterId: input.dismissedBatterId }
      : {}),
    ...(input.isWicket && !isRetirement && input.fielderName?.trim()
      ? { fielderName: input.fielderName.trim().slice(0, 40) }
      : {}),
    strikerId: activeInnings.strikerId,
    nonStrikerId: activeInnings.nonStrikerId,
    bowlerId: activeInnings.bowlerId,
    label: buildBallLabel({ ...input, extraType: effectiveExtraType, batsmanRuns, extraRuns }),
  };

  const nextBalls = [...activeInnings.balls, ballEvent];
  const targetScore =
    match.currentInnings === 2 ? match.innings1.runs + 1 : undefined;

  let updatedInnings = recomputeInningsFromBalls(
    { ...activeInnings, balls: nextBalls },
    match.oversLimit,
    targetScore
  );

  // Determine strike rotation & dismissal slot clearing
  let nextStriker = activeInnings.strikerId;
  let nextNonStriker = activeInnings.nonStrikerId;

  // Running runs for strike rotation:
  const runningRuns =
    input.extraType === 'wide'
      ? Math.max(0, extraRuns - 1)
      : input.extraType === 'noball'
        ? batsmanRuns
        : input.extraType === 'bye' || input.extraType === 'legbye'
          ? extraRuns
          : batsmanRuns;

  if (runningRuns % 2 === 1) {
    [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
  }

  // Handle wicket slot clearing
  if (input.isWicket) {
    const outId = input.dismissedBatterId || activeInnings.strikerId;
    if (outId === nextStriker) nextStriker = '';
    else if (outId === nextNonStriker) nextNonStriker = '';
  }

  // End of over strike rotation & require explicit bowler selection for next over
  let nextBowlerId = activeInnings.bowlerId;
  if (isLegal && updatedInnings.legalBalls % 6 === 0 && !updatedInnings.isCompleted) {
    [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
    nextBowlerId = '';
  }

  updatedInnings = {
    ...updatedInnings,
    strikerId: nextStriker,
    nonStrikerId: nextNonStriker,
    bowlerId: nextBowlerId,
  };

  return finalizeMatchState(match, updatedInnings);
}

export function undoLastBallInMatch(match: CricketMatch): CricketMatch {
  const activeInnings =
    match.currentInnings === 1 ? match.innings1 : match.innings2;
  if (!activeInnings || activeInnings.balls.length === 0) {
    return match;
  }

  const lastBall = activeInnings.balls[activeInnings.balls.length - 1];
  const remainingBalls = activeInnings.balls.slice(0, -1);
  const targetScore =
    match.currentInnings === 2 ? match.innings1.runs + 1 : undefined;

  const recomputed = recomputeInningsFromBalls(
    {
      ...activeInnings,
      balls: remainingBalls,
      strikerId: lastBall.strikerId,
      nonStrikerId: lastBall.nonStrikerId,
      bowlerId: lastBall.bowlerId,
    },
    match.oversLimit,
    targetScore
  );

  // Reopen match if undo reversed the winning/final ball
  const nextMatch: CricketMatch = {
    ...match,
    status: 'in_progress',
    ...(match.currentInnings === 1
      ? { innings1: recomputed }
      : { innings2: recomputed }),
    updatedAtMs: Date.now(),
  };

  nextMatch.resultText = computeLiveResultText(nextMatch);
  return nextMatch;
}

export function normalizeCompletedResultText(
  status: CricketMatch['status'],
  innings2: InningsData | null | undefined,
  resultText: string
): string {
  const cleaned = resultText.trim();
  if (status === 'completed' && (!innings2 || /\bmatch concluded\b/i.test(cleaned))) {
    return 'No Result';
  }
  return cleaned;
}

export function computeLiveResultText(match: CricketMatch): string {
  if (match.status === 'completed' && !match.innings2) {
    return 'No Result';
  }
  if (match.currentInnings === 1) {
    const inn1 = match.innings1;
    if (inn1.isCompleted) {
      return `${inn1.battingTeam} ${formatScore(inn1.runs, inn1.wickets)} (${formatOvers(inn1.legalBalls)} ov) | Target ${inn1.runs + 1}`;
    }
    return `${inn1.battingTeam} ${formatScore(inn1.runs, inn1.wickets)} (${formatOvers(inn1.legalBalls)}/${match.oversLimit} ov)`;
  }

  const inn1 = match.innings1;
  const inn2 = match.innings2;
  if (!inn2) return match.resultText;

  const target = inn1.runs + 1;
  if (inn2.runs >= target) {
    const wicketsLeft = Math.max(1, 10 - inn2.wickets);
    return `${inn2.battingTeam} won by ${wicketsLeft} ${wicketsLeft === 1 ? 'wicket' : 'wickets'}`;
  }

  if (inn2.isCompleted || match.status === 'completed') {
    if (inn2.runs === inn1.runs) {
      return 'Match Tied';
    }
    const margin = inn1.runs - inn2.runs;
    return `${inn1.battingTeam} won by ${margin} ${margin === 1 ? 'run' : 'runs'}`;
  }

  const runsNeeded = target - inn2.runs;
  const ballsLeft = Math.max(0, match.oversLimit * 6 - inn2.legalBalls);
  return `${inn2.battingTeam} need ${runsNeeded} ${runsNeeded === 1 ? 'run' : 'runs'} off ${ballsLeft} ${ballsLeft === 1 ? 'ball' : 'balls'}`;
}

function finalizeMatchState(
  match: CricketMatch,
  updatedInnings: InningsData
): CricketMatch {
  const isSecondInningsDone =
    match.currentInnings === 2 && updatedInnings.isCompleted;

  const nextMatch: CricketMatch = {
    ...match,
    status: isSecondInningsDone ? 'completed' : 'in_progress',
    ...(match.currentInnings === 1
      ? { innings1: updatedInnings }
      : { innings2: updatedInnings }),
    updatedAtMs: Date.now(),
  };

  nextMatch.resultText = computeLiveResultText(nextMatch);
  return nextMatch;
}

export interface OverSummary {
  overNumber: number;
  runs: number;
  wickets: number;
  teamRuns: number;
  teamWickets: number;
  bowlerNames: string[];
  batterNames: string[];
  balls: BallEvent[];
}

export function getOverSummaries(
  balls: BallEvent[],
  batters: BatterStats[] = [],
  bowlers: BowlerStats[] = []
): OverSummary[] {
  const batterNameById = new Map<string, string>();
  batters.forEach((b) => batterNameById.set(b.id, b.name));

  const bowlerNameById = new Map<string, string>();
  bowlers.forEach((b) => bowlerNameById.set(b.id, b.name));

  const map = new Map<
    number,
    {
      overNumber: number;
      runs: number;
      wickets: number;
      teamRuns: number;
      teamWickets: number;
      bowlerIds: string[];
      batterIds: string[];
      fallbackBatterIds: string[];
      balls: BallEvent[];
    }
  >();

  let cumulativeRuns = 0;
  let cumulativeWickets = 0;

  for (const ball of balls) {
    const isRetirement =
      Boolean(ball.isWicket) &&
      (ball.dismissalType === 'retired_hurt' || ball.dismissalType === 'retired_out');

    cumulativeRuns += ball.totalRuns;
    if (ball.isWicket && ball.dismissalType !== 'retired_hurt') {
      cumulativeWickets += 1;
    }

    const existing = map.get(ball.overNumber) || {
      overNumber: ball.overNumber,
      runs: 0,
      wickets: 0,
      teamRuns: cumulativeRuns,
      teamWickets: cumulativeWickets,
      bowlerIds: [],
      batterIds: [],
      fallbackBatterIds: [],
      balls: [],
    };

    existing.runs += ball.totalRuns;
    if (ball.isWicket && ball.dismissalType !== 'retired_hurt') existing.wickets += 1;
    existing.teamRuns = cumulativeRuns;
    existing.teamWickets = cumulativeWickets;

    if (ball.bowlerId && !existing.bowlerIds.includes(ball.bowlerId)) {
      existing.bowlerIds.push(ball.bowlerId);
    }

    if (!isRetirement && ball.strikerId && !existing.batterIds.includes(ball.strikerId)) {
      existing.batterIds.push(ball.strikerId);
    } else if (ball.strikerId && !existing.fallbackBatterIds.includes(ball.strikerId)) {
      existing.fallbackBatterIds.push(ball.strikerId);
    }

    existing.balls.push(ball);
    map.set(ball.overNumber, existing);
  }

  return Array.from(map.values())
    .sort((a, b) => b.overNumber - a.overNumber)
    .map((ov) => {
      const activeBatterIds =
        ov.batterIds.length > 0 ? ov.batterIds : ov.fallbackBatterIds;
      return {
        overNumber: ov.overNumber,
        runs: ov.runs,
        wickets: ov.wickets,
        teamRuns: ov.teamRuns,
        teamWickets: ov.teamWickets,
        bowlerNames: ov.bowlerIds.map((id) => bowlerNameById.get(id) || 'Bowler'),
        batterNames: activeBatterIds.map((id) => batterNameById.get(id) || 'Batter'),
        balls: ov.balls,
      };
    });
}

export function getMinAllowedOvers(match: CricketMatch): number {
  const maxLegalBalls = Math.max(
    match.innings1.legalBalls,
    match.innings2 ? match.innings2.legalBalls : 0
  );
  return Math.max(1, Math.ceil(maxLegalBalls / 6));
}

export function renamePlayerInMatch(
  match: CricketMatch,
  inningsNum: 1 | 2,
  role: 'batter' | 'bowler',
  playerId: string,
  newName: string
): CricketMatch {
  const cleaned = newName.trim().slice(0, 50);
  if (!cleaned) return match;

  const targetInnings = inningsNum === 1 ? match.innings1 : match.innings2;
  if (!targetInnings) return match;

  const patchedInnings: InningsData = {
    ...targetInnings,
    batters:
      role === 'batter'
        ? targetInnings.batters.map((b) =>
            b.id === playerId ? { ...b, name: cleaned } : b
          )
        : targetInnings.batters,
    bowlers:
      role === 'bowler'
        ? targetInnings.bowlers.map((b) =>
            b.id === playerId ? { ...b, name: cleaned } : b
          )
        : targetInnings.bowlers,
  };

  const targetScore = inningsNum === 2 ? match.innings1.runs + 1 : undefined;
  const recomputed = recomputeInningsFromBalls(
    patchedInnings,
    match.oversLimit,
    targetScore
  );

  // Preserve active crease pointers & manual completion flag
  const finalInnings: InningsData = {
    ...recomputed,
    strikerId: targetInnings.strikerId,
    nonStrikerId: targetInnings.nonStrikerId,
    bowlerId: targetInnings.bowlerId,
    isCompleted: targetInnings.isCompleted || recomputed.isCompleted,
  };

  return {
    ...match,
    ...(inningsNum === 1 ? { innings1: finalInnings } : { innings2: finalInnings }),
    updatedAtMs: Date.now(),
  };
}

export interface EditMatchDetailsInput {
  teamAName: string;
  teamAShort: string;
  teamBName: string;
  teamBShort: string;
  oversLimit: number;
  visibility?: MatchVisibility;
  strikerName?: string;
  nonStrikerName?: string;
  bowlerName?: string;
}

export function updateMatchDetails(
  match: CricketMatch,
  input: EditMatchDetailsInput
): CricketMatch {
  const minOvers = getMinAllowedOvers(match);
  const nextOvers = Math.max(
    minOvers,
    Math.min(100, Math.round(Number(input.oversLimit) || match.oversLimit))
  );

  const oldTeamA = match.teamAName;
  const oldTeamB = match.teamBName;
  const oldShortA = match.teamAShort;
  const oldShortB = match.teamBShort;

  const nextTeamA = input.teamAName.trim().slice(0, 60) || oldTeamA;
  const nextTeamB = input.teamBName.trim().slice(0, 60) || oldTeamB;
  const nextShortA =
    input.teamAShort.trim().toUpperCase().slice(0, 10) ||
    deriveShortCode(nextTeamA) ||
    oldShortA;
  const nextShortB =
    input.teamBShort.trim().toUpperCase().slice(0, 10) ||
    deriveShortCode(nextTeamB) ||
    oldShortB;

  const remapTeam = (name: string): string => {
    if (name === oldTeamA) return nextTeamA;
    if (name === oldTeamB) return nextTeamB;
    return name;
  };

  const defaultOldTitleShort = `${oldShortA} vs ${oldShortB}`;
  const defaultOldTitleFull = `${oldTeamA} vs ${oldTeamB}`;
  const nextTitle =
    match.title === defaultOldTitleShort || match.title === defaultOldTitleFull
      ? `${nextShortA} vs ${nextShortB}`
      : match.title;

  const updateInningsTeamAndPlayers = (
    inn: InningsData,
    isActiveInnings: boolean,
    targetScore?: number
  ): InningsData => {
    const cleanStriker = input.strikerName?.trim().slice(0, 50);
    const cleanNonStriker = input.nonStrikerName?.trim().slice(0, 50);
    const cleanBowler = input.bowlerName?.trim().slice(0, 50);

    const patched: InningsData = {
      ...inn,
      battingTeam: remapTeam(inn.battingTeam),
      bowlingTeam: remapTeam(inn.bowlingTeam),
      batters: isActiveInnings
        ? inn.batters.map((b) => {
            if (b.id === inn.strikerId && cleanStriker) {
              return { ...b, name: cleanStriker };
            }
            if (b.id === inn.nonStrikerId && cleanNonStriker) {
              return { ...b, name: cleanNonStriker };
            }
            return b;
          })
        : inn.batters,
      bowlers: isActiveInnings
        ? inn.bowlers.map((b) => {
            if (b.id === inn.bowlerId && cleanBowler) {
              return { ...b, name: cleanBowler };
            }
            return b;
          })
        : inn.bowlers,
    };

    const recomputed = recomputeInningsFromBalls(patched, nextOvers, targetScore);
    return {
      ...recomputed,
      strikerId: inn.strikerId,
      nonStrikerId: inn.nonStrikerId,
      bowlerId: inn.bowlerId,
      isCompleted: inn.isCompleted || recomputed.isCompleted,
    };
  };

  const nextInn1 = updateInningsTeamAndPlayers(
    match.innings1,
    match.currentInnings === 1
  );
  const nextInn2 = match.innings2
    ? updateInningsTeamAndPlayers(
        match.innings2,
        match.currentInnings === 2,
        nextInn1.runs + 1
      )
    : null;

  const updatedMatch: CricketMatch = {
    ...match,
    title: nextTitle,
    oversLimit: nextOvers,
    teamAName: nextTeamA,
    teamAShort: nextShortA,
    teamBName: nextTeamB,
    teamBShort: nextShortB,
    tossWinner: remapTeam(match.tossWinner),
    innings1: nextInn1,
    innings2: nextInn2,
    ...(input.visibility ? { visibility: input.visibility } : {}),
    updatedAtMs: Date.now(),
  };

  updatedMatch.resultText = computeLiveResultText(updatedMatch);
  return updatedMatch;
}

export function getShortTeamName(teamName: string, matches: CricketMatch[] = []): string {
  const trimmed = teamName.trim();
  if (!trimmed) return '';
  const target = trimmed.toLowerCase();

  for (const m of matches) {
    if (m.teamAName?.trim().toLowerCase() === target && m.teamAShort?.trim()) {
      return m.teamAShort.trim().toUpperCase();
    }
    if (m.teamBName?.trim().toLowerCase() === target && m.teamBShort?.trim()) {
      return m.teamBShort.trim().toUpperCase();
    }
  }

  return deriveShortCode(trimmed) || trimmed.slice(0, 3).toUpperCase();
}

export function getRivalryDisplayHeading(
  rivalry: Pick<Rivalry, 'name' | 'teamA' | 'teamB'>,
  matches: CricketMatch[] = []
): string {
  const trimmedName = (rivalry.name || '').trim();
  const teamA = rivalry.teamA.trim();
  const teamB = rivalry.teamB.trim();
  const defaultFull = `${teamA} vs ${teamB}`.toLowerCase();
  const reverseFull = `${teamB} vs ${teamA}`.toLowerCase();

  if (
    !trimmedName ||
    trimmedName.toLowerCase() === defaultFull ||
    trimmedName.toLowerCase() === reverseFull
  ) {
    return `${getShortTeamName(teamA, matches)} vs ${getShortTeamName(teamB, matches)}`;
  }

  return trimmedName;
}

export interface KnownTeamOption {
  name: string;
  shortCode: string;
}

export function getKnownTeamsWithShortCodes(
  matches: CricketMatch[] = []
): KnownTeamOption[] {
  const sorted = [...matches].sort(
    (a, b) => (b.updatedAtMs || b.createdAtMs || 0) - (a.updatedAtMs || a.createdAtMs || 0)
  );
  const map = new Map<string, KnownTeamOption>();

  const register = (rawName?: string, rawShort?: string) => {
    const name = (rawName || '').trim();
    if (!name) return;
    const key = name.toLowerCase();
    const shortCode = (rawShort || '').trim().toUpperCase();
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        name,
        shortCode: shortCode || deriveShortCode(name),
      });
    } else if (!existing.shortCode && shortCode) {
      existing.shortCode = shortCode;
    }
  };

  sorted.forEach((m) => {
    register(m.teamAName, m.teamAShort);
    register(m.teamBName, m.teamBShort);
    if (m.innings1) {
      register(m.innings1.battingTeam);
      register(m.innings1.bowlingTeam);
    }
    if (m.innings2) {
      register(m.innings2.battingTeam);
      register(m.innings2.bowlingTeam);
    }
  });

  return Array.from(map.values()).sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
  );
}

export interface TeamPlayerHistory {
  batters: string[];
  bowlers: string[];
  allPlayers: string[];
}

export function getTeamPlayerHistory(
  matches: CricketMatch[] = [],
  teamName: string
): TeamPlayerHistory {
  const target = teamName.trim().toLowerCase();
  if (!target) return { batters: [], bowlers: [], allPlayers: [] };

  const sorted = [...matches].sort(
    (a, b) => (b.updatedAtMs || b.createdAtMs || 0) - (a.updatedAtMs || a.createdAtMs || 0)
  );

  const playerMap = new Map<string, string>();

  const registerPlayer = (rawName: string | undefined | null) => {
    const cleaned = (rawName || '').trim();
    if (!cleaned) return;
    const key = cleaned.toLowerCase();
    if (!playerMap.has(key)) {
      playerMap.set(key, cleaned);
    }
  };

  const collectFromInnings = (inn: InningsData | null | undefined) => {
    if (!inn) return;
    if (inn.battingTeam.trim().toLowerCase() === target) {
      inn.batters.forEach((b) => registerPlayer(b.name));
    }
    if (inn.bowlingTeam.trim().toLowerCase() === target) {
      inn.bowlers.forEach((bw) => registerPlayer(bw.name));
      inn.balls.forEach((ball) => registerPlayer(ball.fielderName));
    }
  };

  sorted.forEach((m) => {
    collectFromInnings(m.innings1);
    collectFromInnings(m.innings2);
  });

  const allPlayers = Array.from(playerMap.values()).sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: 'base' })
  );

  return {
    batters: allPlayers,
    bowlers: allPlayers,
    allPlayers,
  };
}

export interface InningsPartnership {
  wicketNumber: number;
  batter1Id: string;
  batter1Name: string;
  batter1Runs: number;
  batter1Balls: number;
  batter2Id: string;
  batter2Name: string;
  batter2Runs: number;
  batter2Balls: number;
  extras: number;
  runs: number;
  balls: number;
  isUnbroken: boolean;
}

type InternalPartnership = InningsPartnership & { ended: boolean; pairIds: Set<string> };

export function getInningsPartnerships(innings: InningsData): InningsPartnership[] {
  if (!innings || innings.balls.length === 0) return [];

  const batterNames = new Map<string, string>();
  innings.batters.forEach((b) => {
    batterNames.set(b.id, b.name);
  });

  const partnerships: InternalPartnership[] = [];
  let current: InternalPartnership | null = null;

  for (const ball of innings.balls) {
    const sId = ball.strikerId || '';
    const nsId = ball.nonStrikerId || '';

    const needsNewStand =
      current === null ||
      current.ended ||
      (Boolean(sId) && Boolean(nsId) && (!current.pairIds.has(sId) || !current.pairIds.has(nsId)));

    if (needsNewStand) {
      const nextStand: InternalPartnership = {
        wicketNumber: partnerships.length + 1,
        batter1Id: sId,
        batter1Name: batterNames.get(sId) || 'Batter 1',
        batter1Runs: 0,
        batter1Balls: 0,
        batter2Id: nsId,
        batter2Name: batterNames.get(nsId) || 'Batter 2',
        batter2Runs: 0,
        batter2Balls: 0,
        extras: 0,
        runs: 0,
        balls: 0,
        isUnbroken: true,
        ended: false,
        pairIds: new Set([sId, nsId].filter(Boolean)),
      };
      partnerships.push(nextStand);
      current = nextStand;
    }

    const active = current!;
    active.runs += ball.totalRuns;
    active.extras += ball.extraRuns;
    if (ball.extraType !== 'wide') {
      active.balls += 1;
    }

    if (sId && sId === active.batter1Id) {
      active.batter1Runs += ball.batsmanRuns;
      if (ball.extraType !== 'wide') active.batter1Balls += 1;
    } else if (sId && sId === active.batter2Id) {
      active.batter2Runs += ball.batsmanRuns;
      if (ball.extraType !== 'wide') active.batter2Balls += 1;
    }

    if (ball.isWicket) {
      active.isUnbroken = false;
      active.ended = true;
    }
  }

  return partnerships.map(({ ended: _ended, pairIds: _pairIds, ...stand }) => stand);
}

export interface WormPoint {
  overFloat: number;
  overDisplay: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  ballLabel?: string;
}

export interface WormWicket {
  wicketNumber: number;
  overFloat: number;
  overDisplay: string;
  runs: number;
  batterName: string;
  dismissalText: string;
}

export interface InningsWormData {
  teamName: string;
  points: WormPoint[];
  wickets: WormWicket[];
  totalRuns: number;
  totalWickets: number;
  totalLegalBalls: number;
}

export function getInningsWormData(innings: InningsData): InningsWormData {
  const batterNames = new Map<string, string>();
  innings.batters.forEach((b) => {
    batterNames.set(b.id, b.name);
  });

  const bowlerNames = new Map<string, string>();
  innings.bowlers.forEach((b) => {
    bowlerNames.set(b.id, b.name);
  });

  const points: WormPoint[] = [
    {
      overFloat: 0,
      overDisplay: '0.0',
      runs: 0,
      wickets: 0,
      legalBalls: 0,
    },
  ];
  const wicketsList: WormWicket[] = [];

  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;

  for (const ball of innings.balls) {
    const isRetirementBall =
      Boolean(ball.isWicket) &&
      (ball.dismissalType === 'retired_hurt' || ball.dismissalType === 'retired_out');

    runs += ball.totalRuns;
    if (ball.isLegal && !isRetirementBall) {
      legalBalls += 1;
    }

    const overFloat = legalBalls / 6;
    const overDisplay = formatOvers(legalBalls);

    if (ball.isWicket && ball.dismissalType !== 'retired_hurt') {
      wickets += 1;
      const outId = ball.dismissedBatterId || ball.strikerId;
      const batterName = batterNames.get(outId) || 'Batter';
      const bowlerName = bowlerNames.get(ball.bowlerId) || 'Bowler';
      const dismissalText = buildDismissalText(
        ball.dismissalType || 'bowled',
        bowlerName,
        ball.fielderName
      );
      wicketsList.push({
        wicketNumber: wickets,
        overFloat,
        overDisplay,
        runs,
        batterName,
        dismissalText,
      });
    }

    points.push({
      overFloat,
      overDisplay,
      runs,
      wickets,
      legalBalls,
      ballLabel: ball.label,
    });
  }

  return {
    teamName: innings.battingTeam,
    points,
    wickets: wicketsList,
    totalRuns: runs,
    totalWickets: wickets,
    totalLegalBalls: legalBalls,
  };
}
