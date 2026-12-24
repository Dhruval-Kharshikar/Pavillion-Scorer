import {
  collection,
  deleteDoc,
  doc,
  DocumentData,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  QueryDocumentSnapshot,
  serverTimestamp,
  setDoc,
  startAfter,
} from 'firebase/firestore';
import { CommentaryEntry, CommentaryEventType, InningsNumber } from '../types/cricket';
import { db, handleFirestoreError, OperationType } from './firebase';

export const COMMENTARY_PAGE_SIZE = 48;
const MAX_LOCAL_COMMENTARY = 600;
const MAX_COMMENTARY_TEXT = 600;
const VALID_EVENTS = new Set<CommentaryEventType>([
  'milestone',
  'wicket',
  'boundary',
  'dot',
  'extra',
  'normal',
]);

export interface CommentaryPageMeta {
  cursor: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}

function localKey(matchId: string): string {
  return `pavilion_commentary_${matchId}`;
}

export function getCommentaryEntryId(inningsNumber: InningsNumber, ballId: string): string {
  const safeBallId = ballId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 110);
  return `inn${inningsNumber}_${safeBallId}`;
}

function sanitizeEventType(value: unknown): CommentaryEventType {
  if (typeof value === 'string' && VALID_EVENTS.has(value as CommentaryEventType)) {
    return value as CommentaryEventType;
  }
  return 'normal';
}

function mapFirestoreCommentaryDoc(
  d: QueryDocumentSnapshot<DocumentData>,
  fallbackMatchId: string
): CommentaryEntry {
  const data = d.data() as Record<string, unknown>;
  const rawInnings = Number(data.inningsNumber);
  const inningsNumber: InningsNumber =
    rawInnings === 2 || rawInnings === 3 || rawInnings === 4 ? rawInnings : 1;
  return {
    id: d.id,
    matchId: String(data.matchId ?? fallbackMatchId),
    ownerId: String(data.ownerId ?? ''),
    inningsNumber,
    ballId: String(data.ballId ?? ''),
    overDisplay: String(data.overDisplay ?? '0.0'),
    ballLabel: String(data.ballLabel ?? ''),
    eventType: sanitizeEventType(data.eventType),
    text: String(data.text ?? ''),
    createdAtMs: Number(data.createdAtMs) || 0,
  };
}

export function loadLocalCommentary(matchId: string): CommentaryEntry[] {
  try {
    const raw = window.localStorage.getItem(localKey(matchId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is CommentaryEntry =>
        Boolean(item && typeof item.id === 'string' && typeof item.text === 'string')
      )
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .slice(0, MAX_LOCAL_COMMENTARY);
  } catch {
    return [];
  }
}

export function saveLocalCommentary(entry: CommentaryEntry): CommentaryEntry[] {
  const existing = loadLocalCommentary(entry.matchId).filter((e) => e.id !== entry.id);
  const next = [entry, ...existing]
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .slice(0, MAX_LOCAL_COMMENTARY);
  try {
    window.localStorage.setItem(localKey(entry.matchId), JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function deleteLocalCommentary(matchId: string, entryId: string): CommentaryEntry[] {
  const next = loadLocalCommentary(matchId).filter((e) => e.id !== entryId);
  try {
    window.localStorage.setItem(localKey(matchId), JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function subscribeMatchCommentary(
  matchId: string,
  onEntries: (entries: CommentaryEntry[], meta: CommentaryPageMeta) => void,
  onError?: (error: Error) => void,
  pageSize: number = COMMENTARY_PAGE_SIZE
): () => void {
  const colPath = `matches/${matchId}/commentary`;
  const q = query(
    collection(db, colPath),
    orderBy('createdAtMs', 'desc'),
    limit(pageSize)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => mapFirestoreCommentaryDoc(d, matchId));
      const cursor = snapshot.docs[snapshot.docs.length - 1] ?? null;
      const hasMore = snapshot.docs.length >= pageSize;
      onEntries(items, { cursor, hasMore });
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, colPath);
      } catch (wrapped) {
        if (onError) onError(wrapped as Error);
      }
    }
  );
}

export async function fetchOlderMatchCommentary(
  matchId: string,
  cursor: QueryDocumentSnapshot<DocumentData>,
  pageSize: number = COMMENTARY_PAGE_SIZE
): Promise<{
  entries: CommentaryEntry[];
  cursor: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}> {
  const colPath = `matches/${matchId}/commentary`;
  const q = query(
    collection(db, colPath),
    orderBy('createdAtMs', 'desc'),
    startAfter(cursor),
    limit(pageSize)
  );

  try {
    const snapshot = await getDocs(q);
    const entries = snapshot.docs.map((d) => mapFirestoreCommentaryDoc(d, matchId));
    const nextCursor = snapshot.docs[snapshot.docs.length - 1] ?? null;
    const hasMore = snapshot.docs.length >= pageSize;
    return { entries, cursor: nextCursor, hasMore };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function saveMatchCommentary(entry: CommentaryEntry): Promise<void> {
  const safeMatchId = entry.matchId.trim().slice(0, 128);
  const safeEntryId = getCommentaryEntryId(entry.inningsNumber, entry.ballId);
  const docPath = `matches/${safeMatchId}/commentary/${safeEntryId}`;

  const payload = {
    matchId: safeMatchId,
    ownerId: entry.ownerId.trim().slice(0, 128),
    inningsNumber: entry.inningsNumber,
    ballId: entry.ballId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128),
    overDisplay: entry.overDisplay.trim().slice(0, 16) || '0.0',
    ballLabel: entry.ballLabel.trim().slice(0, 24) || '0',
    eventType: sanitizeEventType(entry.eventType),
    text: entry.text.trim().slice(0, MAX_COMMENTARY_TEXT),
    createdAtMs: Math.round(entry.createdAtMs),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, docPath), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, docPath);
  }
}

export async function deleteMatchCommentary(
  matchId: string,
  inningsNumber: InningsNumber,
  ballId: string
): Promise<void> {
  const safeEntryId = getCommentaryEntryId(inningsNumber, ballId);
  const docPath = `matches/${matchId}/commentary/${safeEntryId}`;
  try {
    await deleteDoc(doc(db, docPath));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}
