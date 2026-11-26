import { existsSync, readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const acceptanceSubject = 'Your spark has reached us | Catalyst 7.0';
export function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);
}
export function resolveEmailOrigin(env: NodeJS.ProcessEnv = process.env): string | null {
  const configured = env.EMAIL_SITE_URL?.trim();
  const candidates = configured
    ? [configured]
    : [env.VERCEL_PROJECT_PRODUCTION_URL?.trim(), env.VERCEL_URL?.trim()].filter((v): v is string => Boolean(v));
  for (const raw of candidates) {
    const withProtocol = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
    try {
      const parsed = new URL(withProtocol);
      if (parsed.protocol === 'https:' && parsed.hostname && !parsed.username && !parsed.password) {
        return parsed.origin;
      }
    } catch {
      continue;
    }
  }
  return null;
}
export function resolveEmailEnv(env: NodeJS.ProcessEnv = process.env):
  | { ok: true; user: string; password: string; origin: string }
  | { ok: false; error: string } {
  const user = env.GMAIL_USER?.trim();
  const password = env.GMAIL_APP_PASSWORD?.replace(/\s/g, '');
  if (!user || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(user) || !password) {
    return { ok: false, error: 'Configure GMAIL_USER and GMAIL_APP_PASSWORD before sending emails.' };
  }
  const origin = resolveEmailOrigin(env);
  if (!origin) {
    return { ok: false, error: 'Configure EMAIL_SITE_URL as an HTTPS URL before sending emails.' };
  }
  return { ok: true, user, password, origin };
}
export function logEmailFailure(scope: string, error: unknown) {
  if (error && typeof error === 'object') {
    const e = error as { name?: string; code?: string; command?: string; responseCode?: number; message?: string };
    console.error(`[${scope}]`, { name: e.name, code: e.code, command: e.command, responseCode: e.responseCode, message: e.message });
    return;
  }
  console.error(`[${scope}]`, { message: String(error) });
}
export async function readJsonBody(req: IncomingMessage & { body?: unknown }, respond: (code: number, body: object) => void): Promise<unknown | undefined> {
  let body: unknown = req.body;
  if (body === undefined) {
    let input = '';
    for await (const chunk of req) {
      input += chunk;
      if (input.length > 2048) {
        respond(413, { error: 'Request too large' });
        return undefined;
      }
    }
    try { return JSON.parse(input); } catch { respond(400, { error: 'Invalid request' }); return undefined; }
  }
  if (Buffer.isBuffer(body)) body = body.toString('utf8');
  if (typeof body === 'string') {
    try { return JSON.parse(body); } catch { respond(400, { error: 'Invalid request' }); return undefined; }
  }
  return body;
}
export function renderAcceptanceEmail(template: string, name: string, reference: string, origin: string) {
  const site = new URL(origin);
  if (site.protocol !== 'https:' || site.username || site.password || site.pathname !== '/' || site.search || site.hash) {
    throw new Error('EMAIL_SITE_URL must be an HTTPS origin');
  }
  const html = template.replaceAll('https://catalyst-7-0.vercel.app', site.origin)
    .replace(/{{\s*(full_name|reference)\s*}}/g, (_, key) => escapeHtml(key === 'full_name' ? name : reference));
  const text = `Your spark has reached us | Catalyst 7.0.\n\nHey ${name},\n\nWe’ve received your interest in Catalyst 7.0. Thank you for taking the first step towards a chapter of bold ideas, new connections, and discovery.\n\nEvery journey begins with a spark of curiosity. Our team will review your details and share the next steps. Until then, keep that spark alive.\n\nYour reference: ${reference}\nKeep this reference handy when contacting the team.\n\nExplore Catalyst: ${site.origin}\nContact the team: ${site.origin}/#contact\n\nUntil the next chapter,\nThe Catalyst 7.0 Team\nAIESEC in SLIIT`;
  return { subject: acceptanceSubject, html, text };
}
export function loadAcceptanceTemplate() {
  const candidates = [
    fileURLToPath(new URL('../supabase/templates/registration-accepted.html', import.meta.url)),
    resolve(process.cwd(), 'supabase/templates/registration-accepted.html'),
  ];
  const target = candidates.find(path => existsSync(path)) ?? candidates[1];
  return readFileSync(target, 'utf8');
}
