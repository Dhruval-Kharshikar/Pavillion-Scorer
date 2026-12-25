import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  CricketMatch,
  DayProgress,
  InningsData,
  InningsNumber,
  MatchFormat,
  MatchOutcome,
  MatchVisibility,
  Rivalry,
  SessionConfig,
  SessionProgress,
  TestMatchConfig,
} from '../types/cricket';
import {
  createDefaultTestConfig,
  deriveShortCode,
  isTestMatch,
  normalizeCompletedResultText,
  recomputeDayHistory,
} from '../utils/scoringEngine';
import { db, handleFirestoreError, OperationType } from './firebase';
import { deriveDefaultUsername, USERNAME_ALLOWED_REGEX } from '../utils/profilePresets';

function safeInt(val: unknown, min: number, max: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return min;
  return Math.max(min, Math.min(max, Math.round(num)));
}

const VALID_FORMATS = new Set<string>(['T10', 'T20', 'ODI', 'CUSTOM', 'TEST']);

function resolveMatchFormat(rawFormat: unknown, data?: Record<string, unknown>): MatchFormat {
  if (
    data &&
    isTestMatch({
      format: typeof rawFormat === 'string' ? (rawFormat as MatchFormat) : undefined,
      oversLimit: data.oversLimit != null ? Number(data.oversLimit) : undefined,
      testConfig: data.testConfig != null ? (data.testConfig as TestMatchConfig) : undefined,
      innings1: data.innings1 != null ? (data.innings1 as InningsData) : undefined,
      innings2: data.innings2 != null ? (data.innings2 as InningsData) : undefined,
      innings3: data.innings3 != null ? (data.innings3 as InningsData) : undefined,
      innings4: data.innings4 != null ? (data.innings4 as InningsData) : undefined,
      currentDay: data.currentDay != null ? Number(data.currentDay) : undefined,
      dayHistory: Array.isArray(data.dayHistory) ? (data.dayHistory as DayProgress[]) : undefined,
      isDayCompleted: Boolean(data.isDayCompleted),
      isFollowOnEnforced: Boolean(data.isFollowOnEnforced),
      followOnPending: Boolean(data.followOnPending),
      currentInnings:
        data.currentInnings != null ? (Number(data.currentInnings) as InningsNumber) : undefined,
    })
  ) {
    return 'TEST';
  }
  const normalized = String(rawFormat ?? '').trim().toUpperCase();
  if (normalized === 'TEST MATCH') return 'TEST';
  if (VALID_FORMATS.has(normalized)) return normalized as MatchFormat;
  return 'T20';
}
const VALID_OUTCOMES = new Set<string>([
  'win_runs',
  'win_wickets',
  'win_innings',
  'draw',
  'tie',
  'no_result',
  'abandoned',
]);

function normalizeInningsNumber(val: unknown): InningsNumber {
  const n = Number(val);
  if (n === 2 || n === 3 || n === 4) return n;
  return 1;
}

const REQUIRED_MATCH_KEYS = [
  'ownerId',
  'title',
  'venue',
  'format',
  'oversLimit',
  'teamAName',
  'teamAShort',
  'teamBName',
  'teamBShort',
  'tossWinner',
  'tossDecision',
  'status',
  'currentInnings',
  'resultText',
  'innings1',
  'innings2',
  'createdAt',
  'updatedAt',
] as const;

const ALLOWED_MATCH_KEYS = new Set<string>([
  ...REQUIRED_MATCH_KEYS,
  'isShared',
  'aiEnabled',
  'visibility',
  'teamAPlayerCount',
  'teamBPlayerCount',
  'teamAMaxWickets',
  'teamBMaxWickets',
  'matchOutcome',
  'innings3',
  'innings4',
  'testConfig',
  'currentDay',
  'currentSessionIndex',
  'dayBallsBowled',
  'sessionBallsBowled',
  'isDayCompleted',
  'isFollowOnEnforced',
  'followOnPending',
  'dayHistory',
]);

const REQUIRED_INNINGS_KEYS = [
  'battingTeam',
  'bowlingTeam',
  'runs',
  'wickets',
  'legalBalls',
  'extras',
  'batters',
  'bowlers',
  'fallOfWickets',
  'balls',
  'strikerId',
  'nonStrikerId',
  'bowlerId',
  'isCompleted',
] as const;

const ALLOWED_INNINGS_KEYS = new Set<string>([
  ...REQUIRED_INNINGS_KEYS,
  'inningsNumber',
  'isDeclared',
  'isFollowOn',
  'targetScore',
]);

