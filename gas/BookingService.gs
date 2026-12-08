/**
 * BookingService.gs
 * โมดูลจองห้อง เช็กอิน จบการใช้งาน และป้องกันการจองซ้อนด้วย LockService
 */

function createBooking_(payload, nowIsoOptional) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return { ok: false, code: 'ERR_LOCK_TIMEOUT', error: 'ระบบกำลังประมวลผลการจองอื่นอยู่ กรุณาลองใหม่อีกครั้ง' };
  }

  try {
    var settings = getSettingsMap_();
    var user = assertAuthorizedUser_(payload.user_id);
    var rooms = readTable_(SHEET_NAMES.ROOMS);
    var roomRow = null;
    for (var i = 0; i < rooms.length; i++) {
      if (String(rooms[i].room_id) === String(payload.room_id)) {
        roomRow = rooms[i];
        break;
      }
    }
    if (!roomRow) {
      return { ok: false, code: 'ERR_ROOM_NOT_FOUND', error: 'ไม่พบห้องเรียนที่ระบุ' };
    }
    if (String(roomRow.is_active).toLowerCase() === 'false' || roomRow.is_active === false) {
      return { ok: false, code: 'ERR_ROOM_INACTIVE', error: 'ห้องเรียนปิดปรับปรุงชั่วคราว' };
    }

    var perm = canUserBookRoom_(user, roomRow, settings);
    if (!perm.allowed) {
      return { ok: false, code: 'ERR_PERMISSION_DENIED', error: perm.reason };
    }

    var attendees = Number(payload.attendee_count || 0);
    if (attendees < 1 || attendees > Number(roomRow.capacity)) {
      return { ok: false, code: 'ERR_OVER_CAPACITY', error: 'จำนวนผู้ใช้งานไม่ถูกต้องหรือเกินความจุห้อง' };
    }

    var startMin = parseTimeToMinutes_(payload.start_time);
    var endMin = parseTimeToMinutes_(payload.end_time);
    var openMin = parseTimeToMinutes_(settings.open_time);
    var closeMin = parseTimeToMinutes_(settings.close_time);

    if (startMin < 0 || endMin <= startMin) {
      return { ok: false, code: 'ERR_INVALID_TIME_RANGE', error: 'ช่วงเวลาไม่ถูกต้อง' };
    }
    if (startMin < openMin || endMin > closeMin) {
      return { ok: false, code: 'ERR_OUTSIDE_HOURS', error: 'อยู่นอกเวลาเปิดทำการของอาคาร' };
    }
    if ((endMin - startMin) / 60 > settings.max_booking_hours) {
      return { ok: false, code: 'ERR_MAX_DURATION', error: 'เกินระยะเวลาจองสูงสุดต่อครั้ง (' + settings.max_booking_hours + ' ชม.)' };
    }

    // ตรวจสอบเวลาทับซ้อนภายใน LockService ก่อนบันทึกจริง
    var bookings = readTable_(SHEET_NAMES.BOOKINGS);
    for (var j = 0; j < bookings.length; j++) {
      var b = bookings[j];
      if (
        String(b.room_id) === String(payload.room_id) &&
        String(b.booking_date) === String(payload.booking_date) &&
        (String(b.status) === 'BOOKED' || String(b.status) === 'IN_USE') &&
        isTimeOverlap_(payload.start_time, payload.end_time, b.start_time, b.end_time)
      ) {
        return {
          ok: false,
          code: 'ERR_TIME_CONFLICT',
          error: 'ช่วงเวลาทับซ้อนกับการจอง ' + b.booking_id + ' (' + b.start_time + '-' + b.end_time + ')'
        };
      }
    }

    var nowDate = nowIsoOptional ? new Date(nowIsoOptional) : new Date();
    var tz = Session.getScriptTimeZone() || 'Asia/Bangkok';
    var todayIso = Utilities.formatDate(nowDate, tz, 'yyyy-MM-dd');
    var nowMin = parseTimeToMinutes_(Utilities.formatDate(nowDate, tz, 'HH:mm'));
    var nowIso = nowDate.toISOString();
    var isRealtimeActiveWindow = (String(payload.booking_date) === todayIso && startMin <= nowMin && nowMin < endMin);

    var bookingId = 'BK-' + String(payload.booking_date).replace(/-/g, '') + '-' + String(bookings.length + 1).padStart(3, '0');
    var record = {
      booking_id: bookingId,
      room_id: String(roomRow.room_id),
      user_id: String(user.user_id),
      user_name: String(user.full_name),
      user_role: String(user.role),
      booking_date: String(payload.booking_date),
      start_time: String(payload.start_time),
      end_time: String(payload.end_time),
      purpose: String(payload.purpose || '').trim(),
      attendee_count: attendees,
      status: isRealtimeActiveWindow ? 'IN_USE' : 'BOOKED',
      created_at: nowIso,
      checked_in_at: isRealtimeActiveWindow ? nowIso : '',
      checked_in_by: isRealtimeActiveWindow ? 'ระบบอัตโนมัติ (จองในช่วงเวลาจริง)' : '',
      checked_out_at: ''
    };

    appendRowObject_(SHEET_NAMES.BOOKINGS, record);
    appendRowObject_(SHEET_NAMES.USAGE_LOG, {
      log_id: 'LOG-' + Date.now(),
      booking_id: bookingId,
      room_id: String(roomRow.room_id),
      room_code: String(roomRow.room_code),
      actor_user_id: String(user.user_id),
      actor_name: String(user.full_name),
      action_type: 'BOOKING_CREATED',
      note: 'จองห้อง ' + roomRow.room_code + ' ช่วง ' + payload.start_time + '-' + payload.end_time,
      timestamp: nowIso
    });

    if (isRealtimeActiveWindow) {
      appendRowObject_(SHEET_NAMES.USAGE_LOG, {
        log_id: 'LOG-RT-' + Date.now(),
        booking_id: bookingId,
        room_id: String(roomRow.room_id),
        room_code: String(roomRow.room_code),
        actor_user_id: 'SYSTEM',
        actor_name: 'ระบบอัตโนมัติ',
        action_type: 'AUTO_REALTIME_CHECKIN',
        note: 'เช็กอินเริ่มใช้งานห้อง ' + roomRow.room_code + ' อัตโนมัติทันที (จองในช่วงเวลาจริง ' + payload.start_time + '-' + payload.end_time + ')',
        timestamp: nowIso
      });
    }

    return { ok: true, data: record };
  } finally {
    lock.releaseLock();
  }
}

