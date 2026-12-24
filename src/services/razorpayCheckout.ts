import { BillingCycle, UserSubscription } from '../types/subscription';
import { getAuthorizedJsonHeaders } from '../utils/admin';
import { saveVerifiedSubscription } from './subscriptionService';

const RAZORPAY_CHECKOUT_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

interface RazorpaySubscriptionSuccessResponse {
  razorpay_subscription_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayPaymentFailedResponse {
  error?: {
    description?: string;
    reason?: string;
  };
}

interface RazorpayCheckoutOptions {
  key: string;
  subscription_id?: string;
  order_id?: string;
  amount?: number;
  currency?: string;
  name: string;
  description: string;
  prefill?: {
    name?: string;
    email?: string;
  };
  theme?: {
    color?: string;
  };
  modal?: {
    ondismiss?: () => void;
    confirm_close?: boolean;
  };
  handler: (response: RazorpaySubscriptionSuccessResponse) => void;
}

interface RazorpayInstance {
  open: () => void;
  on?: (event: string, callback: (resp: RazorpayPaymentFailedResponse) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayCheckoutOptions) => RazorpayInstance;
  }
}

export class CheckoutCancelledError extends Error {
  constructor() {
    super('Payment checkout was cancelled.');
    this.name = 'CheckoutCancelledError';
  }
}

let razorpayScriptPromise: Promise<void> | null = null;

function loadRazorpayCheckoutScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Razorpay checkout requires a browser environment.'));
  }
  if (window.Razorpay) {
    return Promise.resolve();
  }
  if (razorpayScriptPromise) {
    return razorpayScriptPromise;
  }

  razorpayScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${RAZORPAY_CHECKOUT_SCRIPT_URL}"]`
    );

    const handleLoad = () => {
      if (window.Razorpay) {
        resolve();
      } else {
        razorpayScriptPromise = null;
        reject(new Error('Razorpay checkout failed to initialize. Please disable blockers and retry.'));
      }
    };

    const handleError = () => {
      razorpayScriptPromise = null;
      reject(new Error('Unable to load Razorpay checkout. Check your internet connection and retry.'));
    };

    if (existing) {
      existing.addEventListener('load', handleLoad, { once: true });
      existing.addEventListener('error', handleError, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = RAZORPAY_CHECKOUT_SCRIPT_URL;
    script.async = true;
    script.addEventListener('load', handleLoad, { once: true });
    script.addEventListener('error', handleError, { once: true });
    document.head.appendChild(script);
  });

  return razorpayScriptPromise;
}

async function parseApiJson<T>(res: Response, fallbackMessage: string): Promise<T> {
  const rawText = await res.text();
  let parsed: (T & { error?: string }) | null = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText) as T & { error?: string };
    } catch {
      // Fall back to HTTP status error below
    }
  }

  if (!res.ok) {
    throw new Error(parsed?.error || `${fallbackMessage} (HTTP ${res.status})`);
  }
  if (!parsed) {
    throw new Error(fallbackMessage);
  }
  return parsed;
}

interface CreateSubscriptionApiResponse {
  subscriptionId: string;
  planId: string;
  amount: number;
  currency: string;
  keyId: string;
  cycle: BillingCycle;
  prefill?: {
    name?: string;
    email?: string;
  };
}

interface SubscriptionStateApiResponse {
  subscription: UserSubscription;
}

export async function startRazorpayProCheckout(
  cycle: BillingCycle,
  userId: string
): Promise<UserSubscription> {
  const headers = await getAuthorizedJsonHeaders();

  const [subResponse] = await Promise.all([
    fetch('/api/razorpay/create-subscription', {
      method: 'POST',
      headers,
      body: JSON.stringify({ cycle }),
    }),
    loadRazorpayCheckoutScript(),
  ]);

  const subData = await parseApiJson<CreateSubscriptionApiResponse>(
    subResponse,
    'Unable to start Razorpay Autopay checkout.'
  );

  const RazorpayCtor = window.Razorpay;
  if (!RazorpayCtor) {
    throw new Error('Razorpay checkout could not be loaded.');
  }

  const verifiedMandate = await new Promise<RazorpaySubscriptionSuccessResponse>(
    (resolve, reject) => {
      let settled = false;

      const rzp = new RazorpayCtor({
        key: subData.keyId,
        subscription_id: subData.subscriptionId,
        name: 'Pavilion Scorer',
        description:
          subData.cycle === 'yearly'
            ? 'Pavilion Pro — Annual Autopay (₹1,199/year)'
            : 'Pavilion Pro — Monthly Autopay (₹149/month)',
        prefill: subData.prefill,
        theme: {
          color: '#1d4ed8',
        },
        modal: {
          confirm_close: true,
          ondismiss: () => {
            if (!settled) {
              settled = true;
              reject(new CheckoutCancelledError());
            }
          },
        },
        handler: (response) => {
          if (!settled) {
            settled = true;
            resolve(response);
          }
        },
      });

      if (typeof rzp.on === 'function') {
        rzp.on('payment.failed', (failureResp) => {
          if (!settled) {
            settled = true;
            const desc =
              failureResp?.error?.description ||
              failureResp?.error?.reason ||
              'Autopay authorization failed in Razorpay checkout.';
            reject(new Error(desc));
          }
        });
      }

      rzp.open();
    }
  );

  const verifyHeaders = await getAuthorizedJsonHeaders();
  const verifyResponse = await fetch('/api/razorpay/verify-subscription', {
    method: 'POST',
    headers: verifyHeaders,
    body: JSON.stringify({
      razorpay_subscription_id:
        verifiedMandate.razorpay_subscription_id || subData.subscriptionId,
      razorpay_payment_id: verifiedMandate.razorpay_payment_id,
      razorpay_signature: verifiedMandate.razorpay_signature,
      cycle: subData.cycle,
    }),
  });

  const verifiedData = await parseApiJson<SubscriptionStateApiResponse>(
    verifyResponse,
    'Unable to verify autopay mandate with Razorpay.'
  );

  await saveVerifiedSubscription(userId, verifiedData.subscription);
  return verifiedData.subscription;
}

export async function syncRazorpaySubscription(
  userId: string,
  subscriptionId?: string
): Promise<UserSubscription> {
  const headers = await getAuthorizedJsonHeaders();
  const res = await fetch('/api/razorpay/sync-subscription', {
    method: 'POST',
    headers,
    body: JSON.stringify(subscriptionId ? { subscriptionId } : {}),
  });

  const data = await parseApiJson<SubscriptionStateApiResponse>(
    res,
    'Unable to sync subscription status with Razorpay.'
  );

  await saveVerifiedSubscription(userId, data.subscription);
  return data.subscription;
}

export async function cancelRazorpaySubscription(
  userId: string,
  subscriptionId?: string
): Promise<UserSubscription> {
  const headers = await getAuthorizedJsonHeaders();
  const res = await fetch('/api/razorpay/cancel-subscription', {
    method: 'POST',
    headers,
    body: JSON.stringify(subscriptionId ? { subscriptionId } : {}),
  });

  const data = await parseApiJson<SubscriptionStateApiResponse>(
    res,
    'Unable to cancel Razorpay autopay right now.'
  );

  await saveVerifiedSubscription(userId, data.subscription);
  return data.subscription;
}
