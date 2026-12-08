import type {
  Booking,
  ClassroomDatabase,
  CreateBookingInput,
  Room,
  RoomStatus,
  RoomWithDerivedStatus,
  SystemSettings,
  UsageLogEntry,
  User,
} from '../types/classroom';

export const TIME_SLOTS = [
  { id: 'slot-1', label: '08:00 - 09:00', start: '08:00', end: '09:00' },
  { id: 'slot-2', label: '09:00 - 10:30', start: '09:00', end: '10:30' },
  { id: 'slot-3', label: '10:30 - 12:00', start: '10:30', end: '12:00' },
  { id: 'slot-4', label: '13:00 - 14:30', start: '13:00', end: '14:30' },
  { id: 'slot-5', label: '14:30 - 16:00', start: '14:30', end: '16:00' },
  { id: 'slot-6', label: '16:00 - 17:30', start: '16:00', end: '17:30' },
  { id: 'slot-7', label: '17:30 - 19:00', start: '17:30', end: '19:00' },
  { id: 'slot-8', label: '19:00 - 20:30', start: '19:00', end: '20:30' },
  { id: 'slot-9', label: '20:30 - 22:00', start: '20:30', end: '22:00' },
] as const;

export function getTodayIsoDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatClockHHmm(now: Date = new Date()): string {
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function getActiveTimeSlot(now: Date = new Date()) {
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const exact = TIME_SLOTS.find(
    (slot) => timeToMinutes(slot.start) <= nowMin && nowMin < timeToMinutes(slot.end),
  );
  if (exact) return exact;
  if (nowMin < timeToMinutes('09:00')) return TIME_SLOTS[1];
  const nextUpcoming = TIME_SLOTS.find((slot) => timeToMinutes(slot.start) > nowMin);
  return nextUpcoming ?? TIME_SLOTS[1];
}

export function timeToMinutes(hhmm: string): number {
  const match = /^(\d{2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return -1;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return -1;
  return h * 60 + m;
}

export function isTimeOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string,
): boolean {
  const sA = timeToMinutes(startA);
  const eA = timeToMinutes(endA);
  const sB = timeToMinutes(startB);
  const eB = timeToMinutes(endB);
  if (sA < 0 || eA < 0 || sB < 0 || eB < 0) return false;
  return sA < eB && sB < eA;
}

export function deriveRoomStatusForSlot(
  room: Room,
  bookings: Booking[],
  date: string,
  slotStart: string,
  slotEnd: string,
): {
  status: RoomStatus;
  activeBooking: Booking | null;
  nextQueuedBooking: Booking | null;
  dayBookings: Booking[];
} {
  const dayBookings = bookings
    .filter(
      (b) =>
        b.room_id === room.room_id &&
        b.booking_date === date &&
        b.status !== 'CANCELLED',
    )
    .sort((a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time));

  if (!room.is_active) {
    return { status: 'MAINTENANCE', activeBooking: null, nextQueuedBooking: null, dayBookings };
  }

  const overlapping = dayBookings.filter(
    (b) =>
      (b.status === 'IN_USE' || b.status === 'BOOKED') &&
      isTimeOverlap(b.start_time, b.end_time, slotStart, slotEnd),
  );

  // Separate "IN_USE" (from check-in or admin confirmation) from "BOOKED"
  const inUseBooking = overlapping.find((b) => b.status === 'IN_USE');
  const bookedBooking = overlapping.find((b) => b.status === 'BOOKED');
  const activeBooking = inUseBooking ?? bookedBooking ?? null;

  const afterMinute = timeToMinutes(activeBooking?.end_time ?? slotEnd);
  const nextQueuedBooking =
    dayBookings.find(
      (b) =>
        b.status === 'BOOKED' &&
        b.booking_id !== activeBooking?.booking_id &&
        timeToMinutes(b.start_time) >= afterMinute,
    ) ?? null;

  if (inUseBooking) {
    return { status: 'IN_USE', activeBooking: inUseBooking, nextQueuedBooking, dayBookings };
  }

  if (bookedBooking) {
    return { status: 'BOOKED', activeBooking: bookedBooking, nextQueuedBooking, dayBookings };
  }

  return { status: 'AVAILABLE', activeBooking: null, nextQueuedBooking, dayBookings };
}

export function getRoomsWithStatus(
  db: ClassroomDatabase,
  date: string,
  slotStart: string,
  slotEnd: string,
): RoomWithDerivedStatus[] {
  return db.rooms.map((room) => {
    const derived = deriveRoomStatusForSlot(
      room,
      db.bookings,
      date,
      slotStart,
      slotEnd,
    );
    return {
      ...room,
      derivedStatus: derived.status,
      activeBooking: derived.activeBooking,
      nextQueuedBooking: derived.nextQueuedBooking,
      dayBookings: derived.dayBookings,
    };
  });
}

function daysBetweenIso(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / (24 * 60 * 60 * 1000));
}

export function validateBookingRequest(
  db: ClassroomDatabase,
  input: CreateBookingInput,
  referenceDate: string = getTodayIsoDate(),
): { valid: true; room: Room; user: User } | { valid: false; error: string; code: string } {
  const user = db.users.find((u) => u.user_id === input.user_id);
  if (!user || !user.is_active) {
    return {
      valid: false,
      error: 'ไม่พบสิทธิ์ผู้ใช้งานหรือบัญชีถูกระงับการใช้งาน',
      code: 'ERR_UNAUTHORIZED_USER',
    };
  }

  const room = db.rooms.find((r) => r.room_id === input.room_id);
  if (!room) {
    return {
      valid: false,
      error: 'ไม่พบข้อมูลห้องเรียนที่ระบุ',
      code: 'ERR_ROOM_NOT_FOUND',
    };
  }

  if (!room.is_active) {
    return {
      valid: false,
      error: `ห้อง ${room.room_code} อยู่ระหว่างปิดปรับปรุงชั่วคราว`,
      code: 'ERR_ROOM_INACTIVE',
    };
  }

  if (user.role === 'STUDENT' && !db.settings.allow_student_booking) {
    return {
      valid: false,
      error: 'ระบบปิดสิทธิ์การจองสำหรับนักศึกษาชั่วคราว',
      code: 'ERR_ROLE_DISABLED',
    };
  }

  if (!room.allowed_roles.includes(user.role)) {
    return {
      valid: false,
      error: `สิทธิ์ ${user.role} ไม่ได้รับอนุญาตให้จองห้อง ${room.room_code}`,
      code: 'ERR_PERMISSION_DENIED',
    };
  }

  if (!input.purpose || input.purpose.trim().length < 3) {
    return {
      valid: false,
      error: 'กรุณาระบุวัตถุประสงค์การใช้งานอย่างน้อย 3 ตัวอักษร',
      code: 'ERR_INVALID_PURPOSE',
    };
  }

  if (!Number.isFinite(input.attendee_count) || input.attendee_count < 1) {
    return {
      valid: false,
      error: 'จำนวนผู้ใช้งานต้องมีอย่างน้อย 1 คน',
      code: 'ERR_INVALID_ATTENDEES',
    };
  }

  if (input.attendee_count > room.capacity) {
    return {
      valid: false,
      error: `จำนวนผู้ใช้งาน (${input.attendee_count} คน) เกินความจุของห้อง (${room.capacity} คน)`,
      code: 'ERR_OVER_CAPACITY',
    };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.booking_date)) {
    return {
      valid: false,
      error: 'รูปแบบวันที่ไม่ถูกต้อง (ต้องเป็น YYYY-MM-DD)',
      code: 'ERR_INVALID_DATE',
    };
  }

  const dayDiff = daysBetweenIso(referenceDate, input.booking_date);
  if (dayDiff < 0) {
    return {
      valid: false,
      error: 'ไม่สามารถจองย้อนหลังก่อนวันที่ปัจจุบันได้',
      code: 'ERR_PAST_DATE',
    };
  }
  if (dayDiff > db.settings.advance_booking_days) {
    return {
      valid: false,
      error: `สามารถจองล่วงหน้าได้ไม่เกิน ${db.settings.advance_booking_days} วัน`,
      code: 'ERR_ADVANCE_LIMIT',
    };
  }

  const startMin = timeToMinutes(input.start_time);
  const endMin = timeToMinutes(input.end_time);
  const openMin = timeToMinutes(db.settings.open_time);
  const closeMin = timeToMinutes(db.settings.close_time);

  if (startMin < 0 || endMin < 0 || endMin <= startMin) {
    return {
      valid: false,
      error: 'เวลาสิ้นสุดต้องมากกว่าเวลาเริ่มต้น',
      code: 'ERR_INVALID_TIME_RANGE',
    };
  }

  if (startMin < openMin || endMin > closeMin) {
    return {
      valid: false,
      error: `เวลาจองต้องอยู่ในช่วงเปิดทำการ (${db.settings.open_time} - ${db.settings.close_time})`,
      code: 'ERR_OUTSIDE_HOURS',
    };
  }

  const durationHours = (endMin - startMin) / 60;
  if (durationHours > db.settings.max_booking_hours) {
    return {
      valid: false,
      error: `จองต่อเนื่องได้สูงสุดไม่เกิน ${db.settings.max_booking_hours} ชั่วโมงต่อครั้ง`,
      code: 'ERR_MAX_DURATION',
    };
  }

  const conflict = db.bookings.find(
    (b) =>
      b.room_id === input.room_id &&
      b.booking_date === input.booking_date &&
      (b.status === 'BOOKED' || b.status === 'IN_USE') &&
      isTimeOverlap(input.start_time, input.end_time, b.start_time, b.end_time),
  );

  if (conflict) {
    return {
      valid: false,
      error: `ช่วงเวลาทับซ้อนกับการจอง ${conflict.booking_id} (${conflict.start_time} - ${conflict.end_time} โดย ${conflict.user_name})`,
      code: 'ERR_TIME_CONFLICT',
    };
  }

  return { valid: true, room, user };
}

