/**
 * CK SHOP — đồng bộ tab "Sản phẩm" lên website.
 *
 * Cài đặt: Tiện ích mở rộng → Apps Script → dán toàn bộ file này vào Code.gs → Lưu.
 * Tải lại Sheet, dùng menu "CK SHOP → Cài đặt kết nối" để nhập mã đồng bộ (SYNC_SECRET).
 * Xem README.md của dự án để biết chi tiết.
 */

var SHEET_NAME = 'Sản phẩm';
var DEFAULT_URL = 'https://keropi-ckshop.vercel.app/api/sync';
var MAX_IMAGES = 10;
var IMAGE_LOOP_MS = 4.5 * 60 * 1000; // Apps Script dừng ở 6 phút
var FAMILY_COLORS = ['#FFFFFF', '#FFF1F4'];
var FAMILY_BORDER = '#F8B0C1';

var COL = {
  id: 'Mã SP', artist: 'Nhóm', album: 'Album', version: 'Version', category: 'Loại',
  price: 'Giá', stock: 'Tồn kho', status: 'Trạng thái', images: 'Ảnh',
  description: 'Mô tả', priority: 'Ưu tiên', isNew: 'Mới về', importedAt: 'Ngày nhập', sync: 'Đồng bộ'
};
var PRIORITY = { 'ghim đầu': 0, 'cao': 1, 'bình thường': 2, 'thấp': 3 };

/* ───────────────────────── Menu ───────────────────────── */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('CK SHOP')
    .addItem('Đồng bộ lên web', 'syncNow')
    .addSeparator()
    .addItem('Thêm sản phẩm cùng họ', 'addSameFamily')
    .addItem('Sắp xếp và tô màu lại', 'sortAndRepaint')
    .addSeparator()
    .addItem('Cài đặt kết nối', 'setupConnection')
    .addItem('Bật/Tắt tự động (10 phút)', 'toggleAutoSync')
    .addToUi();
}

function setupConnection() {
  var ui = SpreadsheetApp.getUi();
  var props = PropertiesService.getScriptProperties();
  var secret = ui.prompt('Bước 1/2 — Mã đồng bộ (SYNC_SECRET)',
    'Dán đúng giá trị SYNC_SECRET đã đặt trên Vercel' +
    (props.getProperty('SYNC_SECRET') ? ' (để trống để giữ mã cũ)' : '') + ':', ui.ButtonSet.OK_CANCEL);
  if (secret.getSelectedButton() !== ui.Button.OK) return;
  var url = ui.prompt('Bước 2/2 — Địa chỉ đồng bộ (thường để trống)',
    'Để trống để dùng: ' + syncUrl() + '\nChỉ nhập nếu đổi tên miền web (bắt đầu bằng https://):', ui.ButtonSet.OK_CANCEL);
  if (url.getSelectedButton() !== ui.Button.OK) return;

  var s = secret.getResponseText().trim();
  var u = url.getResponseText().trim();
  if (s) props.setProperty('SYNC_SECRET', s);
  if (u && isUrl(u)) props.setProperty('SYNC_URL', u);
  else if (u) { ui.alert('Địa chỉ không hợp lệ (phải bắt đầu bằng https://) — dùng địa chỉ mặc định.'); props.deleteProperty('SYNC_URL'); }
  props.deleteProperty('LAST_HASH');
  ui.alert('Đã lưu. Bấm "CK SHOP → Đồng bộ lên web" để thử.');
}

function isUrl(u) {
  return /^https?:\/\/[^\s\/]+\.[^\s\/]+\/\S*$/.test(u);
}

/** Địa chỉ đã lưu nếu hợp lệ, không thì địa chỉ mặc định */
function syncUrl() {
  var u = PropertiesService.getScriptProperties().getProperty('SYNC_URL');
  return u && isUrl(u) ? u : DEFAULT_URL;
}

function toggleAutoSync() {
  var ui = SpreadsheetApp.getUi();
  var triggers = ScriptApp.getProjectTriggers().filter(function (t) {
    return t.getHandlerFunction() === 'autoSync';
  });
  if (triggers.length) {
    triggers.forEach(function (t) { ScriptApp.deleteTrigger(t); });
    ui.alert('Đã TẮT đồng bộ tự động.');
  } else {
    ScriptApp.newTrigger('autoSync').timeBased().everyMinutes(10).create();
    ui.alert('Đã BẬT đồng bộ tự động mỗi 10 phút.\nSheet chỉ gửi lên web khi có thay đổi.');
  }
}

/* ───────────────────────── Đồng bộ ───────────────────────── */

