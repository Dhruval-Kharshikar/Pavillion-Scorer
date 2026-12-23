import { doc, getDoc, onSnapshot, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { BillingCycle, UserSubscription } from '../types/subscription';
import { isAdminUser } from '../utils/admin';
import { User } from 'firebase/auth';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function isSubscriptionActive(
  sub: UserSubscription | null | undefined,
  user: User | null | undefined
): boolean {
  if (isAdminUser(user)) {
    return true;
  }
  if (!sub) return false;
  if (sub.plan === 'admin') return true;
  if (sub.plan !== 'pro' || sub.status !== 'active') return false;
  if (typeof sub.validUntilMs === 'number' && sub.validUntilMs < Date.now()) {
    return false;
  }
  return true;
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
        const rawSub = data.subscription as Partial<UserSubscription> | undefined;
        if (rawSub && typeof rawSub === 'object') {
          onUpdate({
            plan: rawSub.plan === 'pro' ? 'pro' : 'free',
            status: rawSub.status === 'active' ? 'active' : 'inactive',
            billingCycle: rawSub.billingCycle === 'yearly' ? 'yearly' : 'monthly',
            validUntilMs: typeof rawSub.validUntilMs === 'number' ? rawSub.validUntilMs : undefined,
            subscribedAtMs:
              typeof rawSub.subscribedAtMs === 'number' ? rawSub.subscribedAtMs : undefined,
            orderId: typeof rawSub.orderId === 'string' ? rawSub.orderId : undefined,
          });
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
    const data = snap.data();
    const rawSub = data.subscription as Partial<UserSubscription> | undefined;
    if (rawSub && typeof rawSub === 'object' && rawSub.plan) {
      return {
        plan: rawSub.plan === 'pro' ? 'pro' : 'free',
        status: rawSub.status === 'active' ? 'active' : 'inactive',
        billingCycle: rawSub.billingCycle === 'yearly' ? 'yearly' : 'monthly',
        validUntilMs: typeof rawSub.validUntilMs === 'number' ? rawSub.validUntilMs : undefined,
        subscribedAtMs:
          typeof rawSub.subscribedAtMs === 'number' ? rawSub.subscribedAtMs : undefined,
        orderId: typeof rawSub.orderId === 'string' ? rawSub.orderId : undefined,
      };
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function activateProSubscription(
  userId: string,
  cycle: BillingCycle,
  orderId?: string
): Promise<UserSubscription> {
  const path = `users/${userId}`;
  const now = Date.now();
  const durationDays = cycle === 'yearly' ? 365 : 30;
  const validUntilMs = now + durationDays * MS_PER_DAY;

  const newSub: UserSubscription = {
    plan: 'pro',
    status: 'active',
    billingCycle: cycle,
    validUntilMs,
    subscribedAtMs: now,
    orderId: orderId || `order_${Math.random().toString(36).slice(2, 10)}`,
  };

  try {
    const ref = doc(db, 'users', userId);
    await updateDoc(ref, {
      subscription: newSub,
      updatedAt: serverTimestamp(),
    });
    return newSub;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelProSubscription(userId: string): Promise<void> {
  const path = `users/${userId}`;
  try {
    const ref = doc(db, 'users', userId);
    await updateDoc(ref, {
      'subscription.status': 'canceled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
