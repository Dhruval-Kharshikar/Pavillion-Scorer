import crypto from 'node:crypto';

const DEFAULT_FIREBASE_PROJECT_ID = 'decoded-manifest-8drm3';
const DEFAULT_FIRESTORE_DATABASE_ID = 'ai-studio-d8d45eae-25e9-4003-8f08-38c0ec8d935d';
const DEFAULT_ADMIN_EMAILS = ['dhruval.kharshikar1@gmail.com'];
const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const CLOCK_SKEW_SECONDS = 300;

const PRO_PRICING_PAISE = {
  monthly: 14900, // ₹149 / month
  yearly: 119900, // ₹1,199 / year
} as const;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export type RazorpayBillingCycle = keyof typeof PRO_PRICING_PAISE;

export interface HandlerResponse {
  status: number;
  json: Record<string, unknown>;
}

export function sanitizePaymentError(message: string): string {
  return message
    .replace(/AIza[0-9A-Za-z\-_]{10,}/g, '[redacted]')
    .replace(/rzp_(?:live|test)_[0-9A-Za-z]{6,}/g, '[redacted]')
    .replace(/sk-[0-9A-Za-z\-_]{10,}/g, '[redacted]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
}

export function parseJsonBody(rawBody: unknown): { ok: true; body: unknown } | { ok: false } {
  if (typeof rawBody === 'string') {
    if (!rawBody.trim()) return { ok: true, body: null };
    try {
      return { ok: true, body: JSON.parse(rawBody) };
    } catch {
      return { ok: false };
    }
  }
  if (typeof Buffer !== 'undefined' && Buffer.isBuffer(rawBody)) {
    const text = rawBody.toString('utf8').trim();
    if (!text) return { ok: true, body: null };
    try {
      return { ok: true, body: JSON.parse(text) };
    } catch {
      return { ok: false };
    }
  }
  return { ok: true, body: rawBody };
}

let cachedFirebaseCerts: Record<string, string> | null = null;
let cachedFirebaseCertsExpiresAtMs = 0;

function decodeBase64UrlToBuffer(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(`${normalized}${'='.repeat(padLen)}`, 'base64');
}

function parseJsonSegment<T>(segment: string): T {
  const raw = decodeBase64UrlToBuffer(segment).toString('utf8');
  return JSON.parse(raw) as T;
}

function parseMaxAgeSeconds(cacheControl: string | null): number {
  if (!cacheControl) return 3600;
  const match = cacheControl.match(/max-age=(\d+)/i);
  if (!match) return 3600;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 3600;
}

async function getFirebasePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && cachedFirebaseCerts && now < cachedFirebaseCertsExpiresAtMs) {
    return cachedFirebaseCerts;
  }

  const res = await fetch(FIREBASE_CERTS_URL, { method: 'GET' });
  if (!res.ok) {
    if (cachedFirebaseCerts) {
      return cachedFirebaseCerts;
    }
    throw new Error(`Unable to fetch Firebase auth certificates (HTTP ${res.status}).`);
  }

  const data = (await res.json()) as Record<string, unknown>;
  const certs: Record<string, string> = {};
  for (const [kid, pem] of Object.entries(data)) {
    if (typeof pem === 'string' && pem.includes('BEGIN CERTIFICATE')) {
      certs[kid] = pem;
    }
  }

  if (Object.keys(certs).length === 0) {
    throw new Error('Firebase auth certificate endpoint returned no valid certificates.');
  }

  const maxAgeSec = parseMaxAgeSeconds(res.headers.get('cache-control'));
  cachedFirebaseCerts = certs;
  cachedFirebaseCertsExpiresAtMs = now + maxAgeSec * 1000;
  return certs;
}

export interface VerifiedFirebaseJwtClaims {
  uid: string;
  email: string;
  email_verified: boolean;
  name: string;
}