function syncNow() {
  var ss = SpreadsheetApp.getActive();
  try {
    ss.toast('Đang gửi dữ liệu lên web…', 'CK SHOP', 10);
    var r = runSync(false);
    if (!r) { SpreadsheetApp.getUi().alert('Một lần đồng bộ khác đang chạy, thử lại sau ít phút.'); return; }
    var lines = [
      'Thêm mới: ' + r.added + '   Cập nhật: ' + r.updated + '   Không đổi: ' + r.unchanged,
      'Đã xoá (không còn trong Sheet): ' + r.deleted + '   Hiện lại: ' + r.restored,
      'Ảnh đã xử lý: ' + r.imagesDone + (r.pending.length ? '   Còn chờ: ' + r.pending.length + ' sản phẩm (sẽ làm tiếp ở lần sau)' : ''),
    ];
    if (r.errorCount) lines.push('', '⚠ ' + r.errorCount + ' dòng có lỗi — xem cột "' + COL.sync + '".');
    SpreadsheetApp.getUi().alert('Đồng bộ xong', lines.join('\n'), SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (e) {
    if (e.massDelete) {
      var ui = SpreadsheetApp.getUi();
      var ans = ui.alert('Cảnh báo xoá hàng loạt', e.message + '\n\nChắc chắn XOÁ HẲN các sản phẩm này khỏi web (cả ảnh)?', ui.ButtonSet.YES_NO);
      if (ans === ui.Button.YES) { runSync(false, true); ss.toast('Đã đồng bộ.', 'CK SHOP'); }
      return;
    }
    SpreadsheetApp.getUi().alert('Lỗi đồng bộ', String(e.message || e), SpreadsheetApp.getUi().ButtonSet.OK);
  }
}

/** Trigger 10 phút: chỉ gửi khi dữ liệu đổi hoặc còn ảnh chờ xử lý */
function autoSync() {
  try {
    runSync(true);
  } catch (e) {
    console.error(e);
    setAlert(getSheet(), 'Đồng bộ tự động bị dừng: ' + (e.message || e) +
      (e.massDelete ? '\n\nNếu đúng là muốn xoá, bấm "CK SHOP → Đồng bộ lên web" rồi xác nhận.' : ''));
  }
}

/** Tô đỏ + ghi chú ở tiêu đề cột "Đồng bộ" khi đồng bộ tự động lỗi (không có ai thấy hộp thoại) */
function setAlert(sheet, message) {
  var cell = sheet.getRange(1, headerMap(sheet).sync + 1);
  if (message) {
    cell.setNote(Utilities.formatDate(new Date(), SpreadsheetApp.getActive().getSpreadsheetTimeZone(), 'dd/MM HH:mm') + ' — ' + message)
      .setBackground('#D93025');
  } else if (cell.getNote()) {
    cell.setNote('').setBackground(null);
    sheet.getRange(1, 1).copyTo(cell, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  }
}

function runSync(onlyIfChanged, allowMassDelete) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return null;
  try {
    var props = PropertiesService.getScriptProperties();
    var sheet = getSheet();
    var data = readSheet(sheet);
    var payload = data.rows;
    var hash = digest(JSON.stringify(payload));
    var hasPending = props.getProperty('PENDING') === '1';

    if (onlyIfChanged && hash === props.getProperty('LAST_HASH') && !hasPending) return null;

    var started = Date.now();
    var res, first;
    if (onlyIfChanged && hash === props.getProperty('LAST_HASH')) {
      res = post({ imagesOnly: true });
      first = null;
    } else {
      res = post({ rows: payload, allowMassDelete: !!allowMassDelete });
      first = res;
      props.setProperty('LAST_HASH', hash);
      props.setProperty('LAST_ISSUES', JSON.stringify({ issues: res.issues, rowIssues: res.rowIssues }));
    }

    var imagesDone = res.imagesDone;
    while (res.pending.length && Date.now() - started < IMAGE_LOOP_MS) {
      var before = res.pending.length;
      res = post({ imagesOnly: true });
      imagesDone += res.imagesDone;
      if (res.imagesDone === 0 && res.pending.length >= before) break; // không tiến triển
    }
    props.setProperty('PENDING', res.pending.length ? '1' : '0');

    var saved = JSON.parse(props.getProperty('LAST_ISSUES') || '{}');
    setAlert(sheet, null);
    var errorCount = writeBack(sheet, data, first ? first.dates : {}, saved.issues || {},
      saved.rowIssues || {}, res.imageIssues || {}, res.pending);

    // Ngày nhập vừa ghi làm dữ liệu đổi — cập nhật hash để lần tự động sau không gửi lại
    if (first && Object.keys(first.dates).length) {
      props.setProperty('LAST_HASH', digest(JSON.stringify(readSheet(sheet).rows)));
    }

    return {
      added: first ? first.added : 0, updated: first ? first.updated : 0,
      unchanged: first ? first.unchanged : 0, deleted: first ? first.deleted : 0,
      restored: first ? first.restored : 0, imagesDone: imagesDone,
      pending: res.pending, errorCount: errorCount
    };
  } finally {
    lock.releaseLock();
  }
}

function post(body) {
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty('SYNC_SECRET');
  if (!secret) throw new Error('Chưa nhập mã đồng bộ. Vào "CK SHOP → Cài đặt kết nối".');
  var resp = UrlFetchApp.fetch(syncUrl(), {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + secret },
    payload: JSON.stringify(body),
    muteHttpExceptions: true
  });
  var code = resp.getResponseCode();
  var json;
  try { json = JSON.parse(resp.getContentText()); } catch (e) { json = null; }
  if (code === 200 && json && json.ok) return json;
  var err = new Error((json && json.error) || ('Máy chủ trả về mã ' + code));
  if (code === 409) err.massDelete = true;
  throw err;
}

/* ───────────────────────── Đọc Sheet ───────────────────────── */

function getSheet() {
  var sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_NAME);
  if (!sheet) throw new Error('Không thấy tab "' + SHEET_NAME + '".');
  return sheet;
}