export function createBookingRecord(
  db: ClassroomDatabase,
  input: CreateBookingInput,
  now: Date = new Date(),
): {
  ok: true;
  db: ClassroomDatabase;
  booking: Booking;
  log: UsageLogEntry;
} | { ok: false; error: string; code: string } {
  const referenceDate = getTodayIsoDate(now);
  const validation = validateBookingRequest(db, input, referenceDate);
  if (!validation.valid) {
    return { ok: false, error: validation.error, code: validation.code };
  }

  const { room, user } = validation;
  const seq = db.bookings.length + 1;
  const bookingId = `BK-${referenceDate.replace(/-/g, '')}-${String(seq).padStart(3, '0')}`;
  const nowIso = now.toISOString();

  const nowMin = now.getHours() * 60 + now.getMinutes();
  const startMin = timeToMinutes(input.start_time);
  const endMin = timeToMinutes(input.end_time);
  const isRealtimeActiveWindow =
    input.booking_date === referenceDate && startMin <= nowMin && nowMin < endMin;

  // If booked during the actual current time period, check in immediately without waiting for approval
  const newBooking: Booking = {
    booking_id: bookingId,
    room_id: room.room_id,
    user_id: user.user_id,
    user_name: user.full_name,
    user_role: user.role,
    booking_date: input.booking_date,
    start_time: input.start_time,
    end_time: input.end_time,
    purpose: input.purpose.trim(),
    attendee_count: input.attendee_count,
    status: isRealtimeActiveWindow ? 'IN_USE' : 'BOOKED',
    created_at: nowIso,
    ...(isRealtimeActiveWindow
      ? {
          checked_in_at: nowIso,
          checked_in_by: 'ระบบอัตโนมัติ (จองในช่วงเวลาจริง)',
        }
      : {}),
  };

  const newLogs: UsageLogEntry[] = [
    {
      log_id: `LOG-${Date.now()}-${db.usageLogs.length + 1}`,
      booking_id: bookingId,
      room_id: room.room_id,
      room_code: room.room_code,
      actor_user_id: user.user_id,
      actor_name: user.full_name,
      action_type: 'BOOKING_CREATED',
      note: `จองห้อง ${room.room_code} ช่วง ${input.start_time}-${input.end_time}`,
      timestamp: nowIso,
    },
  ];

  if (isRealtimeActiveWindow) {
    newLogs.unshift({
      log_id: `LOG-RT-${Date.now()}-${db.usageLogs.length + 2}`,
      booking_id: bookingId,
      room_id: room.room_id,
      room_code: room.room_code,
      actor_user_id: 'SYSTEM',
      actor_name: 'ระบบอัตโนมัติ',
      action_type: 'AUTO_REALTIME_CHECKIN',
      note: `เช็กอินเริ่มใช้งานห้อง ${room.room_code} อัตโนมัติทันที (จองในช่วงเวลาจริง ${input.start_time}-${input.end_time})`,
      timestamp: nowIso,
    });
  }

  return {
    ok: true,
    booking: newBooking,
    log: newLogs[0],
    db: {
      ...db,
      bookings: [newBooking, ...db.bookings],
      usageLogs: [...newLogs, ...db.usageLogs],
    },
  };
}

