import { GoogleGenAI } from '@google/genai';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export const COMMENTARY_MODEL = 'gemini-3.5-flash-lite';
const MAX_COMMENTARY_LENGTH = 600;
const MAX_PROMPT_JSON_LENGTH = 16000;
const DEFAULT_FIREBASE_PROJECT_ID = 'decoded-manifest-8drm3';
const DEFAULT_ADMIN_EMAILS = ['dhruval.kharshikar1@gmail.com'];

export const ALLOWED_LANGUAGES = new Set([
  'English',
  'Hinglish',
  'Hindi',
  'Marathi',
  'Gujarati',
  'Bengali',
  'Tamil',
  'Telugu',
  'Kannada',
  'Malayalam',
  'Punjabi',
  'Odia',
  'Assamese',
  'Urdu',
  'Sanskrit',
  'Konkani',
  'Maithili',
  'Dogri',
  'Bodo',
  'Kashmiri',
  'Manipuri',
  'Nepali',
  'Santali',
  'Sindhi',
]);

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey = '';

function getFirebaseAdminApp() {
  const projectId = (process.env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID).trim();
  return getApps().length > 0 ? getApp() : initializeApp({ projectId });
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

const DEFAULT_FIRESTORE_DATABASE_ID = 'ai-studio-d8d45eae-25e9-4003-8f08-38c0ec8d935d';

async function checkUserProSubscription(token: string, uid: string): Promise<boolean> {
  const projectId = (process.env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID).trim();
  const databaseId = (process.env.FIRESTORE_DATABASE_ID || DEFAULT_FIRESTORE_DATABASE_ID).trim();
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${databaseId}/documents/users/${uid}`;

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!res.ok) {
      return false;
    }

    const docData = (await res.json()) as {
      fields?: {
        subscription?: {
          mapValue?: {
            fields?: {
              plan?: { stringValue?: string };
              status?: { stringValue?: string };
              validUntilMs?: { integerValue?: string | number };
            };
          };
        };
      };
    };

    const subFields = docData?.fields?.subscription?.mapValue?.fields;
    if (!subFields) return false;

    const plan = subFields.plan?.stringValue;
    const status = subFields.status?.stringValue;
    const rawValidUntil = subFields.validUntilMs?.integerValue;
    const validUntilMs =
      typeof rawValidUntil === 'string'
        ? parseInt(rawValidUntil, 10)
        : typeof rawValidUntil === 'number'
          ? rawValidUntil
          : 0;

    if (plan === 'admin') return true;
    if (plan === 'pro' && status === 'active') {
      if (validUntilMs > 0 && validUntilMs < Date.now()) {
        return false;
      }
      return true;
    }
    return false;
  } catch (err) {
    console.warn('[AI Auth] Failed to check user subscription via Firestore:', err);
    return false;
  }
}

async function verifyAdminOrProRequest(
  authHeader: string | string[] | undefined
): Promise<
  | { ok: true; plan: 'admin' | 'pro' }
  | { ok: false; status: number; json: Record<string, unknown> }
> {
  const token = extractBearerToken(authHeader);
  if (!token) {
    return {
      ok: false,
      status: 401,
      json: {
        error: 'Please sign in to access Pavilion Pro AI features.',
        code: 'AUTH_REQUIRED',
      },
    };
  }

  try {
    const decoded = await getAuth(getFirebaseAdminApp()).verifyIdToken(token);
    const email = typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : '';

    // 1. Admin account has lifetime free unlimited access
    if (decoded.email_verified && email && getAdminEmailSet().has(email)) {
      return { ok: true, plan: 'admin' };
    }

    // 2. Check active Pavilion Pro subscription
    const isPro = await checkUserProSubscription(token, decoded.uid);
    if (isPro) {
      return { ok: true, plan: 'pro' };
    }

    return {
      ok: false,
      status: 403,
      json: {
        error: 'Pavilion Pro subscription required. Upgrade to unlock AI Commentary and MVP ratings.',
        code: 'SUBSCRIPTION_REQUIRED',
      },
    };
  } catch (err) {
    const snippet = sanitizeErrorSnippet(err instanceof Error ? err.message : String(err));
    console.warn('[AI Auth] ID token verification failed:', snippet);
    return {
      ok: false,
      status: 401,
      json: { error: 'Your sign-in session expired or is invalid. Please sign in again.' },
    };
  }
}

function getNormalizedApiKey(): string {
  return (process.env.GEMINI_API_KEY || '').trim().replace(/^["']|["']$/g, '');
}

function getAiClient(): GoogleGenAI {
  const apiKey = getNormalizedApiKey();
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedApiKey = apiKey;
  }
  return cachedClient;
}

export function sanitizeErrorSnippet(message: string): string {
  return message
    .replace(/AIza[0-9A-Za-z\-_]{10,}/g, '[redacted]')
    .replace(/sk-[0-9A-Za-z\-_]{10,}/g, '[redacted]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
}

export function parseServerlessBody(rawBody: unknown): { ok: true; body: unknown } | { ok: false } {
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

function parseJsonObjectFromModel(rawText: string): Record<string, unknown> {
  const stripped = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    const parsed = JSON.parse(stripped) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Fall through to first-object extraction
  }
  const start = stripped.indexOf('{');
  const end = stripped.lastIndexOf('}');
  if (start >= 0 && end > start) {
    const parsed = JSON.parse(stripped.slice(start, end + 1)) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  }
  throw new SyntaxError('Model did not return a valid JSON object.');
}

const COMMENTARY_SYSTEM_INSTRUCTION = `You are a playful, witty, friendly cricket commentator writing lively banter-style live commentary for Pavilion Scorer.

Strict rules:
- Write 1 to 2 fun, punchy, warm banter sentences (under 40 words total). On big milestones, wickets, or hat-tricks, you may write up to 2–3 sentences (under 60 words total).
- Tone: lighthearted, enthusiastic, friendly club-cricket banter — tease gently, celebrate big hits and cheeky singles, laugh about wides or tense moments, and keep it clean and encouraging.
- STATS RULE (very important):
  - When "statSpotlights" is EMPTY (routine ball), DO NOT recite stats, averages, strike rates, economies, innings counts, run rates, or career numbers. Just react playfully to the ball outcome and match score vibe!
  - When "statSpotlights" has items (milestone, crucial moment, or fun random quirk), weave those EXACT verified facts naturally into your playful banter. Never invent, alter, extrapolate, or guess any other number, date, streak, or record.
- NEVER describe, mention, or guess the shot played by the batter (e.g., cover drive, pull, hook, cut, sweep, flick, slog, lofted shot, edge, defense, gap, boundary direction, or fielder diving) OR the type/line/length/movement/pace of the delivery bowled by the bowler (e.g., yorker, bouncer, full toss, short ball, good length, slower ball, cutter, inswinger, outswinger, googly, doosra, outside off, on middle/leg, seam, swing, spin, turn, or speed). Stick strictly to the recorded outcome (runs, extra, wicket/dismissal type), players involved, and any provided statSpotlights.
- Do NOT use markdown formatting, bullet points, quotes around the whole response, hashtags, emojis, or meta labels like "Commentary:".
- Vary your openers so consecutive balls sound spontaneous and human, never repetitive.
- Return plain text only.`;

const MVP_SYSTEM_INSTRUCTION = `You are a sharp cricket match analyst assigning football-style player ratings out of 10.0 (like FotMob/Sofascore) for Pavilion Scorer.

Rules:
- Rate every provided player fairly from 2.0 to 10.0 (1 decimal place) using their exact batting, bowling, and fielding stats plus the match context.
- 6.0 is neutral/average. Great performances (big runs, fast SR relative to format, wickets, tight economy, maidens, dot-ball pressure, catches, run-outs, stumpings) push ratings up toward 8.0–10.0. Poor performances (ducks, slow knocks, expensive spells, wicketless overs, excess wides/no-balls) push ratings down toward 2.0–5.5.
- Stay close to each player's baseRating (usually within ±0.8), adjusting thoughtfully for match context (chasing pressure, format, all-round impact, winning contribution).
- Never invent any stat, shot type, or delivery type that is not in the input.
- Keep each verdict to 3–6 crisp words (plain text, no emojis).
- Keep mvpReason to 1–2 concise sentences explaining why the top player earned MVP using only the provided numbers.`;

const MVP_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    mvpKey: { type: 'string', description: 'Exact key of the overall Player of the Match.' },
    mvpName: { type: 'string', description: 'Name of the overall Player of the Match.' },
    mvpReason: { type: 'string', description: '1-2 concise sentences explaining why they won MVP.' },
    ratings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          key: { type: 'string', description: 'Exact player key from input.' },
          aiRating: { type: 'number', description: 'Player rating out of 10.0 (2.0 to 10.0).' },
          verdict: { type: 'string', description: '3-6 word summary of performance.' },
        },
        required: ['key', 'aiRating', 'verdict'],
      },
    },
  },
  required: ['mvpKey', 'mvpName', 'mvpReason', 'ratings'],
};

interface MvpAiResponse {
  mvpKey: string;
  mvpName: string;
  mvpReason: string;
  ratings: Array<{ key: string; aiRating: number; verdict: string }>;
}

export interface ApiHandlerResult {
  status: number;
  json: Record<string, unknown>;
}

function extractErrorStatus(err: unknown): { status: number; message: string } {
  const errObj = err as { status?: number; statusCode?: number; code?: number | string; message?: string };
  const rawStatus =
    typeof errObj?.status === 'number'
      ? errObj.status
      : typeof errObj?.statusCode === 'number'
        ? errObj.statusCode
        : typeof errObj?.code === 'number'
          ? errObj.code
          : 500;
  const status = rawStatus >= 400 && rawStatus <= 599 ? rawStatus : 500;
  const rawMessage =
    typeof errObj?.message === 'string'
      ? errObj.message
      : 'Unable to complete AI request right now.';
  return { status, message: rawMessage };
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 502 || status === 503 || status === 504;
}

async function generateCommentaryText(factsJson: string, language: string): Promise<string> {
  const ai = getAiClient();
  const maxAttempts = 2;
  let lastError: unknown;

  const languageDirective =
    language === 'Hinglish'
      ? 'LANGUAGE: Write strictly in Hinglish (natural conversational Hindi mixed with everyday English cricket words, written in Roman/Latin alphabet only—never Devanagari).'
      : language === 'English'
        ? 'LANGUAGE: Write in natural English.'
        : `LANGUAGE: Write strictly in natural ${language} using its standard native script (you may keep player names and numbers clearly readable).`;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model: COMMENTARY_MODEL,
        input: `${languageDirective}\nWrite live playful banter commentary for this delivery:\n${factsJson}`,
        system_instruction: COMMENTARY_SYSTEM_INSTRUCTION,
        generation_config: {
          thinking_level: 'minimal',
        },
        store: false,
      });

      const rawText = (interaction.output_text ?? '').trim();
      if (!rawText) {
        throw new Error('Model returned an empty commentary line.');
      }

      const cleaned = rawText
        .replace(/^["'`]+|["'`]+$/g, '')
        .replace(/\s+/g, ' ')
        .trim();

      return cleaned.slice(0, MAX_COMMENTARY_LENGTH);
    } catch (err) {
      lastError = err;
      const { status } = extractErrorStatus(err);
      if (attempt < maxAttempts && isRetryableStatus(status)) {
        await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
        continue;
      }
      throw err;
    }
  }

  throw lastError ?? new Error('Unable to generate AI commentary.');
}

