import { useState } from 'react';
import { Download } from 'lucide-react';
import { loadOrdersForExport, ordersToCsv } from '../lib/order-export';
import { errorMessage, requireSupabase } from '../lib/supabase';

/** Downloads every merch order as a spreadsheet (CSV), whatever is searched or filtered on screen. */
export default function AdminOrderExport() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function download() {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      const orders = await loadOrdersForExport(requireSupabase());
      if (!orders.length) {
        setMessage('There are no orders to download yet.');
        return;
      }
      const url = URL.createObjectURL(new Blob([ordersToCsv(orders)], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `catalyst-merch-buyers-${new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' })}.csv`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage(`Downloaded ${orders.length} ${orders.length === 1 ? 'order' : 'orders'}. The file has personal details, so share it with care.`);
    } catch (e) {
      setMessage(`Download failed: ${errorMessage(e)}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-record-pagination">
      <span role="status">{message || 'Get every order with contact details and items as a spreadsheet.'}</span>
      <button type="button" disabled={busy} onClick={() => void download()} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
        <Download size={14} aria-hidden="true" />
        {busy ? 'Preparing…' : 'Download buyers'}
      </button>
    </div>
  );
}