export function transitionToInUse(
  db: ClassroomDatabase,
  bookingId: string,
  actorUserId: string,
  mode: 'USER_CHECKIN' | 'ADMIN_CONFIRM',
  now: Date = new Date(),
): { ok: true; db: ClassroomDatabase; booking: Booking } | { ok: false; error: string; code: string } {
  const actor = db.users.find((u) => u.user_id === actorUserId);
  if (!actor || !actor.is_active) {
    return { ok: false, error: 'ไม่พบข้อมูลผู้ดำเนินการ', code: 'ERR_UNAUTHORIZED' };
  }

  const target = db.bookings.find((b) => b.booking_id === bookingId);
  if (!target) {
    return { ok: false, error: 'ไม่พบรายการจองที่ระบุ', code: 'ERR_NOT_FOUND' };
  }

  if (target.status !== 'BOOKED') {
    return {
      ok: false,
      error: `ไม่สามารถเปลี่ยนสถานะเป็นกำลังใช้งานได้ (สถานะปัจจุบัน: ${target.status})`,
      code: 'ERR_INVALID_STATE',
    };
  }

  if (mode === 'ADMIN_CONFIRM' && actor.role !== 'ADMIN') {
    return {
      ok: false,
      error: 'เฉพาะผู้ดูแลระบบเท่านั้นที่ยืนยันการเข้าใช้งานแทนผู้อื่นได้',
      code: 'ERR_ADMIN_ONLY',
    };
  }

  if (mode === 'USER_CHECKIN' && target.user_id !== actor.user_id && actor.role !== 'ADMIN') {
    return {
      ok: false,
      error: 'คุณไม่มีสิทธิ์เช็กอินรายการจองของผู้อื่น',
      code: 'ERR_FORBIDDEN',
    };
  }

  const room = db.rooms.find((r) => r.room_id === target.room_id);
  const roomCode = room?.room_code ?? target.room_id;

  // Ensure no other booking in the same room & overlapping time is already IN_USE
  const activeOverlap = db.bookings.find(
    (b) =>
      b.booking_id !== target.booking_id &&
      b.room_id === target.room_id &&
      b.booking_date === target.booking_date &&
      b.status === 'IN_USE' &&
      isTimeOverlap(target.start_time, target.end_time, b.start_time, b.end_time),
  );

  if (activeOverlap) {
    return {
      ok: false,
      error: `ห้อง ${roomCode} กำลังถูกใช้งานอยู่โดย ${activeOverlap.user_name}`,
      code: 'ERR_ROOM_BUSY',
    };
  }

  const nowIso = now.toISOString();
  const updatedBooking: Booking = {
    ...target,
    status: 'IN_USE',
    checked_in_at: nowIso,
    checked_in_by: actor.full_name,
  };

  const newLog: UsageLogEntry = {
    log_id: `LOG-${Date.now()}-${db.usageLogs.length + 1}`,
    booking_id: target.booking_id,
    room_id: target.room_id,
    room_code: roomCode,
    actor_user_id: actor.user_id,
    actor_name: actor.full_name,
    action_type: mode === 'ADMIN_CONFIRM' ? 'ADMIN_CONFIRM_IN_USE' : 'USER_CHECKIN',
    note:
      mode === 'ADMIN_CONFIRM'
        ? `ผู้ดูแลยืนยันเข้าใช้งานห้อง ${roomCode}`
        : `ผู้ใช้เช็กอินเข้าใช้งานห้อง ${roomCode}`,
    timestamp: nowIso,
  };

  return {
    ok: true,
    booking: updatedBooking,
    db: {
      ...db,
      bookings: db.bookings.map((b) =>
        b.booking_id === bookingId ? updatedBooking : b,
      ),
      usageLogs: [newLog, ...db.usageLogs],
    },
  };
}

