import { BillingCycle, UserSubscription } from '../types/subscription';
import { getAuthorizedJsonHeaders } from '../utils/admin';
import { saveVerifiedSubscription } from './subscriptionService';

const RAZORPAY_CHECKOUT_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

interface RazorpayPaymentSuccessResponse {
  razorpay_order_id: string;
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
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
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
  handler: (response: RazorpayPaymentSuccessResponse) => void;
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

interface CreateOrderApiResponse {
  orderId: string;
  amount: number;
  currency: string;
  keyId: string;
  cycle: BillingCycle;
  prefill?: {
    name?: string;
    email?: string;
  };
}

interface VerifyPaymentApiResponse {
  subscription: UserSubscription;
}

export async function startRazorpayProCheckout(
  cycle: BillingCycle,
  userId: string
): Promise<UserSubscription> {
  const headers = await getAuthorizedJsonHeaders();

  const [orderResponse] = await Promise.all([
    fetch('/api/razorpay/create-order', {
      method: 'POST',
      headers,
      body: JSON.stringify({ cycle }),
    }),
    loadRazorpayCheckoutScript(),
  ]);

  const orderData = await parseApiJson<CreateOrderApiResponse>(
    orderResponse,
    'Unable to start Razorpay checkout.'
  );

  const RazorpayCtor = window.Razorpay;
  if (!RazorpayCtor) {
    throw new Error('Razorpay checkout could not be loaded.');
  }

  const verifiedPayment = await new Promise<RazorpayPaymentSuccessResponse>((resolve, reject) => {
    let settled = false;

    const rzp = new RazorpayCtor({
      key: orderData.keyId,
      amount: orderData.amount,
      currency: orderData.currency,
      name: 'Pavilion Scorer',
      description:
        orderData.cycle === 'yearly'
          ? 'Pavilion Pro — 1 Year AI Access Pass'
          : 'Pavilion Pro — 30-Day AI Access Pass',
      order_id: orderData.orderId,
      prefill: orderData.prefill,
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
            'Payment failed in Razorpay checkout.';
          reject(new Error(desc));
        }
      });
    }

    rzp.open();
  });

  const verifyHeaders = await getAuthorizedJsonHeaders();
  const verifyResponse = await fetch('/api/razorpay/verify-payment', {
    method: 'POST',
    headers: verifyHeaders,
    body: JSON.stringify({
      razorpay_order_id: verifiedPayment.razorpay_order_id,
      razorpay_payment_id: verifiedPayment.razorpay_payment_id,
      razorpay_signature: verifiedPayment.razorpay_signature,
      cycle: orderData.cycle,
    }),
  });

  const verifiedData = await parseApiJson<VerifyPaymentApiResponse>(
    verifyResponse,
    'Unable to verify payment with Razorpay.'
  );

  await saveVerifiedSubscription(userId, verifiedData.subscription);
  return verifiedData.subscription;
}
