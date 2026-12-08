import React, { useState } from 'react';
import { Check, Copy, Download, Lock, RotateCcw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { fetchProtectedGasData, unlockAdminSession } from '../services/adminAuthClient';
import type {
  Booking,
  GasModuleSpec,
  Room,
  SheetSchemaSpec,
  SystemSettings,
  UsageLogEntry,
  User,
} from '../types/classroom';
import { getBookingStatusMeta } from './StatusBadge';

type AdminSubTab = 'bookings' | 'rooms' | 'logs' | 'settings' | 'gas';

interface AdminConsoleViewProps {
  rooms: Room[];
  bookings: Booking[];
  usageLogs: UsageLogEntry[];
  settings: SystemSettings;
  users: User[];
  currentUser: User;
  gasUrl: string;
  systemClockLabel: string;
  onChangeUser: (userId: string) => void;
  onAdminConfirmInUse: (bookingId: string) => Promise<void>;
  onAdminCheckOut: (bookingId: string) => Promise<void>;
  onAdminCancel: (bookingId: string) => Promise<void>;
  onToggleRoomActive: (roomId: string, isActive: boolean, note: string) => Promise<void>;
  onSaveSettings: (updates: Partial<SystemSettings>) => Promise<void>;
  onSaveGasUrl: (url: string) => void;
  onResetDemoData: () => void;
  onReconcileQueueNow: () => Promise<void>;
  isAdminUnlocked: boolean;
  gasModules: GasModuleSpec[];
  sheetSchemas: SheetSchemaSpec[];
  onUnlockAdmin: (
    token: string,
    gasData?: { modules: GasModuleSpec[]; schemas: SheetSchemaSpec[] },
  ) => void;
  onLockAdmin: () => void;
}

export const AdminConsoleView: React.FC<AdminConsoleViewProps> = ({
  rooms,
  bookings,
  usageLogs,
  settings,
  users,
  currentUser,
  gasUrl,
  systemClockLabel,
  onChangeUser,
  onAdminConfirmInUse,
  onAdminCheckOut,
  onAdminCancel,
  onToggleRoomActive,
  onSaveSettings,
  onSaveGasUrl,
  onResetDemoData,
  onReconcileQueueNow,
  isAdminUnlocked,
  gasModules,
  sheetSchemas,
  onUnlockAdmin,
  onLockAdmin,
}) => {
  const [subTab, setSubTab] = useState<AdminSubTab>('bookings');
  const [selectedGasFile, setSelectedGasFile] = useState<string>('Config.gs');
  const [copiedFile, setCopiedFile] = useState<string | null>(null);
  const [gasUrlInput, setGasUrlInput] = useState(gasUrl);
  const [settingsDraft, setSettingsDraft] = useState<SystemSettings>(settings);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [showUnlockPrompt, setShowUnlockPrompt] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [unlockSubmitting, setUnlockSubmitting] = useState(false);

  const isAdmin = isAdminUnlocked && currentUser.role === 'ADMIN';
  const effectiveSubTab: AdminSubTab = isAdminUnlocked
    ? subTab
    : subTab === 'rooms'
      ? 'rooms'
      : 'bookings';
  const activeModule =
    gasModules.find((m) => m.filename === selectedGasFile) ?? gasModules[0] ?? null;

  const visibleTabs: [AdminSubTab, string][] = isAdminUnlocked
    ? [
        ['bookings', 'จัดการการจอง & ยืนยันใช้งาน'],
        ['rooms', 'จัดการห้องเรียน'],
        ['logs', 'ประวัติ UsageLog'],
        ['settings', 'ตั้งค่า & เชื่อมต่อ GAS'],
        ['gas', 'โค้ด .gs & โครงสร้างชีต'],
      ]
    : [
        ['bookings', 'จัดการการจอง & ยืนยันใช้งาน'],
        ['rooms', 'จัดการห้องเรียน'],
      ];

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const submitted = passcodeInput;
    setPasscodeInput('');

    if (!submitted) {
      setUnlockError('กรุณากรอกรหัสผ่านก่อนดำเนินการ');
      return;
    }

    setUnlockSubmitting(true);
    setUnlockError(null);

    const result = await unlockAdminSession(submitted);
    if (!result.ok || !result.token) {
      setUnlockSubmitting(false);
      setUnlockError(result.error || 'รหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง');
      return;
    }

    const gasResult = await fetchProtectedGasData(result.token);
    setUnlockSubmitting(false);
    setShowUnlockPrompt(false);
    setUnlockError(null);
    onUnlockAdmin(
      result.token,
      gasResult.ok && gasResult.modules && gasResult.schemas
        ? { modules: gasResult.modules, schemas: gasResult.schemas }
        : undefined,
    );
  };

  const handleCopyCode = async (filename: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedFile(filename);
      setTimeout(() => setCopiedFile(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadFile = (filename: string, code: string) => {
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSettings(settingsDraft);
    setStatusNotice('บันทึกการตั้งค่าลงชีต Settings เรียบร้อยแล้ว');
    setTimeout(() => setStatusNotice(null), 3000);
  };

  return (
    <main className="flex-1 overflow-y-auto bg-[#F6F8FB] p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Top Admin Header */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              {isAdminUnlocked
                ? 'หน้าผู้ดูแลระบบ & เอกสาร Google Apps Script'
                : 'ตารางจัดการห้องเรียนและการจอง'}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {isAdminUnlocked
                ? 'ยืนยันการเข้าใช้งานห้องเรียน ตรวจสอบ UsageLog ตั้งค่ากฎการจอง และคัดลอกสคริปต์ .gs ทั้ง 8 โมดูล'
                : 'ตรวจสอบรายการจองทั้งหมดและสถานะการใช้งานห้องเรียนในอาคาร'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label htmlFor="admin-user-select" className="text-xs font-medium text-slate-600">
                บทบาทปัจจุบัน:
              </label>
              <select
                id="admin-user-select"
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

            {isAdminUnlocked ? (
              <button
                type="button"
                onClick={() => {
                  setSubTab('bookings');
                  onLockAdmin();
                }}
                className="px-3 py-2 text-xs font-semibold border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>ซ่อนส่วนผู้ดูแลระบบ</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setShowUnlockPrompt((prev) => !prev);
                  setUnlockError(null);
                  setPasscodeInput('');
                }}
                className="px-3 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>เข้าสู่โหมดผู้ดูแลระบบ</span>
              </button>
            )}
          </div>
        </div>

        {!isAdminUnlocked && showUnlockPrompt && (
          <form
            onSubmit={handleUnlockSubmit}
            noValidate
            className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4"
          >
            <div className="flex-1 max-w-md space-y-1.5">
              <label
                htmlFor="admin-elevate-passcode"
                className="block text-sm font-semibold text-slate-800"
              >
                ยืนยันรหัสผ่านผู้ดูแลระบบ
              </label>
              <input
                id="admin-elevate-passcode"
                name="admin-passcode"
                type="password"
                value={passcodeInput}
                onChange={(e) => {
                  setPasscodeInput(e.target.value);
                  if (unlockError) setUnlockError(null);
                }}
                autoComplete="off"
                autoFocus
                disabled={unlockSubmitting}
                placeholder="กรอกรหัสผ่าน..."
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-sky-500 disabled:bg-slate-100"
              />
              {unlockError && (
                <div
                  role="alert"
                  className="flex items-center gap-1.5 text-xs font-medium text-red-700 pt-1"
                >
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{unlockError}</span>
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="submit"
                disabled={unlockSubmitting}
                className="px-4 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white rounded-lg cursor-pointer"
              >
                {unlockSubmitting ? 'กำลังตรวจสอบ...' : 'ยืนยันสิทธิ์ผู้ดูแล'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowUnlockPrompt(false);
                  setPasscodeInput('');
                  setUnlockError(null);
                }}
                className="px-3 py-2 text-xs font-medium border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                ยกเลิก
              </button>
            </div>
          </form>
        )}

        {/* Sub-navigation Tabs */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
          {visibleTabs.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                effectiveSubTab === id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Sub-tab 1: All Bookings & Admin Confirm IN_USE */}
        {effectiveSubTab === 'bookings' && (
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  รายการจองทั้งหมด ({bookings.length} รายการ)
                </h2>
                <span className="text-xs text-slate-500">
                  กด &ldquo;ยืนยันเข้าใช้งาน&rdquo; เพื่อเปลี่ยนเป็นกำลังใช้งาน หรือให้ระบบตรวจคิวครูอัตโนมัติตามเวลา
                </span>
              </div>
              <button
                type="button"
                onClick={onReconcileQueueNow}
                className="px-3 py-1.5 text-xs font-semibold bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 rounded-lg cursor-pointer"
              >
                ตรวจคิว &amp; ปิดห้องหมดเวลา ({systemClockLabel})
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">รหัส / ห้อง</th>
                    <th className="py-3 px-4">ผู้จอง</th>
                    <th className="py-3 px-4">วันที่ / เวลา</th>
                    <th className="py-3 px-4">วัตถุประสงค์</th>
                    <th className="py-3 px-4">สถานะ</th>
                    <th className="py-3 px-4 text-right">ผู้ดูแลจัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bookings.map((b) => {
                    const meta = getBookingStatusMeta(b.status);
                    const room = rooms.find((r) => r.room_id === b.room_id);
                    return (
                      <tr key={b.booking_id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono-tabular">
                          <div className="text-xs text-slate-500">{b.booking_id}</div>
                          <div className="font-semibold text-slate-900">
                            ห้อง {room?.room_code ?? b.room_id}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">{b.user_name}</div>
                          <div className="text-xs text-slate-500">{b.user_role}</div>
                        </td>
                        <td className="py-3 px-4 font-mono-tabular">
                          <div>{b.booking_date}</div>
                          <div className="text-xs text-slate-600">
                            {b.start_time} - {b.end_time}
                          </div>
                        </td>
                        <td className="py-3 px-4 max-w-xs">
                          <div className="text-slate-800">{b.purpose}</div>
                          <div className="text-xs text-slate-500">
                            {b.attendee_count} คน
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${meta.textClass}`}>
                            <span className={`w-2.5 h-2.5 rounded-sm ${meta.swatchClass}`} aria-hidden="true" />
                            <span>{meta.label}</span>
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-2 justify-end">
                            {b.status === 'BOOKED' && (
                              <>
                                <button
                                  type="button"
                                  disabled={!isAdmin}
                                  onClick={() => onAdminConfirmInUse(b.booking_id)}
                                  className="px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white rounded-lg inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                                >
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  ยืนยันเข้าใช้งาน
                                </button>
                                <button
                                  type="button"
                                  disabled={!isAdmin}
                                  onClick={() => onAdminCancel(b.booking_id)}
                                  className="px-2.5 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 disabled:opacity-40 border border-red-200 rounded-lg cursor-pointer"
                                >
                                  ยกเลิก
                                </button>
                              </>
                            )}
                            {b.status === 'IN_USE' && (
                              <button
                                type="button"
                                disabled={!isAdmin}
                                onClick={() => onAdminCheckOut(b.booking_id)}
                                className="px-3 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-900 disabled:bg-slate-300 text-white rounded-lg cursor-pointer"
                              >
                                ปิดการใช้งาน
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
          </section>
        )}

        {/* Sub-tab 2: Rooms Management */}
        {effectiveSubTab === 'rooms' && (
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {rooms.map((r) => (
              <div key={r.room_id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-mono-tabular text-slate-500">
                      {r.room_id} · {r.room_type}
                    </div>
                    <h3 className="text-base font-bold text-slate-900">{r.room_name}</h3>
                  </div>
                  <span
                    className={`text-xs font-semibold ${r.is_active ? 'text-emerald-700' : 'text-slate-600'}`}
                  >
                    {r.is_active ? 'เปิดใช้งาน' : 'ปิดปรับปรุง'}
                  </span>
                </div>
                <p className="text-xs text-slate-600">
                  ความจุ {r.capacity} คน · สิทธิ์: {r.allowed_roles.join(', ')}
                </p>
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-xs text-slate-500">ปีก{r.wing === 'LEFT' ? 'ซ้าย' : 'ขวา'}</span>
                  <button
                    type="button"
                    disabled={!isAdmin}
                    onClick={() =>
                      onToggleRoomActive(
                        r.room_id,
                        !r.is_active,
                        r.is_active ? 'ปิดปรับปรุงอุปกรณ์โดยผู้ดูแล' : '',
                      )
                    }
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer disabled:opacity-40 ${
                      r.is_active
                        ? 'border-slate-300 text-slate-700 hover:bg-slate-100'
                        : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    }`}
                  >
                    {r.is_active ? 'ตั้งเป็นปิดปรับปรุง' : 'เปิดใช้งานห้อง'}
                  </button>
                </div>
              </div>
            ))}
          </section>
        )}

        {/* Sub-tab 3: UsageLog (Admin Only) */}
        {isAdminUnlocked && effectiveSubTab === 'logs' && (
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-base font-bold text-slate-900">
                บันทึกประวัติการใช้งาน (ชีต UsageLog)
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">เวลา</th>
                    <th className="py-3 px-4">ห้อง / รหัสจอง</th>
                    <th className="py-3 px-4">เหตุการณ์</th>
                    <th className="py-3 px-4">ผู้ดำเนินการ</th>
                    <th className="py-3 px-4">รายละเอียด</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {usageLogs.map((log) => (
                    <tr key={log.log_id}>
                      <td className="py-3 px-4 font-mono-tabular text-slate-600">
                        {log.timestamp.replace('T', ' ').slice(0, 19)}
                      </td>
                      <td className="py-3 px-4 font-mono-tabular font-semibold text-slate-900">
                        ห้อง {log.room_code} · {log.booking_id}
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-sky-800 font-semibold">
                        {log.action_type}
                      </td>
                      <td className="py-3 px-4 text-slate-800">{log.actor_name}</td>
                      <td className="py-3 px-4 text-slate-600">{log.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Sub-tab 4: System Settings & Live GAS Connection (Admin Only) */}
        {isAdminUnlocked && effectiveSubTab === 'settings' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={handleSaveSettingsSubmit} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <h2 className="text-base font-bold text-slate-900">
                ตั้งค่าระบบ (ชีต Settings)
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="set-open" className="block text-xs font-medium text-slate-700 mb-1">
                    เวลาเปิดอาคาร
                  </label>
                  <input
                    id="set-open"
                    type="time"
                    value={settingsDraft.open_time}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, open_time: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="set-close" className="block text-xs font-medium text-slate-700 mb-1">
                    เวลาปิดอาคาร
                  </label>
                  <input
                    id="set-close"
                    type="time"
                    value={settingsDraft.close_time}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, close_time: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="set-max-hr" className="block text-xs font-medium text-slate-700 mb-1">
                    จองต่อเนื่องสูงสุด (ชม.)
                  </label>
                  <input
                    id="set-max-hr"
                    type="number"
                    min={1}
                    max={12}
                    value={settingsDraft.max_booking_hours}
                    onChange={(e) =>
                      setSettingsDraft({ ...settingsDraft, max_booking_hours: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="set-adv-days" className="block text-xs font-medium text-slate-700 mb-1">
                    จองล่วงหน้าสูงสุด (วัน)
                  </label>
                  <input
                    id="set-adv-days"
                    type="number"
                    min={1}
                    max={90}
                    value={settingsDraft.advance_booking_days}
                    onChange={(e) =>
                      setSettingsDraft({ ...settingsDraft, advance_booking_days: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settingsDraft.allow_student_booking}
                  onChange={(e) =>
                    setSettingsDraft({ ...settingsDraft, allow_student_booking: e.target.checked })
                  }
                  className="rounded border-slate-300"
                />
                <span>อนุญาตให้นักศึกษา (STUDENT) จองห้องที่เปิดสิทธิ์</span>
              </label>

              <label className="flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settingsDraft.auto_checkout_enabled !== false}
                  onChange={(e) =>
                    setSettingsDraft({ ...settingsDraft, auto_checkout_enabled: e.target.checked })
                  }
                  className="rounded border-slate-300"
                />
                <span>สิ้นสุดการใช้งานห้องอัตโนมัติเมื่อครบเวลาสิ้นสุดตามเวลาปัจจุบัน</span>
              </label>

              <label className="flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settingsDraft.auto_teacher_checkin_enabled !== false}
                  onChange={(e) =>
                    setSettingsDraft({ ...settingsDraft, auto_teacher_checkin_enabled: e.target.checked })
                  }
                  className="rounded border-slate-300"
                />
                <span>เข้าใช้งานห้องอัตโนมัติเมื่อมีครู (TEACHER) จองคิวใช้งานต่อ</span>
              </label>

              {statusNotice && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">
                  {statusNotice}
                </div>
              )}

              <button
                type="submit"
                disabled={!isAdmin}
                className="px-4 py-2 bg-sky-600 hover:bg-sky-700 disabled:bg-slate-300 text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                บันทึกการตั้งค่า
              </button>
            </form>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <h2 className="text-base font-bold text-slate-900">
                เชื่อมต่อ Google Apps Script Web App
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                ค่าเริ่มต้นของเว็บจะทำงานผ่านโหมดจำลอง GAS + LockService บนเบราว์เซอร์เพื่อให้ทดลองใช้งานได้ทันที หากคุณ Deploy สคริปต์จากแท็บถัดไปแล้ว สามารถนำ Web App URL (/exec) มาวางที่นี่เพื่อเชื่อมต่อกับ Google Sheets จริง
              </p>
              <div>
                <label htmlFor="gas-webapp-url" className="block text-xs font-medium text-slate-700 mb-1">
                  Google Apps Script Web App URL
                </label>
                <input
                  id="gas-webapp-url"
                  type="url"
                  value={gasUrlInput}
                  onChange={(e) => setGasUrlInput(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSaveGasUrl(gasUrlInput)}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  บันทึก URL เชื่อมต่อ
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGasUrlInput('');
                    onSaveGasUrl('');
                  }}
                  className="px-3 py-2 border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-medium rounded-lg cursor-pointer"
                >
                  กลับไปใช้โหมดข้อมูลตัวอย่าง
                </button>
                <button
                  type="button"
                  onClick={onResetDemoData}
                  className="px-3 py-2 border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  รีเซ็ตข้อมูลตัวอย่าง
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Sub-tab 5: GAS Source Code, 5-Sheet Schema, & Installation Guide (Admin Only) */}
        {isAdminUnlocked && effectiveSubTab === 'gas' && (
          <div className="space-y-6">
            {/* Installation Steps */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="text-base font-bold text-slate-900">
                ขั้นตอนการติดตั้ง Google Sheets + Google Apps Script
              </h2>
              <ol className="list-decimal list-inside space-y-1.5 text-sm text-slate-700">
                <li>สร้างไฟล์ Google Sheets ใหม่ 1 ไฟล์ แล้วเปิดเมนู <strong>ส่วนขยาย (Extensions) → Apps Script</strong></li>
                <li>สร้างไฟล์สคริปต์แยกตามโมดูลทั้ง 8 ไฟล์ด้านล่าง (ชื่อไฟล์ไม่ต้องใส่ .gs ในตัวแก้ไข GAS เช่น Config, DbService, AuthService, RoomService, BookingService, AdminService, SetupSeed, Code)</li>
                <li>เลือกฟังก์ชัน <code className="font-mono-tabular bg-slate-100 px-1.5 py-0.5 rounded">setupDatabaseAndSeed</code> ในไฟล์ SetupSeed แล้วกด <strong>Run</strong> เพื่อสร้างทั้ง 5 ชีตและข้อมูลตัวอย่างอาคาร 1 อัตโนมัติ</li>
                <li>กด <strong>Deploy → New deployment → Web app</strong> ตั้งค่า Execute as: <strong>Me</strong> และ Who has access: <strong>Anyone</strong> แล้วคัดลอก URL มาใส่ในแท็บตั้งค่า</li>
                <li>(แนะนำ) เพิ่ม <strong>Triggers → Add Trigger</strong> เลือกฟังก์ชัน <code className="font-mono-tabular bg-slate-100 px-1.5 py-0.5 rounded">autoReconcileTrigger</code> แบบ Time-driven ทุก 1–5 นาที เพื่อให้ GAS ปิดการใช้งานอัตโนมัติและเลื่อนคิวครูเข้าใช้งานต่อในเบื้องหลังตลอดเวลา</li>
              </ol>
            </section>

            {/* 5-Sheet Schema Overview */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <h2 className="text-base font-bold text-slate-900">
                โครงสร้างฐานข้อมูล Google Sheets (5 ชีต)
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {sheetSchemas.map((sheet) => (
                  <div key={sheet.sheetName} className="border border-slate-200 rounded-lg p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="font-mono-tabular font-bold text-sm text-sky-800">
                        ชีต: {sheet.sheetName}
                      </h3>
                      <span className="text-xs text-slate-500">{sheet.columns.length} กลุ่มคอลัมน์</span>
                    </div>
                    <p className="text-xs text-slate-600">{sheet.roleDescription}</p>
                    <ul className="space-y-1 pt-1 border-t border-slate-100 text-xs">
                      {sheet.columns.map((c) => (
                        <li key={c.name} className="flex items-baseline justify-between gap-2">
                          <span className="font-mono-tabular font-semibold text-slate-800">{c.name}</span>
                          <span className="text-slate-500 text-right">{c.note}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>

            {/* Modular .gs Code Viewer */}
            {activeModule && (
              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      ซอร์สโค้ด Google Apps Script แยกไฟล์ (.gs)
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">{activeModule.purpose}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyCode(activeModule.filename, activeModule.code)}
                      className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedFile === activeModule.filename ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          คัดลอกแล้ว
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          คัดลอก {activeModule.filename}
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadFile(activeModule.filename, activeModule.code)}
                      className="px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      ดาวน์โหลด .gs
                    </button>
                  </div>
                </div>

                <div className="flex flex-col md:flex-row">
                  <div className="md:w-64 border-b md:border-b-0 md:border-r border-slate-200 bg-slate-50 p-2 space-y-1">
                    {gasModules.map((mod) => (
                      <button
                        key={mod.filename}
                        type="button"
                        onClick={() => setSelectedGasFile(mod.filename)}
                        className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                          mod.filename === activeModule.filename
                            ? 'bg-white text-sky-800 font-semibold shadow-sm border border-slate-200'
                            : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <div className="font-mono-tabular">{mod.filename}</div>
                        <div className="text-[11px] text-slate-500 truncate">{mod.title}</div>
                      </button>
                    ))}
                  </div>

                  <pre className="flex-1 p-4 bg-slate-950 text-slate-100 text-xs font-mono-tabular overflow-x-auto max-h-[480px] leading-relaxed">
                    <code>{activeModule.code}</code>
                  </pre>
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </main>
  );
};