function headerMap(sheet) {
  var head = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var map = {};
  Object.keys(COL).forEach(function (k) {
    var i = head.map(function (h) { return String(h).trim(); }).indexOf(COL[k]);
    if (i < 0) throw new Error('Thiếu cột "' + COL[k] + '" ở dòng tiêu đề.');
    map[k] = i;
  });
  return map;
}

function readSheet(sheet) {
  var map = headerMap(sheet);
  var last = sheet.getLastRow();
  var values = last > 1 ? sheet.getRange(2, 1, last - 1, sheet.getLastColumn()).getValues() : [];
  var tz = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
  var folderCache = {};
  var rows = [];
  values.forEach(function (v, i) {
    var id = String(v[map.id]).trim();
    var artist = String(v[map.artist]).trim();
    var album = String(v[map.album]).trim();
    if (!id && !artist && !album) return; // dòng trống
    var img = parseImages(String(v[map.images]), folderCache);
    var pr = PRIORITY[String(v[map.priority]).trim().toLowerCase()];
    var d = v[map.importedAt];
    rows.push({
      row: i + 2, id: id, artist: artist, album: album,
      version: String(v[map.version]).trim(),
      category: String(v[map.category]).trim(),
      price: v[map.price] === '' ? null : v[map.price],
      stock: v[map.stock] === '' ? null : v[map.stock],
      status: String(v[map.status]).trim() || 'Còn hàng',
      images: img.ids,
      imageErrors: img.errors,
      description: String(v[map.description]).trim(),
      priority: pr === undefined ? 2 : pr,
      isNew: v[map.isNew] === true,
      importedAt: d instanceof Date ? Utilities.formatDate(d, tz, 'yyyy-MM-dd') : null
    });
  });
  return { rows: rows, map: map, count: values.length };
}

/** Nhận link file Drive, link thư mục Drive, hoặc ID; nhiều link cách nhau bằng xuống dòng/dấu phẩy */
function parseImages(cell, folderCache) {
  var ids = [], errors = [];
  cell.split(/[\s,;]+/).forEach(function (part) {
    if (!part) return;
    var folder = part.match(/\/folders\/([A-Za-z0-9_-]{10,})/);
    if (folder) {
      try {
        listFolderImages(folder[1], folderCache).forEach(function (x) { ids.push(x); });
      } catch (e) {
        errors.push('Không mở được thư mục ảnh (kiểm tra quyền chia sẻ)');
      }
      return;
    }
    var m = part.match(/\/d\/([A-Za-z0-9_-]{10,})/) || part.match(/[?&]id=([A-Za-z0-9_-]{10,})/) ||
      part.match(/^([A-Za-z0-9_-]{25,})$/);
    if (m) ids.push(m[1]);
    else errors.push('Link ảnh không hợp lệ: ' + part.slice(0, 40));
  });
  var unique = ids.filter(function (x, i) { return ids.indexOf(x) === i; });
  if (unique.length > MAX_IMAGES) errors.push('Chỉ lấy ' + MAX_IMAGES + ' ảnh đầu');
  return { ids: unique.slice(0, MAX_IMAGES), errors: errors };
}

