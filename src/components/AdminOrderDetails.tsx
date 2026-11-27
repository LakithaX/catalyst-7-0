import { Dialog } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { requestOrderEmail } from '../lib/order-email';
import { errorMessage, requireSupabase } from '../lib/supabase';
import AdminOrderCard from './AdminOrderCard';

/**
 * Inspects any merch pre-order (guest buyer or registered delegate), receipt, and email status.
 */
export default function AdminOrderDetails({
  orderId,
  onClose,
  onChanged,
  onOpenDelegate,
  readOnly = true,
}: {
  orderId: string;
  onClose: () => void;
  onChanged: () => void;
  onOpenDelegate: (registrationId: string) => void;
  readOnly?: boolean;
}) {
  const [order, setOrder] = useState<any | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});

  async function load() {
    try {
      const db = requireSupabase();
      const result = await db
        .from('orders')
        .select('*,order_items(*),order_receipts(*),payments(*),order_emails(kind,status,sent_at),registrations(id,full_name,personal_email,phone,reference)')
        .eq('id', orderId)
        .single();
      if (result.error) throw result.error;
      setOrder(result.data);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  useEffect(() => {
    void load();
  }, [orderId]);

  async function fileLink(bucket: string, key: string) {
    setError('');
    try {
      const { data, error: urlError } = await requireSupabase().storage.from(bucket).createSignedUrl(key, 120);
      if (urlError) throw urlError;
      setLinks(previous => ({ ...previous, [key]: data.signedUrl }));
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function review(id: string, accept: boolean) {
    if (readOnly || busy) return;
    setBusy(true);
    setError('');
    try {
      const { error: rpcError } = await requireSupabase().rpc('admin_review_receipt', {
        p_id: id,
        p_accept: accept,
        p_note: notes[id] || null,
      });
      if (rpcError) throw rpcError;
      if (accept) void requestOrderEmail(id, 'confirmed').then(() => load());
      await load();
      onChanged();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function cash(id: string) {
    if (readOnly || busy) return;
    setBusy(true);
    setError('');
    try {
      const { error: rpcError } = await requireSupabase().rpc('admin_verify_payment', {
        p_id: id,
        p_method: 'cash',
      });
      if (rpcError) throw rpcError;
      void requestOrderEmail(id, 'confirmed').then(() => load());
      await load();
      onChanged();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const buyerName = order?.customer_name || order?.registrations?.full_name || 'Guest buyer';
  const buyerEmail = order?.customer_email || order?.registrations?.personal_email || '—';
  const buyerPhone = order?.customer_phone || order?.registrations?.phone || '—';
  const delegateRef = order?.delegate_reference || order?.registrations?.reference || '';

  return (
    <Dialog.Root
      open
      onOpenChange={open => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[109] bg-black/20" />
        <div
          className="admin-detail-overlay"
          role="presentation"
          onClick={e => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <Dialog.Popup className="admin-detail-panel">
            <div className="admin-section-heading">
              <Dialog.Title>Merchandise pre-order</Dialog.Title>
              <Dialog.Description className="sr-only">
                Buyer details, payment receipt verification, and confirmation emails for this order.
              </Dialog.Description>
              <button autoFocus onClick={onClose} aria-label="Close order details">
                <X size={20} />
              </button>
            </div>
            {error && (
              <p role="alert" className="admin-error">
                {error}
              </p>
            )}
            {!order ? (
              <p role="status">Loading order…</p>
            ) : (
              <>
                <h3>{buyerName}</h3>
                <dl className="admin-detail-fields">
                  <div>
                    <dt>Buyer type</dt>
                    <dd>{order.registration_id ? 'Registered delegate' : 'Guest buyer'}</dd>
                  </div>
                  <div>
                    <dt>Email</dt>
                    <dd>{buyerEmail}</dd>
                  </div>
                  <div>
                    <dt>Phone / WhatsApp</dt>
                    <dd>{buyerPhone}</dd>
                  </div>
                  {delegateRef && (
                    <div>
                      <dt>Delegate reference</dt>
                      <dd>{delegateRef}</dd>
                    </div>
                  )}
                </dl>
                {order.registration_id && (
                  <p style={{ marginBottom: 14 }}>
                    <button
                      type="button"
                      className="admin-delegate-link"
                      onClick={() => {
                        onClose();
                        onOpenDelegate(order.registration_id);
                      }}
                    >
                      Open linked delegate profile
                    </button>
                  </p>
                )}
                <AdminOrderCard
                  order={order}
                  readOnly={readOnly}
                  busy={busy}
                  links={links}
                  notes={notes}
                  onNoteChange={(id, note) => setNotes(previous => ({ ...previous, [id]: note }))}
                  onFileLink={(bucket, key) => void fileLink(bucket, key)}
                  onReview={(id, accept) => void review(id, accept)}
                  onCash={id => void cash(id)}
                  onChanged={load}
                />
              </>
            )}
          </Dialog.Popup>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
