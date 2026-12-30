import { useState } from 'react';
import { Download, Sheet } from 'lucide-react';
import { sheetUrl } from './AdminSheetSync';
import { loadOrdersForExport, ordersToCsv } from '../lib/order-export';
import { errorMessage, requireSupabase } from '../lib/supabase';

const buttonStyle = { display: 'inline-flex', alignItems: 'center', gap: 8 } as const;

/**
 * Opens the team Google Sheet, where google-apps-script/MerchOrdersSync.gs keeps the Merch Orders tab up to date,
 * or downloads every merch order as a CSV whatever is searched or filtered on screen.
 */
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
        setMessage('There are no orders to export yet.');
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
      setMessage(`Exported ${orders.length} ${orders.length === 1 ? 'order' : 'orders'}. The file has personal details, so share it with care.`);
    } catch (e) {
      setMessage(`Export failed: ${errorMessage(e)}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-record-pagination">
      <span role="status">{message || 'Every order is in the Merch Orders tab of the team Google Sheet, updated about every 5 minutes.'}</span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        <button type="button" onClick={() => window.open(sheetUrl, '_blank', 'noopener,noreferrer')} style={buttonStyle}>
          <Sheet size={14} aria-hidden="true" />
          Export Google Sheet
        </button>
        <button type="button" disabled={busy} onClick={() => void download()} style={buttonStyle}>
          <Download size={14} aria-hidden="true" />
          {busy ? 'Preparing…' : 'Download file'}
        </button>
      </div>
    </div>
  );
}