function listFolderImages(folderId, folderCache) {
  if (folderCache[folderId]) return folderCache[folderId];
  var cache = CacheService.getScriptCache();
  var hit = cache.get('f:' + folderId);
  if (hit) return (folderCache[folderId] = JSON.parse(hit));
  var files = [];
  var it = DriveApp.getFolderById(folderId).getFiles();
  while (it.hasNext()) {
    var f = it.next();
    if (/^image\//.test(f.getMimeType())) files.push({ id: f.getId(), name: f.getName() });
  }
  files.sort(function (a, b) { return a.name.localeCompare(b.name, 'vi', { numeric: true }); });
  var out = files.slice(0, MAX_IMAGES).map(function (f) { return f.id; });
  cache.put('f:' + folderId, JSON.stringify(out), 600);
  return (folderCache[folderId] = out);
}

/* ───────────────────────── Ghi kết quả ───────────────────────── */

function writeBack(sheet, data, dates, issues, rowIssues, imageIssues, pending) {
  var map = data.map;
  if (!data.count) return 0;
  var pend = {};
  pending.forEach(function (id) { pend[id] = true; });
  var now = Utilities.formatDate(new Date(), SpreadsheetApp.getActive().getSpreadsheetTimeZone(), 'dd/MM HH:mm');
  var byRow = {};
  data.rows.forEach(function (r) { byRow[r.row] = r; });

  var dateRange = sheet.getRange(2, map.importedAt + 1, data.count, 1);
  var dateVals = dateRange.getValues();
  var dateChanged = false;
  var status = [];
  var errorCount = 0;

  for (var i = 0; i < data.count; i++) {
    var rowNo = i + 2;
    var r = byRow[rowNo];
    if (!r) { status.push(['']); continue; }
    var msgs = [];
    if (rowIssues[rowNo]) msgs.push(rowIssues[rowNo]);
    if (r.id && issues[r.id]) msgs.push(issues[r.id]);
    if (r.id && imageIssues[r.id]) msgs.push(imageIssues[r.id]);
    if (msgs.length) { errorCount++; status.push(['⚠ ' + msgs.join('; ')]); }
    else if (pend[r.id]) status.push(['⏳ Đang xử lý ảnh']);
    else status.push(['✓ ' + now]);

    if (r.id && dates[r.id] && !(dateVals[i][0] instanceof Date)) {
      var p = dates[r.id].split('-');
      dateVals[i][0] = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
      dateChanged = true;
    }
  }
  if (dateChanged) dateRange.setValues(dateVals);
  sheet.getRange(2, map.sync + 1, data.count, 1).setValues(status);
  return errorCount;
}

function digest(s) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8));
}

/* ───────────────────────── Tiện ích Sheet ───────────────────────── */

function familyOf(id) {
  return String(id).trim().toUpperCase().replace(/\d+$/, '');
}

