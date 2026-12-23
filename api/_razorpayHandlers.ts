import crypto from 'node:crypto';

const DEFAULT_FIREBASE_PROJECT_ID = 'decoded-manifest-8drm3';
const DEFAULT_FIRESTORE_DATABASE_ID = 'ai-studio-d8d45eae-25e9-4003-8f08-38c0ec8d935d';
const DEFAULT_ADMIN_EMAILS = ['dhruval.kharshikar1@gmail.com'];
const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const CLOCK_SKEW_SECONDS = 300;

const PRO_PRICING_PAISE = {
  monthly: 14900, // ₹149
  yearly: 119900, // ₹1,199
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

function getRazorpayCredentials(): { keyId: string; keySecret: string } | null {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim().replace(/^["']|["']$/g, '');
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim().replace(/^["']|["']$/g, '');
  if (!keyId || !keySecret) return null;
  return { keyId, keySecret };
}

function getSubscriptionSigningSecret(): string {
  const custom = (process.env.SUBSCRIPTION_SECRET || '').trim().replace(/^["']|["']$/g, '');
  if (custom) return custom;
  const rzpSecret = (process.env.RAZORPAY_KEY_SECRET || '').trim().replace(/^["']|["']$/g, '');
  return rzpSecret;
}

function safeHexEqual(aHex: string, bHex: string): boolean {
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
  orderId: string;
}): string {
  return `${params.uid}:${params.plan}:${params.billingCycle}:${params.validUntilMs}:${params.paymentId}:${params.orderId}`;
}

export function mintSubscriptionProof(params: {
  uid: string;
  plan: 'pro';
  billingCycle: RazorpayBillingCycle;
  validUntilMs: number;
  paymentId: string;
  orderId: string;
}): string {
  const secret = getSubscriptionSigningSecret();
  if (!secret) {
    throw new Error('Subscription signing secret is not configured.');
  }
  const message = buildSubscriptionPayloadString(params);
  return crypto.createHmac('sha256', secret).update(message).digest('hex');
}

export function verifySubscriptionProof(params: {
  uid: string;
  plan: 'pro';
  billingCycle: RazorpayBillingCycle;
  validUntilMs: number;
  paymentId: string;
  orderId: string;
  proof: string;
}): boolean {
  const secret = getSubscriptionSigningSecret();
  if (!secret || !params.proof) return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(buildSubscriptionPayloadString(params))
    .digest('hex');
  return safeHexEqual(expected, params.proof);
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
  orderId?: { stringValue?: string };
  paymentId?: { stringValue?: string };
  proof?: { stringValue?: string };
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
    const paymentId = subFields.paymentId?.stringValue || '';
    const proof = subFields.proof?.stringValue || '';

    if (
      plan === 'pro' &&
      status === 'active' &&
      (billingCycle === 'monthly' || billingCycle === 'yearly') &&
      validUntilMs > Date.now() &&
      orderId &&
      paymentId &&
      verifySubscriptionProof({
        uid: caller.uid,
        plan: 'pro',
        billingCycle,
        validUntilMs,
        paymentId,
        orderId,
        proof,
      })
    ) {
      return { ok: true, plan: 'pro', uid: caller.uid };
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

function buildRazorpayAuthHeader(keyId: string, keySecret: string): string {
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
}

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

  // 1. Cryptographically verify Razorpay HMAC-SHA256 checkout signature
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
    // 2. Verify order ownership & payment status directly with Razorpay API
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

    // 3. Extend from active expiry if valid, else start fresh from now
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
