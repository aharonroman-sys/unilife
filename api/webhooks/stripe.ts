import {
  handleStripeWebhook,
  readRawBuffer,
  type ApiRequest,
  type ApiResponse,
} from '../_lib/paymentCore.ts';

export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Method Not Allowed' }));
    return;
  }
  const rawBody = await readRawBuffer(req);
  await handleStripeWebhook(req, res, rawBody);
}