export async function verifyFirebaseIdTokenWithCerts(
  token: string,
  expectedProjectId: string,
  certsOverride?: Record<string, string>
): Promise<VerifiedFirebaseJwtClaims> {
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new Error('Malformed Firebase ID token.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = parseJsonSegment<{ alg?: unknown; kid?: unknown }>(headerB64);
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new Error('Unsupported or unsigned Firebase ID token header.');
  }

  let certPem: string | undefined;
  if (certsOverride) {
    certPem = certsOverride[header.kid];
  } else {
    let certs = await getFirebasePublicCerts(false);
    certPem = certs[header.kid];
    if (!certPem) {
      certs = await getFirebasePublicCerts(true);
      certPem = certs[header.kid];
    }
  }

  if (!certPem) {
    throw new Error('No matching public key found for Firebase ID token.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const sigBuf = decodeBase64UrlToBuffer(signatureB64);
  if (!verifier.verify(certPem, sigBuf)) {
    throw new Error('Invalid Firebase ID token signature.');
  }

  const payload = parseJsonSegment<Record<string, unknown>>(payloadB64);
  const nowSec = Math.floor(Date.now() / 1000);
  const exp = typeof payload.exp === 'number' ? payload.exp : 0;
  const iat = typeof payload.iat === 'number' ? payload.iat : 0;
  const authTime = typeof payload.auth_time === 'number' ? payload.auth_time : iat;

  if (exp <= nowSec) {
    throw new Error('Firebase ID token has expired.');
  }
  if (!iat || iat > nowSec + CLOCK_SKEW_SECONDS) {
    throw new Error('Firebase ID token issued-at time is invalid.');
  }
  if (authTime > nowSec + CLOCK_SKEW_SECONDS) {
    throw new Error('Firebase ID token auth time is invalid.');
  }
  if (payload.aud !== expectedProjectId) {
    throw new Error('Firebase ID token audience mismatch.');
  }
  if (payload.iss !== `https://securetoken.google.com/${expectedProjectId}`) {
    throw new Error('Firebase ID token issuer mismatch.');
  }
  if (typeof payload.sub !== 'string' || !payload.sub.trim() || payload.sub.length > 128) {
    throw new Error('Firebase ID token subject is missing.');
  }

  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const name = typeof payload.name === 'string' ? payload.name.trim() : '';
  const emailVerified = payload.email_verified === true;

  return {
    uid: payload.sub,
    email,
    email_verified: emailVerified,
    name,
  };
}

function getAdminEmailSet(): Set<string> {
  const raw = (process.env.ADMIN_EMAILS || '').trim();
  const emails = raw
    ? raw
        .split(',')
        .map((email) => email.trim().toLowerCase())
        .filter(Boolean)
    : DEFAULT_ADMIN_EMAILS;
  return new Set(emails);
}

function extractBearerToken(authHeader: string | string[] | undefined): string {
  const raw = Array.isArray(authHeader) ? authHeader[0] : authHeader;
  if (!raw || typeof raw !== 'string') return '';
  const match = raw.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

function cleanEnvValue(value: string | undefined): string {
  return (value || '').trim().replace(/^["']|["']$/g, '');
}

function getRazorpayCredentials(): { keyId: string; keySecret: string } | null {
  const keyId = cleanEnvValue(process.env.RAZORPAY_KEY_ID);
  const keySecret = cleanEnvValue(process.env.RAZORPAY_KEY_SECRET);
  if (!keyId || !keySecret) return null;
  return { keyId, keySecret };
}

function getSubscriptionSigningSecret(): string {
  const custom = cleanEnvValue(process.env.SUBSCRIPTION_SECRET);
  if (custom) return custom;
  return cleanEnvValue(process.env.RAZORPAY_KEY_SECRET);
}

function getWebhookSecret(): string {
  return cleanEnvValue(process.env.RAZORPAY_WEBHOOK_SECRET);
}

export function safeHexEqual(aHex: string, bHex: string): boolean {
  if (!aHex || !bHex || aHex.length !== bHex.length) return false;
  if (!/^[0-9a-f]+$/i.test(aHex) || !/^[0-9a-f]+$/i.test(bHex)) return false;
  const aBuf = Buffer.from(aHex.toLowerCase(), 'hex');
  const bBuf = Buffer.from(bHex.toLowerCase(), 'hex');
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

function buildSubscriptionPayloadString(params: {
  uid: string;
  plan: 'pro';
  billingCycle: RazorpayBillingCycle;
  validUntilMs: number;
  paymentId: string;
  resourceId: string;
}): string {
  return `${params.uid}:${params.plan}:${params.billingCycle}:${params.validUntilMs}:${params.paymentId}:${params.resourceId}`;
}

export function mintSubscriptionProof(params: {
  uid: string;
  plan: 'pro';
  billingCycle: RazorpayBillingCycle;
  validUntilMs: number;
  paymentId: string;
  orderId?: string;
  subscriptionId?: string;
}): string {
  const secret = getSubscriptionSigningSecret();
  if (!secret) {
    throw new Error('Subscription signing secret is not configured.');
  }
  const resourceId = params.subscriptionId || params.orderId || '';
  if (!resourceId) {
    throw new Error('Subscription or order ID is required to sign subscription proof.');
  }
  const message = buildSubscriptionPayloadString({
    uid: params.uid,
    plan: params.plan,
    billingCycle: params.billingCycle,
    validUntilMs: params.validUntilMs,
    paymentId: params.paymentId,
    resourceId,
  });
  return crypto.createHmac('sha256', secret).update(message).digest('hex');
}

export function verifySubscriptionProof(params: {
  uid: string;
  plan: 'pro';
  billingCycle: RazorpayBillingCycle;
  validUntilMs: number;
  paymentId: string;
  orderId?: string;
  subscriptionId?: string;
  proof: string;
}): boolean {
  const secret = getSubscriptionSigningSecret();
  if (!secret || !params.proof) return false;
  const candidates = [params.subscriptionId, params.orderId].filter(
    (v): v is string => typeof v === 'string' && v.length > 0
  );
  for (const resourceId of candidates) {
    const expected = crypto
      .createHmac('sha256', secret)
      .update(
        buildSubscriptionPayloadString({
          uid: params.uid,
          plan: params.plan,
          billingCycle: params.billingCycle,
          validUntilMs: params.validUntilMs,
          paymentId: params.paymentId,
          resourceId,
        })
      )
      .digest('hex');
    if (safeHexEqual(expected, params.proof)) {
      return true;
    }
  }
  return false;
}

export interface VerifiedCaller {
  uid: string;
  email: string;
  name: string;
  token: string;
  isAdmin: boolean;
}

export async function verifyFirebaseCaller(
  authHeader: string | string[] | undefined
): Promise<{ ok: true; caller: VerifiedCaller } | { ok: false; status: number; json: Record<string, unknown> }> {
  const token = extractBearerToken(authHeader);
  if (!token) {
    return {
      ok: false,
      status: 401,
      json: {
        error: 'Please sign in to access Pavilion Pro features.',
        code: 'AUTH_REQUIRED',
      },
    };
  }

  try {
    const projectId = (process.env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID).trim();
    const decoded = await verifyFirebaseIdTokenWithCerts(token, projectId);
    const isAdmin = Boolean(decoded.email_verified && decoded.email && getAdminEmailSet().has(decoded.email));

    return {
      ok: true,
      caller: {
        uid: decoded.uid,
        email: decoded.email,
        name: decoded.name,
        token,
        isAdmin,
      },
    };
  } catch (err) {
    const snippet = sanitizePaymentError(err instanceof Error ? err.message : String(err));
    console.warn('[Auth] ID token verification failed:', snippet);
    return {
      ok: false,
      status: 401,
      json: { error: 'Your sign-in session expired or is invalid. Please sign in again.' },
    };
  }
}

interface FirestoreUserSubscriptionFields {
  plan?: { stringValue?: string };
  status?: { stringValue?: string };
  billingCycle?: { stringValue?: string };
  validUntilMs?: { integerValue?: string | number; doubleValue?: number };
  subscribedAtMs?: { integerValue?: string | number; doubleValue?: number };
  orderId?: { stringValue?: string };
  subscriptionId?: { stringValue?: string };
  planId?: { stringValue?: string };
  paymentId?: { stringValue?: string };
  proof?: { stringValue?: string };
  autoRenew?: { booleanValue?: boolean };
  cancelAtCycleEnd?: { booleanValue?: boolean };
}

async function fetchUserSubscriptionFields(
  token: string,
  uid: string
): Promise<FirestoreUserSubscriptionFields | null> {
  const projectId = (process.env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID).trim();
  const databaseId = (process.env.FIRESTORE_DATABASE_ID || DEFAULT_FIRESTORE_DATABASE_ID).trim();
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${databaseId}/documents/users/${encodeURIComponent(uid)}`;

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) return null;

    const docData = (await res.json()) as {
      fields?: {
        subscription?: {
          mapValue?: {
            fields?: FirestoreUserSubscriptionFields;
          };
        };
      };
    };

    return docData?.fields?.subscription?.mapValue?.fields || null;
  } catch (err) {
    console.warn('[Subscription] Firestore REST lookup error:', err);
    return null;
  }
}

function parseFirestoreMillis(field?: { integerValue?: string | number; doubleValue?: number }): number {
  if (!field) return 0;
  if (typeof field.integerValue === 'string') {
    const parsed = parseInt(field.integerValue, 10);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (typeof field.integerValue === 'number' && Number.isFinite(field.integerValue)) {
    return field.integerValue;
  }
  if (typeof field.doubleValue === 'number' && Number.isFinite(field.doubleValue)) {
    return Math.round(field.doubleValue);
  }
  return 0;
}

interface RazorpaySubscriptionObject {
  id?: string;
  plan_id?: string;
  status?: string;
  current_start?: number | null;
  current_end?: number | null;
  charge_at?: number | null;
  ended_at?: number | null;
  has_scheduled_changes?: boolean;
  notes?: {
    uid?: string;
    cycle?: string;
    app?: string;
  };
  error?: {
    description?: string;
    reason?: string;
  };
}

function buildRazorpayAuthHeader(keyId: string, keySecret: string): string {
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
}

async function fetchRazorpaySubscription(
  creds: { keyId: string; keySecret: string },
  subscriptionId: string
): Promise<{ ok: boolean; status: number; data: RazorpaySubscriptionObject }> {
  const res = await fetch(
    `https://api.razorpay.com/v1/subscriptions/${encodeURIComponent(subscriptionId)}`,
    {
      method: 'GET',
      headers: {
        Authorization: buildRazorpayAuthHeader(creds.keyId, creds.keySecret),
      },
    }
  );
  const data = (await res.json().catch(() => ({}))) as RazorpaySubscriptionObject;
  return { ok: res.ok, status: res.status, data };
}

export async function verifyAdminOrProCaller(
  authHeader: string | string[] | undefined
): Promise<
  | { ok: true; plan: 'admin' | 'pro'; uid: string }
  | { ok: false; status: number; json: Record<string, unknown> }
> {
  const authResult = await verifyFirebaseCaller(authHeader);
  if (!authResult.ok) {
    return authResult;
  }

  const { caller } = authResult;
  if (caller.isAdmin) {
    return { ok: true, plan: 'admin', uid: caller.uid };
  }

  const subFields = await fetchUserSubscriptionFields(caller.token, caller.uid);
  if (subFields) {
    const plan = subFields.plan?.stringValue;
    const status = subFields.status?.stringValue;
    const billingCycle = subFields.billingCycle?.stringValue;
    const validUntilMs = parseFirestoreMillis(subFields.validUntilMs);
    const orderId = subFields.orderId?.stringValue || '';
    const subscriptionId = subFields.subscriptionId?.stringValue || '';
    const paymentId = subFields.paymentId?.stringValue || '';
    const proof = subFields.proof?.stringValue || '';

    const proofValid =
      (billingCycle === 'monthly' || billingCycle === 'yearly') &&
      Boolean(paymentId) &&
      verifySubscriptionProof({
        uid: caller.uid,
        plan: 'pro',
        billingCycle,
        validUntilMs,
        paymentId,
        orderId,
        subscriptionId,
        proof,
      });

    if (plan === 'pro' && status === 'active' && proofValid && validUntilMs > Date.now()) {
      return { ok: true, plan: 'pro', uid: caller.uid };
    }

    // Live Autopay renewal fallback: if Firestore validUntilMs has rolled over, confirm live cycle directly with Razorpay
    if (/^sub_[A-Za-z0-9]+$/.test(subscriptionId) && proofValid) {
      const creds = getRazorpayCredentials();
      if (creds) {
        try {
          const liveSub = await fetchRazorpaySubscription(creds, subscriptionId);
          const subEndMs =
            typeof liveSub.data.current_end === 'number' && liveSub.data.current_end > 0
              ? liveSub.data.current_end * 1000
              : 0;
          if (
            liveSub.ok &&
            liveSub.data.notes?.uid === caller.uid &&
            (liveSub.data.status === 'active' || liveSub.data.status === 'authenticated') &&
            subEndMs > Date.now()
          ) {
            return { ok: true, plan: 'pro', uid: caller.uid };
          }
        } catch {
          // Ignore network fallback failure and fall through to 403
        }
      }
    }
  }

  return {
    ok: false,
    status: 403,
    json: {
      error: 'Pavilion Pro subscription required. Subscribe to unlock AI Commentary and MVP ratings.',
      code: 'SUBSCRIPTION_REQUIRED',
    },
  };
}

// Module-scoped cache of resolved Razorpay plan IDs keyed by `${keyPrefix}:${cycle}`
const cachedPlanIds = new Map<string, string>();

async function resolveRazorpayPlanId(
  creds: { keyId: string; keySecret: string },
  cycle: RazorpayBillingCycle
): Promise<string> {
  const envPlanId = cleanEnvValue(
    cycle === 'yearly' ? process.env.RAZORPAY_PLAN_ID_YEARLY : process.env.RAZORPAY_PLAN_ID_MONTHLY
  );
  if (/^plan_[A-Za-z0-9]+$/.test(envPlanId)) {
    return envPlanId;
  }

  const cacheKey = `${creds.keyId.slice(0, 14)}:${cycle}`;
  const cached = cachedPlanIds.get(cacheKey);
  if (cached) {
    return cached;
  }

  const basicAuth = buildRazorpayAuthHeader(creds.keyId, creds.keySecret);
  const expectedAmount = PRO_PRICING_PAISE[cycle];

  const listRes = await fetch('https://api.razorpay.com/v1/plans?count=50', {
    method: 'GET',
    headers: { Authorization: basicAuth },
  });

  if (listRes.ok) {
    const listData = (await listRes.json().catch(() => ({}))) as {
      items?: Array<{
        id?: string;
        period?: string;
        interval?: number;
        item?: { name?: string; amount?: number; currency?: string };
        notes?: { app?: string; pavilion_tier?: string; cycle?: string };
      }>;
    };

    const match = (listData.items || []).find(
      (plan) =>
        typeof plan.id === 'string' &&
        /^plan_[A-Za-z0-9]+$/.test(plan.id) &&
        plan.period === cycle &&
        plan.interval === 1 &&
        plan.item?.currency === 'INR' &&
        plan.item?.amount === expectedAmount &&
        (plan.notes?.app === 'Pavilion Scorer' ||
          plan.notes?.pavilion_tier === 'pro' ||
          Boolean(plan.item?.name && plan.item.name.includes('Pavilion Pro')))
    );

    if (match?.id) {
      cachedPlanIds.set(cacheKey, match.id);
      return match.id;
    }
  }

  const createRes = await fetch('https://api.razorpay.com/v1/plans', {
    method: 'POST',
    headers: {
      Authorization: basicAuth,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      period: cycle,
      interval: 1,
      item: {
        name: cycle === 'yearly' ? 'Pavilion Pro Yearly Autopay' : 'Pavilion Pro Monthly Autopay',
        amount: expectedAmount,
        currency: 'INR',
        description:
          cycle === 'yearly'
            ? 'Pavilion Scorer Pro Annual Autopay — AI Live Commentary & MVP Analysis'
            : 'Pavilion Scorer Pro Monthly Autopay — AI Live Commentary & MVP Analysis',
      },
      notes: {
        app: 'Pavilion Scorer',
        pavilion_tier: 'pro',
        cycle,
      },
    }),
  });

  const created = (await createRes.json().catch(() => ({}))) as {
    id?: string;
    error?: { description?: string; reason?: string };
  };

  if (!createRes.ok || !created.id) {
    const desc = sanitizePaymentError(
      created.error?.description || created.error?.reason || `HTTP ${createRes.status}`
    );
    throw new Error(`Unable to initialize Pavilion Pro plan on Razorpay (${desc}).`);
  }

  cachedPlanIds.set(cacheKey, created.id);
  return created.id;
}

function resolveCycleFromSubscription(
  subData: RazorpaySubscriptionObject,
  fallbackCycle: RazorpayBillingCycle = 'monthly'
): RazorpayBillingCycle {
  if (subData.notes?.cycle === 'yearly') return 'yearly';
  if (subData.notes?.cycle === 'monthly') return 'monthly';
  const yearlyEnv = cleanEnvValue(process.env.RAZORPAY_PLAN_ID_YEARLY);
  if (yearlyEnv && subData.plan_id === yearlyEnv) return 'yearly';
  return fallbackCycle;
}

function buildSubscriptionRecord(params: {
  uid: string;
  cycle: RazorpayBillingCycle;
  subData: RazorpaySubscriptionObject;
  paymentId: string;
  fallbackSubscribedAtMs?: number;
  allowFreshCycleFallback?: boolean;
  forceCancelAtCycleEnd?: boolean;
}): Record<string, unknown> {
  const { uid, cycle, subData, paymentId } = params;
  const subscriptionId = subData.id || '';
  const now = Date.now();
  const durationMs = (cycle === 'yearly' ? 365 : 30) * MS_PER_DAY;
  const subscribedAtMs = params.fallbackSubscribedAtMs || now;

  const rzpCurrentEndMs =
    typeof subData.current_end === 'number' && subData.current_end > 0
      ? subData.current_end * 1000
      : 0;
  const rzpChargeAtMs =
    typeof subData.charge_at === 'number' && subData.charge_at > 0 ? subData.charge_at * 1000 : 0;

  let validUntilMs = rzpCurrentEndMs;
  if ((!validUntilMs || validUntilMs <= now) && rzpChargeAtMs > now) {
    validUntilMs = rzpChargeAtMs;
  }
  if ((!validUntilMs || validUntilMs <= now) && params.allowFreshCycleFallback) {
    validUntilMs = now + durationMs;
  }

  const scheduledCancellation =
    Boolean(params.forceCancelAtCycleEnd) ||
    Boolean(subData.has_scheduled_changes) ||
    subData.status === 'cancelled' ||
    (typeof subData.ended_at === 'number' && subData.ended_at > 0);

  const isRazorpayActiveState =
    subData.status === 'active' ||
    subData.status === 'authenticated' ||
    (subData.status === 'cancelled' && validUntilMs > now);

  if (isRazorpayActiveState && validUntilMs > now) {
    const effectivePaymentId = paymentId || subscriptionId;
    const proof = mintSubscriptionProof({
      uid,
      plan: 'pro',
      billingCycle: cycle,
      validUntilMs,
      paymentId: effectivePaymentId,
      subscriptionId,
    });

    return {
      plan: 'pro',
      status: 'active',
      billingCycle: cycle,
      validUntilMs,
      subscribedAtMs,
      subscriptionId,
      planId: subData.plan_id || undefined,
      paymentId: effectivePaymentId,
      proof,
      autoRenew: !scheduledCancellation,
      cancelAtCycleEnd: scheduledCancellation,
    };
  }

  return {
    plan: 'free',
    status: subData.status === 'cancelled' ? 'canceled' : 'expired',
    billingCycle: cycle,
    validUntilMs: validUntilMs || now,
    subscribedAtMs,
    subscriptionId,
    planId: subData.plan_id || undefined,
    paymentId: paymentId || subscriptionId,
    autoRenew: false,
    cancelAtCycleEnd: false,
  };
}

async function resolveLatestPaymentIdForSubscription(
  creds: { keyId: string; keySecret: string },
  subscriptionId: string,
  fallbackPaymentId: string
): Promise<string> {
  if (/^pay_[A-Za-z0-9]+$/.test(fallbackPaymentId)) {
    return fallbackPaymentId;
  }

  try {
    const res = await fetch(
      `https://api.razorpay.com/v1/invoices?subscription_id=${encodeURIComponent(subscriptionId)}&count=5`,
      {
        method: 'GET',
        headers: {
          Authorization: buildRazorpayAuthHeader(creds.keyId, creds.keySecret),
        },
      }
    );
    if (res.ok) {
      const data = (await res.json().catch(() => ({}))) as {
        items?: Array<{ payment_id?: string | null; status?: string }>;
      };
      const paid = (data.items || []).find(
        (inv) => typeof inv.payment_id === 'string' && /^pay_[A-Za-z0-9]+$/.test(inv.payment_id)
      );
      if (paid?.payment_id) {
        return paid.payment_id;
      }
    }
  } catch {
    // Ignore fallback lookup errors
  }

  return fallbackPaymentId || subscriptionId;
}

export async function handleCreateRazorpaySubscription(
  rawBody: unknown,
  authHeader?: string | string[]
): Promise<HandlerResponse> {
  const authResult = await verifyFirebaseCaller(authHeader);
  if (!authResult.ok) {
    return { status: authResult.status, json: authResult.json };
  }

  const { caller } = authResult;
  if (caller.isAdmin) {
    return {
      status: 400,
      json: { error: 'Your admin account already has free unlimited Pavilion Pro access.' },
    };
  }

  const creds = getRazorpayCredentials();
  if (!creds) {
    return {
      status: 503,
      json: {
        error:
          'Razorpay payment gateway is not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to server environment settings.',
      },
    };
  }

  const body = rawBody as { cycle?: unknown } | null | undefined;
  const cycle: RazorpayBillingCycle = body?.cycle === 'yearly' ? 'yearly' : 'monthly';
  const amount = PRO_PRICING_PAISE[cycle];

  try {
    const planId = await resolveRazorpayPlanId(creds, cycle);
    const rzpRes = await fetch('https://api.razorpay.com/v1/subscriptions', {
      method: 'POST',
      headers: {
        Authorization: buildRazorpayAuthHeader(creds.keyId, creds.keySecret),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        plan_id: planId,
        total_count: cycle === 'yearly' ? 10 : 120,
        quantity: 1,
        customer_notify: 1,
        notes: {
          uid: caller.uid,
          email: caller.email || '',
          cycle,
          app: 'Pavilion Scorer',
        },
      }),
    });

    const rzpData = (await rzpRes.json().catch(() => ({}))) as {
      id?: string;
      plan_id?: string;
      status?: string;
      error?: { description?: string; reason?: string };
    };

    if (!rzpRes.ok || !rzpData.id) {
      const desc = sanitizePaymentError(
        rzpData.error?.description || rzpData.error?.reason || `HTTP ${rzpRes.status}`
      );
      console.error('[Razorpay create-subscription] API error:', desc);
      return {
        status: rzpRes.status >= 400 && rzpRes.status < 500 ? 400 : 502,
        json: { error: `Unable to start Razorpay Autopay checkout (${desc}).` },
      };
    }

    return {
      status: 200,
      json: {
        subscriptionId: rzpData.id,
        planId: rzpData.plan_id || planId,
        amount,
        currency: 'INR',
        keyId: creds.keyId,
        cycle,
        prefill: {
          name: caller.name,
          email: caller.email,
        },
      },
    };
  } catch (err) {
    const snippet = sanitizePaymentError(err instanceof Error ? err.message : String(err));
    console.error('[Razorpay create-subscription] Request failed:', snippet);
    return {
      status: 502,
      json: { error: snippet || 'Unable to reach Razorpay servers right now. Please try again.' },
    };
  }
}

export async function handleVerifyRazorpaySubscription(
  rawBody: unknown,
  authHeader?: string | string[]
): Promise<HandlerResponse> {
  const authResult = await verifyFirebaseCaller(authHeader);
  if (!authResult.ok) {
    return { status: authResult.status, json: authResult.json };
  }

  const { caller } = authResult;
  const creds = getRazorpayCredentials();
  if (!creds) {
    return {
      status: 503,
      json: {
        error:
          'Razorpay payment gateway is not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to server environment settings.',
      },
    };
  }

  const body = rawBody as {
    razorpay_subscription_id?: unknown;
    razorpay_payment_id?: unknown;
    razorpay_signature?: unknown;
    cycle?: unknown;
  } | null;

  const subscriptionId =
    typeof body?.razorpay_subscription_id === 'string'
      ? body.razorpay_subscription_id.trim()
      : '';
  const paymentId =
    typeof body?.razorpay_payment_id === 'string' ? body.razorpay_payment_id.trim() : '';
  const signature =
    typeof body?.razorpay_signature === 'string' ? body.razorpay_signature.trim() : '';

  if (
    !/^sub_[A-Za-z0-9]+$/.test(subscriptionId) ||
    !/^pay_[A-Za-z0-9]+$/.test(paymentId) ||
    !/^[0-9a-f]{64}$/i.test(signature)
  ) {
    return {
      status: 400,
      json: { error: 'Invalid Razorpay autopay verification details.' },
    };
  }

  // 1. Cryptographically verify Razorpay subscription HMAC-SHA256 signature:
  //    HMAC_SHA256(razorpay_payment_id + '|' + razorpay_subscription_id, secret)
  const expectedSignature = crypto
    .createHmac('sha256', creds.keySecret)
    .update(`${paymentId}|${subscriptionId}`)
    .digest('hex');

  if (!safeHexEqual(expectedSignature, signature)) {
    return {
      status: 400,
      json: {
        error: 'Autopay signature verification failed. Please contact support if charged.',
      },
    };
  }

  const basicAuth = buildRazorpayAuthHeader(creds.keyId, creds.keySecret);

  try {
    // 2. Verify subscription ownership & payment details directly with Razorpay API
    const [subResult, paymentRes] = await Promise.all([
      fetchRazorpaySubscription(creds, subscriptionId),
      fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
        method: 'GET',
        headers: { Authorization: basicAuth },
      }),
    ]);

    const subData = subResult.data;
    const paymentData = (await paymentRes.json().catch(() => ({}))) as {
      id?: string;
      amount?: number;
      currency?: string;
      status?: string;
    };

    if (!subResult.ok || !paymentRes.ok || !subData.id || !paymentData.id) {
      return {
        status: 502,
        json: { error: 'Unable to confirm autopay status with Razorpay. Please retry.' },
      };
    }

    if (subData.notes?.uid !== caller.uid) {
      return {
        status: 403,
        json: { error: 'This autopay subscription belongs to a different account.' },
      };
    }

    const fallbackCycle: RazorpayBillingCycle = body?.cycle === 'yearly' ? 'yearly' : 'monthly';
    const verifiedCycle = resolveCycleFromSubscription(subData, fallbackCycle);

    if (paymentData.currency !== 'INR') {
      return {
        status: 400,
        json: { error: 'Invalid payment currency for Pavilion Pro autopay.' },
      };
    }

    if (paymentData.status !== 'captured' && paymentData.status !== 'authorized') {
      return {
        status: 400,
        json: {
          error: `Autopay mandate payment is not completed yet (status: ${paymentData.status || 'unknown'}).`,
        },
      };
    }

    if (subData.status !== 'active' && subData.status !== 'authenticated') {
      return {
        status: 400,
        json: {
          error: `Autopay subscription is not active yet (status: ${subData.status || 'unknown'}).`,
        },
      };
    }

    const subscription = buildSubscriptionRecord({
      uid: caller.uid,
      cycle: verifiedCycle,
      subData,
      paymentId,
      fallbackSubscribedAtMs: Date.now(),
      allowFreshCycleFallback: true,
    });

    return {
      status: 200,
      json: { subscription },
    };
  } catch (err) {
    const snippet = sanitizePaymentError(err instanceof Error ? err.message : String(err));
    console.error('[Razorpay verify-subscription] Request failed:', snippet);
    return {
      status: 502,
      json: { error: 'Unable to verify autopay subscription with Razorpay right now. Please try again.' },
    };
  }
}

export async function handleSyncRazorpaySubscription(
  rawBody: unknown,
  authHeader?: string | string[]
): Promise<HandlerResponse> {
  const authResult = await verifyFirebaseCaller(authHeader);
  if (!authResult.ok) {
    return { status: authResult.status, json: authResult.json };
  }

  const { caller } = authResult;
  if (caller.isAdmin) {
    return {
      status: 200,
      json: { subscription: { plan: 'admin', status: 'active' } },
    };
  }

  const creds = getRazorpayCredentials();
  if (!creds) {
    return {
      status: 503,
      json: { error: 'Razorpay payment gateway is not configured on the server.' },
    };
  }

  const body = rawBody as { subscriptionId?: unknown } | null | undefined;
  const existingSub = await fetchUserSubscriptionFields(caller.token, caller.uid);
  const requestedSubId =
    typeof body?.subscriptionId === 'string' && body.subscriptionId.trim()
      ? body.subscriptionId.trim()
      : existingSub?.subscriptionId?.stringValue || '';

  if (!/^sub_[A-Za-z0-9]+$/.test(requestedSubId)) {
    return {
      status: 400,
      json: { error: 'No active Razorpay autopay subscription ID was found for this account.' },
    };
  }

  try {
    const subResult = await fetchRazorpaySubscription(creds, requestedSubId);
    if (!subResult.ok || !subResult.data.id) {
      return {
        status: 502,
        json: { error: 'Unable to fetch subscription status from Razorpay.' },
      };
    }

    if (subResult.data.notes?.uid !== caller.uid) {
      return {
        status: 403,
        json: { error: 'This autopay subscription belongs to a different account.' },
      };
    }

    const cycle = resolveCycleFromSubscription(
      subResult.data,
      existingSub?.billingCycle?.stringValue === 'yearly' ? 'yearly' : 'monthly'
    );
    const existingPaymentId = existingSub?.paymentId?.stringValue || '';
    const paymentId = await resolveLatestPaymentIdForSubscription(
      creds,
      requestedSubId,
      existingPaymentId
    );
    const fallbackSubscribedAtMs = parseFirestoreMillis(existingSub?.subscribedAtMs) || Date.now();

    const subscription = buildSubscriptionRecord({
      uid: caller.uid,
      cycle,
      subData: subResult.data,
      paymentId,
      fallbackSubscribedAtMs,
      allowFreshCycleFallback: false,
    });

    return {
      status: 200,
      json: { subscription },
    };
  } catch (err) {
    const snippet = sanitizePaymentError(err instanceof Error ? err.message : String(err));
    console.error('[Razorpay sync-subscription] Request failed:', snippet);
    return {
      status: 502,
      json: { error: 'Unable to sync Razorpay autopay status right now.' },
    };
  }
}

export async function handleCancelRazorpaySubscription(
  rawBody: unknown,
  authHeader?: string | string[]
): Promise<HandlerResponse> {
  const authResult = await verifyFirebaseCaller(authHeader);
  if (!authResult.ok) {
    return { status: authResult.status, json: authResult.json };
  }

  const { caller } = authResult;
  if (caller.isAdmin) {
    return {
      status: 400,
      json: { error: 'Admin access cannot be canceled.' },
    };
  }

  const creds = getRazorpayCredentials();
  if (!creds) {
    return {
      status: 503,
      json: { error: 'Razorpay payment gateway is not configured on the server.' },
    };
  }

  const body = rawBody as { subscriptionId?: unknown } | null | undefined;
  const existingSub = await fetchUserSubscriptionFields(caller.token, caller.uid);
  const requestedSubId =
    typeof body?.subscriptionId === 'string' && body.subscriptionId.trim()
      ? body.subscriptionId.trim()
      : existingSub?.subscriptionId?.stringValue || '';

  if (!/^sub_[A-Za-z0-9]+$/.test(requestedSubId)) {
    return {
      status: 400,
      json: { error: 'No active Razorpay autopay subscription ID found to cancel.' },
    };
  }

  try {
    const currentResult = await fetchRazorpaySubscription(creds, requestedSubId);
    if (!currentResult.ok || !currentResult.data.id) {
      return {
        status: 502,
        json: { error: 'Unable to locate this autopay subscription on Razorpay.' },
      };
    }

    if (currentResult.data.notes?.uid !== caller.uid) {
      return {
        status: 403,
        json: { error: 'This autopay subscription belongs to a different account.' },
      };
    }

    let finalSubData = currentResult.data;
    const alreadyTerminal =
      currentResult.data.status === 'cancelled' ||
      currentResult.data.status === 'completed' ||
      currentResult.data.status === 'expired';

    if (!alreadyTerminal) {
      const cancelRes = await fetch(
        `https://api.razorpay.com/v1/subscriptions/${encodeURIComponent(requestedSubId)}/cancel`,
        {
          method: 'POST',
          headers: {
            Authorization: buildRazorpayAuthHeader(creds.keyId, creds.keySecret),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ cancel_at_cycle_end: 1 }),
        }
      );

      const cancelledData = (await cancelRes.json().catch(() => ({}))) as RazorpaySubscriptionObject;
      if (!cancelRes.ok) {
        const desc = sanitizePaymentError(
          cancelledData.error?.description ||
            cancelledData.error?.reason ||
            `HTTP ${cancelRes.status}`
        );
        return {
          status: cancelRes.status >= 400 && cancelRes.status < 500 ? 400 : 502,
          json: { error: `Unable to cancel autopay on Razorpay (${desc}).` },
        };
      }
      if (cancelledData.id) {
        finalSubData = cancelledData;
      }
    }

    const cycle = resolveCycleFromSubscription(
      finalSubData,
      existingSub?.billingCycle?.stringValue === 'yearly' ? 'yearly' : 'monthly'
    );
    const existingPaymentId = existingSub?.paymentId?.stringValue || requestedSubId;
    const existingValidUntil = parseFirestoreMillis(existingSub?.validUntilMs);
    const fallbackSubscribedAtMs = parseFirestoreMillis(existingSub?.subscribedAtMs) || Date.now();

    // Ensure validUntilMs preserves remaining paid cycle time if Razorpay returned 0 current_end in test mode
    const patchedSubData: RazorpaySubscriptionObject = {
      ...finalSubData,
      current_end:
        finalSubData.current_end && finalSubData.current_end * 1000 > Date.now()
          ? finalSubData.current_end
          : existingValidUntil > Date.now()
            ? Math.floor(existingValidUntil / 1000)
            : finalSubData.current_end,
    };

    const subscription = buildSubscriptionRecord({
      uid: caller.uid,
      cycle,
      subData: patchedSubData,
      paymentId: existingPaymentId,
      fallbackSubscribedAtMs,
      allowFreshCycleFallback: false,
      forceCancelAtCycleEnd: true,
    });

    return {
      status: 200,
      json: { subscription },
    };
  } catch (err) {
    const snippet = sanitizePaymentError(err instanceof Error ? err.message : String(err));
    console.error('[Razorpay cancel-subscription] Request failed:', snippet);
    return {
      status: 502,
      json: { error: 'Unable to cancel autopay right now. Please try again.' },
    };
  }
}

