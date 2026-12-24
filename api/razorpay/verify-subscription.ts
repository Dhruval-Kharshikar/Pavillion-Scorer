import {
  handleVerifyRazorpaySubscription,
  parseJsonBody,
  sanitizePaymentError,
} from '../_razorpayHandlers.js';

interface ServerlessReq {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}

interface ServerlessRes {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => ServerlessRes;
  json: (data: Record<string, unknown>) => void;
}

export default async function handler(req: ServerlessReq, res: ServerlessRes): Promise<void> {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const parsed = parseJsonBody(req.body);
    if (!parsed.ok) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }

    const result = await handleVerifyRazorpaySubscription(parsed.body, req.headers?.authorization);
    res.status(result.status).json(result.json);
  } catch (err) {
    const snippet = sanitizePaymentError(err instanceof Error ? err.message : String(err));
    console.error('[/api/razorpay/verify-subscription] Unexpected handler error:', snippet);
    res.status(500).json({
      error: `Autopay verification endpoint error (500${snippet ? `: ${snippet}` : ''}).`,
    });
  }
}
