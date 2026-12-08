import type { RoomStatus, RoomWithDerivedStatus } from '../types/classroom';

export interface RoomPlaqueData {
  code: string;
  statusLabel: string;
  subline: string;
  accentColor: string;
  swatchColor: string;
  statusTextColor: string;
}

const STATUS_META: Record<
  RoomStatus,
  { label: string; swatchColor: string; textColor: string }
> = {
  AVAILABLE: {
    label: 'ว่าง',
    swatchColor: '#10B981',
    textColor: '#047857',
  },
  BOOKED: {
    label: 'จองแล้ว',
    swatchColor: '#F59E0B',
    textColor: '#B45309',
  },
  IN_USE: {
    label: 'กำลังใช้งาน',
    swatchColor: '#2563EB',
    textColor: '#1D4ED8',
  },
  MAINTENANCE: {
    label: 'ปิดปรับปรุง',
    swatchColor: '#64748B',
    textColor: '#475569',
  },
};

function shortenPersonName(name: string): string {
  const clean = name.trim();
  if (!clean) return '';
  const firstToken = clean.split(/\s+/)[0] || clean;
  return firstToken.length > 14 ? `${firstToken.slice(0, 13)}…` : firstToken;
}

export function formatRoomPlaqueContent(room: RoomWithDerivedStatus): RoomPlaqueData {
  const meta = STATUS_META[room.derivedStatus];
  let subline = room.room_type;

  if (room.derivedStatus === 'MAINTENANCE') {
    subline = 'งดใช้งานชั่วคราว';
  } else if (room.derivedStatus === 'IN_USE' && room.activeBooking) {
    const shortName = shortenPersonName(room.activeBooking.user_name);
    subline = `${room.activeBooking.start_time}-${room.activeBooking.end_time} · ${shortName}`;
  } else if (room.derivedStatus === 'BOOKED' && room.activeBooking) {
    subline = `จอง ${room.activeBooking.start_time}-${room.activeBooking.end_time}`;
  }

  return {
    code: room.room_code,
    statusLabel: meta.label,
    subline,
    accentColor: room.accent_color,
    swatchColor: meta.swatchColor,
    statusTextColor: meta.textColor,
  };
}

export function buildBuildingSignElement(title: string): HTMLDivElement {
  const el = document.createElement('div');
  el.className =
    'pointer-events-none select-none rounded-lg bg-slate-900/95 text-white px-3.5 py-1.5 shadow-lg border border-slate-700 text-center whitespace-nowrap';
  el.dataset.testid = 'css2d-building-sign';

  const titleEl = document.createElement('div');
  titleEl.className = 'text-xs font-bold tracking-tight leading-tight';
  titleEl.textContent = title;

  const accentBar = document.createElement('div');
  accentBar.className = 'mt-1 h-[2px] w-full rounded-full bg-sky-400';

  el.append(titleEl, accentBar);
  return el;
}

export interface RoomPlaqueDomRefs {
  root: HTMLDivElement;
  accentBar: HTMLDivElement;
  swatch: HTMLSpanElement;
  codeSpan: HTMLSpanElement;
  statusSpan: HTMLSpanElement;
  sublineDiv: HTMLDivElement;
}

export function createRoomPlaqueElement(room: RoomWithDerivedStatus): RoomPlaqueDomRefs {
  const root = document.createElement('div');
  root.className =
    'pointer-events-none select-none rounded-lg bg-white/95 border border-slate-300 shadow-md overflow-hidden min-w-[118px] max-w-[168px] text-left';
  root.dataset.testid = `css2d-room-label-${room.room_code}`;

  const accentBar = document.createElement('div');
  accentBar.className = 'h-[3px] w-full';

  const body = document.createElement('div');
  body.className = 'px-2.5 py-1.5';

  const row1 = document.createElement('div');
  row1.className = 'flex items-center gap-1.5 whitespace-nowrap';

  const swatch = document.createElement('span');
  swatch.className = 'inline-block w-2 h-2 rounded-xs shrink-0';

  const codeSpan = document.createElement('span');
  codeSpan.className = 'font-display font-bold text-[13px] text-slate-900 tabular-nums leading-none';

  const sep = document.createElement('span');
  sep.className = 'text-slate-400 text-[10px] leading-none';
  sep.textContent = '·';

  const statusSpan = document.createElement('span');
  statusSpan.className = 'text-[11px] font-bold leading-none';

  row1.append(swatch, codeSpan, sep, statusSpan);

  const sublineDiv = document.createElement('div');
  sublineDiv.className = 'mt-0.5 text-[10px] text-slate-600 font-medium truncate leading-tight tabular-nums';

  body.append(row1, sublineDiv);
  root.append(accentBar, body);

  const refs: RoomPlaqueDomRefs = {
    root,
    accentBar,
    swatch,
    codeSpan,
    statusSpan,
    sublineDiv,
  };
  updateRoomPlaqueElement(refs, room, false);
  return refs;
}

export function updateRoomPlaqueElement(
  refs: RoomPlaqueDomRefs,
  room: RoomWithDerivedStatus,
  isSelected: boolean,
): void {
  const data = formatRoomPlaqueContent(room);
  refs.accentBar.style.backgroundColor = data.accentColor;
  refs.swatch.style.backgroundColor = data.swatchColor;
  refs.codeSpan.textContent = data.code;
  refs.statusSpan.textContent = data.statusLabel;
  refs.statusSpan.style.color = data.statusTextColor;
  refs.sublineDiv.textContent = data.subline;

  refs.root.className = isSelected
    ? 'pointer-events-none select-none rounded-lg bg-white border-2 border-sky-500 shadow-lg overflow-hidden min-w-[118px] max-w-[168px] text-left'
    : 'pointer-events-none select-none rounded-lg bg-white/95 border border-slate-300 shadow-md overflow-hidden min-w-[118px] max-w-[168px] text-left';
}

export function createRoomStatusTagElement(
  variant: 'booked' | 'maintenance',
  roomCode: string,
): HTMLDivElement {
  const el = document.createElement('div');
  if (variant === 'booked') {
    el.className =
      'pointer-events-none select-none rounded-md bg-amber-50/95 border border-amber-400 px-2 py-0.5 text-[11px] font-bold text-amber-800 shadow-sm whitespace-nowrap tabular-nums';
    el.dataset.testid = `css2d-booked-tag-${roomCode}`;
    el.textContent = 'จองแล้ว';
  } else {
    el.className =
      'pointer-events-none select-none rounded-md bg-slate-100/95 border border-slate-400 px-2 py-0.5 text-[11px] font-bold text-slate-700 shadow-sm whitespace-nowrap';
    el.dataset.testid = `css2d-maintenance-tag-${roomCode}`;
    el.textContent = 'ปิดปรับปรุง';
  }
  return el;
}
