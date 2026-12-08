/**
 * AdminService.gs
 * โมดูลผู้ดูแลระบบ: จัดการสถานะห้องเรียน และแก้ไข Settings
 */

function adminToggleRoomActive_(actorUserId, roomId, isActive, maintenanceNote) {
  assertAdmin_(actorUserId);
  var ok = updateRowByKey_(SHEET_NAMES.ROOMS, 'room_id', roomId, {
    is_active: Boolean(isActive),
    maintenance_note: String(maintenanceNote || '')
  });
  if (!ok) return { ok: false, code: 'ERR_ROOM_NOT_FOUND', error: 'ไม่พบห้องเรียน' };
  return { ok: true, data: { room_id: roomId, is_active: Boolean(isActive) } };
}

function adminUpdateSettings_(actorUserId, updates) {
  assertAdmin_(actorUserId);
  for (var key in updates) {
    if (!Object.prototype.hasOwnProperty.call(updates, key)) continue;
    updateRowByKey_(SHEET_NAMES.SETTINGS, 'setting_key', key, {
      setting_value: String(updates[key])
    });
  }
  return { ok: true, data: getSettingsMap_() };
}
