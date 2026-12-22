import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { CommentaryEntry, CommentaryEventType, InningsNumber } from '../types/cricket';
import { db, handleFirestoreError, OperationType } from './firebase';

const MAX_COMMENTARY_LIST = 60;
const MAX_COMMENTARY_TEXT = 600;
const VALID_EVENTS = new Set<CommentaryEventType>([
  'milestone',
  'wicket',
  'boundary',
  'dot',
  'extra',
  'normal',
]);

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

export function loadLocalCommentary(matchId: string): CommentaryEntry[] {
  try {
    const raw = window.localStorage.getItem(localKey(matchId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is CommentaryEntry => Boolean(item && typeof item.id === 'string' && typeof item.text === 'string'))
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .slice(0, MAX_COMMENTARY_LIST);
  } catch {
    return [];
  }
}

export function saveLocalCommentary(entry: CommentaryEntry): CommentaryEntry[] {
  const existing = loadLocalCommentary(entry.matchId).filter((e) => e.id !== entry.id);
  const next = [entry, ...existing]
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .slice(0, MAX_COMMENTARY_LIST);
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
  onEntries: (entries: CommentaryEntry[]) => void,
  onError?: (error: Error) => void
): () => void {
  const colPath = `matches/${matchId}/commentary`;
  const q = query(
    collection(db, colPath),
    orderBy('createdAtMs', 'desc'),
    limit(MAX_COMMENTARY_LIST)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: CommentaryEntry[] = snapshot.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const rawInnings = Number(data.inningsNumber);
        const inningsNumber: InningsNumber =
          rawInnings === 2 || rawInnings === 3 || rawInnings === 4 ? rawInnings : 1;
        return {
          id: d.id,
          matchId: String(data.matchId ?? matchId),
          ownerId: String(data.ownerId ?? ''),
          inningsNumber,
          ballId: String(data.ballId ?? ''),
          overDisplay: String(data.overDisplay ?? '0.0'),
          ballLabel: String(data.ballLabel ?? ''),
          eventType: sanitizeEventType(data.eventType),
          text: String(data.text ?? ''),
          createdAtMs: Number(data.createdAtMs) || 0,
        };
      });
      onEntries(items);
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
