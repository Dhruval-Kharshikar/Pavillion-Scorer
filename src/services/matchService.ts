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
import { CricketMatch, InningsData, MatchVisibility, Rivalry } from '../types/cricket';
import { deriveShortCode, normalizeCompletedResultText } from '../utils/scoringEngine';
import { db, handleFirestoreError, OperationType } from './firebase';

function safeInt(val: unknown, min: number, max: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return min;
  return Math.max(min, Math.min(max, Math.round(num)));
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

const ALLOWED_MATCH_KEYS = new Set<string>([...REQUIRED_MATCH_KEYS, 'isShared', 'visibility']);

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

const ALLOWED_INNINGS_KEYS = new Set<string>(REQUIRED_INNINGS_KEYS);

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
    if (typeof val !== 'number' || !Number.isInteger(val) || val < 0 || val > 500) {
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
    obj.wickets > 10 ||
    typeof obj.legalBalls !== 'number' ||
    !Number.isInteger(obj.legalBalls) ||
    obj.legalBalls < 0 ||
    obj.legalBalls > 600 ||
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
    checkList(obj.fallOfWickets, 15) ||
    checkList(obj.balls, 1000)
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
  if (!['T10', 'T20', 'ODI', 'CUSTOM'].includes(String(d.format))) return true;
  if (!['bat', 'bowl'].includes(String(d.tossDecision))) return true;
  if (!['in_progress', 'completed'].includes(String(d.status))) return true;
  if (d.currentInnings !== 1 && d.currentInnings !== 2) return true;
  if (
    typeof d.oversLimit !== 'number' ||
    !Number.isInteger(d.oversLimit) ||
    d.oversLimit < 1 ||
    d.oversLimit > 100
  ) {
    return true;
  }
  if (hasLegacyInningsDrift(d.innings1)) return true;
  if (d.innings2 !== null && hasLegacyInningsDrift(d.innings2)) return true;
  return false;
}

function sanitizeInnings(inn: InningsData): Record<string, unknown> {
  return {
    battingTeam: (inn.battingTeam || 'Team A').trim().slice(0, 60) || 'Team A',
    bowlingTeam: (inn.bowlingTeam || 'Team B').trim().slice(0, 60) || 'Team B',
    runs: safeInt(inn.runs, 0, 5000),
    wickets: safeInt(inn.wickets, 0, 10),
    legalBalls: safeInt(inn.legalBalls, 0, 600),
    extras: {
      wides: safeInt(inn.extras?.wides, 0, 500),
      noBalls: safeInt(inn.extras?.noBalls, 0, 500),
      byes: safeInt(inn.extras?.byes, 0, 500),
      legByes: safeInt(inn.extras?.legByes, 0, 500),
    },
    batters: (inn.batters || []).slice(0, 25).map((b, idx) => ({
      id: String(b.id || `bat_${idx}`).slice(0, 64),
      name: (b.name || 'Batter').trim().slice(0, 50) || 'Batter',
      runs: safeInt(b.runs, 0, 5000),
      balls: safeInt(b.balls, 0, 1000),
      fours: safeInt(b.fours, 0, 500),
      sixes: safeInt(b.sixes, 0, 500),
      isOut: Boolean(b.isOut),
      dismissalText: (b.dismissalText || 'not out').slice(0, 80),
      battingOrder: safeInt(b.battingOrder, 1, 25),
    })),
    bowlers: (inn.bowlers || []).slice(0, 25).map((b, idx) => ({
      id: String(b.id || `bowl_${idx}`).slice(0, 64),
      name: (b.name || 'Bowler').trim().slice(0, 50) || 'Bowler',
      legalBalls: safeInt(b.legalBalls, 0, 600),
      maidens: safeInt(b.maidens, 0, 100),
      runs: safeInt(b.runs, 0, 5000),
      wickets: safeInt(b.wickets, 0, 10),
      noBalls: safeInt(b.noBalls, 0, 500),
      wides: safeInt(b.wides, 0, 500),
    })),
    fallOfWickets: (inn.fallOfWickets || []).slice(0, 15).map((f) => ({
      wicketNumber: safeInt(f.wicketNumber, 1, 15),
      score: safeInt(f.score, 0, 5000),
      overDisplay: String(f.overDisplay || '0.0').slice(0, 16),
      batterName: (f.batterName || 'Batter').trim().slice(0, 50) || 'Batter',
    })),
    balls: (inn.balls || []).slice(0, 1000).map((b, idx) => ({
      id: String(b.id || `ball_${idx}`).slice(0, 64),
      overNumber: safeInt(b.overNumber, 0, 100),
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
      strikerId: String(b.strikerId || '').slice(0, 64),
      nonStrikerId: String(b.nonStrikerId || '').slice(0, 64),
      bowlerId: String(b.bowlerId || '').slice(0, 64),
      label: String(b.label || '').slice(0, 16),
    })),
    strikerId: String(inn.strikerId || '').slice(0, 64),
    nonStrikerId: String(inn.nonStrikerId || '').slice(0, 64),
    bowlerId: String(inn.bowlerId || '').slice(0, 64),
    isCompleted: Boolean(inn.isCompleted),
  };
}

export async function syncUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = (user.displayName || user.email?.split('@')[0] || 'Scorer').slice(0, 80);
  const email = (user.email || 'user@example.com').slice(0, 160);
  const photoURL = (user.photoURL || '').slice(0, 500);

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        displayName,
        email,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        photoURL,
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
  const format = ['T10', 'T20', 'ODI', 'CUSTOM'].includes(match.format) ? match.format : 'T20';
  const tossDecision = match.tossDecision === 'bowl' ? 'bowl' : 'bat';
  const status = match.status === 'completed' ? 'completed' : 'in_progress';
  const currentInnings = match.currentInnings === 2 ? 2 : 1;

  const payload = {
    ownerId: uid,
    title,
    venue: String(match.venue || '').slice(0, 120),
    format,
    oversLimit: safeInt(match.oversLimit, 1, 100),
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
    visibility: match.visibility === 'private' ? 'private' : 'public',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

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
      updatedAt: serverTimestamp(),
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
      updatedAt: serverTimestamp(),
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
          updatedAt: serverTimestamp(),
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
  const currentInnings = match.currentInnings === 2 ? 2 : 1;

  const payload: Record<string, unknown> = {
    currentInnings,
    resultText: String(match.resultText || '').slice(0, 200),
    innings1: sanitizeInnings(match.innings1),
    innings2: match.innings2 ? sanitizeInnings(match.innings2) : null,
    updatedAt: serverTimestamp(),
  };
  if (includeMetadata) {
    payload.title = title;
    payload.oversLimit = safeInt(match.oversLimit, 1, 100);
    payload.teamAName = teamAName;
    payload.teamAShort = teamAShort;
    payload.teamBName = teamBName;
    payload.teamBShort = teamBShort;
    payload.tossWinner = tossWinner;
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
    wickets: safeInt(inn.wickets ?? 0, 0, 10),
    legalBalls: safeInt(inn.legalBalls ?? 0, 0, 600),
    extras: {
      wides: safeInt(ex.wides ?? 0, 0, 500),
      noBalls: safeInt(ex.noBalls ?? 0, 0, 500),
      byes: safeInt(ex.byes ?? 0, 0, 500),
      legByes: safeInt(ex.legByes ?? 0, 0, 500),
    },
    batters: Array.isArray(inn.batters) ? inn.batters : [],
    bowlers: Array.isArray(inn.bowlers) ? inn.bowlers : [],
    fallOfWickets: Array.isArray(inn.fallOfWickets) ? inn.fallOfWickets : [],
    balls: Array.isArray(inn.balls) ? inn.balls : [],
    strikerId: String(inn.strikerId || ''),
    nonStrikerId: String(inn.nonStrikerId || ''),
    bowlerId: String(inn.bowlerId || ''),
    isCompleted: Boolean(inn.isCompleted),
  };
}

function mapDocToMatch(
  docId: string,
  d: Record<string, unknown>,
  fallbackOwnerId = ''
): CricketMatch {
  const status: CricketMatch['status'] = d.status === 'completed' ? 'completed' : 'in_progress';
  const innings1 = normalizeInnings(d.innings1);
  const innings2 = d.innings2 ? normalizeInnings(d.innings2) : null;
  return {
    id: docId,
    ownerId: String(d.ownerId || fallbackOwnerId),
    title: String(d.title || 'Match'),
    venue: String(d.venue || ''),
    format: (d.format as CricketMatch['format']) || 'T20',
    oversLimit: safeInt(d.oversLimit ?? 20, 1, 100),
    teamAName: String(d.teamAName || 'Team A'),
    teamAShort: String(d.teamAShort || 'TMA'),
    teamBName: String(d.teamBName || 'Team B'),
    teamBShort: String(d.teamBShort || 'TMB'),
    tossWinner: String(d.tossWinner || 'Team A'),
    tossDecision: d.tossDecision === 'bowl' ? 'bowl' : 'bat',
    status,
    currentInnings: d.currentInnings === 2 ? 2 : 1,
    resultText: normalizeCompletedResultText(status, innings2, String(d.resultText || '')),
    innings1,
    innings2,
    isShared: Boolean(d.isShared),
    visibility: d.visibility === 'private' ? 'private' : 'public',
    createdAtMs: timestampToMs(d.createdAt),
    updatedAtMs: timestampToMs(d.updatedAt),
  };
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
      items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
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
      items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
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
