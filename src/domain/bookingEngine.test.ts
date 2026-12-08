import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createBookingRecord,
  createSeedDatabase,
  deriveRoomStatusForSlot,
  isTimeOverlap,
  reconcileBookingQueueWithClock,
  transitionBookingCompleteOrCancel,
  transitionToInUse,
  validateBookingRequest,
} from './bookingEngine';

test('isTimeOverlap detects overlapping and adjacent slots accurately', () => {
  assert.equal(isTimeOverlap('09:00', '10:30', '10:00', '11:30'), true);
  assert.equal(isTimeOverlap('09:00', '10:30', '09:00', '10:30'), true);
  assert.equal(isTimeOverlap('09:00', '10:30', '10:30', '12:00'), false);
  assert.equal(isTimeOverlap('13:00', '14:30', '09:00', '10:30'), false);
});

test('deriveRoomStatusForSlot separates BOOKED from IN_USE and AVAILABLE', () => {
  const today = '2026-12-08';
  const db = createSeedDatabase(today);
  const rm101 = db.rooms.find((r) => r.room_id === 'RM-101')!;
  const rm102 = db.rooms.find((r) => r.room_id === 'RM-102')!;
  const rm103 = db.rooms.find((r) => r.room_id === 'RM-103')!;

  const s101 = deriveRoomStatusForSlot(rm101, db.bookings, today, '09:00', '10:30');
  const s102 = deriveRoomStatusForSlot(rm102, db.bookings, today, '09:00', '10:30');
  const s103 = deriveRoomStatusForSlot(rm103, db.bookings, today, '09:00', '10:30');

  assert.equal(s101.status, 'IN_USE');
  assert.equal(s102.status, 'BOOKED');
  assert.equal(s103.status, 'AVAILABLE');
  assert.ok(s101.nextQueuedBooking);
  assert.equal(s101.nextQueuedBooking?.user_role, 'TEACHER');
});

test('validateBookingRequest enforces role permissions, capacity, and overlap conflicts', () => {
  const today = '2026-12-08';
  const db = createSeedDatabase(today);

  // Student cannot book RM-102 (Computer Lab, TEACHER/ADMIN only)
  const denied = validateBookingRequest(
    db,
    {
      room_id: 'RM-102',
      user_id: 'USR-S01',
      booking_date: today,
      start_time: '13:00',
      end_time: '14:30',
      purpose: 'ซ้อมแข่งขันเขียนโปรแกรม',
      attendee_count: 10,
    },
    today,
  );
  assert.equal(denied.valid, false);
  if (!denied.valid) assert.equal(denied.code, 'ERR_PERMISSION_DENIED');

  // Overlapping booking on RM-102 (already BOOKED 09:00-10:30)
  const conflict = validateBookingRequest(
    db,
    {
      room_id: 'RM-102',
      user_id: 'USR-T01',
      booking_date: today,
      start_time: '09:30',
      end_time: '11:00',
      purpose: 'สอนเสริม',
      attendee_count: 20,
    },
    today,
  );
  assert.equal(conflict.valid, false);
  if (!conflict.valid) assert.equal(conflict.code, 'ERR_TIME_CONFLICT');

  // Over capacity
  const overCap = validateBookingRequest(
    db,
    {
      room_id: 'RM-105',
      user_id: 'USR-S01',
      booking_date: today,
      start_time: '13:00',
      end_time: '14:30',
      purpose: 'ประชุมสภานักเรียน',
      attendee_count: 25,
    },
    today,
  );
  assert.equal(overCap.valid, false);
  if (!overCap.valid) assert.equal(overCap.code, 'ERR_OVER_CAPACITY');
});

test('booking starts as BOOKED and transitions to IN_USE only on check-in or admin confirmation', () => {
  const today = '2026-12-08';
  const now = new Date('2026-12-08T08:00:00.000Z');
  const db = createSeedDatabase(today);

  const created = createBookingRecord(
    db,
    {
      room_id: 'RM-103',
      user_id: 'USR-S01',
      booking_date: today,
      start_time: '10:30',
      end_time: '12:00',
      purpose: 'ซ้อมนำเสนอโครงงาน',
      attendee_count: 12,
    },
    now,
  );
  assert.equal(created.ok, true);
  if (!created.ok) return;

  assert.equal(created.booking.status, 'BOOKED');
  const rm103 = created.db.rooms.find((r) => r.room_id === 'RM-103')!;
  assert.equal(
    deriveRoomStatusForSlot(rm103, created.db.bookings, today, '10:30', '12:00').status,
    'BOOKED',
  );

  // Admin confirms check-in -> transitions to IN_USE
  const confirmed = transitionToInUse(
    created.db,
    created.booking.booking_id,
    'USR-A01',
    'ADMIN_CONFIRM',
    now,
  );
  assert.equal(confirmed.ok, true);
  if (!confirmed.ok) return;
  assert.equal(confirmed.booking.status, 'IN_USE');
  assert.equal(
    deriveRoomStatusForSlot(rm103, confirmed.db.bookings, today, '10:30', '12:00').status,
    'IN_USE',
  );

  // Check out -> COMPLETED -> room returns to AVAILABLE
  const checkedOut = transitionBookingCompleteOrCancel(
    confirmed.db,
    created.booking.booking_id,
    'USR-A01',
    'CHECK_OUT',
    now,
  );
  assert.equal(checkedOut.ok, true);
  if (!checkedOut.ok) return;
  assert.equal(checkedOut.booking.status, 'COMPLETED');
  assert.equal(
    deriveRoomStatusForSlot(rm103, checkedOut.db.bookings, today, '10:30', '12:00').status,
    'AVAILABLE',
  );
});