async function generateMvpRatings(
  payloadJson: string,
  allowedKeys: Set<string>
): Promise<MvpAiResponse> {
  const ai = getAiClient();
  const maxAttempts = 2;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model: COMMENTARY_MODEL,
        input: `Evaluate all players and pick the Match MVP from these verified stats:\n${payloadJson}`,
        system_instruction: MVP_SYSTEM_INSTRUCTION,
        generation_config: {
          thinking_level: 'minimal',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: MVP_RESPONSE_SCHEMA,
        },
        store: false,
      });

      const rawText = (interaction.output_text ?? '').trim();
      if (!rawText) {
        throw new Error('Model returned an empty MVP analysis.');
      }

      const parsed = parseJsonObjectFromModel(rawText) as Partial<MvpAiResponse>;
      const rawRatings = Array.isArray(parsed.ratings) ? parsed.ratings : [];
      const sanitizedRatings = rawRatings
        .filter(
          (r): r is { key: string; aiRating: number; verdict: string } =>
            Boolean(r) &&
            typeof r.key === 'string' &&
            allowedKeys.has(r.key) &&
            typeof r.aiRating === 'number' &&
            Number.isFinite(r.aiRating)
        )
        .map((r) => ({
          key: r.key,
          aiRating: Math.round(Math.max(2.0, Math.min(10.0, r.aiRating)) * 10) / 10,
          verdict:
            typeof r.verdict === 'string'
              ? r.verdict.replace(/\s+/g, ' ').trim().slice(0, 80)
              : '',
        }));

      if (sanitizedRatings.length === 0) {
        throw new SyntaxError('Model returned no valid player ratings.');
      }

      const topKey =
        typeof parsed.mvpKey === 'string' && allowedKeys.has(parsed.mvpKey)
          ? parsed.mvpKey
          : (sanitizedRatings.slice().sort((a, b) => b.aiRating - a.aiRating)[0]?.key ?? '');

      return {
        mvpKey: topKey,
        mvpName:
          typeof parsed.mvpName === 'string'
            ? parsed.mvpName.replace(/\s+/g, ' ').trim().slice(0, 80)
            : '',
        mvpReason:
          typeof parsed.mvpReason === 'string'
            ? parsed.mvpReason.replace(/\s+/g, ' ').trim().slice(0, 320)
            : '',
        ratings: sanitizedRatings,
      };
    } catch (err) {
      lastError = err;
      const { status } = extractErrorStatus(err);
      const isParseError = err instanceof SyntaxError;
      if (attempt < maxAttempts && (isRetryableStatus(status) || isParseError)) {
        await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
        continue;
      }
      throw err;
    }
  }

  throw lastError ?? new Error('Unable to generate AI MVP ratings.');
}

