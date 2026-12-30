import type { SupabaseClient } from '@supabase/supabase-js';

export type ExportItem = { product_name: string; variant_label: string | null; size: string | null; color: string | null; quantity: number };
type ExportRegistration = { full_name: string | null; personal_email: string | null; phone: string | null; reference: string | null };
export type ExportOrder = {
  id: string;
  reference: string;
  created_at: string;
  customer_name: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  delegate_reference: string | null;
  total_minor: number;
  payment_status: string;
  status: string;
  collected_at: string | null;
  order_items: ExportItem[] | null;
  registrations: ExportRegistration | ExportRegistration[] | null;
};

/** Pack variants already name their colours, so the colour is only added when it says something new. */
export function itemText(item: ExportItem): string {
  const color = item.color && !item.variant_label?.includes(item.color) ? item.color : null;
  return `${[item.product_name, item.variant_label, item.size, color].filter(Boolean).join(' · ')} × ${item.quantity}`;
}

const COLUMNS =
  'id,reference,created_at,customer_name,customer_email,customer_phone,delegate_reference,total_minor,payment_status,status,collected_at,' +
  'order_items(product_name,variant_label,size,color,quantity),registrations(full_name,personal_email,phone,reference)';
const PAGE = 200;

/** Loads every order, not just the ones on screen. Stops with an error rather than returning a partial list. */
export async function loadOrdersForExport(db: Pick<SupabaseClient, 'from'>): Promise<ExportOrder[]> {
  const orders = new Map<string, ExportOrder>();
  let offset = 0;
  for (;;) {
    const { data, count, error } = await db
      .from('orders')
      .select(COLUMNS, { count: 'exact' })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(offset, offset + PAGE - 1);
    if (error) throw error;
    const rows = (data || []) as unknown as ExportOrder[];
    // An order placed mid-download shifts the pages, so the same row can arrive twice.
    for (const row of rows) orders.set(row.id, row);
    offset += rows.length;
    if (count === null || offset >= count) break;
    if (!rows.length) throw new Error('Some orders could not be loaded. Please try the download again.');
  }
  return [...orders.values()];
}

const quote = (text: string) => `"${text.replaceAll('"', '""')}"`;

/** Buyers type some of these values, so text that a spreadsheet would run as a formula is neutralised. */
function cell(value: string | number | null | undefined): string {
  if (typeof value === 'number') return String(value);
  const text = value ?? '';
  return quote(/^\s*[=+\-@]|^[\t\r\n]/.test(text) ? `'${text}` : text);
}

/** Written as ="077…" so spreadsheets keep the leading zero or plus sign. */
function phoneCell(value: string | null | undefined): string {
  const text = (value ?? '').trim();
  return /^\+?[\d ()-]+$/.test(text) ? quote(`="${text}"`) : cell(text);
}

const dateTime = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Colombo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
function sriLankaTime(value: string | null): string {
  if (!value) return '';
  const part = Object.fromEntries(dateTime.formatToParts(new Date(value)).map((p) => [p.type, p.value]));
  return `${part.year}-${part.month}-${part.day} ${part.hour}:${part.minute}`;
}

const HEADERS = ['Order', 'Ordered at', 'Name', 'Email', 'Phone', 'Delegate reference', 'Items', 'Total (LKR)', 'Payment', 'Order status', 'Collected at'];

export function ordersToCsv(orders: ExportOrder[]): string {
  const rows = orders.map((order) => {
    const delegate = Array.isArray(order.registrations) ? order.registrations[0] : order.registrations;
    const items = (order.order_items || []).map(itemText).join('; ');
    return [
      cell(order.reference),
      cell(sriLankaTime(order.created_at)),
      cell(order.customer_name || delegate?.full_name),
      cell(order.customer_email || delegate?.personal_email),
      phoneCell(order.customer_phone || delegate?.phone),
      cell(order.delegate_reference || delegate?.reference),
      cell(items),
      cell(order.total_minor / 100),
      cell(order.payment_status),
      cell(order.status === 'reserved' ? 'pre-ordered' : order.status.replaceAll('_', ' ')),
      cell(sriLankaTime(order.collected_at)),
    ].join(',');
  });
  // The leading byte-order mark makes Excel read names in Sinhala, Tamil and accented letters correctly.
  return `\uFEFF${[HEADERS.map(quote).join(','), ...rows].join('\r\n')}\r\n`;
}
