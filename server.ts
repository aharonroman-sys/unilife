import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import paymentsConfigHandler from './api/payments/config.ts';
import googlePayHandler from './api/payments/google-pay.ts';
import createFiestaCheckoutHandler from './api/payments/stripe/create-fiesta-checkout.ts';
import verifyFiestaCheckoutHandler from './api/payments/stripe/verify-fiesta-checkout.ts';
import unlockGestureHandler from './api/avatar/desbloquear-gesto.ts';
import equipAvatarHandler from './api/avatar/equipar.ts';
import sendTopicPushHandler from './api/notifications/send-topic-push.ts';
import confirmTicketPurchaseHandler from './api/fiestas/confirm-ticket-purchase.ts';
import {
  handleStripeConfirmListing,
  handleStripeCreateIntent,
  handleStripeTaxPreview,
  handleStripeWebhook,
} from './api/_lib/paymentCore.ts';

import { parseAppRoute } from './src/lib/routing.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(self), microphone=()');
    next();
  });

  // Stripe Webhook MUST receive raw Buffer body before express.json() parses requests
  app.post(
    '/api/webhooks/stripe',
    express.raw({ type: 'application/json' }),
    async (req: Request, res: Response) => {
      const rawBody = Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.from(typeof req.body === 'string' ? req.body : '', 'utf8');
      await handleStripeWebhook(req, res, rawBody);
    }
  );

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/payments/config', async (req: Request, res: Response) => {
    await paymentsConfigHandler(req, res);
  });

  app.post('/api/payments/stripe/tax-preview', async (req: Request, res: Response) => {
    await handleStripeTaxPreview(req, res);
  });

  app.post('/api/payments/stripe/create-payment-intent', async (req: Request, res: Response) => {
    await handleStripeCreateIntent(req, res);
  });

  app.post('/api/payments/stripe/confirm-listing', async (req: Request, res: Response) => {
    await handleStripeConfirmListing(req, res);
  });

  app.post('/api/payments/stripe/create-fiesta-checkout', async (req: Request, res: Response) => {
    await createFiestaCheckoutHandler(req, res);
  });

  app.post('/api/payments/stripe/verify-fiesta-checkout', async (req: Request, res: Response) => {
    await verifyFiestaCheckoutHandler(req, res);
  });

  app.post('/api/payments/google-pay', async (req: Request, res: Response) => {
    await googlePayHandler(req, res);
  });

  app.post('/api/avatar/desbloquear-gesto', async (req: Request, res: Response) => {
    await unlockGestureHandler(req, res);
  });

  app.post('/api/avatar/equipar', async (req: Request, res: Response) => {
    await equipAvatarHandler(req, res);
  });

  app.post('/api/notifications/send-topic-push', async (req: Request, res: Response) => {
    await sendTopicPushHandler(req, res);
  });

  app.post('/api/fiestas/confirm-ticket-purchase', async (req: Request, res: Response) => {
    await confirmTicketPurchaseHandler(req, res);
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response, next) => {
      if (req.path.startsWith('/.well-known/') || req.path.startsWith('/api/')) {
        next();
        return;
      }
      const parsed = parseAppRoute(req.path);
      if (parsed.kind === 'not-found') {
        res.status(404).sendFile(path.join(distDir, 'index.html'));
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`UniLife Algeciras server listening on port ${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
