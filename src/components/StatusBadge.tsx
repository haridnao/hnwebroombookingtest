import type { BookingStatus, RoomStatus } from '../types/classroom';

export function getRoomStatusMeta(status: RoomStatus): {
  label: string;
  swatchClass: string;
  textClass: string;
  bgClass: string;
} {
  switch (status) {
    case 'AVAILABLE':
      return {
        label: 'ว่าง',
        swatchClass: 'bg-emerald-500',
        textClass: 'text-emerald-700',
        bgClass: 'bg-emerald-50 border-emerald-200',
      };
    case 'BOOKED':
      return {
        label: 'จองแล้ว (รอเช็กอิน)',
        swatchClass: 'bg-amber-500',
        textClass: 'text-amber-800',
        bgClass: 'bg-amber-50 border-amber-200',
      };
    case 'IN_USE':
      return {
        label: 'กำลังใช้งาน',
        swatchClass: 'bg-blue-600',
        textClass: 'text-blue-800',
        bgClass: 'bg-blue-50 border-blue-200',
      };
    case 'MAINTENANCE':
      return {
        label: 'ปิดปรับปรุง',
        swatchClass: 'bg-slate-500',
        textClass: 'text-slate-700',
        bgClass: 'bg-slate-100 border-slate-300',
      };
  }
}

export function getBookingStatusMeta(status: BookingStatus): {
  label: string;
  swatchClass: string;
  textClass: string;
} {
  switch (status) {
    case 'BOOKED':
      return {
        label: 'จองแล้ว (รอเช็กอิน)',
        swatchClass: 'bg-amber-500',
        textClass: 'text-amber-700',
      };
    case 'IN_USE':
      return {
        label: 'กำลังใช้งาน',
        swatchClass: 'bg-blue-600',
        textClass: 'text-blue-700',
      };
    case 'COMPLETED':
      return {
        label: 'เสร็จสิ้นการใช้งาน',
        swatchClass: 'bg-emerald-500',
        textClass: 'text-emerald-700',
      };
    case 'CANCELLED':
      return {
        label: 'ยกเลิกแล้ว',
        swatchClass: 'bg-slate-400',
        textClass: 'text-slate-500',
      };
  }
}

export function StatusIndicator({ status }: { status: RoomStatus }) {
  const meta = getRoomStatusMeta(status);
  return (
    <span className={`inline-flex items-center gap-2 text-xs font-semibold whitespace-nowrap ${meta.textClass}`}>
      <span className={`w-2.5 h-2.5 rounded-sm shrink-0 ${meta.swatchClass}`} aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}