function checkInBooking_(bookingId, actorUserId, isAdminConfirm) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return { ok: false, code: 'ERR_LOCK_TIMEOUT', error: 'ไม่สามารถล็อกรายการได้ในขณะนี้' };
  }

  try {
    var actor = isAdminConfirm ? assertAdmin_(actorUserId) : assertAuthorizedUser_(actorUserId);
    var bookings = readTable_(SHEET_NAMES.BOOKINGS);
    var target = null;
    for (var i = 0; i < bookings.length; i++) {
      if (String(bookings[i].booking_id) === String(bookingId)) {
        target = bookings[i];
        break;
      }
    }
    if (!target) return { ok: false, code: 'ERR_NOT_FOUND', error: 'ไม่พบรายการจอง' };
    if (String(target.status) !== 'BOOKED') {
      return { ok: false, code: 'ERR_INVALID_STATE', error: 'เปลี่ยนสถานะเป็นกำลังใช้งานได้เฉพาะรายการที่จองไว้เท่านั้น' };
    }
    if (!isAdminConfirm && String(target.user_id) !== String(actor.user_id) && String(actor.role) !== 'ADMIN') {
      return { ok: false, code: 'ERR_FORBIDDEN', error: 'ไม่มีสิทธิ์เช็กอินรายการของผู้อื่น' };
    }

    var nowIso = new Date().toISOString();
    updateRowByKey_(SHEET_NAMES.BOOKINGS, 'booking_id', bookingId, {
      status: 'IN_USE',
      checked_in_at: nowIso,
      checked_in_by: String(actor.full_name)
    });

    appendRowObject_(SHEET_NAMES.USAGE_LOG, {
      log_id: 'LOG-' + Date.now(),
      booking_id: bookingId,
      room_id: String(target.room_id),
      room_code: String(target.room_id).replace('RM-', ''),
      actor_user_id: String(actor.user_id),
      actor_name: String(actor.full_name),
      action_type: isAdminConfirm ? 'ADMIN_CONFIRM_IN_USE' : 'USER_CHECKIN',
      note: isAdminConfirm ? 'ผู้ดูแลยืนยันเข้าใช้งาน' : 'ผู้ใช้เช็กอินเข้าใช้งาน',
      timestamp: nowIso
    });

    return { ok: true, data: { booking_id: bookingId, status: 'IN_USE' } };
  } finally {
    lock.releaseLock();
  }
}

