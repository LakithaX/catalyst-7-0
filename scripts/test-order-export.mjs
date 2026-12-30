import assert from 'node:assert/strict';
import { itemText, loadOrdersForExport, ordersToCsv } from '../src/lib/order-export.ts';

const order = (over = {}) => ({
  id: '1', reference: 'ORD-1', created_at: '2026-12-24T20:15:00Z', customer_name: 'Test Buyer', customer_email: 'buyer@example.test',
  customer_phone: '0771234567', delegate_reference: null, total_minor: 349000, payment_status: 'paid', status: 'reserved', collected_at: null,
  order_items: [{ product_name: 'Full Pack', variant_label: 'BUNDLE', size: 'regular:M', color: null, quantity: 2 }], registrations: null, ...over,
});
const line = (over) => ordersToCsv([order(over)]).split('\r\n')[1];

// Layout, Sri Lanka time and leading zeros
const csv = ordersToCsv([order()]);
assert.ok(csv.startsWith('\uFEFF"Order","Ordered at","Name"'));
assert.equal(line(), '"ORD-1","2026-12-25 01:45","Test Buyer","buyer@example.test","=""0771234567""","","Full Pack · BUNDLE · regular:M × 2",3490,"paid","pre-ordered",""');

// A colour the variant already names is not repeated
const pack = { product_name: 'Full Pack', variant_label: 'KIT · White Tee', size: 'M', quantity: 1 };
assert.equal(itemText({ ...pack, color: 'White Tee' }), 'Full Pack · KIT · White Tee · M × 1');
assert.equal(itemText({ ...pack, color: 'Blue' }), 'Full Pack · KIT · White Tee · M · Blue × 1');

// Commas, quotes and line breaks stay inside one cell
assert.ok(line({ customer_name: 'A "B", C' }).includes('"A ""B"", C"'));

// Buyer text can never run as a formula
for (const bad of ['=HYPERLINK("http://x")', '+1+1', '-2+3', '@SUM(A1)', ' =1+1', '\t=1+1']) {
  assert.ok(line({ customer_name: bad }).includes(`"'${bad.replaceAll('"', '""')}"`), bad);
}
assert.ok(line({ customer_phone: '=1+1' }).includes(`"'=1+1"`));
assert.ok(line({ customer_phone: '+94 77 123 4567' }).includes('"=""+94 77 123 4567"""'));

// Falls back to the linked delegate (object or array)
const delegate = { full_name: 'Delegate', personal_email: 'd@example.test', phone: '0710000000', reference: 'CAT-9' };
for (const registrations of [delegate, [delegate]]) {
  const row = line({ customer_name: null, customer_email: null, customer_phone: null, registrations });
  for (const value of ['"Delegate"', '"d@example.test"', '0710000000', '"CAT-9"']) assert.ok(row.includes(value));
}

// Loads every page even when the server returns fewer rows than asked for, and drops repeats
const all = Array.from({ length: 507 }, (_, i) => order({ id: String(i) }));
const db = (rows, { cap = 137, error = null, count = rows.length } = {}) => ({
  from(table) {
    assert.equal(table, 'orders');
    return {
      select() { return this; },
      order() { return this; },
      range: (a, b) => Promise.resolve({ data: error ? null : rows.slice(a, Math.min(b + 1, a + cap)), count, error }),
    };
  },
});
assert.equal((await loadOrdersForExport(db(all))).length, 507);
assert.equal((await loadOrdersForExport(db([...all, all[506]]))).length, 507);
assert.deepEqual(await loadOrdersForExport(db([])), []);
await assert.rejects(loadOrdersForExport(db(all, { error: new Error('denied') })), /denied/);
await assert.rejects(loadOrdersForExport(db(all, { count: 600 })), /could not be loaded/);

console.log('Order export checks passed');
