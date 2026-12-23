import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { MvpAnalysisResult } from '../types/cricket';
import { db, handleFirestoreError, OperationType } from './firebase';

function isValidFirestoreId(value: string): boolean {
  return value.length >= 1 && value.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(value);
}

export function subscribeMatchMvpSnapshot(
  matchId: string,
  onUpdate: (result: MvpAnalysisResult | null) => void,
  onError?: (err: unknown) => void
): () => void {
  const trimmedId = matchId.trim();
  if (!isValidFirestoreId(trimmedId)) {
    onUpdate(null);
    return () => {};
  }

  const docPath = `matches/${trimmedId}/ai/mvp`;
  const ref = doc(db, 'matches', trimmedId, 'ai', 'mvp');

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }

      const d = snap.data() as Record<string, unknown>;
      const rawRatings = Array.isArray(d.ratings) ? d.ratings : [];
      const ratings = rawRatings
        .filter(
          (r): r is { key: string; aiRating: number; verdict: string } =>
            Boolean(r) &&
            typeof r === 'object' &&
            typeof (r as { key?: unknown }).key === 'string' &&
            typeof (r as { aiRating?: unknown }).aiRating === 'number' &&
            Number.isFinite((r as { aiRating: number }).aiRating)
        )
        .slice(0, 44)
        .map((r) => ({
          key: String(r.key).slice(0, 120),
          aiRating: Math.round(Math.max(2.0, Math.min(10.0, r.aiRating)) * 10) / 10,
          verdict: typeof r.verdict === 'string' ? r.verdict.slice(0, 80) : '',
        }));

      if (ratings.length === 0 || typeof d.mvpKey !== 'string' || typeof d.signature !== 'string') {
        onUpdate(null);
        return;
      }

      onUpdate({
        mvpKey: String(d.mvpKey),
        mvpName: String(d.mvpName || ''),
        mvpReason: String(d.mvpReason || ''),
        ratings,
        generatedAtMs: typeof d.generatedAtMs === 'number' ? d.generatedAtMs : Date.now(),
        signature: String(d.signature),
      });
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, docPath);
      } catch (wrapped) {
        if (onError) onError(wrapped);
      }
    }
  );
}

export async function saveMatchMvpSnapshot(
  matchId: string,
  ownerId: string,
  result: MvpAnalysisResult
): Promise<void> {
  const safeMatchId = matchId.trim().slice(0, 128);
  const safeOwnerId = ownerId.trim().slice(0, 128);
  if (!isValidFirestoreId(safeMatchId) || !isValidFirestoreId(safeOwnerId)) {
    return;
  }

  const sanitizedRatings = (result.ratings || []).slice(0, 44).map((r) => ({
    key: String(r.key || '').trim().slice(0, 120) || 'player',
    aiRating: Math.round(Math.max(2.0, Math.min(10.0, Number(r.aiRating) || 6.0)) * 10) / 10,
    verdict: String(r.verdict || '').replace(/\s+/g, ' ').trim().slice(0, 80),
  }));

  if (sanitizedRatings.length === 0) return;

  const docPath = `matches/${safeMatchId}/ai/mvp`;
  const payload = {
    matchId: safeMatchId,
    ownerId: safeOwnerId,
    mvpKey: String(result.mvpKey || sanitizedRatings[0].key).trim().slice(0, 120) || sanitizedRatings[0].key,
    mvpName: String(result.mvpName || 'Player').trim().slice(0, 80) || 'Player',
    mvpReason: String(result.mvpReason || '').replace(/\s+/g, ' ').trim().slice(0, 360),
    signature: String(result.signature || 'v1').trim().slice(0, 200) || 'v1',
    ratings: sanitizedRatings,
    generatedAtMs: Math.max(0, Math.round(result.generatedAtMs || Date.now())),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'matches', safeMatchId, 'ai', 'mvp'), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, docPath);
  }
}
