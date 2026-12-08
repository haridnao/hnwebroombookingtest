import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Clock, Eye, Sun } from 'lucide-react';
import { TIME_SLOTS } from '../domain/bookingEngine';
import { getLightingConfig, type LightingMode } from '../domain/lightingUtils';
import { ClassroomScene, type CameraPreset } from '../scene/ClassroomScene';
import type { RoomWithDerivedStatus } from '../types/classroom';
import { getRoomStatusMeta } from './StatusBadge';

interface ThreeViewportProps {
  rooms: RoomWithDerivedStatus[];
  selectedRoomId: string | null;
  selectedDate: string;
  selectedSlotId: string;
  systemClockLabel: string;
  clockOffsetMin: number;
  onChangeDate: (date: string) => void;
  onChangeSlot: (slotId: string) => void;
  onSelectRoom: (roomId: string) => void;
  onAdjustClockOffset: (deltaMin: number) => void;
  onJumpToSlotEnd: () => void;
  onResetClockOffset: () => void;
}

const LIGHTING_OPTIONS: [LightingMode, string][] = [
  ['auto', 'อัตโนมัติ'],
  ['morning', 'เช้า'],
  ['noon', 'กลางวัน'],
  ['evening', 'เย็น'],
  ['night', 'ค่ำ'],
];

