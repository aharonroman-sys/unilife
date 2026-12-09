import {
  handleStripeWebhook,
  readRawBuffer,
  sendJson,
  type ApiRequest,
  type ApiResponse,
} from '../_lib/paymentCore.ts';

export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(req: ApiRequest, res: ApiResponse) {
  try {
    if (req.method !== 'POST') {
      sendJson(res, 405, { success: false, error: 'Method Not Allowed' });
      return;
    }
    const rawBody = await readRawBuffer(req);
    await handleStripeWebhook(req, res, rawBody);
  } catch (error: unknown) {
    const errObj = error instanceof Error ? error : new Error(String(error));
    sendJson(res, 500, {
      success: false,
      error: errObj.message || 'Error interno procesando webhook de Stripe.',
      stack: errObj.stack,
    });
  }
}
