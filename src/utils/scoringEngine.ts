import {
  BallEvent,
  BatterStats,
  BowlerStats,
  CricketMatch,
  DayProgress,
  DismissalType,
  ExtraType,
  FallOfWicket,
  InningsData,
  InningsNumber,
  MatchFormat,
  MatchOutcome,
  MatchVisibility,
  NewMatchConfig,
  Rivalry,
  SessionConfig,
  TestMatchConfig,
} from '../types/cricket';

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function formatOvers(legalBalls: number): string {
  const safeBalls = Math.max(0, Math.floor(legalBalls));
  const overs = Math.floor(safeBalls / 6);
  const balls = safeBalls % 6;
  return `${overs}.${balls}`;
}

export function getFormatDisplayLabel(format: MatchFormat | string): string {
  const normalized = String(format ?? '').trim().toUpperCase();
  if (normalized === 'CUSTOM') return 'Custom';
  if (normalized === 'TEST' || normalized === 'TEST MATCH') return 'Test Match';
  if (normalized === 'T10' || normalized === 'T20' || normalized === 'ODI') return normalized;
  return String(format ?? '').trim() || 'T20';
}

type TestSignalCandidate = Partial<
  Pick<
    CricketMatch,
    | 'format'
    | 'oversLimit'
    | 'testConfig'
    | 'innings1'
    | 'innings2'
    | 'innings3'
    | 'innings4'
    | 'currentDay'
    | 'dayHistory'
    | 'isDayCompleted'
    | 'isFollowOnEnforced'
    | 'followOnPending'
    | 'currentInnings'
  >
>;

function inningsHasTestSignals(inn: InningsData | null | undefined): boolean {
  if (!inn) return false;
  if (inn.isDeclared || inn.isFollowOn) return true;
  if (
    Array.isArray(inn.balls) &&
    inn.balls.some((b) => b && (b.dayNumber !== undefined || b.sessionIndex !== undefined))
  ) {
    return true;
  }
  return false;
}

export function hasTestMatchSignals(match: TestSignalCandidate): boolean {
  return (
    match.testConfig != null ||
    match.innings3 != null ||
    match.innings4 != null ||
    match.currentDay !== undefined ||
    (Array.isArray(match.dayHistory) && match.dayHistory.length > 0) ||
    Boolean(match.isDayCompleted) ||
    Boolean(match.isFollowOnEnforced) ||
    Boolean(match.followOnPending) ||
    (typeof match.currentInnings === 'number' && match.currentInnings > 2) ||
    inningsHasTestSignals(match.innings1) ||
    inningsHasTestSignals(match.innings2) ||
    inningsHasTestSignals(match.innings3) ||
    inningsHasTestSignals(match.innings4)
  );
}

export function isTestMatch(match: TestSignalCandidate): boolean {
  const normalized = String(match.format ?? '').trim().toUpperCase();
  if (normalized === 'TEST' || normalized === 'TEST MATCH') return true;
  if (hasTestMatchSignals(match)) return true;
  // T20 overs are locked to 20 in match setup; a T20 record with 90 overs
  // indicates a Test match whose format defaulted to T20 before recovery.
  if (normalized === 'T20' && Number(match.oversLimit) === 90) return true;
  return false;
}

export function getDefaultFollowOnThreshold(totalDays: number): number {
  if (totalDays >= 5) return 200;
  if (totalDays >= 3) return 150;
  if (totalDays === 2) return 100;
  return 75;
}

export function getDefaultSessions(oversPerDay: number): SessionConfig[] {
  const safeOvers = Math.max(3, Math.round(oversPerDay || 90));
  const base = Math.floor(safeOvers / 3);
  const rem = safeOvers % 3;
  const s1 = base + (rem >= 1 ? 1 : 0);
  const s2 = base + (rem >= 2 ? 1 : 0);
  const s3 = base;

  return [
    { id: 'session_1', name: 'Morning Session', overs: s1, startTime: '09:30', endTime: '11:30' },
    { id: 'session_2', name: 'Afternoon Session', overs: s2, startTime: '12:10', endTime: '14:10' },
    { id: 'session_3', name: 'Evening Session', overs: s3, startTime: '14:30', endTime: '16:30' },
  ];
}

export function createDefaultTestConfig(totalDays = 5, oversPerDay = 90): TestMatchConfig {
  const safeDays = Math.max(1, Math.min(10, Math.round(totalDays)));
  const safeOvers = Math.max(1, Math.min(200, Math.round(oversPerDay)));
  return {
    totalDays: safeDays,
    oversPerDay: safeOvers,
    sessions: getDefaultSessions(safeOvers),
    followOnEnabled: true,
    followOnThreshold: getDefaultFollowOnThreshold(safeDays),
    declarationEnabled: true,
    maxInningsPerTeam: 2,
    drawEnabled: true,
    tieEnabled: true,
    allowOversBeyondDaily: false,
  };
}

export function getTeamPlayerCount(
  match: Pick<CricketMatch, 'teamAName' | 'teamBName' | 'teamAPlayerCount' | 'teamBPlayerCount'>,
  teamName: string
): number {
  const target = teamName.trim().toLowerCase();
  if (target && target === match.teamBName.trim().toLowerCase()) {
    return Math.max(2, Math.min(25, Math.round(match.teamBPlayerCount ?? 11)));
  }
  return Math.max(2, Math.min(25, Math.round(match.teamAPlayerCount ?? 11)));
}

export function getTeamMaxWickets(
  match: Pick<
    CricketMatch,
    | 'teamAName'
    | 'teamBName'
    | 'teamAPlayerCount'
    | 'teamBPlayerCount'
    | 'teamAMaxWickets'
    | 'teamBMaxWickets'
  >,
  teamName: string
): number {
  const target = teamName.trim().toLowerCase();
  if (target && target === match.teamBName.trim().toLowerCase()) {
    const players = Math.max(2, Math.min(25, Math.round(match.teamBPlayerCount ?? 11)));
    const raw = match.teamBMaxWickets ?? players - 1;
    return Math.max(1, Math.min(players, Math.round(raw)));
  }
  const players = Math.max(2, Math.min(25, Math.round(match.teamAPlayerCount ?? 11)));
  const raw = match.teamAMaxWickets ?? players - 1;
  return Math.max(1, Math.min(players, Math.round(raw)));
}

export function getInningsMaxWickets(
  match: Pick<
    CricketMatch,
    | 'teamAName'
    | 'teamBName'
    | 'teamAPlayerCount'
    | 'teamBPlayerCount'
    | 'teamAMaxWickets'
    | 'teamBMaxWickets'
  >,
  innings: Pick<InningsData, 'battingTeam'> | null | undefined
): number {
  if (!innings) return 10;
  return getTeamMaxWickets(match, innings.battingTeam);
}

export function formatScore(
  runs: number,
  wickets: number,
  separator: '/' | '-' = '/',
  maxWickets = 10
): string {
  const threshold = Math.max(1, Math.round(maxWickets));
  return wickets >= threshold ? String(runs) : `${runs}${separator}${wickets}`;
}

