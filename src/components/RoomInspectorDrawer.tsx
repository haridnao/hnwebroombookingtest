import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Clock, Users, X } from 'lucide-react';
import { TIME_SLOTS } from '../domain/bookingEngine';
import type {
  BookingStatus,
  CreateBookingInput,
  RoomWithDerivedStatus,
  SystemSettings,
  User,
} from '../types/classroom';
import { StatusIndicator, getBookingStatusMeta } from './StatusBadge';

interface RoomInspectorDrawerProps {
  room: RoomWithDerivedStatus | null;
  allRooms: RoomWithDerivedStatus[];
  currentUser: User;
  selectedDate: string;
  selectedSlotId: string;
  settings: SystemSettings;
  isOpen: boolean;
  onClose: () => void;
  onSelectRoomId: (roomId: string) => void;
  onSubmitBooking: (
    input: CreateBookingInput,
  ) => Promise<{ ok: boolean; error?: string; status?: BookingStatus }>;
  onCheckInBooking: (bookingId: string) => Promise<void>;
}

export const RoomInspectorDrawer: React.FC<RoomInspectorDrawerProps> = ({
  room,
  allRooms,
  currentUser,
  selectedDate,
  selectedSlotId,
  settings,
  isOpen,
  onClose,
  onSelectRoomId,
  onSubmitBooking,
  onCheckInBooking,
}) => {
  const defaultSlot = TIME_SLOTS.find((s) => s.id === selectedSlotId) ?? TIME_SLOTS[1];

  const [bookingDate, setBookingDate] = useState(selectedDate);
  const [startTime, setStartTime] = useState<string>(defaultSlot.start);
  const [endTime, setEndTime] = useState<string>(defaultSlot.end);
  const [purpose, setPurpose] = useState('');
  const [attendeeCount, setAttendeeCount] = useState(10);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setBookingDate(selectedDate);
  }, [selectedDate]);

  useEffect(() => {
    const slot = TIME_SLOTS.find((s) => s.id === selectedSlotId);
    if (slot) {
      setStartTime(slot.start);
      setEndTime(slot.end);
    }
  }, [selectedSlotId]);

  useEffect(() => {
    if (room) {
      setAttendeeCount(Math.min(12, room.capacity));
      setErrorMsg(null);
      setSuccessMsg(null);
    }
  }, [room?.room_id]);

  if (!isOpen || !room) return null;

  const canCheckInActive =
    room.activeBooking &&
    room.activeBooking.status === 'BOOKED' &&
    (room.activeBooking.user_id === currentUser.user_id || currentUser.role === 'ADMIN');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);

    const res = await onSubmitBooking({
      room_id: room.room_id,
      user_id: currentUser.user_id,
      booking_date: bookingDate,
      start_time: startTime,
      end_time: endTime,
      purpose,
      attendee_count: Number(attendeeCount),
    });

    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'ไม่สามารถบันทึกการจองได้');
      return;
    }

    setPurpose('');
    setSuccessMsg(
      res.status === 'IN_USE'
        ? 'บันทึกและเช็กอินเริ่มใช้งานห้องทันทีเรียบร้อยแล้ว (จองในช่วงเวลาจริง — แสดงตัวละครในแผนผัง 3D แล้ว)'
        : 'บันทึกการจองเรียบร้อยแล้ว (สถานะ: จองแล้ว — ระบบจะเช็กอินอัตโนมัติเมื่อถึงเวลาใช้งาน)',
    );
  };

  return (
    <aside
      aria-label={`รายละเอียดและจองห้อง ${room.room_code}`}
      className="fixed inset-y-14 right-0 md:static md:inset-auto w-full sm:w-[410px] shrink-0 bg-white border-l border-slate-200 shadow-xl md:shadow-none z-20 flex flex-col"
    >
      {/* Drawer Header */}
      <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="font-mono-tabular font-semibold text-slate-700">
              ห้อง {room.room_code}
            </span>
            <span aria-hidden="true">·</span>
            <span>{room.room_type}</span>
            <span aria-hidden="true">·</span>
            <span>ชั้น {room.floor}</span>
          </div>
          <h2 className="mt-1 text-lg font-bold text-slate-900 truncate">
            {room.room_name}
          </h2>
          <div className="mt-1.5">
            <StatusIndicator status={room.derivedStatus} />
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="ปิดหน้าต่างรายละเอียดห้อง"
          className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto p-5 space-y-6">
        {/* Quick switch room inside drawer */}
        <div>
          <label htmlFor="drawer-room-select" className="block text-xs font-medium text-slate-600 mb-1">
            เปลี่ยนห้องที่ต้องการตรวจสอบ
          </label>
          <select
            id="drawer-room-select"
            value={room.room_id}
            onChange={(e) => onSelectRoomId(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
          >
            {allRooms.map((r) => (
              <option key={r.room_id} value={r.room_id}>
                ห้อง {r.room_code} — {r.room_name}
              </option>
            ))}
          </select>
        </div>

        {/* Room Specs */}
        <section className="space-y-3 pb-5 border-b border-slate-100">
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-600 inline-flex items-center gap-1.5">
              <Users className="w-4 h-4 text-slate-400" />
              ความจุสูงสุด
            </span>
            <span className="font-semibold font-mono-tabular text-slate-900">
              {room.capacity} ที่นั่ง
            </span>
          </div>
          <div className="text-sm">
            <span className="text-slate-600">สิทธิ์การจอง: </span>
            <span className="font-medium text-slate-900">
              {room.allowed_roles.join(' · ')}
            </span>
          </div>
          <div className="text-sm">
            <span className="text-slate-600">อุปกรณ์ในห้อง: </span>
            <span className="text-slate-800">{room.equipment.join(' · ')}</span>
          </div>
          {!room.is_active && (
            <div className="p-3 bg-slate-100 border border-slate-300 rounded-lg text-xs text-slate-700">
              หมายเหตุปิดปรับปรุง: {room.maintenance_note || 'อยู่ระหว่างบำรุงรักษา'}
            </div>
          )}
        </section>

        {/* Active Slot Status Banner */}
        {room.activeBooking && (
          <section className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>รายการในช่วงเวลาที่เลือก</span>
              <span className="font-mono-tabular font-semibold text-slate-700">
                {room.activeBooking.start_time} - {room.activeBooking.end_time}
              </span>
            </div>
            <p className="text-sm font-semibold text-slate-900">
              {room.activeBooking.purpose}
            </p>
            <p className="text-xs text-slate-600">
              ผู้จอง: {room.activeBooking.user_name} · {room.activeBooking.attendee_count} คน
            </p>
            {room.activeBooking.checked_in_by && (
              <p className="text-xs text-blue-700 font-medium">
                ยืนยันเข้าใช้งานโดย: {room.activeBooking.checked_in_by}
              </p>
            )}
            {canCheckInActive && (
              <button
                type="button"
                onClick={() => onCheckInBooking(room.activeBooking!.booking_id)}
                className="mt-1 w-full py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                เช็กอินเริ่มใช้งานห้องนี้
              </button>
            )}
            {room.nextQueuedBooking && (
              <div className="mt-2 pt-2 border-t border-slate-200 text-xs">
                <div className="font-semibold text-sky-800">
                  {room.nextQueuedBooking.user_role === 'TEACHER'
                    ? 'คิวครูถัดไป (เข้าใช้งานอัตโนมัติ)'
                    : 'คิวใช้งานถัดไป'}
                </div>
                <div className="text-slate-700 font-mono-tabular mt-0.5">
                  {room.nextQueuedBooking.start_time} - {room.nextQueuedBooking.end_time} · {room.nextQueuedBooking.user_name}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Daily Schedule */}
        <section className="space-y-2.5 pb-5 border-b border-slate-100">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-slate-500" />
            ตารางการใช้งานวันที่ {selectedDate}
          </h3>
          {room.dayBookings.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">
              ยังไม่มีการจองในวันนี้ ห้องว่างตลอดทั้งวัน
            </p>
          ) : (
            <ul className="space-y-2">
              {room.dayBookings.map((b) => {
                const meta = getBookingStatusMeta(b.status);
                return (
                  <li
                    key={b.booking_id}
                    className="p-2.5 border border-slate-200 rounded-lg text-xs space-y-1 bg-white"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono-tabular font-semibold text-slate-900">
                        {b.start_time} - {b.end_time}
                      </span>
                      <span className={`inline-flex items-center gap-1.5 font-semibold ${meta.textClass}`}>
                        <span className={`w-2 h-2 rounded-sm ${meta.swatchClass}`} aria-hidden="true" />
                        {meta.label}
                      </span>
                    </div>
                    <div className="text-slate-700">{b.purpose}</div>
                    <div className="text-slate-500">{b.user_name}</div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Booking Form */}
        <section>
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5 mb-3">
            <Clock className="w-4 h-4 text-sky-600" />
            จองห้อง {room.room_code}
          </h3>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label htmlFor="booking-date" className="block text-xs font-medium text-slate-700 mb-1">
                วันที่ต้องการใช้งาน
              </label>
              <input
                id="booking-date"
                type="date"
                value={bookingDate}
                onChange={(e) => setBookingDate(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="booking-start" className="block text-xs font-medium text-slate-700 mb-1">
                  เวลาเริ่ม
                </label>
                <input
                  id="booking-start"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="booking-end" className="block text-xs font-medium text-slate-700 mb-1">
                  เวลาสิ้นสุด
                </label>
                <input
                  id="booking-end"
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label htmlFor="booking-attendees" className="block text-xs font-medium text-slate-700 mb-1">
                จำนวนผู้ใช้งาน (สูงสุด {room.capacity} คน)
              </label>
              <input
                id="booking-attendees"
                type="number"
                min={1}
                max={room.capacity + 20}
                value={attendeeCount}
                onChange={(e) => setAttendeeCount(Number(e.target.value))}
                required
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="booking-purpose" className="block text-xs font-medium text-slate-700 mb-1">
                วัตถุประสงค์ / รายวิชา / กิจกรรม
              </label>
              <textarea
                id="booking-purpose"
                rows={2}
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="เช่น สอนเสริมวิชาฟิสิกส์ หรือ ประชุมชมรมหุ่นยนต์"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <p className="text-[11px] text-slate-500">
              ผู้จอง: {currentUser.full_name} ({currentUser.role}) · เปิดทำการ {settings.open_time}-{settings.close_time}
            </p>

            {errorMsg && (
              <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 font-medium">
                {errorMsg}
              </div>
            )}

            {successMsg && (
              <div role="status" className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 font-medium">
                {successMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 bg-sky-600 hover:bg-sky-700 disabled:bg-slate-400 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              {submitting ? 'กำลังตรวจสอบและบันทึก...' : 'ยืนยันการจองห้อง'}
            </button>
          </form>
        </section>
      </div>
    </aside>
  );
};