export async function handleRazorpayWebhook(
  rawBodyText: string,
  signatureHeader: string | string[] | undefined
): Promise<HandlerResponse> {
  const webhookSecret = getWebhookSecret();
  if (!webhookSecret) {
    return {
      status: 503,
      json: { error: 'RAZORPAY_WEBHOOK_SECRET is not configured on this server.' },
    };
  }

  const signature = Array.isArray(signatureHeader)
    ? (signatureHeader[0] || '').trim()
    : typeof signatureHeader === 'string'
      ? signatureHeader.trim()
      : '';

  if (!/^[0-9a-f]{64}$/i.test(signature)) {
    return {
      status: 401,
      json: { error: 'Missing or invalid Razorpay webhook signature.' },
    };
  }

  const expectedSignature = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBodyText)
    .digest('hex');

  if (!safeHexEqual(expectedSignature, signature)) {
    return {
      status: 401,
      json: { error: 'Razorpay webhook signature verification failed.' },
    };
  }

  let parsed: {
    event?: unknown;
    payload?: {
      subscription?: {
        entity?: {
          id?: unknown;
          status?: unknown;
        };
      };
    };
  } = {};
  try {
    parsed = JSON.parse(rawBodyText) as typeof parsed;
  } catch {
    return {
      status: 400,
      json: { error: 'Malformed webhook JSON payload.' },
    };
  }

  const eventName = typeof parsed.event === 'string' ? parsed.event.slice(0, 64) : 'unknown';
  const subEntity = parsed.payload?.subscription?.entity;
  const subId = typeof subEntity?.id === 'string' ? subEntity.id.slice(0, 48) : '';
  const subStatus = typeof subEntity?.status === 'string' ? subEntity.status.slice(0, 32) : '';

  console.info('[Razorpay webhook] Verified event:', eventName, subId ? `sub=${subId}` : '', subStatus);

  return {
    status: 200,
    json: {
      received: true,
      event: eventName,
    },
  };
}

