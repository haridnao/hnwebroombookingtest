export type UserRole = 'STUDENT' | 'TEACHER' | 'ADMIN';

export type RoomStatus = 'AVAILABLE' | 'BOOKED' | 'IN_USE' | 'MAINTENANCE';

export type BookingStatus = 'BOOKED' | 'IN_USE' | 'COMPLETED' | 'CANCELLED';

export type UsageActionType =
  | 'BOOKING_CREATED'
  | 'USER_CHECKIN'
  | 'ADMIN_CONFIRM_IN_USE'
  | 'CHECK_OUT'
  | 'BOOKING_CANCELLED'
  | 'AUTO_CHECKOUT'
  | 'AUTO_TEACHER_CHECKIN'
  | 'AUTO_REALTIME_CHECKIN';

export interface Room {
  room_id: string;
  building_name: string;
  floor: number;
  wing: 'LEFT' | 'RIGHT';
  room_code: string;
  room_name: string;
  room_type: string;
  capacity: number;
  equipment: string[];
  allowed_roles: UserRole[];
  is_active: boolean;
  maintenance_note?: string;
  accent_color: string;
  grid_x: number;
  grid_z: number;
}

export interface User {
  user_id: string;
  email: string;
  full_name: string;
  role: UserRole;
  department: string;
  is_active: boolean;
}

export interface Booking {
  booking_id: string;
  room_id: string;
  user_id: string;
  user_name: string;
  user_role: UserRole;
  booking_date: string; // YYYY-MM-DD
  start_time: string; // HH:mm
  end_time: string; // HH:mm
  purpose: string;
  attendee_count: number;
  status: BookingStatus;
  created_at: string;
  checked_in_at?: string;
  checked_in_by?: string;
  checked_out_at?: string;
}

export interface UsageLogEntry {
  log_id: string;
  booking_id: string;
  room_id: string;
  room_code: string;
  actor_user_id: string;
  actor_name: string;
  action_type: UsageActionType;
  note: string;
  timestamp: string;
}

export interface SystemSettings {
  building_name: string;
  open_time: string; // HH:mm
  close_time: string; // HH:mm
  max_booking_hours: number;
  advance_booking_days: number;
  checkin_window_before_min: number;
  checkin_window_after_min: number;
  allow_student_booking: boolean;
  require_admin_for_lab: boolean;
  auto_checkout_enabled?: boolean;
  auto_teacher_checkin_enabled?: boolean;
}

export interface ClassroomDatabase {
  rooms: Room[];
  bookings: Booking[];
  users: User[];
  usageLogs: UsageLogEntry[];
  settings: SystemSettings;
}

export interface RoomWithDerivedStatus extends Room {
  derivedStatus: RoomStatus;
  activeBooking: Booking | null;
  nextQueuedBooking: Booking | null;
  dayBookings: Booking[];
}

export interface CreateBookingInput {
  room_id: string;
  user_id: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  purpose: string;
  attendee_count: number;
}

export interface ApiResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
  code?: string;
}

export interface GasModuleSpec {
  filename: string;
  title: string;
  purpose: string;
  code: string;
}

export interface SheetSchemaSpec {
  sheetName: string;
  roleDescription: string;
  columns: { name: string; type: string; note: string }[];
}

