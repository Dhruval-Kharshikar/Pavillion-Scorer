import { doc, getDoc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { SubscriptionStatus, UserSubscription } from '../types/subscription';
import { isAdminUser } from '../utils/admin';
import { User } from 'firebase/auth';

export function isSubscriptionActive(
  sub: UserSubscription | null | undefined,
  user: User | null | undefined
): boolean {
  if (isAdminUser(user)) {
    return true;
  }
  if (!sub) return false;
  if (sub.plan !== 'pro' || sub.status !== 'active') return false;
  if ((!sub.subscriptionId && !sub.orderId) || !sub.paymentId || !sub.proof) return false;
  if (typeof sub.validUntilMs !== 'number' || sub.validUntilMs <= Date.now()) {
    return false;
  }
  return true;
}

function parseSubscriptionStatus(rawStatus: unknown): SubscriptionStatus {
  if (rawStatus === 'active') return 'active';
  if (rawStatus === 'canceled') return 'canceled';
  if (rawStatus === 'expired') return 'expired';
  return 'inactive';
}

function parseUserSubscription(raw: unknown): UserSubscription | null {
  if (!raw || typeof raw !== 'object') return null;
  const rawSub = raw as Partial<UserSubscription>;
  if (!rawSub.plan) return null;
  return {
    plan: rawSub.plan === 'pro' ? 'pro' : 'free',
    status: parseSubscriptionStatus(rawSub.status),
    billingCycle: rawSub.billingCycle === 'yearly' ? 'yearly' : 'monthly',
    validUntilMs: typeof rawSub.validUntilMs === 'number' ? rawSub.validUntilMs : undefined,
    subscribedAtMs: typeof rawSub.subscribedAtMs === 'number' ? rawSub.subscribedAtMs : undefined,
    orderId: typeof rawSub.orderId === 'string' ? rawSub.orderId : undefined,
    subscriptionId: typeof rawSub.subscriptionId === 'string' ? rawSub.subscriptionId : undefined,
    planId: typeof rawSub.planId === 'string' ? rawSub.planId : undefined,
    paymentId: typeof rawSub.paymentId === 'string' ? rawSub.paymentId : undefined,
    proof: typeof rawSub.proof === 'string' ? rawSub.proof : undefined,
    autoRenew: typeof rawSub.autoRenew === 'boolean' ? rawSub.autoRenew : undefined,
    cancelAtCycleEnd:
      typeof rawSub.cancelAtCycleEnd === 'boolean' ? rawSub.cancelAtCycleEnd : undefined,
  };
}

function stripUndefinedFields(sub: UserSubscription): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(sub)) {
    if (value !== undefined) {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

export function subscribeUserSubscription(
  userId: string,
  onUpdate: (sub: UserSubscription | null) => void,
  onError?: (err: unknown) => void
): () => void {
  const ref = doc(db, 'users', userId);
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        const parsed = parseUserSubscription(data.subscription);
        if (parsed) {
          onUpdate(parsed);
          return;
        }
      }
      onUpdate(null);
    },
    (error) => {
      if (onError) onError(error);
      else console.error('[Subscription] Subscription listener error:', error);
    }
  );
}

export async function getUserSubscription(userId: string): Promise<UserSubscription | null> {
  const path = `users/${userId}`;
  try {
    const snap = await getDoc(doc(db, 'users', userId));
    if (!snap.exists()) return null;
    return parseUserSubscription(snap.data().subscription);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveVerifiedSubscription(
  userId: string,
  sub: UserSubscription
): Promise<void> {
  const path = `users/${userId}`;
  try {
    const ref = doc(db, 'users', userId);
    await setDoc(
      ref,
      {
        uid: userId,
        subscription: stripUndefinedFields(sub),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