export async function handleCommentaryRequest(
  rawBody: unknown,
  authHeader?: string | string[]
): Promise<ApiHandlerResult> {
  const authCheck = await verifyAdminOrProRequest(authHeader);
  if (!authCheck.ok) {
    return { status: authCheck.status, json: authCheck.json };
  }

  if (!getNormalizedApiKey()) {
    return {
      status: 503,
      json: {
        error: 'Gemini API key is not configured. Check your key in environment settings.',
      },
    };
  }

  const body = rawBody as { facts?: unknown; language?: unknown } | null | undefined;
  if (
    !body ||
    typeof body !== 'object' ||
    !body.facts ||
    typeof body.facts !== 'object' ||
    Array.isArray(body.facts)
  ) {
    return {
      status: 400,
      json: { error: 'Invalid commentary request: expected a facts object.' },
    };
  }

  const rawLanguage = typeof body.language === 'string' ? body.language.trim() : 'English';
  const language = ALLOWED_LANGUAGES.has(rawLanguage) ? rawLanguage : 'English';

  let factsJson: string;
  try {
    factsJson = JSON.stringify(body.facts);
  } catch {
    return { status: 400, json: { error: 'Invalid commentary facts payload.' } };
  }

  if (factsJson.length > MAX_PROMPT_JSON_LENGTH) {
    return {
      status: 400,
      json: { error: 'Commentary facts payload exceeds allowed size.' },
    };
  }

  try {
    const text = await generateCommentaryText(factsJson, language);
    return { status: 200, json: { text } };
  } catch (err) {
    const { status, message } = extractErrorStatus(err);
    if (status === 403 || message.includes('API_KEY_INVALID')) {
      return {
        status,
        json: { error: 'API key rejected. Please check your GEMINI_API_KEY setting.' },
      };
    }
    if (status === 429 || message.includes('RESOURCE_EXHAUSTED')) {
      return {
        status: 429,
        json: {
          error: 'AI commentary rate limit reached. Pause auto-commentary or retry shortly.',
        },
      };
    }
    console.error('[/api/commentary] Gemini call failed:', message);
    const snippet = sanitizeErrorSnippet(message);
    return {
      status: status >= 500 ? 502 : status,
      json: {
        error:
          status === 404
            ? `AI model not found on this API key (${status}). Check your key and model access.`
            : status === 503 || status === 504 || status === 502
              ? 'AI commentary service is temporarily busy. Tap Retry to try again.'
              : `Unable to generate AI commentary (${status}${snippet ? `: ${snippet}` : ''}).`,
      },
    };
  }
}

