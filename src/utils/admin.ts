import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth } from '../services/firebase';
import { UserSubscription } from '../types/subscription';
import { isSubscriptionActive, subscribeUserSubscription } from '../services/subscriptionService';

const ADMIN_EMAILS = new Set(['dhruval.kharshikar1@gmail.com']);

export function isAdminUser(user: User | null | undefined): boolean {
  if (!user || !user.emailVerified || !user.email) return false;
  return ADMIN_EMAILS.has(user.email.trim().toLowerCase());
}

export function useIsAdminUser(): boolean {
  const [isAdmin, setIsAdmin] = useState<boolean>(() => isAdminUser(auth.currentUser));

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setIsAdmin(isAdminUser(currentUser));
    });
    return () => unsubscribe();
  }, []);

  return isAdmin;
}

export interface AccessControlState {
  user: User | null;
  isAdmin: boolean;
  isPro: boolean;
  subscription: UserSubscription | null;
  loading: boolean;
}

const SYNC_THRESHOLD_MS = 24 * 60 * 60 * 1000;

export function useSubscriptionAccess(): AccessControlState {
  const [user, setUser] = useState<User | null>(() => auth.currentUser);
  const [subscription, setSubscription] = useState<UserSubscription | null>(null);
  const [loading, setLoading] = useState(true);
  const syncedSubIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let unsubSub: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (unsubSub) {
        unsubSub();
        unsubSub = null;
      }

      if (!currentUser) {
        syncedSubIdsRef.current.clear();
        setSubscription(null);
        setLoading(false);
        return;
      }

      if (isAdminUser(currentUser)) {
        setSubscription({
          plan: 'admin',
          status: 'active',
        });
        setLoading(false);
        return;
      }

      unsubSub = subscribeUserSubscription(
        currentUser.uid,
        (sub) => {
          setSubscription(sub);
          setLoading(false);

          // Automatically sync recurring Razorpay autopay renewals when close to or past cycle end
          if (
            sub?.subscriptionId &&
            sub.autoRenew !== false &&
            (typeof sub.validUntilMs !== 'number' ||
              sub.validUntilMs - Date.now() < SYNC_THRESHOLD_MS) &&
            !syncedSubIdsRef.current.has(sub.subscriptionId)
          ) {
            syncedSubIdsRef.current.add(sub.subscriptionId);
            void import('../services/razorpayCheckout')
              .then(({ syncRazorpaySubscription }) =>
                syncRazorpaySubscription(currentUser.uid, sub.subscriptionId)
              )
              .catch(() => {
                // Keep existing state silently if offline or gateway unreachable
              });
          }
        },
        () => {
          setLoading(false);
        }
      );
    });

    return () => {
      unsubAuth();
      if (unsubSub) unsubSub();
    };
  }, []);

  const isAdmin = isAdminUser(user);
  const isPro = isAdmin || isSubscriptionActive(subscription, user);

  return {
    user,
    isAdmin,
    isPro,
    subscription,
    loading,
  };
}

export async function getAuthorizedJsonHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in with your account to access Pavilion Pro AI features.');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}