export function transitionBookingCompleteOrCancel(
  db: ClassroomDatabase,
  bookingId: string,
  actorUserId: string,
  action: 'CHECK_OUT' | 'CANCEL',
  now: Date = new Date(),
): { ok: true; db: ClassroomDatabase; booking: Booking } | { ok: false; error: string; code: string } {
  const actor = db.users.find((u) => u.user_id === actorUserId);
  if (!actor || !actor.is_active) {
    return { ok: false, error: 'ไม่พบข้อมูลผู้ดำเนินการ', code: 'ERR_UNAUTHORIZED' };
  }

  const target = db.bookings.find((b) => b.booking_id === bookingId);
  if (!target) {
    return { ok: false, error: 'ไม่พบรายการจอง', code: 'ERR_NOT_FOUND' };
  }

  if (target.user_id !== actor.user_id && actor.role !== 'ADMIN') {
    return { ok: false, error: 'ไม่มีสิทธิ์แก้ไขรายการจองของผู้อื่น', code: 'ERR_FORBIDDEN' };
  }

  if (action === 'CHECK_OUT' && target.status !== 'IN_USE') {
    return { ok: false, error: 'สามารถจบการใช้งานได้เฉพาะห้องที่กำลังใช้งานอยู่เท่านั้น', code: 'ERR_INVALID_STATE' };
  }

  if (action === 'CANCEL' && target.status !== 'BOOKED') {
    return { ok: false, error: 'ยกเลิกได้เฉพาะรายการที่ยังไม่ได้เช็กอินเข้าใช้งาน', code: 'ERR_INVALID_STATE' };
  }

  const room = db.rooms.find((r) => r.room_id === target.room_id);
  const roomCode = room?.room_code ?? target.room_id;
  const nowIso = now.toISOString();

  const updatedBooking: Booking = {
    ...target,
    status: action === 'CHECK_OUT' ? 'COMPLETED' : 'CANCELLED',
    checked_out_at: action === 'CHECK_OUT' ? nowIso : target.checked_out_at,
  };

  const newLog: UsageLogEntry = {
    log_id: `LOG-${Date.now()}-${db.usageLogs.length + 1}`,
    booking_id: target.booking_id,
    room_id: target.room_id,
    room_code: roomCode,
    actor_user_id: actor.user_id,
    actor_name: actor.full_name,
    action_type: action === 'CHECK_OUT' ? 'CHECK_OUT' : 'BOOKING_CANCELLED',
    note:
      action === 'CHECK_OUT'
        ? `จบการใช้งานห้อง ${roomCode}`
        : `ยกเลิกการจองห้อง ${roomCode}`,
    timestamp: nowIso,
  };

  const baseDb: ClassroomDatabase = {
    ...db,
    bookings: db.bookings.map((b) =>
      b.booking_id === bookingId ? updatedBooking : b,
    ),
    usageLogs: [newLog, ...db.usageLogs],
  };

  if (action === 'CHECK_OUT') {
    const reconciled = reconcileBookingQueueWithClock(baseDb, now, {
      justCompletedRoomId: target.room_id,
    });
    return {
      ok: true,
      booking: updatedBooking,
      db: reconciled.db,
    };
  }

  return {
    ok: true,
    booking: updatedBooking,
    db: baseDb,
  };
}

