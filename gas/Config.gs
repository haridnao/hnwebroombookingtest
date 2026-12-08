/**
 * Config.gs
 * ค่าคงที่ ชื่อชีต โครงสร้างคอลัมน์ และฟังก์ชันช่วยจัดการเวลา/JSON
 */

var SHEET_NAMES = {
  ROOMS: 'Rooms',
  BOOKINGS: 'Bookings',
  USERS: 'Users',
  USAGE_LOG: 'UsageLog',
  SETTINGS: 'Settings'
};

var SCHEMAS = {
  Rooms: [
    'room_id', 'building_name', 'floor', 'wing', 'room_code', 'room_name',
    'room_type', 'capacity', 'equipment_json', 'allowed_roles_csv',
    'is_active', 'maintenance_note', 'accent_color', 'grid_x', 'grid_z'
  ],
  Bookings: [
    'booking_id', 'room_id', 'user_id', 'user_name', 'user_role',
    'booking_date', 'start_time', 'end_time', 'purpose', 'attendee_count',
    'status', 'created_at', 'checked_in_at', 'checked_in_by', 'checked_out_at'
  ],
  Users: [
    'user_id', 'email', 'full_name', 'role', 'department', 'is_active'
  ],
  UsageLog: [
    'log_id', 'booking_id', 'room_id', 'room_code', 'actor_user_id',
    'actor_name', 'action_type', 'note', 'timestamp'
  ],
  Settings: [
    'setting_key', 'setting_value', 'description'
  ]
};

function jsonResponse_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function parseTimeToMinutes_(hhmm) {
  var match = /^(\d{2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!match) return -1;
  var h = Number(match[1]);
  var m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return -1;
  return h * 60 + m;
}

function isTimeOverlap_(startA, endA, startB, endB) {
  var sA = parseTimeToMinutes_(startA);
  var eA = parseTimeToMinutes_(endA);
  var sB = parseTimeToMinutes_(startB);
  var eB = parseTimeToMinutes_(endB);
  if (sA < 0 || eA < 0 || sB < 0 || eB < 0) return false;
  return sA < eB && sB < eA;
}

function formatIsoDate_(dateObj) {
  var tz = Session.getScriptTimeZone() || 'Asia/Bangkok';
  return Utilities.formatDate(dateObj, tz, 'yyyy-MM-dd');
}