export const ThreeViewport: React.FC<ThreeViewportProps> = ({
  rooms,
  selectedRoomId,
  selectedDate,
  selectedSlotId,
  systemClockLabel,
  clockOffsetMin,
  onChangeDate,
  onChangeSlot,
  onSelectRoom,
  onAdjustClockOffset,
  onJumpToSlotEnd,
  onResetClockOffset,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<ClassroomScene | null>(null);

  const onSelectRoomRef = useRef(onSelectRoom);
  onSelectRoomRef.current = onSelectRoom;

  const roomsRef = useRef(rooms);
  roomsRef.current = rooms;

  const [hoveredRoom, setHoveredRoom] = useState<{
    room: RoomWithDerivedStatus;
    x: number;
    y: number;
  } | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activePreset, setActivePreset] = useState<CameraPreset>('overview');
  const [lightingMode, setLightingMode] = useState<LightingMode>('auto');
  const [nowClock, setNowClock] = useState<Date>(() => new Date());

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new ClassroomScene(container, {
      onSelectRoom: (roomId) => {
        onSelectRoomRef.current(roomId);
      },
      onHoverRoom: (roomId, screenPos) => {
        if (!roomId || !screenPos) {
          setHoveredRoom(null);
          return;
        }
        const match = roomsRef.current.find((r) => r.room_id === roomId);
        if (match) {
          setHoveredRoom({ room: match, x: screenPos.x, y: screenPos.y });
        }
      },
    });

    sceneRef.current = scene;
    scene.syncRooms(roomsRef.current, selectedRoomId);
    scene.setLightingMode(lightingMode);

    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.syncRooms(rooms, selectedRoomId);
  }, [rooms, selectedRoomId]);

  useEffect(() => {
    sceneRef.current?.setLightingMode(lightingMode);
    if (lightingMode !== 'auto') return;
    setNowClock(new Date());
    const timer = window.setInterval(() => {
      setNowClock(new Date());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [lightingMode]);

  const handlePreset = (preset: CameraPreset) => {
    setActivePreset(preset);
    sceneRef.current?.setCameraPreset(preset);
  };

  const activeLighting = getLightingConfig(lightingMode, nowClock);

  const counts = {
    available: rooms.filter((r) => r.derivedStatus === 'AVAILABLE').length,
    booked: rooms.filter((r) => r.derivedStatus === 'BOOKED').length,
    inUse: rooms.filter((r) => r.derivedStatus === 'IN_USE').length,
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#EAF4FF]">
      {/* Dedicated isolated WebGL mount container */}
      <div
        ref={mountRef}
        data-testid="three-canvas-container"
        className="w-full h-full"
        aria-label="แผนผังห้องเรียน 3 มิติแบบ Interactive Low-Poly"
      />

      {/* Top Overlay Row: Building Legend */}
      <div className="absolute top-3 left-3 right-3 z-10 flex flex-wrap items-start justify-between gap-2 pointer-events-none">
        <div className="bg-white/95 border border-slate-200 rounded-xl px-3.5 py-2.5 shadow-sm max-w-sm pointer-events-auto">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xs sm:text-sm font-bold text-slate-900">
              อาคาร 1 — อาคารเรียนนวัตกรรม
            </h2>
            <span className="text-xs font-mono-tabular text-slate-500">
              {rooms.length} ห้อง
            </span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-700">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" aria-hidden="true" />
              <span>ว่าง {counts.available}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" aria-hidden="true" />
              <span>จองแล้ว {counts.booked}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-blue-600" aria-hidden="true" />
              <span>กำลังใช้งาน {counts.inUse}</span>
            </span>
          </div>
          <p className="hidden sm:block mt-1 text-[11px] text-slate-500">
            คลิกที่ห้องในโมเดล 3 มิติเพื่อดูตารางและจอง · เฉพาะห้องที่กำลังใช้งานจึงแสดงตัวละครครูและนักเรียน
          </p>
        </div>
      </div>

      {/* Hover Tooltip */}
      {hoveredRoom && (
        <div
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full bg-slate-900 text-white rounded-lg px-3 py-2 shadow-md text-xs whitespace-nowrap"
          style={{
            left: Math.max(100, hoveredRoom.x),
            top: Math.max(70, hoveredRoom.y - 12),
          }}
        >
          <div className="font-semibold">
            ห้อง {hoveredRoom.room.room_code} · {hoveredRoom.room.room_type}
          </div>
          <div className="mt-0.5 text-slate-300 flex items-center gap-2">
            <span>{getRoomStatusMeta(hoveredRoom.room.derivedStatus).label}</span>
            <span>·</span>
            <span className="tabular-nums">{hoveredRoom.room.capacity} ที่นั่ง</span>
          </div>
        </div>
      )}

      {/* Collapsible Bottom Control Dock */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 w-[min(960px,94vw)] flex flex-col items-center pointer-events-none">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 bg-white/95 border border-slate-200 rounded-md text-xs font-medium text-slate-700 hover:text-slate-900 shadow-sm cursor-pointer"
        >
          {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>{dockCollapsed ? 'แสดงแถบควบคุม' : 'ซ่อนแถบควบคุม'}</span>
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto w-full bg-white/95 border border-slate-200 rounded-xl p-3 shadow-md flex flex-col gap-2">
            {/* Row 1: Date & Time slot + Camera Presets */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs font-medium text-slate-600" htmlFor="viewport-date-picker">
                  วันที่
                </label>
                <input
                  id="viewport-date-picker"
                  type="date"
                  value={selectedDate}
                  onChange={(e) => onChangeDate(e.target.value)}
                  className="px-2.5 py-1.5 text-xs font-mono-tabular border border-slate-300 rounded-lg bg-white text-slate-900"
                />
                <label className="text-xs font-medium text-slate-600 ml-1" htmlFor="viewport-slot-select">
                  ช่วงเวลา
                </label>
                <select
                  id="viewport-slot-select"
                  value={selectedSlotId}
                  onChange={(e) => onChangeSlot(e.target.value)}
                  className="px-2.5 py-1.5 text-xs font-mono-tabular border border-slate-300 rounded-lg bg-white text-slate-900"
                >
                  {TIME_SLOTS.map((slot) => (
                    <option key={slot.id} value={slot.id}>
                      {slot.label}
                    </option>
                  ))}
                </select>

                <div className="flex flex-wrap items-center gap-1 bg-slate-100 px-2 py-1 rounded-lg">
                  <span className="text-xs text-slate-600 inline-flex items-center gap-1 whitespace-nowrap font-mono-tabular">
                    <Clock className="w-3.5 h-3.5 text-sky-600" />
                    {systemClockLabel}
                    {clockOffsetMin !== 0 ? ` (+${clockOffsetMin}น.)` : ''}
                  </span>
                  <button
                    type="button"
                    data-testid="clock-reset-btn"
                    onClick={onResetClockOffset}
                    className={`px-1.5 py-0.5 text-[11px] font-medium rounded cursor-pointer whitespace-nowrap ${
                      clockOffsetMin === 0
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    เวลาจริง
                  </button>
                  <button
                    type="button"
                    data-testid="clock-plus-30-btn"
                    onClick={() => onAdjustClockOffset(30)}
                    className="px-1.5 py-0.5 text-[11px] font-medium text-sky-700 hover:bg-white rounded cursor-pointer whitespace-nowrap"
                  >
                    +30น.
                  </button>
                  <button
                    type="button"
                    data-testid="clock-jump-end-btn"
                    onClick={onJumpToSlotEnd}
                    className="px-1.5 py-0.5 text-[11px] font-medium text-sky-700 hover:bg-white rounded cursor-pointer whitespace-nowrap"
                  >
                    จำลองจบคาบนี้
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 max-w-full">
                <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg max-w-full">
                  <span className="px-1.5 text-xs text-slate-500 inline-flex items-center gap-1 whitespace-nowrap">
                    <Sun className="w-3.5 h-3.5" />
                    แสง
                  </span>
                  {LIGHTING_OPTIONS.map(([modeKey, label]) => {
                    const isActive = lightingMode === modeKey;
                    const displayLabel =
                      modeKey === 'auto' && isActive
                        ? `${label} (${activeLighting.label})`
                        : label;
                    return (
                      <button
                        key={modeKey}
                        type="button"
                        data-testid={`lighting-mode-${modeKey}`}
                        aria-pressed={isActive}
                        onClick={() => setLightingMode(modeKey)}
                        className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          isActive
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {displayLabel}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg max-w-full">
                  <span className="px-1.5 text-xs text-slate-500 inline-flex items-center gap-1 whitespace-nowrap">
                    <Eye className="w-3.5 h-3.5" />
                    มุมกล้อง
                  </span>
                  {(
                    [
                      ['overview', 'ภาพรวม'],
                      ['top', 'มุมสูง'],
                      ['left', 'ฝั่งซ้าย'],
                      ['right', 'ฝั่งขวา'],
                    ] as [CameraPreset, string][]
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handlePreset(key)}
                      className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        activePreset === key
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Row 2: Quick Room Selector Buttons (Accessible DOM Mirror for 3D Rooms) */}
            <div className="flex items-center gap-1.5 overflow-x-auto pt-1.5 border-t border-slate-100">
              <span className="text-xs font-medium text-slate-500 whitespace-nowrap mr-1">
                เลือกห้องด่วน:
              </span>
              {rooms.map((room) => {
                const meta = getRoomStatusMeta(room.derivedStatus);
                const isSelected = room.room_id === selectedRoomId;
                return (
                  <button
                    key={room.room_id}
                    type="button"
                    onClick={() => {
                      onSelectRoom(room.room_id);
                      setActivePreset('focus');
                      sceneRef.current?.setCameraPreset('focus', room.room_id);
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isSelected
                        ? 'border-sky-600 bg-sky-50 text-sky-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-sm ${meta.swatchClass}`} aria-hidden="true" />
                    <span className="font-mono-tabular font-semibold">{room.room_code}</span>
                    <span className="text-slate-500">· {meta.label.split(' ')[0]}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