export interface ReconcileQueueResult {
  db: ClassroomDatabase;
  autoEnded: Booking[];
  autoStarted: Booking[];
  changed: boolean;
}

export function reconcileBookingQueueWithClock(
  db: ClassroomDatabase,
  now: Date = new Date(),
  options?: { justCompletedRoomId?: string },
): ReconcileQueueResult {
  const todayIso = getTodayIsoDate(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const nowIso = now.toISOString();

  const autoCheckoutEnabled = db.settings.auto_checkout_enabled !== false;
  const autoTeacherCheckinEnabled = db.settings.auto_teacher_checkin_enabled !== false;
  const handoffLeadMin = Math.max(db.settings.checkin_window_before_min ?? 15, 30);

  let nextBookings = [...db.bookings];
  const addedLogs: UsageLogEntry[] = [];
  const autoEnded: Booking[] = [];
  const autoStarted: Booking[] = [];
  const freedRoomIds = new Set<string>();

  if (options?.justCompletedRoomId) {
    freedRoomIds.add(options.justCompletedRoomId);
  }

  // Pass 1: Automatically end expired IN_USE bookings according to current clock
  if (autoCheckoutEnabled) {
    nextBookings = nextBookings.map((b) => {
      if (b.status !== 'IN_USE') return b;
      const isExpiredDate = b.booking_date < todayIso;
      const isExpiredTimeToday =
        b.booking_date === todayIso && timeToMinutes(b.end_time) <= nowMin;

      if (!isExpiredDate && !isExpiredTimeToday) return b;

      const room = db.rooms.find((r) => r.room_id === b.room_id);
      const roomCode = room?.room_code ?? b.room_id;
      const completed: Booking = {
        ...b,
        status: 'COMPLETED',
        checked_out_at: nowIso,
      };
      autoEnded.push(completed);
      freedRoomIds.add(b.room_id);

      addedLogs.push({
        log_id: `LOG-AUTO-END-${now.getTime()}-${addedLogs.length + 1}`,
        booking_id: b.booking_id,
        room_id: b.room_id,
        room_code: roomCode,
        actor_user_id: 'SYSTEM',
        actor_name: 'ระบบอัตโนมัติ',
        action_type: 'AUTO_CHECKOUT',
        note: `สิ้นสุดการใช้งานห้อง ${roomCode} อัตโนมัติตามเวลา (${b.end_time})`,
        timestamp: nowIso,
      });

      return completed;
    });
  }

  // Pass 2: Automatically check in bookings whose real-time active window has arrived, or consecutive TEACHER handoff
  for (const room of db.rooms) {
    if (!room.is_active) continue;

    const roomToday = nextBookings
      .filter((b) => b.room_id === room.room_id && b.booking_date === todayIso)
      .sort((a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time));

    const hasActiveInUseAny = roomToday.some((b) => b.status === 'IN_USE');
    if (hasActiveInUseAny) continue;

    const roomJustFreed = freedRoomIds.has(room.room_id);

    const candidate = roomToday.find((b) => {
      if (b.status !== 'BOOKED') return false;

      const startMin = timeToMinutes(b.start_time);
      const endMin = timeToMinutes(b.end_time);
      if (nowMin >= endMin) return false;

      // 1) Actual current time has reached [start_time, end_time): auto check-in immediately
      const inActiveSlot = startMin <= nowMin && nowMin < endMin;
      if (inActiveSlot) return true;

      // 2) Early handoff window when previous session ended/checked out and next in queue is TEACHER
      if (
        autoTeacherCheckinEnabled &&
        b.user_role === 'TEACHER' &&
        roomJustFreed &&
        nowMin >= startMin - handoffLeadMin
      ) {
        return true;
      }
      return false;
    });

    if (!candidate) continue;

    const isRealtimeStart = timeToMinutes(candidate.start_time) <= nowMin;
    const started: Booking = {
      ...candidate,
      status: 'IN_USE',
      checked_in_at: nowIso,
      checked_in_by: isRealtimeStart
        ? 'ระบบอัตโนมัติ (ถึงเวลาใช้งานจริง)'
        : 'ระบบอัตโนมัติ (คิวครูถัดไป)',
    };
    autoStarted.push(started);
    nextBookings = nextBookings.map((b) =>
      b.booking_id === candidate.booking_id ? started : b,
    );

    addedLogs.push({
      log_id: `LOG-AUTO-IN-${now.getTime()}-${addedLogs.length + 1}`,
      booking_id: candidate.booking_id,
      room_id: room.room_id,
      room_code: room.room_code,
      actor_user_id: 'SYSTEM',
      actor_name: 'ระบบอัตโนมัติ',
      action_type: isRealtimeStart ? 'AUTO_REALTIME_CHECKIN' : 'AUTO_TEACHER_CHECKIN',
      note: isRealtimeStart
        ? `เช็กอินเริ่มใช้งานห้อง ${room.room_code} อัตโนมัติตามเวลาจริง (${candidate.user_name} · ${candidate.start_time}-${candidate.end_time})`
        : `เช็กอินคิวครูถัดไปห้อง ${room.room_code} อัตโนมัติ (${candidate.user_name} · ${candidate.start_time}-${candidate.end_time})`,
      timestamp: nowIso,
    });
  }

  const changed = autoEnded.length > 0 || autoStarted.length > 0;
  if (!changed) {
    return { db, autoEnded, autoStarted, changed: false };
  }

  return {
    changed: true,
    autoEnded,
    autoStarted,
    db: {
      ...db,
      bookings: nextBookings,
      usageLogs: [...addedLogs.reverse(), ...db.usageLogs],
    },
  };
}

export function createSeedDatabase(
  todayIso: string = getTodayIsoDate(),
  anchorNow?: Date,
): ClassroomDatabase {
  const settings: SystemSettings = {
    building_name: 'อาคาร 1 — อาคารเรียนนวัตกรรม',
    open_time: '07:30',
    close_time: '22:00',
    max_booking_hours: 4,
    advance_booking_days: 14,
    checkin_window_before_min: 15,
    checkin_window_after_min: 20,
    allow_student_booking: true,
    require_admin_for_lab: false,
    auto_checkout_enabled: true,
    auto_teacher_checkin_enabled: true,
  };

  const users: User[] = [
    {
      user_id: 'USR-T01',
      email: 'ajarn.nicha@school.ac.th',
      full_name: 'อ.ณิชา พัฒนากูล',
      role: 'TEACHER',
      department: 'กลุ่มสาระวิทยาศาสตร์และเทคโนโลยี',
      is_active: true,
    },
    {
      user_id: 'USR-T02',
      email: 'ajarn.kitti@school.ac.th',
      full_name: 'อ.กิตติ วิทยาการ',
      role: 'TEACHER',
      department: 'กลุ่มสาระคณิตศาสตร์และคอมพิวเตอร์',
      is_active: true,
    },
    {
      user_id: 'USR-S01',
      email: 'student.tonkla@school.ac.th',
      full_name: 'นายต้นกล้า วงศ์สวัสดิ์',
      role: 'STUDENT',
      department: 'ชั้นมัธยมศึกษาปีที่ 5/1',
      is_active: true,
    },
    {
      user_id: 'USR-A01',
      email: 'admin.somchai@school.ac.th',
      full_name: 'คุณสมชาย ดูแลอาคาร',
      role: 'ADMIN',
      department: 'ฝ่ายอาคารสถานที่และโสตฯ',
      is_active: true,
    },
  ];

  const rooms: Room[] = [
    {
      room_id: 'RM-101',
      building_name: settings.building_name,
      floor: 1,
      wing: 'LEFT',
      room_code: '101',
      room_name: 'ห้องเรียนอัจฉริยะ 101',
      room_type: 'Smart Classroom',
      capacity: 40,
      equipment: ['กระดานอัจฉริยะ 75"', 'โปรเจกเตอร์', 'ไมค์ไร้สาย', 'แอร์ 2 ตัว'],
      allowed_roles: ['TEACHER', 'STUDENT', 'ADMIN'],
      is_active: true,
      accent_color: '#38BDF8',
      grid_x: -6.5,
      grid_z: -5.8,
    },
    {
      room_id: 'RM-102',
      building_name: settings.building_name,
      floor: 1,
      wing: 'LEFT',
      room_code: '102',
      room_name: 'ห้องปฏิบัติการคอมพิวเตอร์ 102',
      room_type: 'Computer Lab',
      capacity: 32,
      equipment: ['คอมพิวเตอร์ 32 เครื่อง', 'จอกลาง 85"', 'เครือข่าย 10Gbps'],
      allowed_roles: ['TEACHER', 'ADMIN'],
      is_active: true,
      accent_color: '#818CF8',
      grid_x: -6.5,
      grid_z: 0,
    },
    {
      room_id: 'RM-103',
      building_name: settings.building_name,
      floor: 1,
      wing: 'LEFT',
      room_code: '103',
      room_name: 'ห้องบรรยายรวม 103',
      room_type: 'Lecture Room',
      capacity: 50,
      equipment: ['โปรเจกเตอร์คู่', 'ระบบเสียงสเตอริโอ', 'แท่นบรรยาย'],
      allowed_roles: ['TEACHER', 'STUDENT', 'ADMIN'],
      is_active: true,
      accent_color: '#FB923C',
      grid_x: -6.5,
      grid_z: 5.8,
    },
    {
      room_id: 'RM-104',
      building_name: settings.building_name,
      floor: 1,
      wing: 'RIGHT',
      room_code: '104',
      room_name: 'ห้องสตูดิโอสื่อสร้างสรรค์ 104',
      room_type: 'Creative Studio',
      capacity: 24,
      equipment: ['ชุดไฟสตูดิโอ', 'ฉากเขียว', 'แท็บเล็ตวาดภาพ'],
      allowed_roles: ['TEACHER', 'STUDENT', 'ADMIN'],
      is_active: true,
      accent_color: '#F472B6',
      grid_x: 6.5,
      grid_z: -5.8,
    },
    {
      room_id: 'RM-105',
      building_name: settings.building_name,
      floor: 1,
      wing: 'RIGHT',
      room_code: '105',
      room_name: 'ห้องประชุมกลุ่มย่อย 105',
      room_type: 'Seminar Pod',
      capacity: 16,
      equipment: ['ทีวี 65"', 'ไวท์บอร์ดกระจก', 'โต๊ะประชุมกลุ่ม'],
      allowed_roles: ['TEACHER', 'STUDENT', 'ADMIN'],
      is_active: true,
      accent_color: '#34D399',
      grid_x: 6.5,
      grid_z: 0,
    },
    {
      room_id: 'RM-106',
      building_name: settings.building_name,
      floor: 1,
      wing: 'RIGHT',
      room_code: '106',
      room_name: 'ห้องทดลองหุ่นยนต์และ IoT 106',
      room_type: 'Robotics Lab',
      capacity: 28,
      equipment: ['ชุดคิทหุ่นยนต์', 'เครื่องพิมพ์ 3 มิติ', 'ออสซิลโลสโคป'],
      allowed_roles: ['TEACHER', 'ADMIN'],
      is_active: true,
      accent_color: '#FBBF24',
      grid_x: 6.5,
      grid_z: 5.8,
    },
  ];

  const dateTag = todayIso.replace(/-/g, '');
  const bookings: Booking[] = [
    {
      booking_id: `BK-${dateTag}-001`,
      room_id: 'RM-101',
      user_id: 'USR-T01',
      user_name: 'อ.ณิชา พัฒนากูล',
      user_role: 'TEACHER',
      booking_date: todayIso,
      start_time: '09:00',
      end_time: '10:30',
      purpose: 'วิชาวิทยาการคำนวณ ม.5 — การออกแบบอัลกอริทึม',
      attendee_count: 34,
      status: 'IN_USE',
      created_at: `${todayIso}T08:15:00.000Z`,
      checked_in_at: `${todayIso}T08:55:00.000Z`,
      checked_in_by: 'อ.ณิชา พัฒนากูล',
    },
    {
      booking_id: `BK-${dateTag}-006`,
      room_id: 'RM-101',
      user_id: 'USR-T02',
      user_name: 'อ.กิตติ วิทยาการ',
      user_role: 'TEACHER',
      booking_date: todayIso,
      start_time: '10:30',
      end_time: '12:00',
      purpose: 'สอนต่อรายวิชาโครงงาน AI ม.6 (คิวครูถัดไป)',
      attendee_count: 30,
      status: 'BOOKED',
      created_at: `${todayIso}T08:18:00.000Z`,
    },
    {
      booking_id: `BK-${dateTag}-002`,
      room_id: 'RM-102',
      user_id: 'USR-T01',
      user_name: 'อ.ณิชา พัฒนากูล',
      user_role: 'TEACHER',
      booking_date: todayIso,
      start_time: '09:00',
      end_time: '10:30',
      purpose: 'เตรียมสอบปฏิบัติเขียนโปรแกรม Python (รอเช็กอิน)',
      attendee_count: 28,
      status: 'BOOKED',
      created_at: `${todayIso}T08:20:00.000Z`,
    },
    {
      booking_id: `BK-${dateTag}-003`,
      room_id: 'RM-104',
      user_id: 'USR-S01',
      user_name: 'นายต้นกล้า วงศ์สวัสดิ์',
      user_role: 'STUDENT',
      booking_date: todayIso,
      start_time: '09:00',
      end_time: '10:30',
      purpose: 'ชมรมสื่อสร้างสรรค์ — ถ่ายทำคลิปโครงงานโรงเรียน',
      attendee_count: 14,
      status: 'IN_USE',
      created_at: `${todayIso}T08:25:00.000Z`,
      checked_in_at: `${todayIso}T08:58:00.000Z`,
      checked_in_by: 'คุณสมชาย ดูแลอาคาร',
    },
    {
      booking_id: `BK-${dateTag}-004`,
      room_id: 'RM-105',
      user_id: 'USR-S01',
      user_name: 'นายต้นกล้า วงศ์สวัสดิ์',
      user_role: 'STUDENT',
      booking_date: todayIso,
      start_time: '10:30',
      end_time: '12:00',
      purpose: 'ติวกลุ่มย่อยเตรียมแข่งโครงงานวิทยาศาสตร์',
      attendee_count: 10,
      status: 'BOOKED',
      created_at: `${todayIso}T08:30:00.000Z`,
    },
    {
      booking_id: `BK-${dateTag}-005`,
      room_id: 'RM-106',
      user_id: 'USR-T01',
      user_name: 'อ.ณิชา พัฒนากูล',
      user_role: 'TEACHER',
      booking_date: todayIso,
      start_time: '13:00',
      end_time: '14:30',
      purpose: 'อบรมหุ่นยนต์เคลื่อนที่อัตโนมัติ',
      attendee_count: 22,
      status: 'BOOKED',
      created_at: `${todayIso}T08:35:00.000Z`,
    },
  ];

  // If initialized at a live time slot >= 14:30, also seed active current-slot + next-teacher-queue demo rows without overlapping 09:00-14:30
  if (anchorNow) {
    const activeSlot = getActiveTimeSlot(anchorNow);
    const activeIdx = TIME_SLOTS.findIndex((s) => s.id === activeSlot.id);
    const nextSlot = activeIdx >= 0 && activeIdx + 1 < TIME_SLOTS.length ? TIME_SLOTS[activeIdx + 1] : null;
    if (timeToMinutes(activeSlot.start) >= timeToMinutes('14:30')) {
      bookings.unshift(
        {
          booking_id: `BK-${dateTag}-NOW1`,
          room_id: 'RM-101',
          user_id: 'USR-T01',
          user_name: 'อ.ณิชา พัฒนากูล',
          user_role: 'TEACHER',
          booking_date: todayIso,
          start_time: activeSlot.start,
          end_time: activeSlot.end,
          purpose: 'วิชาวิทยาการคำนวณ ม.5 — คาบปฏิบัติปัจจุบัน',
          attendee_count: 34,
          status: 'IN_USE',
          created_at: `${todayIso}T08:40:00.000Z`,
          checked_in_at: `${todayIso}T08:55:00.000Z`,
          checked_in_by: 'อ.ณิชา พัฒนากูล',
        },
        {
          booking_id: `BK-${dateTag}-NOW2`,
          room_id: 'RM-102',
          user_id: 'USR-T01',
          user_name: 'อ.ณิชา พัฒนากูล',
          user_role: 'TEACHER',
          booking_date: todayIso,
          start_time: activeSlot.start,
          end_time: activeSlot.end,
          purpose: 'ปฏิบัติการเขียนโปรแกรม Python (รอเช็กอิน)',
          attendee_count: 28,
          status: 'BOOKED',
          created_at: `${todayIso}T08:42:00.000Z`,
        },
        {
          booking_id: `BK-${dateTag}-NOW3`,
          room_id: 'RM-104',
          user_id: 'USR-S01',
          user_name: 'นายต้นกล้า วงศ์สวัสดิ์',
          user_role: 'STUDENT',
          booking_date: todayIso,
          start_time: activeSlot.start,
          end_time: activeSlot.end,
          purpose: 'ชมรมสื่อสร้างสรรค์ — ถ่ายทำคลิปโครงงาน',
          attendee_count: 14,
          status: 'IN_USE',
          created_at: `${todayIso}T08:44:00.000Z`,
          checked_in_at: `${todayIso}T08:58:00.000Z`,
          checked_in_by: 'คุณสมชาย ดูแลอาคาร',
        },
      );
      if (nextSlot) {
        bookings.splice(1, 0, {
          booking_id: `BK-${dateTag}-NEXT1`,
          room_id: 'RM-101',
          user_id: 'USR-T02',
          user_name: 'อ.กิตติ วิทยาการ',
          user_role: 'TEACHER',
          booking_date: todayIso,
          start_time: nextSlot.start,
          end_time: nextSlot.end,
          purpose: 'สอนต่อวิชาโครงงาน AI ม.6 (คิวครูเข้าใช้งานอัตโนมัติ)',
          attendee_count: 30,
          status: 'BOOKED',
          created_at: `${todayIso}T08:45:00.000Z`,
        });
      }
    }
  }

  const usageLogs: UsageLogEntry[] = [
    {
      log_id: 'LOG-SEED-001',
      booking_id: bookings[0].booking_id,
      room_id: 'RM-101',
      room_code: '101',
      actor_user_id: 'USR-T01',
      actor_name: 'อ.ณิชา พัฒนากูล',
      action_type: 'USER_CHECKIN',
      note: 'ผู้ใช้เช็กอินเข้าใช้งานห้อง 101',
      timestamp: `${todayIso}T08:55:00.000Z`,
    },
    {
      log_id: 'LOG-SEED-002',
      booking_id: `BK-${dateTag}-003`,
      room_id: 'RM-104',
      room_code: '104',
      actor_user_id: 'USR-A01',
      actor_name: 'คุณสมชาย ดูแลอาคาร',
      action_type: 'ADMIN_CONFIRM_IN_USE',
      note: 'ผู้ดูแลยืนยันเข้าใช้งานห้อง 104 สำหรับชมรมสื่อสร้างสรรค์',
      timestamp: `${todayIso}T08:58:00.000Z`,
    },
  ];

  return {
    rooms,
    bookings,
    users,
    usageLogs,
    settings,
  };
}
