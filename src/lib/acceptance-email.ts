import { requireSupabase } from './supabase';

export type RegistrationEmailStatus = 'sent' | 'failed' | 'uncertain' | 'unchanged';
export type RegistrationEmailOutcome = {
  status: RegistrationEmailStatus | 'error';
  message: string;
  canRetry: boolean;
};

class EmailHttpError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

export async function dispatchRegistrationEmail(registrationId: string): Promise<RegistrationEmailStatus> {
  const { data, error } = await requireSupabase().auth.getSession();
  if (error || !data.session) throw new EmailHttpError(401, 'Your session expired. Sign in again before sending.');
  const response = await fetch('/api/registration-acceptance', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session.access_token}` },
    body: JSON.stringify({ registrationId }), signal: AbortSignal.timeout(45000),
  });
  const result = await response.json().catch(() => {
    throw new EmailHttpError(response.status, `The email service returned HTTP ${response.status}. Check the Vercel function logs and refresh the email status before retrying.`);
  });
  if (!response.ok) throw new EmailHttpError(response.status, result.error || 'Could not send the acknowledgement. Refresh its status before retrying.');
  if (!['sent', 'failed', 'uncertain', 'unchanged'].includes(result.status)) throw new Error('Unknown email result. Refresh its status before retrying.');
  return result.status;
}

export async function requestAcceptanceEmailResult(registrationId: string): Promise<RegistrationEmailOutcome> {
  try {
    const status = await dispatchRegistrationEmail(registrationId);
    if (status === 'sent') return { status, canRetry: false, message: 'Registration received. Confirmation email sent.' };
    if (status === 'failed') return { status, canRetry: true, message: 'Registration received. Email sending failed. Use Retry email to try again.' };
    if (status === 'uncertain') return { status, canRetry: false, message: 'Registration received. Email delivery needs checking. Check Spam or ask the team before any further send.' };
    return { status, canRetry: false, message: 'Registration received. Email already sent, in progress, or unavailable. Check the status below.' };
  } catch (error) {
    if (error instanceof EmailHttpError) {
      return { status: 'error', canRetry: error.statusCode !== 500, message: `Registration received. ${error.message}` };
    }
    if (error instanceof Error && !['AbortError', 'TimeoutError', 'TypeError'].includes(error.name)) {
      return { status: 'error', canRetry: false, message: `Registration received. ${error.message}` };
    }
    return { status: 'error', canRetry: false, message: 'Registration received. The email request was interrupted. Refresh its status before retrying.' };
  }
}

export async function requestAcceptanceEmail(registrationId: string): Promise<string> {
  const { message } = await requestAcceptanceEmailResult(registrationId);
  return message;
}
