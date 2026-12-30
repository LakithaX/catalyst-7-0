import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const read = (name) => readFile(new URL(`../google-apps-script/${name}`, import.meta.url), 'utf8');
let grid = [];
let writes = 0;
let orders = [];
let status = 200;
let triggers = [];
let maxRows = 5;
const requests = [];
const range = (row, col, height, width) => ({
  getValues: () => Array.from({ length: height }, (_, r) => Array.from({ length: width }, (_, c) => grid[row - 1 + r]?.[col - 1 + c] ?? '')),
  setValues(values) {
    assert.equal(values.length, height);
    assert.ok(row + height - 1 <= maxRows, 'write must fit inside the sheet');
    writes++;
    values.forEach((line, r) => {
      assert.equal(line.length, width);
      const target = (grid[row - 1 + r] ??= []);
      // Google Sheets stores a leading apostrophe as a text marker, not as part of the value.
      line.forEach((v, c) => { target[col - 1 + c] = typeof v === 'string' ? v.replace(/^'/, '') : v; });
    });
    return this;
  },
  setNumberFormat() { return this; }, setFontWeight() { return this; }, setBackground() { return this; },
});
let exists = false;
const sheet = {
  getLastRow: () => grid.length, getMaxRows: () => maxRows, insertRowsAfter: (_, n) => { maxRows += n; },
  getRange: range, setFrozenRows() {}, setColumnWidths() {}, setColumnWidth() {},
};
const context = vm.createContext({
  encodeURIComponent,
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k === 'SUPABASE_URL' ? 'https://demo.supabase.co/' : 'sb_secret_test') }) },
  LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
  Utilities: { formatDate: (d) => new Date(d.getTime() + 330 * 60000).toISOString().slice(0, 16).replace('T', ' ') },
  SpreadsheetApp: { openById: () => ({ getSheets: () => [], getSheetByName: () => (exists ? sheet : null), insertSheet: () => { exists = true; return sheet; } }) },
  ScriptApp: {
    getProjectTriggers: () => [...triggers], deleteTrigger: (t) => { triggers = triggers.filter((x) => x !== t); },
    newTrigger: (name) => ({ timeBased: () => ({ everyMinutes: () => ({ create: () => triggers.push({ getHandlerFunction: () => name }) }) }) }),
  },
  UrlFetchApp: {
    fetch(url, options) {
      requests.push({ url, options });
      const offset = Number(new URL(url).searchParams.get('offset'));
      // Simulate a server cap smaller than the requested page.
      return { getResponseCode: () => status, getContentText: () => JSON.stringify(orders.slice(offset, offset + 7)) };
    },
  },
});
// Both files share one Apps Script project, so they must load together without clashing.
vm.runInContext(await read('RegistrationSync.gs'), context);
vm.runInContext(await read('MerchOrdersSync.gs'), context);

const order = (n, over = {}) => ({
  reference: `ORD-${n}`, created_at: '2026-12-24T20:15:00Z', customer_name: `Buyer ${n}`, customer_email: `b${n}@example.test`, customer_phone: '+94771234567',
  delegate_reference: null, total_minor: 349000, payment_status: 'unpaid', status: 'reserved', collected_at: null,
  order_items: [{ product_name: 'Full Pack', variant_label: 'KIT · White Tee', size: 'M', color: 'White Tee', quantity: 1 }], registrations: null, ...over,
});
orders = Array.from({ length: 20 }, (_, i) => order(i));
triggers = [{ getHandlerFunction: () => 'syncRegistrations' }];

// First run: every page loaded, readable values, registration schedule untouched
context.installMerchOrdersSync();
context.installMerchOrdersSync();
assert.equal(grid.length, 21);
assert.deepEqual(grid[1], ['ORD-0', '2026-12-25 01:45', 'Buyer 0', 'b0@example.test', '+94771234567', '', 'Full Pack · KIT · White Tee · M × 1', 3490, 'unpaid', 'pre-ordered', '']);
assert.deepEqual(triggers.map((t) => t.getHandlerFunction()).sort(), ['syncMerchOrders', 'syncRegistrations']);
assert.ok(requests.every((r) => !r.options.method && !r.options.payload && !r.options.headers.Authorization), 'only ever reads');

// Nothing changed, nothing written
writes = 0;
context.syncMerchOrders();
assert.equal(writes, 0);

// Rows sorted by the team, with a note in an extra column: only the right row changes and the note stays put
grid = [grid[0], ...grid.slice(1).reverse()];
const noted = grid.findIndex((r) => r[0] === 'ORD-3');
grid[noted][11] = 'collects Friday';
orders[3] = order(3, { payment_status: 'paid' });
orders.push(order(20, { customer_name: '=IMPORTXML("x")' }));
context.syncMerchOrders();
assert.equal(writes, 2);
assert.equal(grid[noted][8], 'paid');
assert.equal(grid[noted][11], 'collects Friday');
assert.equal(grid.at(-1)[0], 'ORD-20');
assert.equal(context.merchOrderRow(orders[20])[2], `'=IMPORTXML("x")`);

// Failures leave the sheet alone
const before = JSON.stringify(grid);
status = 401;
assert.throws(() => context.syncMerchOrders(), /HTTP 401/);
status = 200;
grid[0][2] = 'Renamed';
assert.throws(() => context.syncMerchOrders(), /headers have changed/);
grid[0][2] = 'Name';
assert.equal(JSON.stringify(grid), before);
console.log('PASS: merch orders load in full, update in place, keep notes and never run buyer text as a formula.');
