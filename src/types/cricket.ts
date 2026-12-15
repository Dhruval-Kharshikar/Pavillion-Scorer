export type MatchFormat = 'T10' | 'T20' | 'ODI' | 'CUSTOM';
export type TossDecision = 'bat' | 'bowl';
export type MatchStatus = 'in_progress' | 'completed';
export type MatchVisibility = 'public' | 'private';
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
  tossWinner: string;
  tossDecision: TossDecision;
  status: MatchStatus;
  currentInnings: 1 | 2;
  resultText: string;
  innings1: InningsData;
  innings2: InningsData | null;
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
  tossWinner: string;
  tossDecision: TossDecision;
  visibility?: MatchVisibility;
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

