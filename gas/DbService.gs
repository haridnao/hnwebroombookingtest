/**
 * DbService.gs
 * โมดูลเชื่อมต่อและอ่าน/เขียน Google Sheets แบบมีโครงสร้าง
 */

function getSpreadsheet_() {
  var propId = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (propId) {
    return SpreadsheetApp.openById(propId);
  }
  return SpreadsheetApp.getActiveSpreadsheet();
}

function getSheet_(sheetName) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    throw new Error('ไม่พบชีต "' + sheetName + '" กรุณารัน setupDatabaseAndSeed() ก่อน');
  }
  return sheet;
}

function readTable_(sheetName) {
  var sheet = getSheet_(sheetName);
  var values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];

  var headers = values[0].map(function (h) { return String(h).trim(); });
  var rows = [];

  for (var i = 1; i < values.length; i++) {
    var rowArr = values[i];
    if (rowArr.join('') === '') continue;
    var obj = { _rowIndex: i + 1 };
    for (var c = 0; c < headers.length; c++) {
      obj[headers[c]] = rowArr[c];
    }
    rows.push(obj);
  }
  return rows;
}

function appendRowObject_(sheetName, obj) {
  var sheet = getSheet_(sheetName);
  var headers = SCHEMAS[sheetName];
  var rowValues = headers.map(function (key) {
    return obj[key] !== undefined && obj[key] !== null ? obj[key] : '';
  });
  sheet.appendRow(rowValues);
  SpreadsheetApp.flush();
}

function updateRowByKey_(sheetName, keyCol, keyValue, updates) {
  var sheet = getSheet_(sheetName);
  var values = sheet.getDataRange().getValues();
  if (values.length <= 1) return false;

  var headers = values[0].map(function (h) { return String(h).trim(); });
  var keyIdx = headers.indexOf(keyCol);
  if (keyIdx === -1) throw new Error('ไม่พบคอลัมน์ ' + keyCol);

  for (var i = 1; i < values.length; i++) {
    if (String(values[i][keyIdx]) === String(keyValue)) {
      var rowNumber = i + 1;
      for (var field in updates) {
        if (!Object.prototype.hasOwnProperty.call(updates, field)) continue;
        var colIdx = headers.indexOf(field);
        if (colIdx !== -1) {
          sheet.getRange(rowNumber, colIdx + 1).setValue(updates[field]);
        }
      }
      SpreadsheetApp.flush();
      return true;
    }
  }
  return false;
}

function getSettingsMap_() {
  var rows = readTable_(SHEET_NAMES.SETTINGS);
  var map = {};
  rows.forEach(function (r) {
    map[String(r.setting_key)] = r.setting_value;
  });
  return {
    building_name: String(map.building_name || 'อาคาร 1 — อาคารเรียนนวัตกรรม'),
    open_time: String(map.open_time || '07:30'),
    close_time: String(map.close_time || '22:00'),
    max_booking_hours: Number(map.max_booking_hours || 4),
    advance_booking_days: Number(map.advance_booking_days || 14),
    checkin_window_before_min: Number(map.checkin_window_before_min || 15),
    checkin_window_after_min: Number(map.checkin_window_after_min || 20),
    allow_student_booking: String(map.allow_student_booking) !== 'false',
    require_admin_for_lab: String(map.require_admin_for_lab) === 'true',
    auto_checkout_enabled: String(map.auto_checkout_enabled) !== 'false',
    auto_teacher_checkin_enabled: String(map.auto_teacher_checkin_enabled) !== 'false'
  };
}