function hasLegacyInningsDrift(inn: unknown): boolean {
  if (!inn || typeof inn !== 'object' || Array.isArray(inn)) return true;
  const obj = inn as Record<string, unknown>;
  for (const k of REQUIRED_INNINGS_KEYS) {
    if (!(k in obj)) return true;
  }
  for (const k of Object.keys(obj)) {
    if (!ALLOWED_INNINGS_KEYS.has(k)) return true;
  }
  const ex = obj.extras as Record<string, unknown> | undefined;
  if (!ex || typeof ex !== 'object' || Array.isArray(ex)) return true;
  for (const ek of ['wides', 'noBalls', 'byes', 'legByes']) {
    const val = ex[ek];
    if (typeof val !== 'number' || !Number.isInteger(val) || val < 0 || val > 1000) {
      return true;
    }
  }
  if (Object.keys(ex).length !== 4) return true;
  if (
    typeof obj.battingTeam !== 'string' ||
    obj.battingTeam.length < 1 ||
    obj.battingTeam.length > 60 ||
    typeof obj.bowlingTeam !== 'string' ||
    obj.bowlingTeam.length < 1 ||
    obj.bowlingTeam.length > 60 ||
    typeof obj.runs !== 'number' ||
    !Number.isInteger(obj.runs) ||
    obj.runs < 0 ||
    obj.runs > 5000 ||
    typeof obj.wickets !== 'number' ||
    !Number.isInteger(obj.wickets) ||
    obj.wickets < 0 ||
    obj.wickets > 24 ||
    typeof obj.legalBalls !== 'number' ||
    !Number.isInteger(obj.legalBalls) ||
    obj.legalBalls < 0 ||
    obj.legalBalls > 6000 ||
    typeof obj.strikerId !== 'string' ||
    obj.strikerId.length > 64 ||
    typeof obj.nonStrikerId !== 'string' ||
    obj.nonStrikerId.length > 64 ||
    typeof obj.bowlerId !== 'string' ||
    obj.bowlerId.length > 64 ||
    typeof obj.isCompleted !== 'boolean'
  ) {
    return true;
  }
  const checkList = (val: unknown, maxLen: number) =>
    !Array.isArray(val) ||
    val.length > maxLen ||
    (val.length > 0 && (typeof val[0] !== 'object' || val[0] === null || Array.isArray(val[0])));
  if (
    checkList(obj.batters, 25) ||
    checkList(obj.bowlers, 25) ||
    checkList(obj.fallOfWickets, 24) ||
    checkList(obj.balls, 3000)
  ) {
    return true;
  }
  return false;
}

function hasLegacySchemaDrift(d: Record<string, unknown>): boolean {
  for (const k of REQUIRED_MATCH_KEYS) {
    if (!(k in d)) return true;
  }
  for (const k of Object.keys(d)) {
    if (!ALLOWED_MATCH_KEYS.has(k)) return true;
  }
  if (!(d.createdAt instanceof Timestamp) || !(d.updatedAt instanceof Timestamp)) {
    return true;
  }
  if ('isShared' in d && typeof d.isShared !== 'boolean') {
    return true;
  }
  if ('aiEnabled' in d && typeof d.aiEnabled !== 'boolean') {
    return true;
  }
  if ('visibility' in d && d.visibility !== 'public' && d.visibility !== 'private') {
    return true;
  }
  if (
    typeof d.ownerId !== 'string' ||
    d.ownerId.length < 1 ||
    d.ownerId.length > 128 ||
    !/^[a-zA-Z0-9_-]+$/.test(d.ownerId)
  ) {
    return true;
  }
  if (typeof d.venue !== 'string' || d.venue.length > 120) return true;
  if (typeof d.title !== 'string' || d.title.length < 1 || d.title.length > 120) return true;
  if (typeof d.teamAName !== 'string' || d.teamAName.length < 1 || d.teamAName.length > 60) return true;
  if (typeof d.teamAShort !== 'string' || d.teamAShort.length < 1 || d.teamAShort.length > 10) return true;
  if (typeof d.teamBName !== 'string' || d.teamBName.length < 1 || d.teamBName.length > 60) return true;
  if (typeof d.teamBShort !== 'string' || d.teamBShort.length < 1 || d.teamBShort.length > 10) return true;
  if (typeof d.tossWinner !== 'string' || d.tossWinner.length < 1 || d.tossWinner.length > 60) return true;
  if (typeof d.resultText !== 'string' || d.resultText.length > 200) return true;
  if (!VALID_FORMATS.has(String(d.format))) return true;
  if (!['bat', 'bowl'].includes(String(d.tossDecision))) return true;
  if (!['in_progress', 'completed'].includes(String(d.status))) return true;
  if (![1, 2, 3, 4].includes(Number(d.currentInnings))) return true;
  if (
    typeof d.oversLimit !== 'number' ||
    !Number.isInteger(d.oversLimit) ||
    d.oversLimit < 1 ||
    d.oversLimit > 200
  ) {
    return true;
  }
  if (hasLegacyInningsDrift(d.innings1)) return true;
  if (d.innings2 !== null && hasLegacyInningsDrift(d.innings2)) return true;
  if ('innings3' in d && d.innings3 !== null && hasLegacyInningsDrift(d.innings3)) return true;
  if ('innings4' in d && d.innings4 !== null && hasLegacyInningsDrift(d.innings4)) return true;
  return false;
}

