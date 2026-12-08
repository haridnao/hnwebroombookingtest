import { useEffect, useMemo, useState } from 'react';
import { MyBookingsView } from './components/MyBookingsView';
import { AdminConsoleView } from './components/AdminConsoleView';
import { RoomInspectorDrawer } from './components/RoomInspectorDrawer';
import { ThreeViewport } from './components/ThreeViewport';
import { TopBar, type ActiveTab } from './components/TopBar';
import {
  checkAdminSession,
  fetchProtectedGasData,
  lockAdminSession,
} from './services/adminAuthClient';
import {
  TIME_SLOTS,
  formatClockHHmm,
  getActiveTimeSlot,
  getRoomsWithStatus,
  getTodayIsoDate,
  timeToMinutes,
} from './domain/bookingEngine';
import {
  classroomApi,
  getConfiguredGasUrl,
  loadLocalDatabase,
  resetLocalDatabase,
  setConfiguredGasUrl,
} from './services/apiClient';
import type {
  BookingStatus,
  ClassroomDatabase,
  CreateBookingInput,
  GasModuleSpec,
  SheetSchemaSpec,
  SystemSettings,
} from './types/classroom';

export default function App() {
  const [db, setDb] = useState<ClassroomDatabase>(() => loadLocalDatabase());
  const [activeTab, setActiveTab] = useState<ActiveTab>('floorplan');
  const [clockOffsetMin, setClockOffsetMin] = useState<number>(0);
  const [clockTick, setClockTick] = useState<number>(() => Date.now());
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayIsoDate());
  const [selectedSlotId, setSelectedSlotId] = useState<string>(() => getActiveTimeSlot(new Date()).id);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [currentUserId, setCurrentUserId] = useState<string>('USR-T01');
  const [gasUrl, setGasUrl] = useState<string>(() => getConfiguredGasUrl());
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [gasModules, setGasModules] = useState<GasModuleSpec[]>([]);
  const [sheetSchemas, setSheetSchemas] = useState<SheetSchemaSpec[]>([]);

  const effectiveNow = useMemo(
    () => new Date(clockTick + clockOffsetMin * 60_000),
    [clockTick, clockOffsetMin],
  );
  const systemClockLabel = useMemo(() => formatClockHHmm(effectiveNow), [effectiveNow]);

  const activeSlot = useMemo(
    () => TIME_SLOTS.find((s) => s.id === selectedSlotId) ?? TIME_SLOTS[1],
    [selectedSlotId],
  );

  const runAutoQueueSync = async (targetNow: Date, showIfNoChange = false) => {
    const res = await classroomApi.reconcileQueue(targetNow);
    if (!res.ok || !res.data) return;
    setDb(res.data.db);

    const parts: string[] = [];
    if (res.data.autoEndedRooms.length > 0) {
      parts.push(`สิ้นสุดการใช้งานห้อง ${res.data.autoEndedRooms.join(', ')} อัตโนมัติตามเวลา`);
    }
    if (res.data.autoStartedDetails.length > 0) {
      parts.push(`เข้าใช้งานอัตโนมัติ: ${res.data.autoStartedDetails.join(', ')}`);
    }
    if (parts.length > 0) {
      setBannerMessage(`ระบบอัตโนมัติ (${formatClockHHmm(targetNow)}): ${parts.join(' · ')}`);
      setTimeout(() => setBannerMessage(null), 6000);
    } else if (showIfNoChange) {
      setBannerMessage(`ตรวจสอบคิวเวลา ${formatClockHHmm(targetNow)} แล้ว ยังไม่มีรายการที่ครบกำหนดเปลี่ยนแปลง`);
      setTimeout(() => setBannerMessage(null), 3500);
    }
  };

  useEffect(() => {
    const interval = window.setInterval(() => {
      setClockTick(Date.now());
    }, 10_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    void runAutoQueueSync(effectiveNow);
  }, [clockTick, clockOffsetMin]);

  useEffect(() => {
    if (activeTab !== 'admin' || !adminToken) return;
    let cancelled = false;
    checkAdminSession(adminToken).then((valid) => {
      if (!cancelled && !valid) {
        setAdminToken(null);
        setGasModules([]);
        setSheetSchemas([]);
        setCurrentUserId((prev) => (prev === 'USR-A01' ? 'USR-T01' : prev));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeTab, adminToken]);

  const handleUnlockAdmin = (
    token: string,
    gasData?: { modules: GasModuleSpec[]; schemas: SheetSchemaSpec[] },
  ) => {
    setAdminToken(token);
    if (gasData) {
      setGasModules(gasData.modules);
      setSheetSchemas(gasData.schemas);
    } else {
      void fetchProtectedGasData(token).then((res) => {
        if (res.ok && res.modules && res.schemas) {
          setGasModules(res.modules);
          setSheetSchemas(res.schemas);
        }
      });
    }
    const adminUser = db.users.find((u) => u.role === 'ADMIN');
    if (adminUser) {
      setCurrentUserId(adminUser.user_id);
    }
  };

  const handleLockAdmin = () => {
    const tokenToRevoke = adminToken;
    setAdminToken(null);
    setGasModules([]);
    setSheetSchemas([]);
    setCurrentUserId((prev) => (prev === 'USR-A01' ? 'USR-T01' : prev));
    void lockAdminSession(tokenToRevoke);
  };

  useEffect(() => {
    if (!gasUrl) return;
    classroomApi.fetchState(selectedDate, activeSlot.start, activeSlot.end).then((res) => {
      if (res.ok && res.data) {
        setDb(res.data);
      } else if (!res.ok && res.error) {
        setBannerMessage(res.error);
      }
    });
  }, [gasUrl, selectedDate, activeSlot.start, activeSlot.end]);

  const roomsWithStatus = useMemo(
    () => getRoomsWithStatus(db, selectedDate, activeSlot.start, activeSlot.end),
    [db, selectedDate, activeSlot.start, activeSlot.end],
  );

  const selectedRoom = useMemo(
    () => roomsWithStatus.find((r) => r.room_id === selectedRoomId) ?? roomsWithStatus[0] ?? null,
    [roomsWithStatus, selectedRoomId],
  );

  const selectableUsers = useMemo(
    () => (adminToken ? db.users : db.users.filter((u) => u.role !== 'ADMIN')),
    [adminToken, db.users],
  );

  const currentUser = useMemo(
    () => selectableUsers.find((u) => u.user_id === currentUserId) ?? selectableUsers[0] ?? db.users[0],
    [selectableUsers, db.users, currentUserId],
  );

  const handleSelectRoom = (roomId: string) => {
    setSelectedRoomId(roomId);
    setDrawerOpen(true);
  };

  const handleQuickBook = () => {
    setActiveTab('floorplan');
    if (!selectedRoomId && roomsWithStatus.length > 0) {
      const firstAvail =
        roomsWithStatus.find((r) => r.derivedStatus === 'AVAILABLE') ?? roomsWithStatus[0];
      setSelectedRoomId(firstAvail.room_id);
    }
    setDrawerOpen(true);
  };

  const handleSubmitBooking = async (
    input: CreateBookingInput,
  ): Promise<{ ok: boolean; error?: string; status?: BookingStatus }> => {
    const res = await classroomApi.createBooking(input, effectiveNow);
    if (!res.ok || !res.data) {
      return { ok: false, error: res.error };
    }
    setDb(res.data.db);
    if (res.data.booking.status === 'IN_USE') {
      setBannerMessage(
        `เช็กอินเริ่มใช้งานห้อง ${res.data.booking.room_id.replace('RM-', '')} ทันทีอัตโนมัติ (จองในช่วงเวลาจริง ${res.data.booking.start_time}-${res.data.booking.end_time})`,
      );
      setTimeout(() => setBannerMessage(null), 5000);
    }
    return { ok: true, status: res.data.booking.status };
  };

  const handleCheckIn = async (bookingId: string) => {
    const res = await classroomApi.checkIn(bookingId, currentUser.user_id, 'USER_CHECKIN');
    if (res.ok && res.data) {
      setDb(res.data);
      setBannerMessage('เช็กอินเข้าใช้งานเรียบร้อย สถานะห้องเปลี่ยนเป็น "กำลังใช้งาน" และแสดงตัวละครในแผนผัง 3D แล้ว');
      setTimeout(() => setBannerMessage(null), 4000);
    } else if (!res.ok && res.error) {
      setBannerMessage(res.error);
    }
  };

  const handleAdminConfirmInUse = async (bookingId: string) => {
    const res = await classroomApi.checkIn(bookingId, currentUser.user_id, 'ADMIN_CONFIRM');
    if (res.ok && res.data) {
      setDb(res.data);
    } else if (!res.ok && res.error) {
      setBannerMessage(res.error);
    }
  };

  const handleCheckOut = async (bookingId: string) => {
    const res = await classroomApi.completeOrCancel(bookingId, currentUser.user_id, 'CHECK_OUT', effectiveNow);
    if (res.ok && res.data) {
      setDb(res.data);
      const latestLog = res.data.usageLogs[0];
      if (
        latestLog?.action_type === 'AUTO_TEACHER_CHECKIN' ||
        latestLog?.action_type === 'AUTO_REALTIME_CHECKIN'
      ) {
        setBannerMessage(`จบการใช้งานเรียบร้อย และ${latestLog.note}`);
        setTimeout(() => setBannerMessage(null), 5000);
      }
    } else if (!res.ok && res.error) {
      setBannerMessage(res.error);
    }
  };

  const handleCancel = async (bookingId: string) => {
    const res = await classroomApi.completeOrCancel(bookingId, currentUser.user_id, 'CANCEL');
    if (res.ok && res.data) {
      setDb(res.data);
    } else if (!res.ok && res.error) {
      setBannerMessage(res.error);
    }
  };

  const handleToggleRoomActive = async (
    roomId: string,
    isActive: boolean,
    note: string,
  ) => {
    const res = await classroomApi.toggleRoomActive(currentUser.user_id, roomId, isActive, note);
    if (res.ok && res.data) {
      setDb(res.data);
    } else if (!res.ok && res.error) {
      setBannerMessage(res.error);
    }
  };

  const handleSaveSettings = async (updates: Partial<SystemSettings>) => {
    const res = await classroomApi.updateSettings(currentUser.user_id, updates);
    if (res.ok && res.data) {
      setDb(res.data);
    } else if (!res.ok && res.error) {
      setBannerMessage(res.error);
    }
  };

  const handleSaveGasUrl = (url: string) => {
    setConfiguredGasUrl(url);
    setGasUrl(url);
    if (!url) {
      setDb(loadLocalDatabase());
    }
  };

  const handleResetDemo = () => {
    const fresh = resetLocalDatabase();
    setClockOffsetMin(0);
    setClockTick(Date.now());
    setSelectedSlotId(getActiveTimeSlot(new Date()).id);
    setDb(fresh);
    setBannerMessage('รีเซ็ตข้อมูลตัวอย่างอาคาร 1 เรียบร้อยแล้ว');
    setTimeout(() => setBannerMessage(null), 3000);
  };

  const handleAdjustClockOffset = (deltaMin: number) => {
    const nextOffset = clockOffsetMin + deltaMin;
    const nextNow = new Date(Date.now() + nextOffset * 60_000);
    setClockOffsetMin(nextOffset);
    setClockTick(Date.now());
    setSelectedSlotId(getActiveTimeSlot(nextNow).id);
  };

  const handleJumpToSlotEnd = () => {
    const realNow = new Date();
    const realNowMin = realNow.getHours() * 60 + realNow.getMinutes();
    const targetEndMin = timeToMinutes(activeSlot.end) + 1;
    const nextOffset = targetEndMin - realNowMin;
    const nextNow = new Date(Date.now() + nextOffset * 60_000);
    setClockOffsetMin(nextOffset);
    setClockTick(Date.now());
    setSelectedSlotId(getActiveTimeSlot(nextNow).id);
  };

  const handleResetClockOffset = () => {
    const now = new Date();
    setClockOffsetMin(0);
    setClockTick(Date.now());
    setSelectedSlotId(getActiveTimeSlot(now).id);
  };

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#F6F8FB]">
      <TopBar
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        onQuickBook={handleQuickBook}
      />

      {bannerMessage && (
        <div
          role="status"
          className="px-6 py-2 bg-sky-50 border-b border-sky-200 text-xs font-medium text-sky-900 flex items-center justify-between shrink-0"
        >
          <span>{bannerMessage}</span>
          <button
            type="button"
            onClick={() => setBannerMessage(null)}
            className="text-sky-700 hover:underline cursor-pointer"
          >
            ปิด
          </button>
        </div>
      )}

      {activeTab === 'floorplan' && (
        <div className="flex-1 flex overflow-hidden relative">
          <div className="relative flex-1 min-w-0 h-full overflow-hidden">
            {/* Compact Top-Right User Switcher on 3D Viewport (hidden behind mobile legend wrap by placing bottom-aligned or right-aligned cleanly on sm+) */}
            <div className="hidden sm:flex absolute top-3 right-3 z-10 bg-white/95 border border-slate-200 rounded-xl px-3 py-2 shadow-sm items-center gap-2">
              <label htmlFor="viewport-user-select" className="text-xs font-medium text-slate-600">
                ผู้ใช้งาน:
              </label>
              <select
                id="viewport-user-select"
                value={currentUser.user_id}
                onChange={(e) => setCurrentUserId(e.target.value)}
                className="text-xs font-semibold text-slate-900 bg-transparent border-0 focus:outline-none cursor-pointer"
              >
                {selectableUsers.map((u) => (
                  <option key={u.user_id} value={u.user_id}>
                    {u.full_name} ({u.role})
                  </option>
                ))}
              </select>
            </div>

            <ThreeViewport
              rooms={roomsWithStatus}
              selectedRoomId={drawerOpen ? selectedRoom?.room_id ?? null : null}
              selectedDate={selectedDate}
              selectedSlotId={selectedSlotId}
              systemClockLabel={systemClockLabel}
              clockOffsetMin={clockOffsetMin}
              onChangeDate={setSelectedDate}
              onChangeSlot={setSelectedSlotId}
              onSelectRoom={handleSelectRoom}
              onAdjustClockOffset={handleAdjustClockOffset}
              onJumpToSlotEnd={handleJumpToSlotEnd}
              onResetClockOffset={handleResetClockOffset}
            />
          </div>

          <RoomInspectorDrawer
            room={selectedRoom}
            allRooms={roomsWithStatus}
            currentUser={currentUser}
            selectedDate={selectedDate}
            selectedSlotId={selectedSlotId}
            settings={db.settings}
            isOpen={drawerOpen}
            onClose={() => setDrawerOpen(false)}
            onSelectRoomId={(id) => setSelectedRoomId(id)}
            onSubmitBooking={handleSubmitBooking}
            onCheckInBooking={handleCheckIn}
          />
        </div>
      )}

      {activeTab === 'my-bookings' && (
        <MyBookingsView
          bookings={db.bookings}
          rooms={db.rooms}
          users={selectableUsers}
          currentUser={currentUser}
          onChangeUser={setCurrentUserId}
          onCheckIn={handleCheckIn}
          onCheckOut={handleCheckOut}
          onCancel={handleCancel}
          onInspectRoomOn3D={(roomId) => {
            setSelectedRoomId(roomId);
            setActiveTab('floorplan');
            setDrawerOpen(true);
          }}
        />
      )}

      {activeTab === 'admin' && (
        <AdminConsoleView
          rooms={db.rooms}
          bookings={db.bookings}
          usageLogs={db.usageLogs}
          settings={db.settings}
          users={selectableUsers}
          currentUser={currentUser}
          gasUrl={gasUrl}
          systemClockLabel={systemClockLabel}
          onChangeUser={setCurrentUserId}
          onAdminConfirmInUse={handleAdminConfirmInUse}
          onAdminCheckOut={handleCheckOut}
          onAdminCancel={handleCancel}
          onToggleRoomActive={handleToggleRoomActive}
          onSaveSettings={handleSaveSettings}
          onSaveGasUrl={handleSaveGasUrl}
          onResetDemoData={handleResetDemo}
          onReconcileQueueNow={() => runAutoQueueSync(effectiveNow, true)}
          isAdminUnlocked={Boolean(adminToken)}
          gasModules={gasModules}
          sheetSchemas={sheetSchemas}
          onUnlockAdmin={handleUnlockAdmin}
          onLockAdmin={handleLockAdmin}
        />
      )}
    </div>
  );
}
