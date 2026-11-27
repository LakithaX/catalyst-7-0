import AdminOrderEmails from './AdminOrderEmails';

const asList = (value: any): any[] => (Array.isArray(value) ? value : value ? [value] : []);

type AdminOrderCardProps = {
  order: any;
  readOnly: boolean;
  busy: boolean;
  links: Record<string, string>;
  notes: Record<string, string>;
  onNoteChange: (orderId: string, note: string) => void;
  onFileLink: (bucket: string, key: string) => void;
  onReview: (orderId: string, accept: boolean) => void;
  onCash: (orderId: string) => void;
  onChanged: () => Promise<void>;
};

/**
 * Renders a single merch pre-order card with line items, receipt verification controls, and email status.
 */
export default function AdminOrderCard({
  order,
  readOnly,
  busy,
  links,
  notes,
  onNoteChange,
  onFileLink,
  onReview,
  onCash,
  onChanged,
}: AdminOrderCardProps) {
  const receipts = asList(order.order_receipts);
  return (
    <article className="admin-detail-order">
      <strong>{order.reference}</strong>
      <p>
        {order.status === 'reserved' ? 'Pre-ordered' : order.status.replaceAll('_', ' ')} · {order.payment_status} · LKR{' '}
        {(order.total_minor / 100).toLocaleString('en-LK')}
      </p>
      {asList(order.order_items).map((item: any) => (
        <p key={item.id}>
          {item.product_name} · {item.variant_label} {item.size} × {item.quantity} · LKR{' '}
          {(item.unit_price_minor / 100).toLocaleString('en-LK')} each
        </p>
      ))}
      {receipts.map((receipt: any) => (
        <div key={receipt.id} className="admin-detail-receipt">
          <p>
            Receipt: {receipt.original_name} · {receipt.status}
          </p>
          <p>Transfer reference: {receipt.transfer_reference}</p>
          {receipt.review_note && <p>Review note: {receipt.review_note}</p>}
          {links[receipt.storage_key] ? (
            <a href={links[receipt.storage_key]} target="_blank" rel="noopener noreferrer">
              Open receipt (expires in 2 minutes)
            </a>
          ) : (
            <button onClick={() => onFileLink('payment-receipts', receipt.storage_key)}>Get private receipt link</button>
          )}
          {!readOnly && order.payment_status !== 'paid' && order.status !== 'cancelled' && (
            <>
              <label>
                Review note
                <input
                  value={notes[order.id] || ''}
                  onChange={e => onNoteChange(order.id, e.target.value)}
                  placeholder="Required when rejecting"
                />
              </label>
              <div className="admin-row-actions">
                <button disabled={busy} onClick={() => onReview(order.id, true)}>
                  Verify bank transfer
                </button>
                <button disabled={busy || !notes[order.id]?.trim()} onClick={() => onReview(order.id, false)}>
                  Reject receipt
                </button>
              </div>
            </>
          )}
        </div>
      ))}
      {!readOnly && !receipts.length && order.payment_status !== 'paid' && order.status !== 'cancelled' && (
        <button disabled={busy} onClick={() => onCash(order.id)}>
          Record received cash payment
        </button>
      )}
      <AdminOrderEmails
        orderId={order.id}
        jobs={asList(order.order_emails)}
        readOnly={readOnly}
        cancelled={order.status === 'cancelled'}
        onChanged={onChanged}
      />
      {asList(order.payments).map((payment: any) => (
        <p key={payment.id}>
          Verified payment: {payment.method.replaceAll('_', ' ')} · {payment.external_reference || 'Cash'} ·{' '}
          {new Date(payment.verified_at).toLocaleString()}
        </p>
      ))}
    </article>
  );
}