function sanitizeInnings(inn: InningsData): Record<string, unknown> {
  return {
    battingTeam: (inn.battingTeam || 'Team A').trim().slice(0, 60) || 'Team A',
    bowlingTeam: (inn.bowlingTeam || 'Team B').trim().slice(0, 60) || 'Team B',
    runs: safeInt(inn.runs, 0, 5000),
    wickets: safeInt(inn.wickets, 0, 24),
    legalBalls: safeInt(inn.legalBalls, 0, 6000),
    extras: {
      wides: safeInt(inn.extras?.wides, 0, 1000),
      noBalls: safeInt(inn.extras?.noBalls, 0, 1000),
      byes: safeInt(inn.extras?.byes, 0, 1000),
      legByes: safeInt(inn.extras?.legByes, 0, 1000),
    },
    batters: (inn.batters || []).slice(0, 25).map((b, idx) => ({
      id: String(b.id || `bat_${idx}`).slice(0, 64),
      name: (b.name || 'Batter').trim().slice(0, 50) || 'Batter',
      runs: safeInt(b.runs, 0, 5000),
      balls: safeInt(b.balls, 0, 3000),
      fours: safeInt(b.fours, 0, 500),
      sixes: safeInt(b.sixes, 0, 500),
      isOut: Boolean(b.isOut),
      dismissalText: (b.dismissalText || 'not out').slice(0, 80),
      battingOrder: safeInt(b.battingOrder, 1, 25),
    })),
    bowlers: (inn.bowlers || []).slice(0, 25).map((b, idx) => ({
      id: String(b.id || `bowl_${idx}`).slice(0, 64),
      name: (b.name || 'Bowler').trim().slice(0, 50) || 'Bowler',
      legalBalls: safeInt(b.legalBalls, 0, 3000),
      maidens: safeInt(b.maidens, 0, 500),
      runs: safeInt(b.runs, 0, 5000),
      wickets: safeInt(b.wickets, 0, 24),
      noBalls: safeInt(b.noBalls, 0, 1000),
      wides: safeInt(b.wides, 0, 1000),
    })),
    fallOfWickets: (inn.fallOfWickets || []).slice(0, 24).map((f) => ({
      wicketNumber: safeInt(f.wicketNumber, 1, 24),
      score: safeInt(f.score, 0, 5000),
      overDisplay: String(f.overDisplay || '0.0').slice(0, 16),
      batterName: (f.batterName || 'Batter').trim().slice(0, 50) || 'Batter',
    })),
    balls: (inn.balls || []).slice(0, 3000).map((b, idx) => ({
      id: String(b.id || `ball_${idx}`).slice(0, 64),
      overNumber: safeInt(b.overNumber, 0, 1000),
      ballInOver: safeInt(b.ballInOver, 0, 30),
      batsmanRuns: safeInt(b.batsmanRuns, 0, 20),
      extraType: ['none', 'wide', 'noball', 'bye', 'legbye'].includes(String(b.extraType))
        ? b.extraType
        : 'none',
      extraRuns: safeInt(b.extraRuns, 0, 20),
      totalRuns: safeInt(b.totalRuns, 0, 30),
      isLegal: Boolean(b.isLegal),
      isWicket: Boolean(b.isWicket),
      ...(b.dismissalType ? { dismissalType: String(b.dismissalType).slice(0, 24) } : {}),
      ...(b.dismissedBatterId
        ? { dismissedBatterId: String(b.dismissedBatterId).slice(0, 64) }
        : {}),
      ...(b.fielderName ? { fielderName: String(b.fielderName).slice(0, 40) } : {}),
      ...(b.dayNumber !== undefined ? { dayNumber: safeInt(b.dayNumber, 1, 10) } : {}),
      ...(b.sessionIndex !== undefined ? { sessionIndex: safeInt(b.sessionIndex, 0, 10) } : {}),
      strikerId: String(b.strikerId || '').slice(0, 64),
      nonStrikerId: String(b.nonStrikerId || '').slice(0, 64),
      bowlerId: String(b.bowlerId || '').slice(0, 64),
      label: String(b.label || '').slice(0, 16),
    })),
    strikerId: String(inn.strikerId || '').slice(0, 64),
    nonStrikerId: String(inn.nonStrikerId || '').slice(0, 64),
    bowlerId: String(inn.bowlerId || '').slice(0, 64),
    isCompleted: Boolean(inn.isCompleted),
    ...(inn.inningsNumber ? { inningsNumber: normalizeInningsNumber(inn.inningsNumber) } : {}),
    ...(inn.isDeclared !== undefined ? { isDeclared: Boolean(inn.isDeclared) } : {}),
    ...(inn.isFollowOn !== undefined ? { isFollowOn: Boolean(inn.isFollowOn) } : {}),
    ...(inn.targetScore !== undefined && inn.targetScore !== null
      ? { targetScore: safeInt(inn.targetScore, 1, 10000) }
      : {}),
  };
}

function sanitizeSessions(sessions: SessionConfig[] | undefined, oversPerDay: number): SessionConfig[] {
  if (!Array.isArray(sessions) || sessions.length === 0) {
    return createDefaultTestConfig(5, oversPerDay).sessions;
  }
  return sessions.slice(0, 8).map((s, idx) => ({
    id: String(s.id || `session_${idx + 1}`).slice(0, 32),
    name: (s.name || `Session ${idx + 1}`).trim().slice(0, 40) || `Session ${idx + 1}`,
    overs: safeInt(s.overs, 1, 200),
    ...(s.startTime ? { startTime: String(s.startTime).slice(0, 16) } : {}),
    ...(s.endTime ? { endTime: String(s.endTime).slice(0, 16) } : {}),
  }));
}

function sanitizeTestConfig(cfg: TestMatchConfig): Record<string, unknown> {
  const totalDays = safeInt(cfg.totalDays, 1, 10);
  const oversPerDay = safeInt(cfg.oversPerDay, 1, 200);
  return {
    totalDays,
    oversPerDay,
    sessions: sanitizeSessions(cfg.sessions, oversPerDay),
    followOnEnabled: Boolean(cfg.followOnEnabled),
    followOnThreshold: safeInt(cfg.followOnThreshold, 1, 2000),
    declarationEnabled: Boolean(cfg.declarationEnabled),
    maxInningsPerTeam: cfg.maxInningsPerTeam === 1 ? 1 : 2,
    drawEnabled: Boolean(cfg.drawEnabled),
    tieEnabled: Boolean(cfg.tieEnabled),
    allowOversBeyondDaily: Boolean(cfg.allowOversBeyondDaily),
  };
}

