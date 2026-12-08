import React from 'react';
import { CheckCircle2, LogOut, XCircle } from 'lucide-react';
import type { Booking, Room, User } from '../types/classroom';
import { getBookingStatusMeta } from './StatusBadge';

interface MyBookingsViewProps {
  bookings: Booking[];
  rooms: Room[];
  users: User[];
  currentUser: User;
  onChangeUser: (userId: string) => void;
  onCheckIn: (bookingId: string) => Promise<void>;
  onCheckOut: (bookingId: string) => Promise<void>;
  onCancel: (bookingId: string) => Promise<void>;
  onInspectRoomOn3D: (roomId: string) => void;
}

export const MyBookingsView: React.FC<MyBookingsViewProps> = ({
  bookings,
  rooms,
  users,
  currentUser,
  onChangeUser,
  onCheckIn,
  onCheckOut,
  onCancel,
  onInspectRoomOn3D,
}) => {
  const myBookings = bookings.filter((b) => b.user_id === currentUser.user_id);

  const getRoomLabel = (roomId: string) => {
    const r = rooms.find((x) => x.room_id === roomId);
    return r ? `ห้อง ${r.room_code} · ${r.room_name}` : roomId;
  };

  return (
    <main className="flex-1 overflow-y-auto bg-[#F6F8FB] p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header & Account Switcher */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">รายการจองของฉัน</h1>
            <p className="mt-1 text-sm text-slate-600">
              การจองใหม่จะเริ่มต้นเป็น &ldquo;จองแล้ว&rdquo; และจะเปลี่ยนเป็น &ldquo;กำลังใช้งาน&rdquo; เมื่อเช็กอินหรือผู้ดูแลยืนยัน
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="my-bookings-user-select" className="text-xs font-medium text-slate-600">
              สลับบัญชีทดสอบ:
            </label>
            <select
              id="my-bookings-user-select"
              value={currentUser.user_id}
              onChange={(e) => onChangeUser(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
            >
              {users.map((u) => (
                <option key={u.user_id} value={u.user_id}>
                  {u.full_name} ({u.role})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Bookings List */}
        {myBookings.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <p className="text-sm font-medium text-slate-700">
              ยังไม่มีรายการจองสำหรับบัญชี {currentUser.full_name}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              ไปที่หน้าแผนผัง 3D เพื่อเลือกห้องว่างและทำการจองได้เลย
            </p>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">รหัส / ห้อง</th>
                    <th className="py-3 px-4">วันที่และเวลา</th>
                    <th className="py-3 px-4">วัตถุประสงค์</th>
                    <th className="py-3 px-4">สถานะ</th>
                    <th className="py-3 px-4 text-right">การดำเนินการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {myBookings.map((b) => {
                    const meta = getBookingStatusMeta(b.status);
                    return (
                      <tr key={b.booking_id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-4 align-top">
                          <div className="font-mono-tabular text-xs text-slate-500">
                            {b.booking_id}
                          </div>
                          <button
                            type="button"
                            onClick={() => onInspectRoomOn3D(b.room_id)}
                            className="mt-0.5 font-semibold text-sky-700 hover:underline text-left cursor-pointer"
                          >
                            {getRoomLabel(b.room_id)}
                          </button>
                        </td>
                        <td className="py-3.5 px-4 align-top font-mono-tabular">
                          <div className="font-medium text-slate-900">{b.booking_date}</div>
                          <div className="text-xs text-slate-600">
                            {b.start_time} - {b.end_time}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 align-top">
                          <div className="text-slate-900">{b.purpose}</div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            ผู้เข้าร่วม {b.attendee_count} คน
                            {b.checked_in_by ? ` · ยืนยันโดย ${b.checked_in_by}` : ''}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 align-top whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${meta.textClass}`}>
                            <span className={`w-2.5 h-2.5 rounded-sm shrink-0 ${meta.swatchClass}`} aria-hidden="true" />
                            <span>{meta.label}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-4 align-top text-right">
                          <div className="inline-flex items-center gap-2 justify-end">
                            {b.status === 'BOOKED' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onCheckIn(b.booking_id)}
                                  className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  เช็กอินเข้าใช้งาน
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onCancel(b.booking_id)}
                                  className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  ยกเลิก
                                </button>
                              </>
                            )}
                            {b.status === 'IN_USE' && (
                              <button
                                type="button"
                                onClick={() => onCheckOut(b.booking_id)}
                                className="px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                              >
                                <LogOut className="w-3.5 h-3.5" />
                                จบการใช้งาน
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </main>
  );
};
