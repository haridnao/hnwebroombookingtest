import test from 'node:test';
import assert from 'node:assert/strict';
import { formatRoomPlaqueContent } from './css2dLabels';
import type { RoomWithDerivedStatus } from '../types/classroom';

const BASE_ROOM: RoomWithDerivedStatus = {
  room_id: 'RM-101',
  building_name: 'อาคาร 1',
  floor: 1,
  wing: 'LEFT',
  room_code: '101',
  room_name: 'ห้องเรียนอัจฉริยะ 101',
  room_type: 'Smart Classroom',
  capacity: 40,
  equipment: [],
  allowed_roles: ['TEACHER', 'STUDENT', 'ADMIN'],
  is_active: true,
  accent_color: '#38BDF8',
  grid_x: -6.5,
  grid_z: -5.8,
  derivedStatus: 'AVAILABLE',
  activeBooking: null,
  nextQueuedBooking: null,
  dayBookings: [],
};

test('formatRoomPlaqueContent renders distinct Thai labels for AVAILABLE, BOOKED, IN_USE, and MAINTENANCE', () => {
  const avail = formatRoomPlaqueContent(BASE_ROOM);
  assert.equal(avail.code, '101');
  assert.equal(avail.statusLabel, 'ว่าง');
  assert.equal(avail.subline, 'Smart Classroom');

  const booked = formatRoomPlaqueContent({
    ...BASE_ROOM,
    derivedStatus: 'BOOKED',
    activeBooking: {
      booking_id: 'BK-1',
      room_id: 'RM-101',
      user_id: 'USR-T01',
      user_name: 'อ.ณิชา พัฒนากูล',
      user_role: 'TEACHER',
      booking_date: '2026-12-08',
      start_time: '09:00',
      end_time: '10:30',
      purpose: 'Python Lab',
      attendee_count: 25,
      status: 'BOOKED',
      created_at: '2026-12-08T08:00:00Z',
    },
  });
  assert.equal(booked.statusLabel, 'จองแล้ว');
  assert.equal(booked.subline, 'จอง 09:00-10:30');

  const inUse = formatRoomPlaqueContent({
    ...BASE_ROOM,
    derivedStatus: 'IN_USE',
    activeBooking: {
      booking_id: 'BK-2',
      room_id: 'RM-101',
      user_id: 'USR-T01',
      user_name: 'อ.ณิชา พัฒนากูล',
      user_role: 'TEACHER',
      booking_date: '2026-12-08',
      start_time: '10:30',
      end_time: '12:00',
      purpose: 'AI Lecture',
      attendee_count: 30,
      status: 'IN_USE',
      created_at: '2026-12-08T08:00:00Z',
    },
  });
  assert.equal(inUse.statusLabel, 'กำลังใช้งาน');
  assert.equal(inUse.subline, '10:30-12:00 · อ.ณิชา');

  const maint = formatRoomPlaqueContent({
    ...BASE_ROOM,
    is_active: false,
    derivedStatus: 'MAINTENANCE',
  });
  assert.equal(maint.statusLabel, 'ปิดปรับปรุง');
  assert.equal(maint.subline, 'งดใช้งานชั่วคราว');
});
