export type MatchFormat = 'T10' | 'T20' | 'ODI' | 'CUSTOM' | 'TEST';
export type TossDecision = 'bat' | 'bowl';
export type MatchStatus = 'in_progress' | 'completed';
export type MatchVisibility = 'public' | 'private';
export type MatchOutcome =
  | 'win_runs'
  | 'win_wickets'
  | 'win_innings'
  | 'draw'
  | 'tie'
  | 'no_result'
  | 'abandoned';
export type ExtraType = 'none' | 'wide' | 'noball' | 'bye' | 'legbye';
export type DismissalType =
  | 'bowled'
  | 'caught'
  | 'lbw'
  | 'run_out'
  | 'stumped'
  | 'hit_wicket'
  | 'retired_hurt'
  | 'retired_out';

export type InningsNumber = 1 | 2 | 3 | 4;

export interface SessionConfig {
  id: string;
  name: string;
  overs: number;
  startTime?: string;
  endTime?: string;
}

export interface TestMatchConfig {
  totalDays: number;
  oversPerDay: number;
  sessions: SessionConfig[];
  followOnEnabled: boolean;
  followOnThreshold: number;
  declarationEnabled: boolean;
  maxInningsPerTeam: 1 | 2;
  drawEnabled: boolean;
  tieEnabled: boolean;
  allowOversBeyondDaily: boolean;
}

export interface SessionProgress {
  sessionIndex: number;
  name: string;
  scheduledOvers: number;
  legalBallsBowled: number;
  runsScored: number;
  wicketsFallen: number;
  isCompleted: boolean;
}

export interface DayProgress {
  dayNumber: number;
  legalBallsBowled: number;
  runsScored: number;
  wicketsFallen: number;
  isCompleted: boolean;
  endedManually?: boolean;
  sessions: SessionProgress[];
}

export interface BatterStats {
  id: string;
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  isOut: boolean;
  dismissalText: string;
  battingOrder: number;
}

export interface BowlerStats {
  id: string;
  name: string;
  legalBalls: number;
  maidens: number;
  runs: number;
  wickets: number;
  noBalls: number;
  wides: number;
}

export interface FallOfWicket {
  wicketNumber: number;
  score: number;
  overDisplay: string;
  batterName: string;
}

export interface BallEvent {
  id: string;
  overNumber: number;
  ballInOver: number;
  batsmanRuns: number;
  extraType: ExtraType;
  extraRuns: number;
  totalRuns: number;
  isLegal: boolean;
  isWicket: boolean;
  dismissalType?: DismissalType;
  dismissedBatterId?: string;
  fielderName?: string;
  strikerId: string;
  nonStrikerId: string;
  bowlerId: string;
  label: string;
  dayNumber?: number;
  sessionIndex?: number;
}

export interface InningsExtras {
  wides: number;
  noBalls: number;
  byes: number;
  legByes: number;
}

export interface InningsData {
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  extras: InningsExtras;
  batters: BatterStats[];
  bowlers: BowlerStats[];
  fallOfWickets: FallOfWicket[];
  balls: BallEvent[];
  strikerId: string;
  nonStrikerId: string;
  bowlerId: string;
  isCompleted: boolean;
  inningsNumber?: InningsNumber;
  isDeclared?: boolean;
  isFollowOn?: boolean;
  targetScore?: number | null;
}

export interface CricketMatch {
  id: string;
  ownerId: string;
  title: string;
  venue: string;
  format: MatchFormat;
  oversLimit: number;
  teamAName: string;
  teamAShort: string;
  teamBName: string;
  teamBShort: string;
  teamAPlayerCount?: number;
  teamBPlayerCount?: number;
  teamAMaxWickets?: number;
  teamBMaxWickets?: number;
  tossWinner: string;
  tossDecision: TossDecision;
  status: MatchStatus;
  currentInnings: InningsNumber;
  resultText: string;
  matchOutcome?: MatchOutcome;
  innings1: InningsData;
  innings2: InningsData | null;
  innings3?: InningsData | null;
  innings4?: InningsData | null;
  testConfig?: TestMatchConfig;
  currentDay?: number;
  currentSessionIndex?: number;
  dayBallsBowled?: number;
  sessionBallsBowled?: number;
  isDayCompleted?: boolean;
  isFollowOnEnforced?: boolean;
  followOnPending?: boolean;
  dayHistory?: DayProgress[];
  isShared?: boolean;
  visibility?: MatchVisibility;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface NewMatchConfig {
  title: string;
  venue: string;
  format: MatchFormat;
  oversLimit: number;
  teamAName: string;
  teamAShort: string;
  teamBName: string;
  teamBShort: string;
  teamAPlayerCount?: number;
  teamBPlayerCount?: number;
  teamAMaxWickets?: number;
  teamBMaxWickets?: number;
  tossWinner: string;
  tossDecision: TossDecision;
  visibility?: MatchVisibility;
  testConfig?: TestMatchConfig;
  opener1Name: string;
  opener2Name: string;
  openingBowlerName: string;
}

export interface Rivalry {
  id: string;
  ownerId?: string;
  name: string;
  teamA: string;
  teamB: string;
  description?: string;
  createdAtMs: number;
  updatedAtMs?: number;
}

export interface PartnerInvite {
  code: string;
  ownerId: string;
  ownerName: string;
  ownerPhotoURL: string;
  isActive: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface Partnership {
  id: string;
  memberIds: [string, string];
  user1Id: string;
  user1Name: string;
  user1PhotoURL: string;
  user2Id: string;
  user2Name: string;
  user2PhotoURL: string;
  initiatedBy: string;
  hostUid: string;
  inviteCode: string;
  createdAtMs: number;
  updatedAtMs: number;
}