export function formatInningsScore(
  match: CricketMatch,
  innings: InningsData,
  separator: '/' | '-' = '/'
): string {
  const maxWkts = getInningsMaxWickets(match, innings);
  const base =
    !innings.isCompleted && innings.wickets >= maxWkts
      ? `${innings.runs}${separator}${innings.wickets}`
      : formatScore(innings.runs, innings.wickets, separator, maxWkts);
  return innings.isDeclared ? `${base}d` : base;
}

export function getInningsLabel(num: InningsNumber): string {
  switch (num) {
    case 1:
      return '1st Innings';
    case 2:
      return '2nd Innings';
    case 3:
      return '3rd Innings';
    case 4:
      return '4th Innings';
  }
}

export function getInningsByNumber(
  match: CricketMatch,
  num: InningsNumber
): InningsData | null {
  switch (num) {
    case 1:
      return match.innings1;
    case 2:
      return match.innings2;
    case 3:
      return match.innings3 ?? null;
    case 4:
      return match.innings4 ?? null;
  }
}

export function getActiveInnings(match: CricketMatch): InningsData | null {
  return getInningsByNumber(match, match.currentInnings);
}

export function getAllInningsList(
  match: CricketMatch
): { number: InningsNumber; innings: InningsData }[] {
  const list: { number: InningsNumber; innings: InningsData }[] = [
    { number: 1, innings: match.innings1 },
  ];
  if (match.innings2) list.push({ number: 2, innings: match.innings2 });
  if (match.innings3) list.push({ number: 3, innings: match.innings3 });
  if (match.innings4) list.push({ number: 4, innings: match.innings4 });
  return list;
}

export function getMaxTotalInnings(match: CricketMatch): 2 | 4 {
  if (isTestMatch(match)) {
    return match.testConfig?.maxInningsPerTeam === 1 ? 2 : 4;
  }
  return 2;
}

export function getTeamTotalRuns(match: CricketMatch, teamName: string): number {
  const target = teamName.trim().toLowerCase();
  return getAllInningsList(match).reduce((sum, entry) => {
    if (entry.innings.battingTeam.trim().toLowerCase() === target) {
      return sum + entry.innings.runs;
    }
    return sum;
  }, 0);
}

export function getTeamInningsCount(match: CricketMatch, teamName: string): number {
  const target = teamName.trim().toLowerCase();
  return getAllInningsList(match).filter(
    (entry) => entry.innings.battingTeam.trim().toLowerCase() === target
  ).length;
}

export function getTeamInningsList(match: CricketMatch, teamName: string): InningsData[] {
  const target = teamName.trim().toLowerCase();
  return getAllInningsList(match)
    .filter((entry) => entry.innings.battingTeam.trim().toLowerCase() === target)
    .map((entry) => entry.innings);
}

export function getNextInningsTeams(
  match: CricketMatch,
  nextInningsNumber: InningsNumber,
  enforceFollowOn = false
): { battingTeam: string; bowlingTeam: string; isFollowOn: boolean } {
  const inn1 = match.innings1;
  const inn2 = match.innings2;
  const inn3 = match.innings3;

  if (nextInningsNumber === 2) {
    return {
      battingTeam: inn1.bowlingTeam,
      bowlingTeam: inn1.battingTeam,
      isFollowOn: false,
    };
  }

  if (nextInningsNumber === 3 && inn2) {
    if (enforceFollowOn) {
      return {
        battingTeam: inn2.battingTeam,
        bowlingTeam: inn2.bowlingTeam,
        isFollowOn: true,
      };
    }
    return {
      battingTeam: inn1.battingTeam,
      bowlingTeam: inn1.bowlingTeam,
      isFollowOn: false,
    };
  }

  if (nextInningsNumber === 4 && inn3) {
    return {
      battingTeam: inn3.bowlingTeam,
      bowlingTeam: inn3.battingTeam,
      isFollowOn: false,
    };
  }

  return {
    battingTeam: inn1.battingTeam,
    bowlingTeam: inn1.bowlingTeam,
    isFollowOn: false,
  };
}

export function getTargetScoreForInnings(
  match: CricketMatch,
  inningsNum: InningsNumber
): number | undefined {
  if (!isTestMatch(match)) {
    return inningsNum === 2 ? match.innings1.runs + 1 : undefined;
  }

  const maxInnings = getMaxTotalInnings(match);
  if (inningsNum !== maxInnings) return undefined;

  const targetInnings = getInningsByNumber(match, inningsNum);
  const battingTeam =
    targetInnings?.battingTeam ||
    getNextInningsTeams(match, inningsNum, Boolean(match.isFollowOnEnforced)).battingTeam;
  const bowlingTeam =
    targetInnings?.bowlingTeam ||
    getNextInningsTeams(match, inningsNum, Boolean(match.isFollowOnEnforced)).bowlingTeam;

  // Sum opponent total runs and batting team's runs from prior innings only
  let opponentRuns = 0;
  let battingPriorRuns = 0;
  const batLower = battingTeam.trim().toLowerCase();
  const bowlLower = bowlingTeam.trim().toLowerCase();

  for (const entry of getAllInningsList(match)) {
    if (entry.number >= inningsNum) continue;
    const t = entry.innings.battingTeam.trim().toLowerCase();
    if (t === bowlLower) opponentRuns += entry.innings.runs;
    else if (t === batLower) battingPriorRuns += entry.innings.runs;
  }

  // Target in THIS innings = opponentRuns - battingPriorRuns + 1
  return Math.max(1, opponentRuns - battingPriorRuns + 1);
}

export function getFollowOnDeficit(match: CricketMatch): number {
  if (!isTestMatch(match) || !match.innings2) return 0;
  return match.innings1.runs - match.innings2.runs;
}

export function isFollowOnEligible(match: CricketMatch): boolean {
  if (!isTestMatch(match)) return false;
  const cfg = match.testConfig;
  if (!cfg || !cfg.followOnEnabled || cfg.maxInningsPerTeam !== 2) return false;
  if (!match.innings2 || !match.innings2.isCompleted || match.innings3) return false;
  return getFollowOnDeficit(match) >= cfg.followOnThreshold;
}

export function getOversLimitForInnings(match: CricketMatch): number | null {
  return isTestMatch(match) ? null : match.oversLimit;
}

