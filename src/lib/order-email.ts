import { requireSupabase } from './supabase';
export type OrderEmailKind = 'received' | 'confirmed';
export type OrderEmailStatus = 'sent' | 'failed' | 'uncertain' | 'unchanged';
export type OrderEmailOutcome = {
  status: OrderEmailStatus | 'error';
  message: string;
  canRetry: boolean;
};

class OrderEmailHttpError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

export async function dispatchOrderEmail(orderId: string, kind: OrderEmailKind): Promise<OrderEmailStatus> {
  const { data, error } = await requireSupabase().auth.getSession();
  if (error || !data.session || data.session.user.is_anonymous) throw new OrderEmailHttpError(401, 'Verify your registration email before continuing.');
  const response = await fetch('/api/order-email', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session.access_token}` },
    body: JSON.stringify({ orderId, kind }), signal: AbortSignal.timeout(45000),
  });
  const result = await response.json().catch(() => {
    throw new OrderEmailHttpError(response.status, `The email service returned HTTP ${response.status}. Check the Vercel function logs and refresh the email status before retrying.`);
  });
  if (!response.ok) throw new OrderEmailHttpError(response.status, result.error || 'Could not request the order email. Refresh its status before retrying.');
  if (!['sent','failed','uncertain','unchanged'].includes(result.status)) throw new Error('Unknown email result. Refresh its status.');
  return result.status;
}

export async function requestOrderEmailResult(orderId: string, kind: OrderEmailKind): Promise<OrderEmailOutcome> {
  try {
    const status = await dispatchOrderEmail(orderId, kind);
    if (status === 'sent') return { status, canRetry: false, message: 'Order confirmation email sent.' };
    if (status === 'failed') return { status, canRetry: true, message: 'Your order is saved, but sending the receipt email failed. You can retry below.' };
    if (status === 'uncertain') return { status, canRetry: false, message: 'Your order is saved. Please check your inbox and spam folder for the receipt email.' };
    return { status, canRetry: false, message: 'Your order is saved and your receipt email is already queued or sent.' };
  } catch (error) {
    if (error instanceof OrderEmailHttpError) {
      return { status: 'error', canRetry: error.statusCode !== 500, message: `Your order is saved, but the email request failed: ${error.message}` };
    }
    if (error instanceof Error && !['AbortError', 'TimeoutError', 'TypeError'].includes(error.name)) {
      return { status: 'error', canRetry: false, message: `Your order is saved, but the email request failed: ${error.message}` };
    }
    return { status: 'uncertain', canRetry: false, message: 'Your order is saved. Please check your inbox and spam folder for the receipt email.' };
  }
}

// The database job survives a failed request; email failure must not undo an order/payment.
export async function requestOrderEmail(orderId: string, kind: OrderEmailKind) {
  try { return await dispatchOrderEmail(orderId, kind); } catch { return 'uncertain' as const; }
}