/** Chèn dòng mới ở cuối họ mã của dòng đang chọn, điền sẵn mã kế tiếp */
function addSameFamily() {
  var sheet = getSheet();
  var ui = SpreadsheetApp.getUi();
  if (SpreadsheetApp.getActiveSheet().getName() !== SHEET_NAME) {
    ui.alert('Hãy chọn một ô trong tab "' + SHEET_NAME + '" trước.'); return;
  }
  var map = headerMap(sheet);
  var cur = sheet.getActiveCell().getRow();
  var last = sheet.getLastRow();
  if (cur < 2 || cur > last) { ui.alert('Chọn một dòng sản phẩm có sẵn (không phải tiêu đề).'); return; }

  var ids = sheet.getRange(2, map.id + 1, last - 1, 1).getValues().map(function (r) { return String(r[0]).trim(); });
  var fam = familyOf(ids[cur - 2]);
  if (!fam) { ui.alert('Dòng đang chọn chưa có Mã SP.'); return; }

  var end = cur, maxNum = 0, width = 3;
  ids.forEach(function (id, i) {
    if (familyOf(id) !== fam) return;
    var m = id.match(/(\d+)$/);
    if (m) { maxNum = Math.max(maxNum, Number(m[1])); width = Math.max(width, m[1].length); }
    end = Math.max(end, i + 2);
  });
  var num = String(maxNum + 1);
  while (num.length < width) num = '0' + num;
  var newId = fam + num;

  sheet.insertRowAfter(end);
  var row = end + 1;
  // Giữ định dạng/chip của dòng trên
  sheet.getRange(end, 1, 1, sheet.getLastColumn()).copyTo(sheet.getRange(row, 1, 1, sheet.getLastColumn()),
    SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  sheet.getRange(end, 1, 1, sheet.getLastColumn()).copyTo(sheet.getRange(row, 1, 1, sheet.getLastColumn()),
    SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false);
  var src = sheet.getRange(end, 1, 1, sheet.getLastColumn()).getValues()[0];
  var vals = sheet.getRange(row, 1, 1, sheet.getLastColumn()).getValues()[0].map(function () { return ''; });
  vals[map.id] = newId;
  vals[map.artist] = src[map.artist];
  vals[map.category] = src[map.category];
  vals[map.status] = 'Còn hàng';
  vals[map.priority] = 'Bình thường';
  vals[map.isNew] = true;
  var t = new Date();
  vals[map.importedAt] = new Date(t.getFullYear(), t.getMonth(), t.getDate());
  sheet.getRange(row, 1, 1, vals.length).setValues([vals]);
  sheet.getRange(row, map.album + 1).activate();
  SpreadsheetApp.getActive().toast('Đã thêm ' + newId + ' ở dòng ' + row + '. Nhập Album, Giá, Ảnh…', 'CK SHOP', 6);
}

/** Sắp xếp theo họ mã (giữ thứ tự xuất hiện đầu tiên) rồi theo số, tô màu xen kẽ từng họ, gom nhóm dòng */
function sortAndRepaint() {
  var sheet = getSheet();
  var map = headerMap(sheet);
  var last = sheet.getLastRow();
  if (last < 2) return;
  var width = sheet.getLastColumn();
  var range = sheet.getRange(2, 1, last - 1, width);
  var values = range.getValues();

  // Bỏ dòng trống ở giữa
  var items = values.map(function (v, i) { return { v: v, i: i }; }).filter(function (x) {
    return x.v.some(function (c) { return c !== '' && c !== null; });
  });
  var order = {};
  items.forEach(function (x) {
    var f = familyOf(x.v[map.id]);
    if (!(f in order)) order[f] = Object.keys(order).length;
  });
  items.sort(function (a, b) {
    var fa = familyOf(a.v[map.id]), fb = familyOf(b.v[map.id]);
    if (fa !== fb) return order[fa] - order[fb];
    var na = Number((String(a.v[map.id]).match(/(\d+)$/) || [0, Infinity])[1]);
    var nb = Number((String(b.v[map.id]).match(/(\d+)$/) || [0, Infinity])[1]);
    return na - nb || a.i - b.i;
  });

  // Ghi lại theo thứ tự mới (giữ công thức nếu có)
  var formulas = range.getFormulas();
  var out = items.map(function (x) {
    return x.v.map(function (c, j) { return formulas[x.i][j] || c; });
  });
  while (out.length < values.length) out.push(values[0].map(function () { return ''; }));
  range.setValues(out);

  repaint(sheet, map, items.length);
  SpreadsheetApp.getActive().toast('Đã sắp xếp và tô màu lại ' + items.length + ' dòng.', 'CK SHOP', 5);
}

function repaint(sheet, map, count) {
  var width = sheet.getLastColumn();
  var maxRows = sheet.getMaxRows();
  var ids = sheet.getRange(2, map.id + 1, count, 1).getValues().map(function (r) { return familyOf(r[0]); });

  // Xóa nhóm dòng cũ
  for (var d = 0; d < 5; d++) {
    try { sheet.getRange(2, 1, maxRows - 1, 1).shiftRowGroupDepth(-1); } catch (e) { break; }
  }
  sheet.setRowGroupControlPosition(SpreadsheetApp.GroupControlTogglePosition.BEFORE);

  var all = sheet.getRange(2, 1, maxRows - 1, width);
  all.setBorder(false, null, null, null, null, null);
  all.setBackground(null);

  var families = [];
  ids.forEach(function (f, i) {
    if (!families.length || families[families.length - 1].f !== f) families.push({ f: f, start: i + 2, len: 1 });
    else families[families.length - 1].len++;
  });
  families.forEach(function (fam, k) {
    var block = sheet.getRange(fam.start, 1, fam.len, width);
    block.setBackground(FAMILY_COLORS[k % 2]);
    if (k > 0) {
      sheet.getRange(fam.start, 1, 1, width)
        .setBorder(true, null, null, null, null, null, FAMILY_BORDER, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
    }
    if (fam.len > 1) sheet.getRange(fam.start + 1, 1, fam.len - 1, 1).shiftRowGroupDepth(1);
  });
}
