import { handlePaymentsConfig, type ApiRequest, type ApiResponse } from '../_lib/paymentCore.ts';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Method Not Allowed' }));
    return;
  }
  await handlePaymentsConfig(req, res);
}
