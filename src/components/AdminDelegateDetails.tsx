import AdminOrderCard from './AdminOrderCard';
import { requestOrderEmail } from '../lib/order-email';
import { Dialog } from '@base-ui/react/dialog';
import { useEffect, useState } from 'react';
import { X, FileText } from 'lucide-react';
import { requireSupabase, errorMessage } from '../lib/supabase';

type Data = {
  registration: Record<string, unknown>;
  wellbeing: Record<string, unknown> | null;
  file: { storage_key: string; original_name: string } | null;
  orders: any[];
};

export default function AdminDelegateDetails({
  id,
  onClose,
  onChanged,
  readOnly = true,
}: {
  id: string;
  onClose: () => void;
  onChanged: () => void;
  readOnly?: boolean;
}) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});

  async function load() {
    try {
      const db = requireSupabase();
      const [r, w, f, o] = await Promise.all([
        db.from('registrations').select('*').eq('id', id).single(),
        db.from('registration_wellbeing').select('*').eq('registration_id', id).maybeSingle(),
        db.from('registration_files').select('storage_key,original_name').eq('registration_id', id).maybeSingle(),
        db.from('orders').select('*,order_items(*),order_receipts(*),payments(*),order_emails(kind,status,sent_at)').eq('registration_id', id).order('created_at', { ascending: false }),
      ]);
      for (const result of [r, w, f, o]) if (result.error) throw result.error;
      setData({ registration: r.data, wellbeing: w.data, file: f.data, orders: o.data || [] });
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  useEffect(() => {
    void load();
  }, [id]);

  async function fileLink(bucket: string, key: string) {
    setError('');
    try {
      const { data, error } = await requireSupabase().storage.from(bucket).createSignedUrl(key, 120);
      if (error) throw error;
      setLinks(previous => ({ ...previous, [key]: data.signedUrl }));
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function review(order: string, accept: boolean) {
    if (readOnly || busy) return;
    setBusy(true);
    setError('');
    try {
      const { error } = await requireSupabase().rpc('admin_review_receipt', { p_id: order, p_accept: accept, p_note: notes[order] || null });
      if (error) throw error;
      if (accept) void requestOrderEmail(order, 'confirmed').then(() => load());
      await load();
      onChanged();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function cash(order: string) {
    if (readOnly || busy) return;
    setBusy(true);
    setError('');
    try {
      const { error } = await requireSupabase().rpc('admin_verify_payment', { p_id: order, p_method: 'cash' });
      if (error) throw error;
      void requestOrderEmail(order, 'confirmed').then(() => load());
      await load();
      onChanged();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  function fields(record: Record<string, unknown>) {
    return (
      <dl className="admin-detail-fields">
        {Object.entries(record)
          .filter(([key, value]) => value !== null && !['id', 'user_id', 'registration_id', 'submission_key', 'checked_in_by'].includes(key))
          .map(([key, value]) => (
            <div key={key}>
              <dt>{key.replaceAll('_', ' ')}</dt>
              <dd>{typeof value === 'boolean' ? (value ? 'Yes' : 'No') : String(value)}</dd>
            </div>
          ))}
      </dl>
    );
  }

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
              <Dialog.Title>Delegate & pre-order history</Dialog.Title>
              <Dialog.Description className="sr-only">
                Private registration, wellbeing and linked payment information.
              </Dialog.Description>
              <button autoFocus onClick={onClose} aria-label="Close delegate details">
                <X size={20} />
              </button>
            </div>
            {error && (
              <p role="alert" className="admin-error">
                {error}
              </p>
            )}
            {!data ? (
              <p role="status">Loading delegate…</p>
            ) : (
              <>
                <h3>{String(data.registration.full_name)}</h3>
                {fields(data.registration)}
                <h3>Wellbeing & emergency contact</h3>
                {data.wellbeing ? fields(data.wellbeing) : <p>No wellbeing information available.</p>}
                {data.file ? (
                  <div className="admin-detail-file">
                    <FileText size={16} />
                    <span>{data.file.original_name}</span>
                    {links[data.file.storage_key] ? (
                      <a href={links[data.file.storage_key]} target="_blank" rel="noopener noreferrer">
                        Open CV (expires in 2 minutes)
                      </a>
                    ) : (
                      <button onClick={() => void fileLink('delegate-cvs', data.file!.storage_key)}>Get private CV link</button>
                    )}
                  </div>
                ) : (
                  <div className="admin-detail-file" style={{ opacity: 0.7, fontStyle: 'italic' }}>
                    <FileText size={16} />
                    <span>No CV uploaded</span>
                  </div>
                )}
                <h3>Linked pre-orders ({data.orders.length})</h3>
                {data.orders.map(order => (
                  <AdminOrderCard
                    key={order.id}
                    order={order}
                    readOnly={readOnly}
                    busy={busy}
                    links={links}
                    notes={notes}
                    onNoteChange={(orderId, note) => setNotes({ ...notes, [orderId]: note })}
                    onFileLink={(bucket, key) => void fileLink(bucket, key)}
                    onReview={(orderId, accept) => void review(orderId, accept)}
                    onCash={orderId => void cash(orderId)}
                    onChanged={load}
                  />
                ))}
              </>
            )}
          </Dialog.Popup>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