// Legacy one-time Order handlers retained for backward compatibility with older orders
export async function handleCreateRazorpayOrder(
  rawBody: unknown,
  authHeader?: string | string[]
): Promise<HandlerResponse> {
  const authResult = await verifyFirebaseCaller(authHeader);
  if (!authResult.ok) {
    return { status: authResult.status, json: authResult.json };
  }

  const { caller } = authResult;
  if (caller.isAdmin) {
    return {
      status: 400,
      json: { error: 'Your admin account already has free unlimited Pavilion Pro access.' },
    };
  }

  const creds = getRazorpayCredentials();
  if (!creds) {
    return {
      status: 503,
      json: {
        error:
          'Razorpay payment gateway is not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to server environment settings.',
      },
    };
  }

  const body = rawBody as { cycle?: unknown } | null | undefined;
  const cycle: RazorpayBillingCycle = body?.cycle === 'yearly' ? 'yearly' : 'monthly';
  const amount = PRO_PRICING_PAISE[cycle];

  const receipt = `pav_${caller.uid.slice(0, 14)}_${Date.now().toString(36)}`.slice(0, 40);

  try {
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: buildRazorpayAuthHeader(creds.keyId, creds.keySecret),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount,
        currency: 'INR',
        receipt,
        notes: {
          uid: caller.uid,
          email: caller.email || '',
          cycle,
          app: 'Pavilion Scorer',
        },
      }),
    });

    const rzpData = (await rzpRes.json().catch(() => ({}))) as {
      id?: string;
      amount?: number;
      currency?: string;
      error?: { description?: string; reason?: string };
    };

    if (!rzpRes.ok || !rzpData.id) {
      const desc = sanitizePaymentError(
        rzpData.error?.description || rzpData.error?.reason || `HTTP ${rzpRes.status}`
      );
      console.error('[Razorpay create-order] API error:', desc);
      return {
        status: rzpRes.status >= 400 && rzpRes.status < 500 ? 400 : 502,
        json: { error: `Unable to start Razorpay checkout (${desc}).` },
      };
    }

    return {
      status: 200,
      json: {
        orderId: rzpData.id,
        amount: rzpData.amount ?? amount,
        currency: rzpData.currency ?? 'INR',
        keyId: creds.keyId,
        cycle,
        prefill: {
          name: caller.name,
          email: caller.email,
        },
      },
    };
  } catch (err) {
    const snippet = sanitizePaymentError(err instanceof Error ? err.message : String(err));
    console.error('[Razorpay create-order] Request failed:', snippet);
    return {
      status: 502,
      json: { error: 'Unable to reach Razorpay servers right now. Please try again.' },
    };
  }
}