test('reconcileBookingQueueWithClock auto-ends expired rooms and auto-checks in active slots', () => {
  const today = '2026-12-08';
  const db = createSeedDatabase(today);
  // Local time 10:35: 09:00-10:30 sessions have ended; RM-101 (USR-T02) and RM-105 (USR-S01) 10:30-12:00 active window has begun
  const at1035 = new Date(2026, 11, 8, 10, 35, 0);

  const res = reconcileBookingQueueWithClock(db, at1035);
  assert.equal(res.changed, true);
  assert.equal(res.autoEnded.length, 2); // RM-101 and RM-104 ended automatically
  assert.equal(res.autoStarted.length, 2); // RM-101 and RM-105 entered active real-time window 10:30-12:00
  assert.ok(res.autoStarted.some((b) => b.room_id === 'RM-101' && b.user_id === 'USR-T02' && b.status === 'IN_USE'));
  assert.ok(res.autoStarted.some((b) => b.room_id === 'RM-105' && b.user_id === 'USR-S01' && b.status === 'IN_USE'));

  const rm101 = res.db.rooms.find((r) => r.room_id === 'RM-101')!;
  const rm104 = res.db.rooms.find((r) => r.room_id === 'RM-104')!;
  const rm102 = res.db.rooms.find((r) => r.room_id === 'RM-102')!;
  const rm106 = res.db.rooms.find((r) => r.room_id === 'RM-106')!;
  assert.equal(deriveRoomStatusForSlot(rm101, res.db.bookings, today, '10:30', '12:00').status, 'IN_USE');
  assert.equal(deriveRoomStatusForSlot(rm104, res.db.bookings, today, '09:00', '10:30').status, 'AVAILABLE');
  // Past unstarted slot 09:00-10:30 is not auto-checked-in after end time
  assert.equal(deriveRoomStatusForSlot(rm102, res.db.bookings, today, '09:00', '10:30').status, 'BOOKED');
  // Future slot 13:00-14:30 stays BOOKED until its actual start time
  assert.equal(deriveRoomStatusForSlot(rm106, res.db.bookings, today, '13:00', '14:30').status, 'BOOKED');
  assert.ok(res.db.usageLogs.some((l) => l.action_type === 'AUTO_CHECKOUT'));
  assert.ok(res.db.usageLogs.some((l) => l.action_type === 'AUTO_REALTIME_CHECKIN'));
});

test('reconcileBookingQueueWithClock keeps future STUDENT slot BOOKED on early room checkout', () => {
  const today = '2026-12-08';
  const db = createSeedDatabase(today);
  // Queue a student for a future slot right after RM-104 (09:00-10:30)
  const created = createBookingRecord(
    db,
    {
      room_id: 'RM-104',
      user_id: 'USR-S01',
      booking_date: today,
      start_time: '10:30',
      end_time: '12:00',
      purpose: 'นักเรียนซ้อมต่อเนื่อง',
      attendee_count: 8,
    },
    new Date(2026, 11, 8, 8, 0, 0),
  );
  assert.equal(created.ok, true);
  if (!created.ok) return;

  // At 10:15 (before 10:30 start time), early check-out of RM-104 does NOT early-promote STUDENT
  const at1015 = new Date(2026, 11, 8, 10, 15, 0);
  const rm104Active = created.db.bookings.find((b) => b.room_id === 'RM-104' && b.status === 'IN_USE')!;
  const out = transitionBookingCompleteOrCancel(created.db, rm104Active.booking_id, 'USR-A01', 'CHECK_OUT', at1015);
  assert.equal(out.ok, true);
  if (!out.ok) return;

  const studentNext = out.db.bookings.find((b) => b.booking_id === created.booking.booking_id)!;
  assert.equal(studentNext.status, 'BOOKED');
});

test('manual check-out within handoff window immediately promotes consecutive TEACHER booking', () => {
  const today = '2026-12-08';
  const db = createSeedDatabase(today);
  const at1015 = new Date(2026, 11, 8, 10, 15, 0); // 15 min before 10:30

  const rm101Active = db.bookings.find((b) => b.room_id === 'RM-101' && b.status === 'IN_USE')!;
  const out = transitionBookingCompleteOrCancel(db, rm101Active.booking_id, 'USR-T01', 'CHECK_OUT', at1015);
  assert.equal(out.ok, true);
  if (!out.ok) return;

  const rm101 = out.db.rooms.find((r) => r.room_id === 'RM-101')!;
  assert.equal(deriveRoomStatusForSlot(rm101, out.db.bookings, today, '10:30', '12:00').status, 'IN_USE');
});

test('createBookingRecord immediately checks in to IN_USE when booked during the real-time active window', () => {
  const today = '2026-12-08';
  const db = createSeedDatabase(today);
  const at1045 = new Date(2026, 11, 8, 10, 45, 0);

  const created = createBookingRecord(
    db,
    {
      room_id: 'RM-103',
      user_id: 'USR-S01',
      booking_date: today,
      start_time: '10:30',
      end_time: '12:00',
      purpose: 'ใช้งานห้องบรรยายในช่วงเวลาจริง',
      attendee_count: 15,
    },
    at1045,
  );
  assert.equal(created.ok, true);
  if (!created.ok) return;

  assert.equal(created.booking.status, 'IN_USE');
  assert.equal(created.booking.checked_in_by, 'ระบบอัตโนมัติ (จองในช่วงเวลาจริง)');
  assert.equal(created.log.action_type, 'AUTO_REALTIME_CHECKIN');

  const rm103 = created.db.rooms.find((r) => r.room_id === 'RM-103')!;
  assert.equal(
    deriveRoomStatusForSlot(rm103, created.db.bookings, today, '10:30', '12:00').status,
    'IN_USE',
  );
});
