import 'dotenv/config';
import express, { Request, Response } from 'express';
import fs from 'fs';
import module from 'node:module';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { createServer as createViteServer } from 'vite';

// Allow Node 22 native TS execution (`node server.ts`) to resolve Vercel-style `.js` sibling imports inside `/api/*`
if (typeof module.registerHooks === 'function') {
  module.registerHooks({
    resolve(specifier, context, nextResolve) {
      if (
        (specifier.startsWith('./') || specifier.startsWith('../')) &&
        specifier.endsWith('.js') &&
        context.parentURL
      ) {
        const parentPath = fileURLToPath(context.parentURL);
        const targetJs = path.resolve(path.dirname(parentPath), specifier);
        if (!fs.existsSync(targetJs)) {
          const targetTs = targetJs.replace(/\.js$/, '.ts');
          if (fs.existsSync(targetTs)) {
            return {
              url: pathToFileURL(targetTs).href,
              shortCircuit: true,
            };
          }
        }
      }
      return nextResolve(specifier, context);
    },
  });
}

const PORT = 3000;

async function startServer() {
  const [
    { handleCommentaryRequest, handleMvpRequest, sanitizeErrorSnippet },
    {
      handleCancelRazorpaySubscription,
      handleCreateRazorpayOrder,
      handleCreateRazorpaySubscription,
      handleRazorpayWebhook,
      handleSyncRazorpaySubscription,
      handleVerifyRazorpayPayment,
      handleVerifyRazorpaySubscription,
      sanitizePaymentError,
    },
  ] = await Promise.all([
    import('./api/_aiHandlers.ts'),
    import('./api/_razorpayHandlers.ts'),
  ]);

  const app = express();
  app.disable('x-powered-by');

  // Webhook route MUST receive unparsed raw JSON bytes for exact Razorpay HMAC verification
  app.post(
    '/api/razorpay/webhook',
    express.raw({ type: 'application/json', limit: '256kb' }),
    async (req: Request, res: Response) => {
      try {
        const rawBodyText = Buffer.isBuffer(req.body)
          ? req.body.toString('utf8')
          : typeof req.body === 'string'
            ? req.body
            : JSON.stringify(req.body ?? {});
        const result = await handleRazorpayWebhook(
          rawBodyText,
          req.headers['x-razorpay-signature']
        );
        res.status(result.status).json(result.json);
      } catch (err) {
        const snippet = sanitizePaymentError(err instanceof Error ? err.message : String(err));
        console.error('[/api/razorpay/webhook] Unexpected handler error:', snippet);
        res.status(500).json({
          error: `Webhook error (500${snippet ? `: ${snippet}` : ''}).`,
        });
      }
    }
  );

  app.use(express.json({ limit: '64kb' }));

  app.post('/api/commentary', async (req: Request, res: Response) => {
    try {
      const result = await handleCommentaryRequest(req.body, req.headers.authorization);
      res.status(result.status).json(result.json);
    } catch (err) {
      const snippet = sanitizeErrorSnippet(err instanceof Error ? err.message : String(err));
      console.error('[/api/commentary] Unexpected handler error:', snippet);
      res.status(500).json({
        error: `Commentary endpoint error (500${snippet ? `: ${snippet}` : ''}).`,
      });
    }
  });

  app.post('/api/mvp', async (req: Request, res: Response) => {
    try {
      const result = await handleMvpRequest(req.body, req.headers.authorization);
      res.status(result.status).json(result.json);
    } catch (err) {
      const snippet = sanitizeErrorSnippet(err instanceof Error ? err.message : String(err));
      console.error('[/api/mvp] Unexpected handler error:', snippet);
      res.status(500).json({
        error: `MVP endpoint error (500${snippet ? `: ${snippet}` : ''}).`,
      });
    }
  });

  app.post('/api/razorpay/create-subscription', async (req: Request, res: Response) => {
    try {
      const result = await handleCreateRazorpaySubscription(req.body, req.headers.authorization);
      res.status(result.status).json(result.json);
    } catch (err) {
      const snippet = sanitizePaymentError(err instanceof Error ? err.message : String(err));
      console.error('[/api/razorpay/create-subscription] Unexpected handler error:', snippet);
      res.status(500).json({
        error: `Autopay setup error (500${snippet ? `: ${snippet}` : ''}).`,
      });
    }
  });

  app.post('/api/razorpay/verify-subscription', async (req: Request, res: Response) => {
    try {
      const result = await handleVerifyRazorpaySubscription(req.body, req.headers.authorization);
      res.status(result.status).json(result.json);
    } catch (err) {
      const snippet = sanitizePaymentError(err instanceof Error ? err.message : String(err));
      console.error('[/api/razorpay/verify-subscription] Unexpected handler error:', snippet);
      res.status(500).json({
        error: `Autopay verification error (500${snippet ? `: ${snippet}` : ''}).`,
      });
    }
  });

  app.post('/api/razorpay/sync-subscription', async (req: Request, res: Response) => {
    try {
      const result = await handleSyncRazorpaySubscription(req.body, req.headers.authorization);
      res.status(result.status).json(result.json);
    } catch (err) {
      const snippet = sanitizePaymentError(err instanceof Error ? err.message : String(err));
      console.error('[/api/razorpay/sync-subscription] Unexpected handler error:', snippet);
      res.status(500).json({
        error: `Autopay sync error (500${snippet ? `: ${snippet}` : ''}).`,
      });
    }
  });

  app.post('/api/razorpay/cancel-subscription', async (req: Request, res: Response) => {
    try {
      const result = await handleCancelRazorpaySubscription(req.body, req.headers.authorization);
      res.status(result.status).json(result.json);
    } catch (err) {
      const snippet = sanitizePaymentError(err instanceof Error ? err.message : String(err));
      console.error('[/api/razorpay/cancel-subscription] Unexpected handler error:', snippet);
      res.status(500).json({
        error: `Autopay cancel error (500${snippet ? `: ${snippet}` : ''}).`,
      });
    }
  });

  app.post('/api/razorpay/create-order', async (req: Request, res: Response) => {
    try {
      const result = await handleCreateRazorpayOrder(req.body, req.headers.authorization);
      res.status(result.status).json(result.json);
    } catch (err) {
      const snippet = sanitizePaymentError(err instanceof Error ? err.message : String(err));
      console.error('[/api/razorpay/create-order] Unexpected handler error:', snippet);
      res.status(500).json({
        error: `Order creation error (500${snippet ? `: ${snippet}` : ''}).`,
      });
    }
  });

  app.post('/api/razorpay/verify-payment', async (req: Request, res: Response) => {
    try {
      const result = await handleVerifyRazorpayPayment(req.body, req.headers.authorization);
      res.status(result.status).json(result.json);
    } catch (err) {
      const snippet = sanitizePaymentError(err instanceof Error ? err.message : String(err));
      console.error('[/api/razorpay/verify-payment] Unexpected handler error:', snippet);
      res.status(500).json({
        error: `Payment verification error (500${snippet ? `: ${snippet}` : ''}).`,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(import.meta.dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Pavilion Scorer server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
