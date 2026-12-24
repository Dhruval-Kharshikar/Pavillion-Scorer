import { handleRazorpayWebhook, sanitizePaymentError } from '../_razorpayHandlers.js';

export const config = {
  api: {
    bodyParser: false,
  },
};

interface ServerlessReq {
  method?: string;
  body?: unknown;
  rawBody?: unknown;
  headers?: Record<string, string | string[] | undefined>;
  on?: (event: string, listener: (chunk: unknown) => void) => void;
}

interface ServerlessRes {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => ServerlessRes;
  json: (data: Record<string, unknown>) => void;
}

async function readRawRequestBody(req: ServerlessReq): Promise<string> {
  if (typeof Buffer !== 'undefined' && Buffer.isBuffer(req.rawBody)) {
    return req.rawBody.toString('utf8');
  }
  if (typeof req.rawBody === 'string') {
    return req.rawBody;
  }
  if (typeof Buffer !== 'undefined' && Buffer.isBuffer(req.body)) {
    return req.body.toString('utf8');
  }
  if (typeof req.body === 'string') {
    return req.body;
  }
  if (req.body && typeof req.body === 'object') {
    return JSON.stringify(req.body);
  }
  if (typeof req.on === 'function') {
    return await new Promise<string>((resolve, reject) => {
      const chunks: Buffer[] = [];
      let totalBytes = 0;
      const onFn = req.on!;
      onFn('data', (chunk: unknown) => {
        const buf =
          typeof Buffer !== 'undefined' && Buffer.isBuffer(chunk)
            ? chunk
            : Buffer.from(String(chunk));
        totalBytes += buf.length;
        if (totalBytes > 262144) {
          reject(new Error('Webhook payload too large.'));
          return;
        }
        chunks.push(buf);
      });
      onFn('end', () => {
        resolve(Buffer.concat(chunks).toString('utf8'));
      });
      onFn('error', (err: unknown) => {
        reject(err instanceof Error ? err : new Error(String(err)));
      });
    });
  }
  return '';
}

export default async function handler(req: ServerlessReq, res: ServerlessRes): Promise<void> {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const rawBodyText = await readRawRequestBody(req);
    const sigHeader =
      req.headers?.['x-razorpay-signature'] ?? req.headers?.['X-Razorpay-Signature'];

    const result = await handleRazorpayWebhook(rawBodyText, sigHeader);
    res.status(result.status).json(result.json);
  } catch (err) {
    const snippet = sanitizePaymentError(err instanceof Error ? err.message : String(err));
    console.error('[/api/razorpay/webhook] Unexpected handler error:', snippet);
    res.status(500).json({
      error: `Webhook endpoint error (500${snippet ? `: ${snippet}` : ''}).`,
    });
  }
}
