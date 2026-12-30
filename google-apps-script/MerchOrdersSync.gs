/** Copies merch orders into the "Merch Orders" tab of the team spreadsheet.
 * Add this as a second file in the same Apps Script project as RegistrationSync.gs; it uses
 * the same Script Properties (SUPABASE_URL and SUPABASE_SECRET_KEY). Then run
 * installMerchOrdersSync() once. See docs/google-sheets-sync.md.
 * It only reads from Supabase. Do not deploy as a web app.
 */
var MERCH_SHEET_ID = '1czkQD3vo7NQ0vi2xU8RCCjXYBsYJkM_n5FbFotml61k';
var MERCH_TAB = 'Merch Orders';
var MERCH_HEADERS = ['Order', 'Ordered At', 'Name', 'Email', 'Phone', 'Delegate Reference', 'Items', 'Total (LKR)', 'Payment', 'Order Status', 'Collected At'];
var MERCH_TOTAL_COLUMN = 8;
var MERCH_PAGE = 200;
var MERCH_SELECT = 'reference,created_at,customer_name,customer_email,customer_phone,delegate_reference,total_minor,payment_status,status,collected_at,' +
  'order_items(product_name,variant_label,size,color,quantity),registrations(full_name,personal_email,phone,reference)';

function merchOrdersFetch() {
  var properties = PropertiesService.getScriptProperties();
  var url = (properties.getProperty('SUPABASE_URL') || '').trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, '');
  var key = (properties.getProperty('SUPABASE_SECRET_KEY') || '').trim();
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) || !key) throw new Error('Set SUPABASE_URL and SUPABASE_SECRET_KEY in Script Properties.');
  var headers = {apikey: key};
  if (key.indexOf('sb_secret_') !== 0) headers.Authorization = 'Bearer ' + key;
  var orders = [];
  while (true) {
    var response = UrlFetchApp.fetch(url + '/rest/v1/orders?select=' + encodeURIComponent(MERCH_SELECT) +
      '&order=created_at.asc,id.asc&limit=' + MERCH_PAGE + '&offset=' + orders.length, {headers: headers, muteHttpExceptions: true});
    if (response.getResponseCode() >= 300) throw new Error('Could not read merch orders (HTTP ' + response.getResponseCode() + '). Check the Script Properties.');
    var page = JSON.parse(response.getContentText());
    if (!page.length) return orders;
    orders = orders.concat(page);
  }
}

function merchOrderTime(value) {
  return value ? Utilities.formatDate(new Date(value), 'Asia/Colombo', 'yyyy-MM-dd HH:mm') : '';
}

function merchOrderRow(order) {
  var delegate = order.registrations || {};
  var items = (order.order_items || []).map(function(item) {
    // Pack variants already name their colours, so only add the colour when it says something new.
    var color = item.color && (item.variant_label || '').indexOf(item.color) < 0 ? item.color : '';
    return [item.product_name, item.variant_label, item.size, color].filter(Boolean).join(' · ') + ' × ' + item.quantity;
  }).join('; ');
  return [
    order.reference, merchOrderTime(order.created_at), order.customer_name || delegate.full_name,
    order.customer_email || delegate.personal_email, order.customer_phone || delegate.phone,
    order.delegate_reference || delegate.reference, items, order.total_minor / 100, order.payment_status,
    order.status === 'reserved' ? 'pre-ordered' : order.status.replace(/_/g, ' '), merchOrderTime(order.collected_at)
  ].map(function(value) {
    if (typeof value === 'number') return value;
    var text = value === null || value === undefined ? '' : String(value);
    // Buyer-entered text must never run as a formula; this also keeps "+94…" phone numbers as text.
    return /^\s*[=+\-@]|^[\t\r\n]/.test(text) ? "'" + text : text;
  });
}

function merchOrdersSheet() {
  var book = SpreadsheetApp.openById(MERCH_SHEET_ID);
  var sheet = book.getSheetByName(MERCH_TAB);
  if (!sheet) sheet = book.insertSheet(MERCH_TAB, book.getSheets().length);
  var header = sheet.getRange(1, 1, 1, MERCH_HEADERS.length);
  if (sheet.getLastRow() === 0) {
    header.setValues([MERCH_HEADERS]).setFontWeight('bold').setBackground('#eeeeee');
    sheet.setFrozenRows(1);
    sheet.setColumnWidths(1, MERCH_HEADERS.length, 170);
    sheet.setColumnWidth(7, 420);
  }
  if (JSON.stringify(header.getValues()[0]) !== JSON.stringify(MERCH_HEADERS)) throw new Error('Merch Orders headers have changed. Restore the expected columns before syncing.');
  return sheet;
}

function writeMerchRows(sheet, row, values) {
  var missing = row + values.length - 1 - sheet.getMaxRows();
  if (missing > 0) sheet.insertRowsAfter(sheet.getMaxRows(), missing + 50);
  var range = sheet.getRange(row, 1, values.length, MERCH_HEADERS.length);
  range.setNumberFormat('@');
  sheet.getRange(row, MERCH_TOTAL_COLUMN, values.length, 1).setNumberFormat('#,##0');
  range.setValues(values);
}

/** Updates each order's own row and adds new orders at the bottom, so notes in extra columns stay beside the right order. */
function syncMerchOrders() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;
  try {
    var rows = merchOrdersFetch().map(merchOrderRow);
    var sheet = merchOrdersSheet();
    var current = sheet.getLastRow() > 1 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, MERCH_HEADERS.length).getValues() : [];
    var plain = function(row) { return JSON.stringify(row.map(function(value) { return String(value).replace(/^'/, ''); })); };
    var rowByOrder = {};
    current.forEach(function(row, i) {
      if (row[0] && rowByOrder[row[0]]) throw new Error('The same order appears twice in the sheet. Remove the duplicate row before syncing.');
      if (row[0]) rowByOrder[row[0]] = i + 2;
    });
    var added = [], seen = {};
    rows.forEach(function(row) {
      if (seen[row[0]]) return;
      seen[row[0]] = true;
      var at = rowByOrder[row[0]];
      if (!at) added.push(row);
      else if (plain(current[at - 2]) !== plain(row)) writeMerchRows(sheet, at, [row]);
    });
    if (added.length) writeMerchRows(sheet, sheet.getLastRow() + 1, added);
  } finally { lock.releaseLock(); }
}

function installMerchOrdersSync() {
  // Check that everything works before turning on the schedule. Re-running does not duplicate it.
  syncMerchOrders();
  ScriptApp.getProjectTriggers().forEach(function(trigger) {
    if (trigger.getHandlerFunction() === 'syncMerchOrders') ScriptApp.deleteTrigger(trigger);
  });
  ScriptApp.newTrigger('syncMerchOrders').timeBased().everyMinutes(5).create();
}

/** Adds a Catalyst menu to the spreadsheet for updating straight away. */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Catalyst').addItem('Update merch orders now', 'syncMerchOrders').addToUi();
}