function sanitizeDayHistory(history: DayProgress[] | undefined): Record<string, unknown>[] {
  if (!Array.isArray(history)) return [];
  return history.slice(0, 10).map((d) => ({
    dayNumber: safeInt(d.dayNumber, 1, 10),
    legalBallsBowled: safeInt(d.legalBallsBowled, 0, 2000),
    runsScored: safeInt(d.runsScored, 0, 5000),
    wicketsFallen: safeInt(d.wicketsFallen, 0, 50),
    isCompleted: Boolean(d.isCompleted),
    ...(d.endedManually !== undefined ? { endedManually: Boolean(d.endedManually) } : {}),
    sessions: (Array.isArray(d.sessions) ? d.sessions : []).slice(0, 8).map((s, idx) => ({
      sessionIndex: safeInt(s.sessionIndex ?? idx, 0, 10),
      name: String(s.name || `Session ${idx + 1}`).slice(0, 40),
      scheduledOvers: safeInt(s.scheduledOvers, 0, 200),
      legalBallsBowled: safeInt(s.legalBallsBowled, 0, 2000),
      runsScored: safeInt(s.runsScored, 0, 5000),
      wicketsFallen: safeInt(s.wicketsFallen, 0, 50),
      isCompleted: Boolean(s.isCompleted),
    })),
  }));
}