export async function handleMvpRequest(
  rawBody: unknown,
  authHeader?: string | string[]
): Promise<ApiHandlerResult> {
  const authCheck = await verifyAdminOrProRequest(authHeader);
  if (!authCheck.ok) {
    return { status: authCheck.status, json: authCheck.json };
  }

  if (!getNormalizedApiKey()) {
    return {
      status: 503,
      json: {
        error: 'Gemini API key is not configured. Check your key in environment settings.',
      },
    };
  }

  const body = rawBody as { matchContext?: unknown; players?: unknown } | null | undefined;
  if (
    !body ||
    typeof body !== 'object' ||
    !body.matchContext ||
    typeof body.matchContext !== 'object' ||
    !Array.isArray(body.players) ||
    body.players.length === 0 ||
    body.players.length > 44
  ) {
    return { status: 400, json: { error: 'Invalid MVP request payload.' } };
  }

  const allowedKeys = new Set<string>();
  for (const p of body.players) {
    if (p && typeof p === 'object' && typeof (p as { key?: unknown }).key === 'string') {
      allowedKeys.add((p as { key: string }).key);
    }
  }
  if (allowedKeys.size === 0) {
    return { status: 400, json: { error: 'No valid players provided for MVP rating.' } };
  }

  let payloadJson: string;
  try {
    payloadJson = JSON.stringify({
      matchContext: body.matchContext,
      players: body.players,
    });
  } catch {
    return { status: 400, json: { error: 'Unable to encode MVP payload.' } };
  }

  if (payloadJson.length > MAX_PROMPT_JSON_LENGTH) {
    return { status: 400, json: { error: 'MVP payload exceeds allowed size.' } };
  }

  try {
    const result = await generateMvpRatings(payloadJson, allowedKeys);
    return { status: 200, json: result as unknown as Record<string, unknown> };
  } catch (err) {
    const { status, message } = extractErrorStatus(err);
    if (status === 403 || message.includes('API_KEY_INVALID')) {
      return {
        status,
        json: { error: 'API key rejected. Please check your GEMINI_API_KEY setting.' },
      };
    }
    if (status === 429 || message.includes('RESOURCE_EXHAUSTED')) {
      return {
        status: 429,
        json: { error: 'AI MVP rate limit reached. Try again in a moment.' },
      };
    }
    console.error('[/api/mvp] Gemini call failed:', message);
    const snippet = sanitizeErrorSnippet(message);
    return {
      status: status >= 500 ? 502 : status,
      json: {
        error:
          err instanceof SyntaxError
            ? 'AI returned an unreadable MVP response. Tap Refresh AI to retry.'
            : status === 404
              ? `AI model not found on this API key (${status}). Check your key and model access.`
              : status === 503 || status === 504 || status === 502
                ? 'AI MVP service is temporarily busy. Tap Refresh AI to retry.'
                : `Unable to generate AI MVP ratings (${status}${snippet ? `: ${snippet}` : ''}).`,
      },
    };
  }
}