function updateBookingTerminalState_(bookingId, actorUserId, nextAction) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return { ok: false, code: 'ERR_LOCK_TIMEOUT', error: 'ระบบกำลังประมวลผล กรุณาลองใหม่' };
  }

  try {
    var actor = assertAuthorizedUser_(actorUserId);
    var bookings = readTable_(SHEET_NAMES.BOOKINGS);
    var target = null;
    for (var i = 0; i < bookings.length; i++) {
      if (String(bookings[i].booking_id) === String(bookingId)) {
        target = bookings[i];
        break;
      }
    }
    if (!target) return { ok: false, code: 'ERR_NOT_FOUND', error: 'ไม่พบรายการจอง' };
    if (String(target.user_id) !== String(actor.user_id) && String(actor.role) !== 'ADMIN') {
      return { ok: false, code: 'ERR_FORBIDDEN', error: 'ไม่มีสิทธิ์แก้ไขรายการของผู้อื่น' };
    }

    var nowIso = new Date().toISOString();
    var nextStatus = nextAction === 'CHECK_OUT' ? 'COMPLETED' : 'CANCELLED';
    var patch = { status: nextStatus };
    if (nextAction === 'CHECK_OUT') {
      patch.checked_out_at = nowIso;
    }

    updateRowByKey_(SHEET_NAMES.BOOKINGS, 'booking_id', bookingId, patch);
    appendRowObject_(SHEET_NAMES.USAGE_LOG, {
      log_id: 'LOG-' + Date.now(),
      booking_id: bookingId,
      room_id: String(target.room_id),
      room_code: String(target.room_id).replace('RM-', ''),
      actor_user_id: String(actor.user_id),
      actor_name: String(actor.full_name),
      action_type: nextAction === 'CHECK_OUT' ? 'CHECK_OUT' : 'BOOKING_CANCELLED',
      note: nextAction === 'CHECK_OUT' ? 'จบการใช้งานห้อง' : 'ยกเลิกการจอง',
      timestamp: nowIso
    });

    if (nextAction === 'CHECK_OUT') {
      reconcileBookingQueueInternal_(new Date(), String(target.room_id));
    }

    return { ok: true, data: { booking_id: bookingId, status: nextStatus } };
  } finally {
    lock.releaseLock();
  }
}

/**
 * ตรวจสอบและอัปเดตคิวอัตโนมัติ (ใช้ได้ทั้งจาก API และ Time-driven Trigger ทุก 1-5 นาที)
 */
function reconcileBookingQueue_(nowIsoOptional, justCompletedRoomId) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return { ok: false, code: 'ERR_LOCK_TIMEOUT', error: 'ระบบกำลังประมวลผลคิวอื่นอยู่' };
  }
  try {
    var nowDate = nowIsoOptional ? new Date(nowIsoOptional) : new Date();
    var summary = reconcileBookingQueueInternal_(nowDate, justCompletedRoomId);
    return { ok: true, data: summary };
  } finally {
    lock.releaseLock();
  }
}

function autoReconcileTrigger() {
  return reconcileBookingQueue_();
}