export async function handleVerifyRazorpayPayment(
  rawBody: unknown,
  authHeader?: string | string[]
): Promise<HandlerResponse> {
  const authResult = await verifyFirebaseCaller(authHeader);
  if (!authResult.ok) {
    return { status: authResult.status, json: authResult.json };
  }

  const { caller } = authResult;
  const creds = getRazorpayCredentials();
  if (!creds) {
    return {
      status: 503,
      json: {
        error:
          'Razorpay payment gateway is not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to server environment settings.',
      },
    };
  }

  const body = rawBody as {
    razorpay_order_id?: unknown;
    razorpay_payment_id?: unknown;
    razorpay_signature?: unknown;
    cycle?: unknown;
  } | null;

  const orderId = typeof body?.razorpay_order_id === 'string' ? body.razorpay_order_id.trim() : '';
  const paymentId =
    typeof body?.razorpay_payment_id === 'string' ? body.razorpay_payment_id.trim() : '';
  const signature =
    typeof body?.razorpay_signature === 'string' ? body.razorpay_signature.trim() : '';

  if (
    !/^order_[A-Za-z0-9]+$/.test(orderId) ||
    !/^pay_[A-Za-z0-9]+$/.test(paymentId) ||
    !/^[0-9a-f]{64}$/i.test(signature)
  ) {
    return {
      status: 400,
      json: { error: 'Invalid Razorpay payment verification details.' },
    };
  }

  const expectedSignature = crypto
    .createHmac('sha256', creds.keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  if (!safeHexEqual(expectedSignature, signature)) {
    return {
      status: 400,
      json: { error: 'Payment signature verification failed. Please contact support if charged.' },
    };
  }

  const basicAuth = buildRazorpayAuthHeader(creds.keyId, creds.keySecret);

  try {
    const [orderRes, paymentRes] = await Promise.all([
      fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}`, {
        method: 'GET',
        headers: { Authorization: basicAuth },
      }),
      fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
        method: 'GET',
        headers: { Authorization: basicAuth },
      }),
    ]);

    const orderData = (await orderRes.json().catch(() => ({}))) as {
      id?: string;
      amount?: number;
      currency?: string;
      notes?: { uid?: string; cycle?: string };
    };
    const paymentData = (await paymentRes.json().catch(() => ({}))) as {
      id?: string;
      order_id?: string;
      amount?: number;
      currency?: string;
      status?: string;
    };

    if (!orderRes.ok || !paymentRes.ok || !orderData.id || !paymentData.id) {
      return {
        status: 502,
        json: { error: 'Unable to confirm payment status with Razorpay. Please retry.' },
      };
    }

    if (orderData.notes?.uid !== caller.uid) {
      return {
        status: 403,
        json: { error: 'This payment order belongs to a different account.' },
      };
    }

    if (paymentData.order_id !== orderId) {
      return {
        status: 400,
        json: { error: 'Payment ID does not match the created order.' },
      };
    }

    const verifiedCycle: RazorpayBillingCycle =
      orderData.notes?.cycle === 'yearly'
        ? 'yearly'
        : orderData.notes?.cycle === 'monthly'
          ? 'monthly'
          : body?.cycle === 'yearly'
            ? 'yearly'
            : 'monthly';

    const expectedAmount = PRO_PRICING_PAISE[verifiedCycle];

    if (
      paymentData.currency !== 'INR' ||
      paymentData.amount !== expectedAmount ||
      orderData.amount !== expectedAmount
    ) {
      return {
        status: 400,
        json: { error: 'Paid amount does not match the selected Pavilion Pro plan.' },
      };
    }

    let finalStatus = paymentData.status;
    if (finalStatus === 'authorized') {
      const captureRes = await fetch(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/capture`,
        {
          method: 'POST',
          headers: {
            Authorization: basicAuth,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ amount: expectedAmount, currency: 'INR' }),
        }
      );
      if (captureRes.ok) {
        const captured = (await captureRes.json().catch(() => ({}))) as { status?: string };
        finalStatus = captured.status || 'captured';
      }
    }

    if (finalStatus !== 'captured') {
      return {
        status: 400,
        json: { error: `Payment is not completed yet (status: ${finalStatus || 'unknown'}).` },
      };
    }

    const now = Date.now();
    let existingValidUntil = 0;
    const currentSub = await fetchUserSubscriptionFields(caller.token, caller.uid);
    if (currentSub?.plan?.stringValue === 'pro' && currentSub?.status?.stringValue === 'active') {
      existingValidUntil = parseFirestoreMillis(currentSub.validUntilMs);
    }

    const baseTime = existingValidUntil > now ? existingValidUntil : now;
    const durationDays = verifiedCycle === 'yearly' ? 365 : 30;
    const validUntilMs = baseTime + durationDays * MS_PER_DAY;

    const proof = mintSubscriptionProof({
      uid: caller.uid,
      plan: 'pro',
      billingCycle: verifiedCycle,
      validUntilMs,
      paymentId,
      orderId,
    });

    return {
      status: 200,
      json: {
        subscription: {
          plan: 'pro',
          status: 'active',
          billingCycle: verifiedCycle,
          validUntilMs,
          subscribedAtMs: now,
          orderId,
          paymentId,
          proof,
          autoRenew: false,
          cancelAtCycleEnd: false,
        },
      },
    };
  } catch (err) {
    const snippet = sanitizePaymentError(err instanceof Error ? err.message : String(err));
    console.error('[Razorpay verify-payment] Request failed:', snippet);
    return {
      status: 502,
      json: { error: 'Unable to verify payment with Razorpay right now. Please try again.' },
    };
  }
}
