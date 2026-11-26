import type { IncomingMessage, ServerResponse } from 'node:http';
import { createClient } from '@supabase/supabase-js';
import nodemailer from 'nodemailer';
import { logEmailFailure, readJsonBody, resolveEmailEnv } from '../lib/acceptance-email.js';
import { canRequestOrderEmail, sendOrderEmail } from '../lib/order-email.js';

type ApiRequest = IncomingMessage & { body?: unknown };
export function createOrderEmailHandler(clientFactory: typeof createClient = createClient) {
 return async function handler(req: ApiRequest, res: ServerResponse) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  const respond = (code: number, body: object) => { res.statusCode = code; res.end(JSON.stringify(body)); };
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return respond(405, { error: 'Method not allowed' }); }
  const authorization = req.headers.authorization;
  if (!authorization?.startsWith('Bearer ')) return respond(401, { error: 'A valid order or administrator session is required.' });
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL)?.trim().replace(/\/+$/, '').replace(/\/rest\/v1$/i, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return respond(503, { error: 'Order email backend is not configured.' });
  try {
    const db = clientFactory(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: auth, error: authError } = await db.auth.getUser(authorization.slice(7));
    if (authError || !auth.user || auth.user.is_anonymous) return respond(401, { error: 'Your session expired. Sign in again.' });
    const body = await readJsonBody(req, respond);
    if (body === undefined) return;
    const id = (body as { orderId?: unknown } | null)?.orderId;
    if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return respond(400, { error: 'Invalid order' });
    const kind = (body as { kind?: unknown } | null)?.kind;
    if (kind !== 'received' && kind !== 'confirmed') return respond(400, { error: 'Invalid order email type' });
    if (!await canRequestOrderEmail(db, auth.user.id, id)) return respond(403, { error: 'Order access required.' });
    const mailConfig = resolveEmailEnv();
    if (!mailConfig.ok) return respond(503, { error: mailConfig.error });
    const transport = nodemailer.createTransport({
      host: 'smtp.gmail.com', port: 465, secure: true,
      auth: { user: mailConfig.user, pass: mailConfig.password }, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
    });
    const result = await sendOrderEmail(db, id, kind, mail => transport.sendMail({ ...mail, from: { name: 'Catalyst 7.0 · AIESEC in SLIIT', address: mailConfig.user } }), mailConfig.origin, mailConfig.user);
    return respond(200, result);
  } catch (error) {
    // Do not expose database errors, SMTP credentials or delegate information to the caller.
    logEmailFailure('api/order-email', error);
    return respond(500, { error: 'Could not complete the email request. Refresh its status before retrying.' });
  }
 };
}
export default createOrderEmailHandler();