export async function syncUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = (user.displayName || user.email?.split('@')[0] || 'Scorer').slice(0, 80);
  const defaultUsername = deriveDefaultUsername(user.displayName, user.email);
  const email = (user.email || 'user@example.com').slice(0, 160);
  const photoURL = (user.photoURL || '').slice(0, 500);

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as Record<string, unknown>;
      const rawExistingUsername =
        typeof existingData.username === 'string' ? existingData.username : '';
      const validExistingUsername = USERNAME_ALLOWED_REGEX.test(rawExistingUsername)
        ? rawExistingUsername
        : '';
      const updates: Record<string, unknown> = {};
      if (!validExistingUsername) {
        updates.username = deriveDefaultUsername(
          rawExistingUsername || (typeof existingData.displayName === 'string' ? existingData.displayName : user.displayName),
          user.email
        );
      }
      if (existingData.email !== email) {
        updates.email = email;
      }
      if (existingData.photoURL !== photoURL && !photoURL.startsWith('data:')) {
        updates.photoURL = photoURL;
      }
      if (!existingData.displayName) {
        updates.displayName = validExistingUsername || displayName;
      }
      if (Object.keys(updates).length > 0) {
        updates.updatedAt = serverTimestamp();
        await updateDoc(ref, updates);
      }
    } else {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        username: defaultUsername,
        email,
        photoURL,
        avatarSource: 'google',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface MatchCloudState {
  exists: boolean;
  accessible: boolean;
  status?: 'in_progress' | 'completed';
  hasSchemaMismatch?: boolean;
}

export async function getMatchCloudState(matchId: string): Promise<MatchCloudState> {
  try {
    const snap = await getDoc(doc(db, 'matches', matchId));
    if (!snap.exists()) return { exists: false, accessible: true };
    const data = snap.data() as Record<string, unknown>;
    const status = data?.status === 'completed' ? 'completed' : 'in_progress';
    return {
      exists: true,
      accessible: true,
      status,
      hasSchemaMismatch: hasLegacySchemaDrift(data),
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied')) {
      return { exists: true, accessible: false };
    }
    return { exists: false, accessible: false };
  }
}

function logWriteDiagnostics(
  operation: 'create' | 'update',
  match: CricketMatch,
  payload: Record<string, unknown>
): void {
  const summarizeInn = (inn: InningsData | null) =>
    inn
      ? {
          runs: inn.runs,
          wickets: inn.wickets,
          legalBalls: inn.legalBalls,
          batters: inn.batters.length,
          bowlers: inn.bowlers.length,
          fow: inn.fallOfWickets.length,
          balls: inn.balls.length,
          isCompleted: inn.isCompleted,
        }
      : null;

  console.error('Firestore write diagnostic:', {
    operation,
    matchId: match.id,
    status: match.status,
    currentInnings: match.currentInnings,
    oversLimit: match.oversLimit,
    resultTextLength: (match.resultText || '').length,
    payloadKeys: Object.keys(payload),
    innings1: summarizeInn(match.innings1),
    innings2: summarizeInn(match.innings2),
    innings3: summarizeInn(match.innings3 ?? null),
    innings4: summarizeInn(match.innings4 ?? null),
  });
}

export async function migrateMatchInFirestore(
  match: CricketMatch,
  uid: string,
  replacementId: string
): Promise<CricketMatch> {
  const migrated: CricketMatch = {
    ...match,
    id: replacementId,
    ownerId: uid,
  };
  await createMatchInFirestore(migrated, uid);
  if (replacementId !== match.id) {
    try {
      await deleteMatchFromFirestore(match.id);
    } catch {
      // Ignore cleanup failure; replacement document is already safely persisted
    }
  }
  return migrated;
}

export async function createMatchInFirestore(
  match: CricketMatch,
  uid: string
): Promise<void> {
  const path = `matches/${match.id}`;
  const teamAName = (match.teamAName || 'Team A').trim().slice(0, 60) || 'Team A';
  const teamBName = (match.teamBName || 'Team B').trim().slice(0, 60) || 'Team B';
  const teamAShort = (match.teamAShort || 'TMA').trim().slice(0, 10) || 'TMA';
  const teamBShort = (match.teamBShort || 'TMB').trim().slice(0, 10) || 'TMB';
  const title = (match.title || `${teamAShort} vs ${teamBShort}`).trim().slice(0, 120) || 'Match';
  const tossWinner = (match.tossWinner || teamAName).trim().slice(0, 60) || teamAName;
  const format: MatchFormat = resolveMatchFormat(
    match.format,
    match as unknown as Record<string, unknown>
  );
  const tossDecision = match.tossDecision === 'bowl' ? 'bowl' : 'bat';
  const status = match.status === 'completed' ? 'completed' : 'in_progress';
  const currentInnings = normalizeInningsNumber(match.currentInnings);

  const payload: Record<string, unknown> = {
    ownerId: uid,
    title,
    venue: String(match.venue || '').slice(0, 120),
    format,
    oversLimit: safeInt(match.oversLimit, 1, 200),
    teamAName,
    teamAShort,
    teamBName,
    teamBShort,
    tossWinner,
    tossDecision,
    status,
    currentInnings,
    resultText: String(match.resultText || '').slice(0, 200),
    innings1: sanitizeInnings(match.innings1),
    innings2: match.innings2 ? sanitizeInnings(match.innings2) : null,
    isShared: Boolean(match.isShared),
    ...(match.aiEnabled !== undefined ? { aiEnabled: Boolean(match.aiEnabled) } : {}),
    visibility: match.visibility === 'private' ? 'private' : 'public',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (match.teamAPlayerCount !== undefined) {
    payload.teamAPlayerCount = safeInt(match.teamAPlayerCount, 2, 25);
  }
  if (match.teamBPlayerCount !== undefined) {
    payload.teamBPlayerCount = safeInt(match.teamBPlayerCount, 2, 25);
  }
  if (match.teamAMaxWickets !== undefined) {
    payload.teamAMaxWickets = safeInt(match.teamAMaxWickets, 1, 25);
  }
  if (match.teamBMaxWickets !== undefined) {
    payload.teamBMaxWickets = safeInt(match.teamBMaxWickets, 1, 25);
  }
  if (match.matchOutcome && VALID_OUTCOMES.has(match.matchOutcome)) {
    payload.matchOutcome = match.matchOutcome;
  }

  if (format === 'TEST') {
    const testCfg = match.testConfig ?? createDefaultTestConfig(5, safeInt(match.oversLimit, 1, 200));
    payload.innings3 = match.innings3 ? sanitizeInnings(match.innings3) : null;
    payload.innings4 = match.innings4 ? sanitizeInnings(match.innings4) : null;
    payload.testConfig = sanitizeTestConfig(testCfg);
    payload.currentDay = safeInt(match.currentDay ?? 1, 1, 10);
    payload.currentSessionIndex = safeInt(match.currentSessionIndex ?? 0, 0, 10);
    payload.dayBallsBowled = safeInt(match.dayBallsBowled ?? 0, 0, 2000);
    payload.sessionBallsBowled = safeInt(match.sessionBallsBowled ?? 0, 0, 2000);
    payload.isDayCompleted = Boolean(match.isDayCompleted);
    payload.isFollowOnEnforced = Boolean(match.isFollowOnEnforced);
    payload.followOnPending = Boolean(match.followOnPending);
    payload.dayHistory = sanitizeDayHistory(match.dayHistory);
  }

  try {
    await setDoc(doc(db, 'matches', match.id), payload);
  } catch (error) {
    logWriteDiagnostics('create', match, payload);
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function setMatchSharingInFirestore(
  matchId: string,
  isShared: boolean
): Promise<void> {
  const path = `matches/${matchId}`;
  try {
    await updateDoc(doc(db, 'matches', matchId), {
      isShared: Boolean(isShared),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setMatchVisibilityInFirestore(
  matchId: string,
  visibility: MatchVisibility
): Promise<void> {
  const path = `matches/${matchId}`;
  try {
    await updateDoc(doc(db, 'matches', matchId), {
      visibility: visibility === 'private' ? 'private' : 'public',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setMatchAiEnabledInFirestore(
  matchId: string,
  aiEnabled: boolean
): Promise<void> {
  const path = `matches/${matchId}`;
  try {
    await updateDoc(doc(db, 'matches', matchId), {
      aiEnabled: Boolean(aiEnabled),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function backfillOwnerMatchesVisibility(uid: string): Promise<void> {
  const path = 'matches';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
    const snapshot = await getDocs(q);
    const missingDocs = snapshot.docs.filter((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>;
      return data.visibility !== 'public' && data.visibility !== 'private';
    });
    if (missingDocs.length === 0) return;
    await Promise.all(
      missingDocs.map((docSnap) =>
        updateDoc(doc(db, path, docSnap.id), {
          visibility: 'public',
        }).catch(() => undefined)
      )
    );
  } catch {
    // Non-critical background backfill; ignore transient errors
  }
}

export async function updateMatchInFirestore(
  match: CricketMatch,
  isCompleting = false,
  includeMetadata = false
): Promise<void> {
  const path = `matches/${match.id}`;
  const teamAName = (match.teamAName || 'Team A').trim().slice(0, 60) || 'Team A';
  const teamBName = (match.teamBName || 'Team B').trim().slice(0, 60) || 'Team B';
  const teamAShort = (match.teamAShort || 'TMA').trim().slice(0, 10) || 'TMA';
  const teamBShort = (match.teamBShort || 'TMB').trim().slice(0, 10) || 'TMB';
  const title = (match.title || `${teamAShort} vs ${teamBShort}`).trim().slice(0, 120) || 'Match';
  const tossWinner = (match.tossWinner || teamAName).trim().slice(0, 60) || teamAName;
  const currentInnings = normalizeInningsNumber(match.currentInnings);

  const payload: Record<string, unknown> = {
    currentInnings,
    resultText: String(match.resultText || '').slice(0, 200),
    innings1: sanitizeInnings(match.innings1),
    innings2: match.innings2 ? sanitizeInnings(match.innings2) : null,
    updatedAt: serverTimestamp(),
  };
  if (match.matchOutcome && VALID_OUTCOMES.has(match.matchOutcome)) {
    payload.matchOutcome = match.matchOutcome;
  }
  const isTest = isTestMatch(match);
  if (isTest) {
    payload.innings3 = match.innings3 ? sanitizeInnings(match.innings3) : null;
    payload.innings4 = match.innings4 ? sanitizeInnings(match.innings4) : null;
    payload.currentDay = safeInt(match.currentDay ?? 1, 1, 10);
    payload.currentSessionIndex = safeInt(match.currentSessionIndex ?? 0, 0, 10);
    payload.dayBallsBowled = safeInt(match.dayBallsBowled ?? 0, 0, 2000);
    payload.sessionBallsBowled = safeInt(match.sessionBallsBowled ?? 0, 0, 2000);
    payload.isDayCompleted = Boolean(match.isDayCompleted);
    payload.isFollowOnEnforced = Boolean(match.isFollowOnEnforced);
    payload.followOnPending = Boolean(match.followOnPending);
    payload.dayHistory = sanitizeDayHistory(match.dayHistory);
  }
  if (includeMetadata) {
    payload.title = title;
    payload.format = isTest ? 'TEST' : VALID_FORMATS.has(match.format) ? match.format : 'T20';
    payload.oversLimit = safeInt(match.oversLimit, 1, 200);
    payload.teamAName = teamAName;
    payload.teamAShort = teamAShort;
    payload.teamBName = teamBName;
    payload.teamBShort = teamBShort;
    payload.tossWinner = tossWinner;
    if (match.teamAPlayerCount !== undefined) {
      payload.teamAPlayerCount = safeInt(match.teamAPlayerCount, 2, 25);
    }
    if (match.teamBPlayerCount !== undefined) {
      payload.teamBPlayerCount = safeInt(match.teamBPlayerCount, 2, 25);
    }
    if (match.teamAMaxWickets !== undefined) {
      payload.teamAMaxWickets = safeInt(match.teamAMaxWickets, 1, 25);
    }
    if (match.teamBMaxWickets !== undefined) {
      payload.teamBMaxWickets = safeInt(match.teamBMaxWickets, 1, 25);
    }
    if (isTest) {
      payload.testConfig = sanitizeTestConfig(
        match.testConfig ?? createDefaultTestConfig(5, safeInt(match.oversLimit, 1, 200))
      );
    }
    if (match.visibility === 'public' || match.visibility === 'private') {
      payload.visibility = match.visibility;
    }
  }
  if (isCompleting || match.status === 'completed') {
    payload.status = 'completed';
  }

  try {
    await updateDoc(doc(db, 'matches', match.id), payload);
  } catch (error) {
    logWriteDiagnostics('update', match, payload);
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMatchFromFirestore(matchId: string): Promise<void> {
  const path = `matches/${matchId}`;
  try {
    await deleteDoc(doc(db, 'matches', matchId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

function normalizeInnings(raw: unknown): InningsData {
  const inn =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Partial<InningsData>)
      : {};
  const ex =
    inn.extras && typeof inn.extras === 'object'
      ? inn.extras
      : { wides: 0, noBalls: 0, byes: 0, legByes: 0 };

  return {
    battingTeam: String(inn.battingTeam || 'Team A'),
    bowlingTeam: String(inn.bowlingTeam || 'Team B'),
    runs: safeInt(inn.runs ?? 0, 0, 5000),
    wickets: safeInt(inn.wickets ?? 0, 0, 24),
    legalBalls: safeInt(inn.legalBalls ?? 0, 0, 6000),
    extras: {
      wides: safeInt(ex.wides ?? 0, 0, 1000),
      noBalls: safeInt(ex.noBalls ?? 0, 0, 1000),
      byes: safeInt(ex.byes ?? 0, 0, 1000),
      legByes: safeInt(ex.legByes ?? 0, 0, 1000),
    },
    batters: Array.isArray(inn.batters) ? inn.batters : [],
    bowlers: Array.isArray(inn.bowlers) ? inn.bowlers : [],
    fallOfWickets: Array.isArray(inn.fallOfWickets) ? inn.fallOfWickets : [],
    balls: Array.isArray(inn.balls) ? inn.balls : [],
    strikerId: String(inn.strikerId || ''),
    nonStrikerId: String(inn.nonStrikerId || ''),
    bowlerId: String(inn.bowlerId || ''),
    isCompleted: Boolean(inn.isCompleted),
    ...(inn.inningsNumber ? { inningsNumber: normalizeInningsNumber(inn.inningsNumber) } : {}),
    ...(inn.isDeclared !== undefined ? { isDeclared: Boolean(inn.isDeclared) } : {}),
    ...(inn.isFollowOn !== undefined ? { isFollowOn: Boolean(inn.isFollowOn) } : {}),
    ...(inn.targetScore !== undefined && inn.targetScore !== null
      ? { targetScore: safeInt(inn.targetScore, 1, 10000) }
      : {}),
  };
}

function normalizeTestConfig(raw: unknown, fallbackOversPerDay: number): TestMatchConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createDefaultTestConfig(5, fallbackOversPerDay);
  }
  const c = raw as Partial<TestMatchConfig>;
  const totalDays = safeInt(c.totalDays ?? 5, 1, 10);
  const oversPerDay = safeInt(c.oversPerDay ?? fallbackOversPerDay, 1, 200);
  const fallback = createDefaultTestConfig(totalDays, oversPerDay);
  return {
    totalDays,
    oversPerDay,
    sessions: sanitizeSessions(c.sessions, oversPerDay),
    followOnEnabled: c.followOnEnabled ?? fallback.followOnEnabled,
    followOnThreshold: safeInt(c.followOnThreshold ?? fallback.followOnThreshold, 1, 2000),
    declarationEnabled: c.declarationEnabled ?? fallback.declarationEnabled,
    maxInningsPerTeam: c.maxInningsPerTeam === 1 ? 1 : 2,
    drawEnabled: c.drawEnabled ?? fallback.drawEnabled,
    tieEnabled: c.tieEnabled ?? fallback.tieEnabled,
    allowOversBeyondDaily: Boolean(c.allowOversBeyondDaily),
  };
}

function normalizeDayHistory(raw: unknown): DayProgress[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((entry, idx) => {
    const d = (entry && typeof entry === 'object' ? entry : {}) as Partial<DayProgress>;
    const sessions: SessionProgress[] = Array.isArray(d.sessions)
      ? d.sessions.map((s, sIdx) => ({
          sessionIndex: safeInt(s.sessionIndex ?? sIdx, 0, 10),
          name: String(s.name || `Session ${sIdx + 1}`),
          scheduledOvers: safeInt(s.scheduledOvers ?? 0, 0, 200),
          legalBallsBowled: safeInt(s.legalBallsBowled ?? 0, 0, 2000),
          runsScored: safeInt(s.runsScored ?? 0, 0, 5000),
          wicketsFallen: safeInt(s.wicketsFallen ?? 0, 0, 50),
          isCompleted: Boolean(s.isCompleted),
        }))
      : [];
    return {
      dayNumber: safeInt(d.dayNumber ?? idx + 1, 1, 10),
      legalBallsBowled: safeInt(d.legalBallsBowled ?? 0, 0, 2000),
      runsScored: safeInt(d.runsScored ?? 0, 0, 5000),
      wicketsFallen: safeInt(d.wicketsFallen ?? 0, 0, 50),
      isCompleted: Boolean(d.isCompleted),
      ...(d.endedManually !== undefined ? { endedManually: Boolean(d.endedManually) } : {}),
      sessions,
    };
  });
}

function mapDocToMatch(
  docId: string,
  d: Record<string, unknown>,
  fallbackOwnerId = ''
): CricketMatch {
  const status: CricketMatch['status'] = d.status === 'completed' ? 'completed' : 'in_progress';
  const format: MatchFormat = resolveMatchFormat(d.format, d);
  const oversLimit = safeInt(d.oversLimit ?? 20, 1, 200);
  const innings1 = normalizeInnings(d.innings1);
  const innings2 = d.innings2 ? normalizeInnings(d.innings2) : null;
  const innings3 = d.innings3 ? normalizeInnings(d.innings3) : null;
  const innings4 = d.innings4 ? normalizeInnings(d.innings4) : null;
  const matchOutcome =
    d.matchOutcome && VALID_OUTCOMES.has(String(d.matchOutcome))
      ? (d.matchOutcome as MatchOutcome)
      : undefined;

  const base: CricketMatch = {
    id: docId,
    ownerId: String(d.ownerId || fallbackOwnerId),
    title: String(d.title || 'Match'),
    venue: String(d.venue || ''),
    format,
    oversLimit,
    teamAName: String(d.teamAName || 'Team A'),
    teamAShort: String(d.teamAShort || 'TMA'),
    teamBName: String(d.teamBName || 'Team B'),
    teamBShort: String(d.teamBShort || 'TMB'),
    ...(typeof d.teamAPlayerCount === 'number'
      ? { teamAPlayerCount: safeInt(d.teamAPlayerCount, 2, 25) }
      : {}),
    ...(typeof d.teamBPlayerCount === 'number'
      ? { teamBPlayerCount: safeInt(d.teamBPlayerCount, 2, 25) }
      : {}),
    ...(typeof d.teamAMaxWickets === 'number'
      ? { teamAMaxWickets: safeInt(d.teamAMaxWickets, 1, 25) }
      : {}),
    ...(typeof d.teamBMaxWickets === 'number'
      ? { teamBMaxWickets: safeInt(d.teamBMaxWickets, 1, 25) }
      : {}),
    tossWinner: String(d.tossWinner || 'Team A'),
    tossDecision: d.tossDecision === 'bowl' ? 'bowl' : 'bat',
    status,
    currentInnings: normalizeInningsNumber(d.currentInnings),
    resultText: normalizeCompletedResultText(status, innings2, String(d.resultText || ''), format),
    ...(matchOutcome ? { matchOutcome } : {}),
    innings1,
    innings2,
    isShared: Boolean(d.isShared),
    ...(typeof d.aiEnabled === 'boolean' ? { aiEnabled: d.aiEnabled } : {}),
    visibility: d.visibility === 'private' ? 'private' : 'public',
    createdAtMs: timestampToMs(d.createdAt),
    updatedAtMs: timestampToMs(d.updatedAt),
  };

  if (format === 'TEST') {
    base.innings3 = innings3;
    base.innings4 = innings4;
    base.testConfig = normalizeTestConfig(d.testConfig, oversLimit);
    base.currentDay = safeInt(d.currentDay ?? 1, 1, 10);
    base.currentSessionIndex = safeInt(d.currentSessionIndex ?? 0, 0, 10);
    const hasSavedDayBalls = d.dayBallsBowled !== undefined && d.dayBallsBowled !== null;
    const hasSavedDayHistory = Array.isArray(d.dayHistory) && d.dayHistory.length > 0;
    base.dayHistory = hasSavedDayHistory ? normalizeDayHistory(d.dayHistory) : recomputeDayHistory(base);
    if (hasSavedDayBalls) {
      base.dayBallsBowled = safeInt(d.dayBallsBowled, 0, 2000);
      base.sessionBallsBowled = safeInt(d.sessionBallsBowled ?? 0, 0, 2000);
    } else {
      const curDayEntry = base.dayHistory.find((entry) => entry.dayNumber === (base.currentDay ?? 1));
      base.dayBallsBowled = curDayEntry ? curDayEntry.legalBallsBowled : 0;
      const curSession = curDayEntry?.sessions[base.currentSessionIndex ?? 0];
      base.sessionBallsBowled = curSession ? curSession.legalBallsBowled : 0;
    }
    base.isDayCompleted = Boolean(d.isDayCompleted);
    base.isFollowOnEnforced = Boolean(d.isFollowOnEnforced);
    base.followOnPending = Boolean(d.followOnPending);
  }

  return base;
}

export function subscribeToUserMatches(
  uid: string,
  onData: (matches: CricketMatch[], schemaMismatchIds: Set<string>) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = 'matches';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));

  return onSnapshot(
    q,
    (snapshot) => {
      const schemaMismatchIds = new Set<string>();
      const items: CricketMatch[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        if (d.status !== 'completed' && hasLegacySchemaDrift(d)) {
          schemaMismatchIds.add(docSnap.id);
        }
        return mapDocToMatch(docSnap.id, d, uid);
      });
      items.sort((a, b) => (b.createdAtMs || b.updatedAtMs) - (a.createdAtMs || a.updatedAtMs));
      onData(items, schemaMismatchIds);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeToSharedMatch(
  matchId: string,
  onData: (match: CricketMatch | null, unavailableReason?: string) => void
): () => void {
  const trimmedId = matchId.trim();
  if (!trimmedId || !/^[a-zA-Z0-9_-]{1,128}$/.test(trimmedId)) {
    onData(null, 'This live share link is invalid.');
    return () => {};
  }

  return onSnapshot(
    doc(db, 'matches', trimmedId),
    (docSnap) => {
      if (!docSnap.exists()) {
        onData(null, 'This shared match could not be found.');
        return;
      }
      const d = docSnap.data() as Record<string, unknown>;
      if (d.isShared !== true) {
        onData(null, 'Live sharing for this match has been turned off by the scorer.');
        return;
      }
      onData(mapDocToMatch(docSnap.id, d));
    },
    (error) => {
      const msg = error instanceof Error ? error.message : String(error);
      console.error('Shared match subscription error:', msg);
      onData(null, 'This live share link is private or currently unavailable.');
    }
  );
}

export function subscribeToPartnerPublicMatches(
  partnerUid: string,
  onData: (matches: CricketMatch[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = 'matches';
  const q = query(
    collection(db, path),
    where('ownerId', '==', partnerUid),
    where('visibility', '==', 'public'),
    limit(100)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: CricketMatch[] = snapshot.docs
        .map((docSnap) => mapDocToMatch(docSnap.id, docSnap.data() as Record<string, unknown>, partnerUid))
        .filter((m) => m.visibility !== 'private');
      items.sort((a, b) => (b.createdAtMs || b.updatedAtMs) - (a.createdAtMs || a.updatedAtMs));
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeToLiveMatchById(
  matchId: string,
  onData: (match: CricketMatch | null) => void,
  onError?: (err: unknown) => void
): () => void {
  const trimmedId = matchId.trim();
  if (!trimmedId || !/^[a-zA-Z0-9_-]{1,128}$/.test(trimmedId)) {
    onData(null);
    return () => {};
  }

  const path = `matches/${trimmedId}`;
  return onSnapshot(
    doc(db, 'matches', trimmedId),
    (docSnap) => {
      if (!docSnap.exists()) {
        onData(null);
        return;
      }
      onData(mapDocToMatch(docSnap.id, docSnap.data() as Record<string, unknown>));
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function createRivalryInFirestore(
  rivalry: Rivalry,
  uid: string
): Promise<void> {
  const path = `rivalries/${rivalry.id}`;
  const teamA = (rivalry.teamA || 'Team A').trim().slice(0, 60) || 'Team A';
  const teamB = (rivalry.teamB || 'Team B').trim().slice(0, 60) || 'Team B';
  const defaultShortName = `${deriveShortCode(teamA) || teamA.slice(0, 3).toUpperCase()} vs ${deriveShortCode(teamB) || teamB.slice(0, 3).toUpperCase()}`;
  const name = (rivalry.name || defaultShortName).trim().slice(0, 80) || defaultShortName;
  const description = String(rivalry.description || '').trim().slice(0, 200);

  const payload = {
    ownerId: uid,
    name,
    teamA,
    teamB,
    description,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'rivalries', rivalry.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteRivalryFromFirestore(rivalryId: string): Promise<void> {
  const path = `rivalries/${rivalryId}`;
  try {
    await deleteDoc(doc(db, 'rivalries', rivalryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToUserRivalries(
  uid: string,
  onData: (rivalries: Rivalry[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = 'rivalries';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: Rivalry[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        const desc = String(d.description || '').trim();
        return {
          id: docSnap.id,
          ownerId: String(d.ownerId || uid),
          name: String(d.name || `${d.teamA || 'Team A'} vs ${d.teamB || 'Team B'}`),
          teamA: String(d.teamA || 'Team A'),
          teamB: String(d.teamB || 'Team B'),
          description: desc || undefined,
          createdAtMs: timestampToMs(d.createdAt),
          updatedAtMs: timestampToMs(d.updatedAt),
        };
      });
      items.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeToPartnerRivalries(
  partnerUid: string,
  onData: (rivalries: Rivalry[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const trimmedUid = partnerUid.trim();
  if (!trimmedUid) {
    onData([]);
    return () => {};
  }
  return subscribeToUserRivalries(trimmedUid, onData, onError);
}