function reconcileBookingQueueInternal_(nowDate, justCompletedRoomId) {
  var settings = getSettingsMap_();
  var rooms = readTable_(SHEET_NAMES.ROOMS);
  var bookings = readTable_(SHEET_NAMES.BOOKINGS);

  var tz = Session.getScriptTimeZone() || 'Asia/Bangkok';
  var todayIso = Utilities.formatDate(nowDate, tz, 'yyyy-MM-dd');
  var hhmm = Utilities.formatDate(nowDate, tz, 'HH:mm');
  var nowMin = parseTimeToMinutes_(hhmm);
  var nowIso = nowDate.toISOString();
  var leadMin = Math.max(Number(settings.checkin_window_before_min || 15), 30);

  var freedRooms = {};
  if (justCompletedRoomId) freedRooms[String(justCompletedRoomId)] = true;

  var autoEndedRooms = [];
  var autoStartedDetails = [];

  // 1) สิ้นสุดการใช้งานอัตโนมัติตามเวลาปัจจุบัน
  if (settings.auto_checkout_enabled) {
    for (var i = 0; i < bookings.length; i++) {
      var b = bookings[i];
      if (String(b.status) !== 'IN_USE') continue;
      var bDate = String(b.booking_date);
      var endMin = parseTimeToMinutes_(b.end_time);
      if (bDate < todayIso || (bDate === todayIso && endMin <= nowMin)) {
        updateRowByKey_(SHEET_NAMES.BOOKINGS, 'booking_id', b.booking_id, {
          status: 'COMPLETED',
          checked_out_at: nowIso
        });
        b.status = 'COMPLETED';
        var roomCode = String(b.room_id).replace('RM-', '');
        freedRooms[String(b.room_id)] = true;
        autoEndedRooms.push(roomCode);

        appendRowObject_(SHEET_NAMES.USAGE_LOG, {
          log_id: 'LOG-AUTO-END-' + Date.now() + '-' + i,
          booking_id: String(b.booking_id),
          room_id: String(b.room_id),
          room_code: roomCode,
          actor_user_id: 'SYSTEM',
          actor_name: 'ระบบอัตโนมัติ',
          action_type: 'AUTO_CHECKOUT',
          note: 'สิ้นสุดการใช้งานห้อง ' + roomCode + ' อัตโนมัติตามเวลา (' + b.end_time + ')',
          timestamp: nowIso
        });
      }
    }
  }

  // 2) เช็กอินอัตโนมัติเมื่อถึงช่วงเวลาใช้งานจริง หรือเมื่อมีครูจองคิวใช้งานต่อ
  for (var r = 0; r < rooms.length; r++) {
    var rm = rooms[r];
    if (String(rm.is_active).toLowerCase() === 'false' || rm.is_active === false) continue;

    var roomBookings = bookings.filter(function (item) {
      return String(item.room_id) === String(rm.room_id) && String(item.booking_date) === todayIso;
    });
    roomBookings.sort(function (a, b) {
      return parseTimeToMinutes_(a.start_time) - parseTimeToMinutes_(b.start_time);
    });

    var hasInUse = roomBookings.some(function (item) { return String(item.status) === 'IN_USE'; });
    if (hasInUse) continue;

    var roomJustFreed = Boolean(freedRooms[String(rm.room_id)]);
    var candidate = null;

    for (var k = 0; k < roomBookings.length; k++) {
      var cand = roomBookings[k];
      if (String(cand.status) !== 'BOOKED') continue;
      var sMin = parseTimeToMinutes_(cand.start_time);
      var eMin = parseTimeToMinutes_(cand.end_time);
      if (nowMin >= eMin) continue;

      if (sMin <= nowMin && nowMin < eMin) {
        candidate = cand;
        break;
      }

      if (
        settings.auto_teacher_checkin_enabled &&
        String(cand.user_role) === 'TEACHER' &&
        roomJustFreed &&
        nowMin >= sMin - leadMin
      ) {
        candidate = cand;
        break;
      }
    }

    if (candidate) {
      var isRealtimeStart = parseTimeToMinutes_(candidate.start_time) <= nowMin;
      updateRowByKey_(SHEET_NAMES.BOOKINGS, 'booking_id', candidate.booking_id, {
        status: 'IN_USE',
        checked_in_at: nowIso,
        checked_in_by: isRealtimeStart
          ? 'ระบบอัตโนมัติ (ถึงเวลาใช้งานจริง)'
          : 'ระบบอัตโนมัติ (คิวครูถัดไป)'
      });
      var rmCode = String(rm.room_code);
      autoStartedDetails.push('ห้อง ' + rmCode + ' (' + candidate.user_name + ')');

      appendRowObject_(SHEET_NAMES.USAGE_LOG, {
        log_id: 'LOG-AUTO-IN-' + Date.now() + '-' + r,
        booking_id: String(candidate.booking_id),
        room_id: String(rm.room_id),
        room_code: rmCode,
        actor_user_id: 'SYSTEM',
        actor_name: 'ระบบอัตโนมัติ',
        action_type: isRealtimeStart ? 'AUTO_REALTIME_CHECKIN' : 'AUTO_TEACHER_CHECKIN',
        note: isRealtimeStart
          ? 'เช็กอินเริ่มใช้งานห้อง ' + rmCode + ' อัตโนมัติตามเวลาจริง (' + candidate.user_name + ' · ' + candidate.start_time + '-' + candidate.end_time + ')'
          : 'เช็กอินคิวครูถัดไปห้อง ' + rmCode + ' อัตโนมัติ (' + candidate.user_name + ' · ' + candidate.start_time + '-' + candidate.end_time + ')',
        timestamp: nowIso
      });
    }
  }

  return {
    autoEndedCount: autoEndedRooms.length,
    autoStartedCount: autoStartedDetails.length,
    autoEndedRooms: autoEndedRooms,
    autoStartedDetails: autoStartedDetails
  };
}