export function setInningsOnMatch(
  match: CricketMatch,
  inningsNum: InningsNumber,
  innings: InningsData
): CricketMatch {
  switch (inningsNum) {
    case 1:
      return { ...match, innings1: innings };
    case 2:
      return { ...match, innings2: innings };
    case 3:
      return { ...match, innings3: innings };
    case 4:
      return { ...match, innings4: innings };
  }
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

export function calcBattingAverage(runs: number, outs: number): string {
  if (outs === 0) return '—';
  return (runs / outs).toFixed(2);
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
  openingBowlerName: string,
  options?: {
    inningsNumber?: InningsNumber;
    isFollowOn?: boolean;
    targetScore?: number | null;
  }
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
    ...(options?.inningsNumber ? { inningsNumber: options.inningsNumber } : {}),
    ...(options?.isFollowOn ? { isFollowOn: true } : {}),
    ...(options?.targetScore !== undefined ? { targetScore: options.targetScore } : {}),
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

function buildInitialDayEntry(dayNumber: number, cfg: TestMatchConfig): DayProgress {
  return {
    dayNumber,
    legalBallsBowled: 0,
    runsScored: 0,
    wicketsFallen: 0,
    isCompleted: false,
    sessions: cfg.sessions.map((s, idx) => ({
      sessionIndex: idx,
      name: s.name,
      scheduledOvers: s.overs,
      legalBallsBowled: 0,
      runsScored: 0,
      wicketsFallen: 0,
      isCompleted: false,
    })),
  };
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

  const teamAPlayerCount = Math.max(2, Math.min(25, Math.round(config.teamAPlayerCount ?? 11)));
  const teamBPlayerCount = Math.max(2, Math.min(25, Math.round(config.teamBPlayerCount ?? 11)));
  const teamAMaxWickets = Math.max(
    1,
    Math.min(teamAPlayerCount, Math.round(config.teamAMaxWickets ?? teamAPlayerCount - 1))
  );
  const teamBMaxWickets = Math.max(
    1,
    Math.min(teamBPlayerCount, Math.round(config.teamBMaxWickets ?? teamBPlayerCount - 1))
  );

  const tossWinnerIsA = config.tossWinner === teamA;
  const battingFirst =
    (tossWinnerIsA && config.tossDecision === 'bat') ||
    (!tossWinnerIsA && config.tossDecision === 'bowl')
      ? teamA
      : teamB;
  const bowlingFirst = battingFirst === teamA ? teamB : teamA;

  const isTest = config.format === 'TEST';
  const testConfig = isTest
    ? (() => {
        const raw = config.testConfig || createDefaultTestConfig(5, 90);
        const totalDays = Math.max(1, Math.min(10, Math.round(raw.totalDays || 5)));
        const oversPerDay = Math.max(1, Math.min(200, Math.round(raw.oversPerDay || 90)));
        const sessions =
          Array.isArray(raw.sessions) && raw.sessions.length > 0
            ? raw.sessions.slice(0, 6).map((s, idx) => ({
                id: s.id || `session_${idx + 1}`,
                name: (s.name || `Session ${idx + 1}`).trim().slice(0, 40),
                overs: Math.max(1, Math.min(oversPerDay, Math.round(s.overs || 1))),
                ...(s.startTime ? { startTime: s.startTime.slice(0, 16) } : {}),
                ...(s.endTime ? { endTime: s.endTime.slice(0, 16) } : {}),
              }))
            : getDefaultSessions(oversPerDay);
        return {
          totalDays,
          oversPerDay,
          sessions,
          followOnEnabled: Boolean(raw.followOnEnabled),
          followOnThreshold: Math.max(
            1,
            Math.min(2000, Math.round(raw.followOnThreshold || getDefaultFollowOnThreshold(totalDays)))
          ),
          declarationEnabled: Boolean(raw.declarationEnabled),
          maxInningsPerTeam: (raw.maxInningsPerTeam === 1 ? 1 : 2) as 1 | 2,
          drawEnabled: Boolean(raw.drawEnabled),
          tieEnabled: Boolean(raw.tieEnabled),
          allowOversBeyondDaily: Boolean(raw.allowOversBeyondDaily),
        };
      })()
    : undefined;

  const innings1 = createInitialInnings(
    battingFirst,
    bowlingFirst,
    config.opener1Name || 'Opener 1',
    config.opener2Name || 'Opener 2',
    config.openingBowlerName || 'Opening Bowler',
    { inningsNumber: 1 }
  );

  const now = Date.now();
  const baseMatch: CricketMatch = {
    id: makeId('match'),
    ownerId: ownerId || 'local',
    title: config.title.trim().slice(0, 120) || `${teamAShort} vs ${teamBShort}`,
    venue: config.venue.trim().slice(0, 120),
    format: config.format,
    oversLimit: isTest && testConfig ? testConfig.oversPerDay : Math.max(1, Math.min(100, Math.round(config.oversLimit))),
    teamAName: teamA,
    teamAShort,
    teamBName: teamB,
    teamBShort,
    teamAPlayerCount,
    teamBPlayerCount,
    teamAMaxWickets,
    teamBMaxWickets,
    tossWinner: config.tossWinner || teamA,
    tossDecision: config.tossDecision,
    status: 'in_progress',
    currentInnings: 1,
    resultText: `${battingFirst} won toss & chose to ${config.tossDecision === 'bat' ? 'bat' : 'bowl'}`,
    innings1,
    innings2: null,
    ...(isTest && testConfig
      ? {
          innings3: null,
          innings4: null,
          testConfig,
          currentDay: 1,
          currentSessionIndex: 0,
          dayBallsBowled: 0,
          sessionBallsBowled: 0,
          isDayCompleted: false,
          isFollowOnEnforced: false,
          followOnPending: false,
          dayHistory: [buildInitialDayEntry(1, testConfig)],
        }
      : {}),
    visibility: config.visibility === 'private' ? 'private' : 'public',
    createdAtMs: now,
    updatedAtMs: now,
  };

  return baseMatch;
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
  oversLimit: number | null,
  targetScore?: number,
  maxWickets = 10
): InningsData {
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

  const overBowlerRuns = new Map<string, { bowlerId: string; legalBalls: number; runs: number }>();

  for (const ball of innings.balls) {
    const batter = battersMap.get(ball.strikerId);
    const nonStrikerBatter = battersMap.get(ball.nonStrikerId);
    const bowler = bowlersMap.get(ball.bowlerId);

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

  for (const entry of overBowlerRuns.values()) {
    if (entry.legalBalls === 6 && entry.runs === 0) {
      const bowler = bowlersMap.get(entry.bowlerId);
      if (bowler) bowler.maidens += 1;
    }
  }

  void maxWickets;
  const oversReached =
    oversLimit !== null && oversLimit > 0 ? legalBalls >= oversLimit * 6 : false;
  const targetReached = targetScore !== undefined && runs >= targetScore;
  const isCompleted =
    Boolean(innings.isDeclared) ||
    oversReached ||
    targetReached;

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

export function recomputeDayHistory(match: CricketMatch): DayProgress[] {
  const cfg = match.testConfig;
  if (!isTestMatch(match) || !cfg) return [];

  const prevByDay = new Map<number, DayProgress>();
  (match.dayHistory || []).forEach((d) => prevByDay.set(d.dayNumber, d));

  const maxDaySeen = Math.max(
    match.currentDay || 1,
    ...(match.dayHistory || []).map((d) => d.dayNumber),
    1
  );

  const dayMap = new Map<number, DayProgress>();
  for (let d = 1; d <= maxDaySeen; d += 1) {
    const prev = prevByDay.get(d);
    dayMap.set(d, {
      dayNumber: d,
      legalBallsBowled: 0,
      runsScored: 0,
      wicketsFallen: 0,
      isCompleted: Boolean(prev?.isCompleted),
      ...(prev?.endedManually ? { endedManually: true } : {}),
      sessions: cfg.sessions.map((s, idx) => ({
        sessionIndex: idx,
        name: s.name,
        scheduledOvers: s.overs,
        legalBallsBowled: 0,
        runsScored: 0,
        wicketsFallen: 0,
        isCompleted: Boolean(prev?.sessions?.[idx]?.isCompleted),
      })),
    });
  }

  for (const entry of getAllInningsList(match)) {
    for (const ball of entry.innings.balls) {
      const dayNum = Math.max(1, ball.dayNumber || 1);
      const sessIdx = Math.max(
        0,
        Math.min(cfg.sessions.length - 1, ball.sessionIndex ?? 0)
      );

      let dayEntry = dayMap.get(dayNum);
      if (!dayEntry) {
        dayEntry = buildInitialDayEntry(dayNum, cfg);
        dayMap.set(dayNum, dayEntry);
      }

      const isRetirement =
        Boolean(ball.isWicket) &&
        (ball.dismissalType === 'retired_hurt' || ball.dismissalType === 'retired_out');

      dayEntry.runsScored += ball.totalRuns;
      if (ball.isLegal && !isRetirement) dayEntry.legalBallsBowled += 1;
      if (ball.isWicket && ball.dismissalType !== 'retired_hurt') {
        dayEntry.wicketsFallen += 1;
      }

      const sessionEntry = dayEntry.sessions[sessIdx];
      if (sessionEntry) {
        sessionEntry.runsScored += ball.totalRuns;
        if (ball.isLegal && !isRetirement) sessionEntry.legalBallsBowled += 1;
        if (ball.isWicket && ball.dismissalType !== 'retired_hurt') {
          sessionEntry.wicketsFallen += 1;
        }
      }
    }
  }

  return Array.from(dayMap.values()).sort((a, b) => a.dayNumber - b.dayNumber);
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
  const activeInnings = getActiveInnings(match);
  if (!activeInnings || activeInnings.isCompleted || match.status === 'completed') {
    return match;
  }
  if (isTestMatch(match) && match.isDayCompleted) {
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
  const currentDay = isTestMatch(match) ? match.currentDay || 1 : undefined;
  const currentSessionIndex = isTestMatch(match) ? match.currentSessionIndex || 0 : undefined;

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
    ...(currentDay !== undefined ? { dayNumber: currentDay } : {}),
    ...(currentSessionIndex !== undefined ? { sessionIndex: currentSessionIndex } : {}),
  };

  const nextBalls = [...activeInnings.balls, ballEvent];
  const targetScore = getTargetScoreForInnings(match, match.currentInnings);
  const maxWickets = getInningsMaxWickets(match, activeInnings);

  let updatedInnings = recomputeInningsFromBalls(
    { ...activeInnings, balls: nextBalls },
    getOversLimitForInnings(match),
    targetScore,
    maxWickets
  );

  let nextStriker = activeInnings.strikerId;
  let nextNonStriker = activeInnings.nonStrikerId;

  const runningRuns =
    effectiveExtraType === 'wide'
      ? Math.max(0, extraRuns - 1)
      : effectiveExtraType === 'noball'
        ? batsmanRuns
        : effectiveExtraType === 'bye' || effectiveExtraType === 'legbye'
          ? extraRuns
          : batsmanRuns;

  if (runningRuns % 2 === 1) {
    [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
  }

  if (input.isWicket) {
    const outId = input.dismissedBatterId || activeInnings.strikerId;
    if (outId === nextStriker) nextStriker = '';
    else if (outId === nextNonStriker) nextNonStriker = '';
  }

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
  const activeInnings = getActiveInnings(match);
  if (!activeInnings || activeInnings.balls.length === 0) {
    return match;
  }

  const lastBall = activeInnings.balls[activeInnings.balls.length - 1];
  const remainingBalls = activeInnings.balls.slice(0, -1);
  const targetScore = getTargetScoreForInnings(match, match.currentInnings);
  const maxWickets = getInningsMaxWickets(match, activeInnings);

  const recomputed = recomputeInningsFromBalls(
    {
      ...activeInnings,
      isDeclared: false,
      balls: remainingBalls,
      strikerId: lastBall.strikerId,
      nonStrikerId: lastBall.nonStrikerId,
      bowlerId: lastBall.bowlerId,
    },
    getOversLimitForInnings(match),
    targetScore,
    maxWickets
  );

  let nextMatch = setInningsOnMatch(
    {
      ...match,
      status: 'in_progress',
      matchOutcome: undefined,
      updatedAtMs: Date.now(),
    },
    match.currentInnings,
    recomputed
  );

  if (isTestMatch(nextMatch) && nextMatch.testConfig) {
    const cfg = nextMatch.testConfig;
    const targetDay = lastBall.dayNumber || nextMatch.currentDay || 1;
    const targetSession = Math.max(
      0,
      Math.min(cfg.sessions.length - 1, lastBall.sessionIndex ?? nextMatch.currentSessionIndex ?? 0)
    );
    const updatedHistory = recomputeDayHistory({
      ...nextMatch,
      currentDay: targetDay,
    });
    const dayObj = updatedHistory.find((d) => d.dayNumber === targetDay);
    const dayBalls = dayObj?.legalBallsBowled ?? 0;
    const sessionBalls = dayObj?.sessions[targetSession]?.legalBallsBowled ?? 0;
    const dayStillCompleted =
      !cfg.allowOversBeyondDaily && dayBalls >= cfg.oversPerDay * 6;

    if (dayObj && !dayStillCompleted) {
      dayObj.isCompleted = false;
      dayObj.endedManually = false;
      if (dayObj.sessions[targetSession]) {
        dayObj.sessions[targetSession].isCompleted = false;
      }
    }

    nextMatch = {
      ...nextMatch,
      currentDay: targetDay,
      currentSessionIndex: targetSession,
      dayBallsBowled: dayBalls,
      sessionBallsBowled: sessionBalls,
      isDayCompleted: dayStillCompleted,
      followOnPending:
        match.currentInnings === 2 && !recomputed.isCompleted
          ? false
          : nextMatch.followOnPending,
      dayHistory: updatedHistory,
    };
  }

  nextMatch.resultText = computeLiveResultText(nextMatch);
  return nextMatch;
}

export function endCurrentInnings(match: CricketMatch): CricketMatch {
  if (match.status === 'completed') return match;
  const activeInnings = getActiveInnings(match);
  if (!activeInnings || activeInnings.isCompleted) return match;

  const completedInnings: InningsData = {
    ...activeInnings,
    isCompleted: true,
  };

  return finalizeMatchState(match, completedInnings);
}

export function declareCurrentInnings(match: CricketMatch): CricketMatch {
  if (!isTestMatch(match) || match.status === 'completed') return match;
  if (match.testConfig && !match.testConfig.declarationEnabled) return match;
  const activeInnings = getActiveInnings(match);
  if (!activeInnings || activeInnings.isCompleted) return match;

  const declaredInnings: InningsData = {
    ...activeInnings,
    isCompleted: true,
    isDeclared: true,
  };

  return finalizeMatchState(match, declaredInnings);
}

export function startNextInnings(
  match: CricketMatch,
  opener1: string,
  opener2: string,
  openingBowler: string,
  enforceFollowOn = false
): CricketMatch {
  const maxInnings = getMaxTotalInnings(match);
  const nextNum = (match.currentInnings + 1) as InningsNumber;
  if (nextNum > maxInnings) return match;

  const active = getActiveInnings(match);
  if (!active) return match;

  const { battingTeam, bowlingTeam, isFollowOn } = getNextInningsTeams(
    match,
    nextNum,
    enforceFollowOn
  );

  const preliminaryWithFollowOn: CricketMatch = {
    ...match,
    isFollowOnEnforced: nextNum === 3 ? enforceFollowOn : match.isFollowOnEnforced,
    followOnPending: false,
  };
  const targetScore = getTargetScoreForInnings(preliminaryWithFollowOn, nextNum);

  const newInnings = createInitialInnings(
    battingTeam,
    bowlingTeam,
    opener1,
    opener2,
    openingBowler,
    {
      inningsNumber: nextNum,
      isFollowOn,
      targetScore: targetScore ?? null,
    }
  );

  let nextMatch = setInningsOnMatch(
    {
      ...preliminaryWithFollowOn,
      currentInnings: nextNum,
      updatedAtMs: Date.now(),
    },
    match.currentInnings,
    { ...active, isCompleted: true }
  );
  nextMatch = setInningsOnMatch(nextMatch, nextNum, newInnings);
  nextMatch.resultText = computeLiveResultText(nextMatch);
  return nextMatch;
}

export function advanceSession(match: CricketMatch): CricketMatch {
  if (!isTestMatch(match) || !match.testConfig || match.status === 'completed') {
    return match;
  }
  const cfg = match.testConfig;
  const currentDay = match.currentDay || 1;
  const currentSessIdx = match.currentSessionIndex || 0;
  const nextSessIdx = currentSessIdx + 1;

  const dayHistory = recomputeDayHistory(match);
  const dayEntry = dayHistory.find((d) => d.dayNumber === currentDay);
  if (dayEntry && dayEntry.sessions[currentSessIdx]) {
    dayEntry.sessions[currentSessIdx].isCompleted = true;
  }

  if (nextSessIdx >= cfg.sessions.length) {
    return endCurrentDay({ ...match, dayHistory });
  }

  const nextMatch: CricketMatch = {
    ...match,
    currentSessionIndex: nextSessIdx,
    sessionBallsBowled: dayEntry?.sessions[nextSessIdx]?.legalBallsBowled ?? 0,
    dayHistory,
    updatedAtMs: Date.now(),
  };
  nextMatch.resultText = computeLiveResultText(nextMatch);
  return nextMatch;
}

export function endCurrentDay(match: CricketMatch, endedManually = false): CricketMatch {
  if (!isTestMatch(match) || !match.testConfig || match.status === 'completed') {
    return match;
  }
  const currentDay = match.currentDay || 1;
  const dayHistory = recomputeDayHistory(match);
  const dayEntry = dayHistory.find((d) => d.dayNumber === currentDay);
  if (dayEntry) {
    dayEntry.isCompleted = true;
    if (endedManually) dayEntry.endedManually = true;
    dayEntry.sessions.forEach((s) => {
      s.isCompleted = true;
    });
  }

  const nextMatch: CricketMatch = {
    ...match,
    isDayCompleted: true,
    dayHistory,
    updatedAtMs: Date.now(),
  };
  nextMatch.resultText = computeLiveResultText(nextMatch);
  return nextMatch;
}

export function startNextDay(match: CricketMatch): CricketMatch {
  if (!isTestMatch(match) || !match.testConfig || match.status === 'completed') {
    return match;
  }
  const cfg = match.testConfig;
  const currentDay = match.currentDay || 1;
  if (currentDay >= cfg.totalDays) return match;

  const nextDay = currentDay + 1;
  const dayHistory = recomputeDayHistory(match);
  const existingCurrent = dayHistory.find((d) => d.dayNumber === currentDay);
  if (existingCurrent) {
    existingCurrent.isCompleted = true;
    existingCurrent.sessions.forEach((s) => {
      s.isCompleted = true;
    });
  }
  if (!dayHistory.some((d) => d.dayNumber === nextDay)) {
    dayHistory.push(buildInitialDayEntry(nextDay, cfg));
  }

  const nextMatch: CricketMatch = {
    ...match,
    currentDay: nextDay,
    currentSessionIndex: 0,
    dayBallsBowled: 0,
    sessionBallsBowled: 0,
    isDayCompleted: false,
    dayHistory,
    updatedAtMs: Date.now(),
  };
  nextMatch.resultText = computeLiveResultText(nextMatch);
  return nextMatch;
}

export function completeMatchWithOutcome(
  match: CricketMatch,
  outcome: 'auto' | 'draw' | 'tie' | 'abandoned' | 'no_result'
): CricketMatch {
  let next: CricketMatch = {
    ...match,
    status: 'completed',
    innings1: { ...match.innings1, isCompleted: true },
    innings2: match.innings2 ? { ...match.innings2, isCompleted: true } : null,
    innings3: match.innings3 ? { ...match.innings3, isCompleted: true } : match.innings3 ?? null,
    innings4: match.innings4 ? { ...match.innings4, isCompleted: true } : match.innings4 ?? null,
    followOnPending: false,
    updatedAtMs: Date.now(),
  };

  if (outcome === 'draw') {
    next.matchOutcome = 'draw';
    next.resultText = 'Match Drawn';
    return next;
  }
  if (outcome === 'tie') {
    next.matchOutcome = 'tie';
    next.resultText = 'Match Tied';
    return next;
  }
  if (outcome === 'abandoned') {
    next.matchOutcome = 'abandoned';
    next.resultText = 'Match Abandoned';
    return next;
  }
  if (outcome === 'no_result') {
    next.matchOutcome = 'no_result';
    next.resultText = 'No Result';
    return next;
  }

  if (isTestMatch(next)) {
    const computed = computeTestOutcome(next);
    next.matchOutcome = computed.outcome;
    next.resultText = computed.text;
    return next;
  }

  if (!next.innings2) {
    next.matchOutcome = 'no_result';
    next.resultText = 'No Result';
  } else {
    next.resultText = computeLiveResultText(next);
    if (next.resultText === 'Match Tied') next.matchOutcome = 'tie';
    else if (next.resultText.includes('wicket')) next.matchOutcome = 'win_wickets';
    else if (next.resultText.includes('run')) next.matchOutcome = 'win_runs';
  }
  return next;
}

function computeTestOutcome(match: CricketMatch): { outcome: MatchOutcome; text: string } {
  const cfg = match.testConfig;
  const maxInnings = getMaxTotalInnings(match);
  const inn1 = match.innings1;
  const inn2 = match.innings2;
  const inn3 = match.innings3 ?? null;
  const inn4 = match.innings4 ?? null;

  // Innings victory after follow-on (after innings 3 completes)
  if (match.isFollowOnEnforced && inn2 && inn3 && inn3.isCompleted && !inn4) {
    const followOnTeam = inn3.battingTeam;
    const leadTeam = inn3.bowlingTeam;
    const followOnTotal = inn2.runs + inn3.runs;
    if (followOnTotal < inn1.runs) {
      const margin = inn1.runs - followOnTotal;
      return {
        outcome: 'win_innings',
        text: `${leadTeam} won by an innings and ${margin} ${margin === 1 ? 'run' : 'runs'}`,
      };
    }
    void followOnTeam;
  }

  // Final innings outcome (4th innings, or 2nd innings if maxInningsPerTeam === 1)
  const finalInnings = maxInnings === 4 ? inn4 : inn2;
  if (finalInnings) {
    const battingTeam = finalInnings.battingTeam;
    const bowlingTeam = finalInnings.bowlingTeam;
    const batTotal = getTeamTotalRuns(match, battingTeam);
    const bowlTotal = getTeamTotalRuns(match, bowlingTeam);
    const batMaxWkts = getInningsMaxWickets(match, finalInnings);

    if (batTotal > bowlTotal) {
      const wktsLeft = Math.max(1, batMaxWkts - finalInnings.wickets);
      return {
        outcome: 'win_wickets',
        text: `${battingTeam} won by ${wktsLeft} ${wktsLeft === 1 ? 'wicket' : 'wickets'}`,
      };
    }

    if (finalInnings.isCompleted) {
      if (batTotal === bowlTotal) {
        if (cfg && !cfg.tieEnabled) {
          return { outcome: 'draw', text: 'Match Drawn' };
        }
        return { outcome: 'tie', text: 'Match Tied' };
      }
      const margin = bowlTotal - batTotal;
      return {
        outcome: 'win_runs',
        text: `${bowlingTeam} won by ${margin} ${margin === 1 ? 'run' : 'runs'}`,
      };
    }
  }

  if (cfg && cfg.drawEnabled) {
    return { outcome: 'draw', text: 'Match Drawn' };
  }
  const totalA = getTeamTotalRuns(match, match.teamAName);
  const totalB = getTeamTotalRuns(match, match.teamBName);
  if (totalA === totalB) {
    return { outcome: 'tie', text: 'Match Tied' };
  }
  const leader = totalA > totalB ? match.teamAName : match.teamBName;
  const margin = Math.abs(totalA - totalB);
  return {
    outcome: 'win_runs',
    text: `${leader} won by ${margin} ${margin === 1 ? 'run' : 'runs'}`,
  };
}

export function normalizeCompletedResultText(
  status: CricketMatch['status'],
  innings2: InningsData | null | undefined,
  resultText: string,
  format?: MatchFormat
): string {
  const cleaned = resultText.trim();
  if (format === 'TEST' && cleaned) return cleaned;
  if (status === 'completed' && (!innings2 || /\bmatch concluded\b/i.test(cleaned))) {
    return 'No Result';
  }
  return cleaned;
}

export function getLeadTrailText(match: CricketMatch): string {
  const active = getActiveInnings(match);
  if (!active) return match.resultText || '';

  if (!isTestMatch(match)) {
    return computeLiveResultText(match);
  }

  if (match.status === 'completed') {
    return match.resultText;
  }

  const maxInnings = getMaxTotalInnings(match);
  const day = match.currentDay || 1;
  const sessIdx = match.currentSessionIndex || 0;
  const daySuffix = `Day ${day} · Session ${sessIdx + 1}`;

  if (match.currentInnings === 1) {
    return `${active.battingTeam} ${formatInningsScore(match, active)} (${formatOvers(active.legalBalls)} ov) · ${daySuffix}`;
  }

  const batTeam = active.battingTeam;
  const bowlTeam = active.bowlingTeam;
  const batTotal = getTeamTotalRuns(match, batTeam);
  const bowlTotal = getTeamTotalRuns(match, bowlTeam);
  const diff = batTotal - bowlTotal;

  // Final chase innings
  if (match.currentInnings === maxInnings) {
    const needed = bowlTotal - batTotal + 1;
    if (needed <= 0) {
      const wktsLeft = Math.max(1, getInningsMaxWickets(match, active) - active.wickets);
      return `${batTeam} won by ${wktsLeft} ${wktsLeft === 1 ? 'wicket' : 'wickets'}`;
    }
    return `${batTeam} need ${needed} ${needed === 1 ? 'run' : 'runs'} to win`;
  }

  if (match.followOnPending) {
    const deficit = getFollowOnDeficit(match);
    return `${match.innings1.battingTeam} lead by ${deficit} ${deficit === 1 ? 'run' : 'runs'} · Follow-on available`;
  }

  if (diff > 0) {
    return `${batTeam} lead by ${diff} ${diff === 1 ? 'run' : 'runs'}`;
  }
  if (diff < 0) {
    const trail = Math.abs(diff);
    return `${batTeam} trail by ${trail} ${trail === 1 ? 'run' : 'runs'}`;
  }
  return 'Scores level';
}

export function computeLiveResultText(match: CricketMatch): string {
  if (isTestMatch(match)) {
    if (match.status === 'completed') {
      if (match.matchOutcome === 'draw') return 'Match Drawn';
      if (match.matchOutcome === 'tie') return 'Match Tied';
      if (match.matchOutcome === 'abandoned') return 'Match Abandoned';
      if (match.matchOutcome === 'no_result') return 'No Result';
      return computeTestOutcome(match).text;
    }
    return getLeadTrailText(match);
  }

  if (match.status === 'completed' && !match.innings2) {
    return 'No Result';
  }
  if (match.currentInnings === 1) {
    const inn1 = match.innings1;
    const maxW1 = getInningsMaxWickets(match, inn1);
    if (inn1.isCompleted) {
      return `${inn1.battingTeam} ${formatScore(inn1.runs, inn1.wickets, '/', maxW1)} (${formatOvers(inn1.legalBalls)} ov) | Target ${inn1.runs + 1}`;
    }
    return `${inn1.battingTeam} ${formatInningsScore(match, inn1)} (${formatOvers(inn1.legalBalls)}/${match.oversLimit} ov)`;
  }

  const inn1 = match.innings1;
  const inn2 = match.innings2;
  if (!inn2) return match.resultText;

  const target = inn1.runs + 1;
  const maxW2 = getInningsMaxWickets(match, inn2);
  if (inn2.runs >= target) {
    const wicketsLeft = Math.max(1, maxW2 - inn2.wickets);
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
  let nextMatch = setInningsOnMatch(
    {
      ...match,
      updatedAtMs: Date.now(),
    },
    match.currentInnings,
    updatedInnings
  );

  if (!isTestMatch(nextMatch)) {
    const isSecondInningsDone =
      match.currentInnings === 2 && updatedInnings.isCompleted;
    nextMatch.status = isSecondInningsDone ? 'completed' : 'in_progress';
    if (isSecondInningsDone) {
      const text = computeLiveResultText(nextMatch);
      nextMatch.resultText = text;
      nextMatch.matchOutcome =
        text === 'Match Tied'
          ? 'tie'
          : text.includes('wicket')
            ? 'win_wickets'
            : 'win_runs';
    } else {
      nextMatch.resultText = computeLiveResultText(nextMatch);
    }
    return nextMatch;
  }

  // TEST MATCH post-ball / post-declaration state machine
  const cfg = nextMatch.testConfig || createDefaultTestConfig(5, 90);
  const currentDay = nextMatch.currentDay || 1;
  let currentSessIdx = nextMatch.currentSessionIndex || 0;

  const dayHistory = recomputeDayHistory(nextMatch);
  const dayEntry = dayHistory.find((d) => d.dayNumber === currentDay);
  const dayBalls = dayEntry?.legalBallsBowled ?? 0;

  // Auto-advance session when scheduled overs for the session finish (if not last session)
  if (dayEntry) {
    const currSess = dayEntry.sessions[currentSessIdx];
    if (
      currSess &&
      currSess.legalBallsBowled >= currSess.scheduledOvers * 6 &&
      currentSessIdx < cfg.sessions.length - 1
    ) {
      currSess.isCompleted = true;
      currentSessIdx += 1;
    }
  }

  const sessionBalls = dayEntry?.sessions[currentSessIdx]?.legalBallsBowled ?? 0;
  let isDayCompleted = Boolean(nextMatch.isDayCompleted);

  if (
    !cfg.allowOversBeyondDaily &&
    dayBalls >= cfg.oversPerDay * 6 &&
    !isDayCompleted
  ) {
    isDayCompleted = true;
    if (dayEntry) {
      dayEntry.isCompleted = true;
      dayEntry.sessions.forEach((s) => {
        s.isCompleted = true;
      });
    }
  }

  nextMatch = {
    ...nextMatch,
    currentSessionIndex: currentSessIdx,
    dayBallsBowled: dayBalls,
    sessionBallsBowled: sessionBalls,
    isDayCompleted,
    dayHistory,
  };

  const maxInnings = getMaxTotalInnings(nextMatch);

  // Follow-on check after innings 2 completes
  if (
    nextMatch.currentInnings === 2 &&
    updatedInnings.isCompleted &&
    cfg.followOnEnabled &&
    cfg.maxInningsPerTeam === 2 &&
    !nextMatch.innings3
  ) {
    const deficit = nextMatch.innings1.runs - updatedInnings.runs;
    nextMatch.followOnPending = deficit >= cfg.followOnThreshold;
  }

  // Innings victory check after innings 3 completes (if follow-on was enforced)
  if (
    nextMatch.currentInnings === 3 &&
    updatedInnings.isCompleted &&
    nextMatch.isFollowOnEnforced &&
    nextMatch.innings2
  ) {
    const followOnTotal = nextMatch.innings2.runs + updatedInnings.runs;
    if (followOnTotal < nextMatch.innings1.runs) {
      const outcome = computeTestOutcome(nextMatch);
      nextMatch.status = 'completed';
      nextMatch.matchOutcome = outcome.outcome;
      nextMatch.resultText = outcome.text;
      return nextMatch;
    }
  }

  // Final innings completion check
  if (nextMatch.currentInnings === maxInnings) {
    const batTotal = getTeamTotalRuns(nextMatch, updatedInnings.battingTeam);
    const bowlTotal = getTeamTotalRuns(nextMatch, updatedInnings.bowlingTeam);
    if (batTotal > bowlTotal || updatedInnings.isCompleted) {
      const outcome = computeTestOutcome(nextMatch);
      nextMatch.status = 'completed';
      nextMatch.matchOutcome = outcome.outcome;
      nextMatch.resultText = outcome.text;
      return nextMatch;
    }
  }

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
    ...getAllInningsList(match).map((entry) => entry.innings.legalBalls)
  );
  return Math.max(1, Math.ceil(maxLegalBalls / 6));
}

export function renamePlayerInMatch(
  match: CricketMatch,
  inningsNum: InningsNumber,
  role: 'batter' | 'bowler',
  playerId: string,
  newName: string
): CricketMatch {
  const cleaned = newName.trim().slice(0, 50);
  if (!cleaned) return match;

  const targetInnings = getInningsByNumber(match, inningsNum);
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

  const targetScore = getTargetScoreForInnings(match, inningsNum);
  const maxWkts = getInningsMaxWickets(match, patchedInnings);
  const recomputed = recomputeInningsFromBalls(
    patchedInnings,
    getOversLimitForInnings(match),
    targetScore,
    maxWkts
  );

  const finalInnings: InningsData = {
    ...recomputed,
    strikerId: targetInnings.strikerId,
    nonStrikerId: targetInnings.nonStrikerId,
    bowlerId: targetInnings.bowlerId,
    isCompleted: targetInnings.isCompleted || recomputed.isCompleted,
  };

  return setInningsOnMatch(
    {
      ...match,
      updatedAtMs: Date.now(),
    },
    inningsNum,
    finalInnings
  );
}

export interface EditMatchDetailsInput {
  format?: MatchFormat;
  teamAName: string;
  teamAShort: string;
  teamBName: string;
  teamBShort: string;
  oversLimit: number;
  teamAPlayerCount?: number;
  teamBPlayerCount?: number;
  teamAMaxWickets?: number;
  teamBMaxWickets?: number;
  visibility?: MatchVisibility;
  strikerName?: string;
  nonStrikerName?: string;
  bowlerName?: string;
}

export function updateMatchDetails(
  match: CricketMatch,
  input: EditMatchDetailsInput
): CricketMatch {
  const nextFormat: MatchFormat = input.format
    ? input.format
    : isTestMatch(match)
      ? 'TEST'
      : match.format;
  const isTest = nextFormat === 'TEST';
  const minOvers = isTest
    ? Math.max(1, Math.ceil((match.dayBallsBowled || 0) / 6))
    : getMinAllowedOvers(match);
  const maxOversAllowed = isTest ? 200 : 100;
  const nextOvers = Math.max(
    minOvers,
    Math.min(maxOversAllowed, Math.round(Number(input.oversLimit) || match.oversLimit))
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

  const nextTeamAPlayers = Math.max(
    2,
    Math.min(25, Math.round(input.teamAPlayerCount ?? match.teamAPlayerCount ?? 11))
  );
  const nextTeamBPlayers = Math.max(
    2,
    Math.min(25, Math.round(input.teamBPlayerCount ?? match.teamBPlayerCount ?? 11))
  );
  const nextTeamAMaxWkts = Math.max(
    1,
    Math.min(
      nextTeamAPlayers,
      Math.round(input.teamAMaxWickets ?? match.teamAMaxWickets ?? nextTeamAPlayers - 1)
    )
  );
  const nextTeamBMaxWkts = Math.max(
    1,
    Math.min(
      nextTeamBPlayers,
      Math.round(input.teamBMaxWickets ?? match.teamBMaxWickets ?? nextTeamBPlayers - 1)
    )
  );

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

  const tempMatchMeta = {
    teamAName: nextTeamA,
    teamBName: nextTeamB,
    teamAPlayerCount: nextTeamAPlayers,
    teamBPlayerCount: nextTeamBPlayers,
    teamAMaxWickets: nextTeamAMaxWkts,
    teamBMaxWickets: nextTeamBMaxWkts,
  };

  const updateInningsTeamAndPlayers = (
    inn: InningsData,
    isActiveInnings: boolean,
    inningsNum: InningsNumber
  ): InningsData => {
    const cleanStriker = input.strikerName?.trim().slice(0, 50);
    const cleanNonStriker = input.nonStrikerName?.trim().slice(0, 50);
    const cleanBowler = input.bowlerName?.trim().slice(0, 50);
    const nextBattingTeam = remapTeam(inn.battingTeam);

    const patched: InningsData = {
      ...inn,
      battingTeam: nextBattingTeam,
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

    const maxWkts = getTeamMaxWickets(tempMatchMeta, nextBattingTeam);
    const targetScore = isTest
      ? getTargetScoreForInnings(match, inningsNum)
      : inningsNum === 2
        ? match.innings1.runs + 1
        : undefined;
    const recomputed = recomputeInningsFromBalls(
      patched,
      isTest ? null : nextOvers,
      targetScore,
      maxWkts
    );
    return {
      ...recomputed,
      strikerId: inn.strikerId,
      nonStrikerId: inn.nonStrikerId,
      bowlerId: inn.bowlerId,
      isCompleted: inn.isCompleted || recomputed.isCompleted,
    };
  };

  const nextInn1 = updateInningsTeamAndPlayers(match.innings1, match.currentInnings === 1, 1);
  const nextInn2 = match.innings2
    ? updateInningsTeamAndPlayers(match.innings2, match.currentInnings === 2, 2)
    : null;
  const nextInn3 = match.innings3
    ? updateInningsTeamAndPlayers(match.innings3, match.currentInnings === 3, 3)
    : match.innings3 ?? null;
  const nextInn4 = match.innings4
    ? updateInningsTeamAndPlayers(match.innings4, match.currentInnings === 4, 4)
    : match.innings4 ?? null;

  const nextTestConfig = isTest
    ? match.testConfig
      ? { ...match.testConfig, oversPerDay: nextOvers }
      : createDefaultTestConfig(5, nextOvers)
    : undefined;

  const updatedMatch: CricketMatch = {
    ...match,
    title: nextTitle,
    format: nextFormat,
    oversLimit: nextOvers,
    teamAName: nextTeamA,
    teamAShort: nextShortA,
    teamBName: nextTeamB,
    teamBShort: nextShortB,
    teamAPlayerCount: nextTeamAPlayers,
    teamBPlayerCount: nextTeamBPlayers,
    teamAMaxWickets: nextTeamAMaxWkts,
    teamBMaxWickets: nextTeamBMaxWkts,
    tossWinner: remapTeam(match.tossWinner),
    innings1: nextInn1,
    innings2: nextInn2,
    ...(isTest
      ? {
          innings3: nextInn3 ?? null,
          innings4: nextInn4 ?? null,
          testConfig: nextTestConfig,
          currentDay: match.currentDay ?? 1,
          currentSessionIndex: match.currentSessionIndex ?? 0,
          dayBallsBowled:
            match.dayBallsBowled ??
            nextInn1.legalBalls +
              (nextInn2?.legalBalls ?? 0) +
              (nextInn3?.legalBalls ?? 0) +
              (nextInn4?.legalBalls ?? 0),
          sessionBallsBowled: match.sessionBallsBowled ?? 0,
          isDayCompleted: Boolean(match.isDayCompleted),
          isFollowOnEnforced: Boolean(match.isFollowOnEnforced),
          followOnPending: Boolean(match.followOnPending),
        }
      : {
          ...(match.innings3 !== undefined ? { innings3: nextInn3 } : {}),
          ...(match.innings4 !== undefined ? { innings4: nextInn4 } : {}),
        }),
    ...(input.visibility ? { visibility: input.visibility } : {}),
    updatedAtMs: Date.now(),
  };

  if (isTest && nextTestConfig) {
    const recomputedHistory = recomputeDayHistory(updatedMatch);
    updatedMatch.dayHistory =
      recomputedHistory.length > 0
        ? recomputedHistory
        : [buildInitialDayEntry(updatedMatch.currentDay ?? 1, nextTestConfig)];
    const currentDayEntry = updatedMatch.dayHistory.find(
      (d) => d.dayNumber === (updatedMatch.currentDay ?? 1)
    );
    if (currentDayEntry && match.dayBallsBowled === undefined) {
      updatedMatch.dayBallsBowled = currentDayEntry.legalBallsBowled;
      const currentSession = currentDayEntry.sessions[updatedMatch.currentSessionIndex ?? 0];
      if (currentSession) {
        updatedMatch.sessionBallsBowled = currentSession.legalBallsBowled;
      }
    }
  }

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
    getAllInningsList(m).forEach(({ innings }) => {
      register(innings.battingTeam);
      register(innings.bowlingTeam);
    });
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
    getAllInningsList(m).forEach(({ innings }) => collectFromInnings(innings));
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
  batterRuns: number;
  batterBalls: number;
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

  const batterStats = new Map<string, { runs: number; balls: number }>();
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;

  for (const ball of innings.balls) {
    const isRetirementBall =
      Boolean(ball.isWicket) &&
      (ball.dismissalType === 'retired_hurt' || ball.dismissalType === 'retired_out');

    if (ball.strikerId && ball.extraType !== 'wide') {
      const current = batterStats.get(ball.strikerId) || { runs: 0, balls: 0 };
      if (ball.extraType === 'noball') {
        current.balls += 1;
        current.runs += ball.batsmanRuns;
      } else if (ball.extraType === 'bye' || ball.extraType === 'legbye') {
        current.balls += 1;
      } else if (!isRetirementBall) {
        current.balls += 1;
        current.runs += ball.batsmanRuns;
      }
      batterStats.set(ball.strikerId, current);
    }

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
      const outStats = batterStats.get(outId) || { runs: 0, balls: 0 };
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
        batterRuns: outStats.runs,
        batterBalls: outStats.balls,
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
