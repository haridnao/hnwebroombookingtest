/**
 * RoomService.gs
 * โมดูลจัดการข้อมูลห้องเรียนและการคำนวณสถานะ (ว่าง / จองแล้ว / กำลังใช้งาน)
 */

function normalizeRoomRow_(r) {
  var equipment = [];
  try {
    equipment = JSON.parse(r.equipment_json || '[]');
  } catch (e) {
    equipment = [];
  }
  return {
    room_id: String(r.room_id),
    building_name: String(r.building_name),
    floor: Number(r.floor || 1),
    wing: String(r.wing || 'LEFT'),
    room_code: String(r.room_code),
    room_name: String(r.room_name),
    room_type: String(r.room_type),
    capacity: Number(r.capacity || 0),
    equipment: equipment,
    allowed_roles: String(r.allowed_roles_csv || '').split(',').map(function (x) { return x.trim(); }),
    is_active: String(r.is_active).toLowerCase() !== 'false' && r.is_active !== false,
    maintenance_note: String(r.maintenance_note || ''),
    accent_color: String(r.accent_color || '#38BDF8'),
    grid_x: Number(r.grid_x || 0),
    grid_z: Number(r.grid_z || 0)
  };
}

function getSystemState_(queryDate, slotStart, slotEnd) {
  reconcileBookingQueue_();
  var targetDate = queryDate || formatIsoDate_(new Date());
  var roomsRaw = readTable_(SHEET_NAMES.ROOMS);
  var bookingsRaw = readTable_(SHEET_NAMES.BOOKINGS);
  var usersRaw = readTable_(SHEET_NAMES.USERS);
  var logsRaw = readTable_(SHEET_NAMES.USAGE_LOG);
  var settings = getSettingsMap_();

  var rooms = roomsRaw.map(normalizeRoomRow_);
  var bookings = bookingsRaw.map(function (b) {
    return {
      booking_id: String(b.booking_id),
      room_id: String(b.room_id),
      user_id: String(b.user_id),
      user_name: String(b.user_name),
      user_role: String(b.user_role),
      booking_date: String(b.booking_date),
      start_time: String(b.start_time),
      end_time: String(b.end_time),
      purpose: String(b.purpose),
      attendee_count: Number(b.attendee_count || 1),
      status: String(b.status),
      created_at: String(b.created_at),
      checked_in_at: b.checked_in_at ? String(b.checked_in_at) : '',
      checked_in_by: b.checked_in_by ? String(b.checked_in_by) : '',
      checked_out_at: b.checked_out_at ? String(b.checked_out_at) : ''
    };
  });

  return {
    query_date: targetDate,
    slot_start: slotStart || '09:00',
    slot_end: slotEnd || '10:30',
    rooms: rooms,
    bookings: bookings,
    users: usersRaw,
    usageLogs: logsRaw.reverse().slice(0, 100),
    settings: settings
  };
}
