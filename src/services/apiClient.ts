import {
  createBookingRecord,
  createSeedDatabase,
  getTodayIsoDate,
  reconcileBookingQueueWithClock,
  transitionBookingCompleteOrCancel,
  transitionToInUse,
} from '../domain/bookingEngine';
import type {
  ApiResult,
  Booking,
  ClassroomDatabase,
  CreateBookingInput,
  SystemSettings,
} from '../types/classroom';

const STORAGE_KEY_DB = 'roomcraft_3d_gas_db_v1';
const STORAGE_KEY_GAS_URL = 'roomcraft_3d_gas_webapp_url';

// Simulated LockService queue for concurrent booking requests in browser demo mode
let mutexChain: Promise<unknown> = Promise.resolve();

function withLock<T>(task: () => Promise<T>): Promise<T> {
  const next = mutexChain.then(task, task);
  mutexChain = next.catch(() => undefined);
  return next;
}

export function getConfiguredGasUrl(): string {
  try {
    return localStorage.getItem(STORAGE_KEY_GAS_URL) || '';
  } catch {
    return '';
  }
}

export function setConfiguredGasUrl(url: string): void {
  try {
    const trimmed = url.trim();
    if (!trimmed) {
      localStorage.removeItem(STORAGE_KEY_GAS_URL);
    } else {
      localStorage.setItem(STORAGE_KEY_GAS_URL, trimmed);
    }
  } catch {
    // ignore storage errors
  }
}

export function loadLocalDatabase(): ClassroomDatabase {
  const now = new Date();
  const todayIso = getTodayIsoDate(now);
  try {
    const raw = localStorage.getItem(STORAGE_KEY_DB);
    if (raw) {
      const parsed = JSON.parse(raw) as ClassroomDatabase;
      if (parsed && Array.isArray(parsed.rooms) && Array.isArray(parsed.bookings)) {
        const hasSecondTeacher = parsed.users?.some((u) => u.user_id === 'USR-T02');
        const migrated: ClassroomDatabase = {
          ...parsed,
          users: hasSecondTeacher
            ? parsed.users
            : [
                ...parsed.users,
                {
                  user_id: 'USR-T02',
                  email: 'ajarn.kitti@school.ac.th',
                  full_name: 'อ.กิตติ วิทยาการ',
                  role: 'TEACHER',
                  department: 'กลุ่มสาระคณิตศาสตร์และคอมพิวเตอร์',
                  is_active: true,
                },
              ],
          settings: {
            ...parsed.settings,
            auto_checkout_enabled: parsed.settings.auto_checkout_enabled ?? true,
            auto_teacher_checkin_enabled: parsed.settings.auto_teacher_checkin_enabled ?? true,
          },
        };
        return migrated;
      }
    }
  } catch {
    // fallback to seed
  }
  const seed = createSeedDatabase(todayIso, now);
  saveLocalDatabase(seed);
  return seed;
}

export function saveLocalDatabase(db: ClassroomDatabase): void {
  try {
    localStorage.setItem(STORAGE_KEY_DB, JSON.stringify(db));
  } catch {
    // ignore storage quota issues
  }
}

export function resetLocalDatabase(): ClassroomDatabase {
  const now = new Date();
  const seed = createSeedDatabase(getTodayIsoDate(now), now);
  saveLocalDatabase(seed);
  return seed;
}

async function callRemoteGasGet(url: string, params: Record<string, string>): Promise<ApiResult<ClassroomDatabase>> {
  const query = new URLSearchParams(params).toString();
  const sep = url.includes('?') ? '&' : '?';
  const res = await fetch(`${url}${sep}${query}`, { method: 'GET' });
  const json = await res.json();
  return json as ApiResult<ClassroomDatabase>;
}

async function callRemoteGasPost<T>(url: string, body: Record<string, unknown>): Promise<ApiResult<T>> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  return json as ApiResult<T>;
}

export const classroomApi = {
  async fetchState(date: string, startTime: string, endTime: string): Promise<ApiResult<ClassroomDatabase>> {
    const gasUrl = getConfiguredGasUrl();
    if (gasUrl) {
      try {
        return await callRemoteGasGet(gasUrl, {
          action: 'getState',
          date,
          start_time: startTime,
          end_time: endTime,
        });
      } catch (err) {
        return {
          ok: false,
          code: 'ERR_GAS_NETWORK',
          error: `เชื่อมต่อ Google Apps Script ไม่สำเร็จ: ${err instanceof Error ? err.message : 'Network error'}`,
        };
      }
    }

    return { ok: true, data: loadLocalDatabase() };
  },

  async createBooking(
    input: CreateBookingInput,
    now: Date = new Date(),
  ): Promise<ApiResult<{ booking: Booking; db: ClassroomDatabase }>> {
    const gasUrl = getConfiguredGasUrl();
    if (gasUrl) {
      try {
        const res = await callRemoteGasPost<Booking>(gasUrl, {
          action: 'createBooking',
          payload: input,
          now_iso: now.toISOString(),
        });
        if (!res.ok) return { ok: false, error: res.error, code: res.code };
        const refreshed = await this.fetchState(input.booking_date, input.start_time, input.end_time);
        if (refreshed.ok && refreshed.data && res.data) {
          return { ok: true, data: { booking: res.data, db: refreshed.data } };
        }
        return { ok: false, error: refreshed.error || 'ไม่สามารถโหลดข้อมูลล่าสุดได้' };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
      }
    }

    return withLock(async () => {
      const db = loadLocalDatabase();
      const result = createBookingRecord(db, input, now);
      if (!result.ok) {
        return { ok: false, error: result.error, code: result.code };
      }
      saveLocalDatabase(result.db);
      return { ok: true, data: { booking: result.booking, db: result.db } };
    });
  },

  async checkIn(
    bookingId: string,
    actorUserId: string,
    mode: 'USER_CHECKIN' | 'ADMIN_CONFIRM',
  ): Promise<ApiResult<ClassroomDatabase>> {
    const gasUrl = getConfiguredGasUrl();
    if (gasUrl) {
      try {
        const res = await callRemoteGasPost(gasUrl, {
          action: mode === 'ADMIN_CONFIRM' ? 'adminConfirmInUse' : 'checkIn',
          booking_id: bookingId,
          actor_user_id: actorUserId,
        });
        if (!res.ok) return { ok: false, error: res.error, code: res.code };
        return await this.fetchState(getTodayIsoDate(), '09:00', '10:30');
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
      }
    }

    return withLock(async () => {
      const db = loadLocalDatabase();
      const result = transitionToInUse(db, bookingId, actorUserId, mode, new Date());
      if (!result.ok) return { ok: false, error: result.error, code: result.code };
      saveLocalDatabase(result.db);
      return { ok: true, data: result.db };
    });
  },

  async completeOrCancel(
    bookingId: string,
    actorUserId: string,
    action: 'CHECK_OUT' | 'CANCEL',
    now: Date = new Date(),
  ): Promise<ApiResult<ClassroomDatabase>> {
    const gasUrl = getConfiguredGasUrl();
    if (gasUrl) {
      try {
        const res = await callRemoteGasPost(gasUrl, {
          action: action === 'CHECK_OUT' ? 'checkOut' : 'cancelBooking',
          booking_id: bookingId,
          actor_user_id: actorUserId,
        });
        if (!res.ok) return { ok: false, error: res.error, code: res.code };
        return await this.fetchState(getTodayIsoDate(now), '09:00', '10:30');
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
      }
    }

    return withLock(async () => {
      const db = loadLocalDatabase();
      const result = transitionBookingCompleteOrCancel(db, bookingId, actorUserId, action, now);
      if (!result.ok) return { ok: false, error: result.error, code: result.code };
      saveLocalDatabase(result.db);
      return { ok: true, data: result.db };
    });
  },

  async reconcileQueue(
    now: Date = new Date(),
  ): Promise<
    ApiResult<{
      db: ClassroomDatabase;
      autoEndedCount: number;
      autoStartedCount: number;
      autoEndedRooms: string[];
      autoStartedDetails: string[];
    }>
  > {
    const gasUrl = getConfiguredGasUrl();
    if (gasUrl) {
      try {
        const res = await callRemoteGasPost<{
          autoEndedCount: number;
          autoStartedCount: number;
          autoEndedRooms: string[];
          autoStartedDetails: string[];
        }>(gasUrl, {
          action: 'reconcileQueue',
          now_iso: now.toISOString(),
        });
        if (!res.ok) return { ok: false, error: res.error, code: res.code };
        const refreshed = await this.fetchState(getTodayIsoDate(now), '09:00', '10:30');
        if (refreshed.ok && refreshed.data && res.data) {
          return { ok: true, data: { db: refreshed.data, ...res.data } };
        }
        return { ok: false, error: refreshed.error || 'ไม่สามารถซิงค์คิวล่าสุดได้' };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
      }
    }

    return withLock(async () => {
      const db = loadLocalDatabase();
      const result = reconcileBookingQueueWithClock(db, now);
      if (result.changed) {
        saveLocalDatabase(result.db);
      }
      return {
        ok: true,
        data: {
          db: result.db,
          autoEndedCount: result.autoEnded.length,
          autoStartedCount: result.autoStarted.length,
          autoEndedRooms: result.autoEnded.map((b) => b.room_id.replace('RM-', '')),
          autoStartedDetails: result.autoStarted.map(
            (b) => `ห้อง ${b.room_id.replace('RM-', '')} (${b.user_name})`,
          ),
        },
      };
    });
  },

  async toggleRoomActive(
    actorUserId: string,
    roomId: string,
    isActive: boolean,
    maintenanceNote: string,
  ): Promise<ApiResult<ClassroomDatabase>> {
    const gasUrl = getConfiguredGasUrl();
    if (gasUrl) {
      try {
        const res = await callRemoteGasPost(gasUrl, {
          action: 'toggleRoomActive',
          actor_user_id: actorUserId,
          room_id: roomId,
          is_active: isActive,
          maintenance_note: maintenanceNote,
        });
        if (!res.ok) return { ok: false, error: res.error, code: res.code };
        return await this.fetchState(getTodayIsoDate(), '09:00', '10:30');
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
      }
    }

    return withLock(async () => {
      const db = loadLocalDatabase();
      const actor = db.users.find((u) => u.user_id === actorUserId);
      if (!actor || actor.role !== 'ADMIN') {
        return { ok: false, error: 'เฉพาะผู้ดูแลระบบเท่านั้น', code: 'ERR_ADMIN_ONLY' };
      }
      const nextDb: ClassroomDatabase = {
        ...db,
        rooms: db.rooms.map((r) =>
          r.room_id === roomId
            ? { ...r, is_active: isActive, maintenance_note: maintenanceNote }
            : r,
        ),
      };
      saveLocalDatabase(nextDb);
      return { ok: true, data: nextDb };
    });
  },

  async updateSettings(
    actorUserId: string,
    updates: Partial<SystemSettings>,
  ): Promise<ApiResult<ClassroomDatabase>> {
    const gasUrl = getConfiguredGasUrl();
    if (gasUrl) {
      try {
        const res = await callRemoteGasPost(gasUrl, {
          action: 'updateSettings',
          actor_user_id: actorUserId,
          updates,
        });
        if (!res.ok) return { ok: false, error: res.error, code: res.code };
        return await this.fetchState(getTodayIsoDate(), '09:00', '10:30');
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
      }
    }

    return withLock(async () => {
      const db = loadLocalDatabase();
      const actor = db.users.find((u) => u.user_id === actorUserId);
      if (!actor || actor.role !== 'ADMIN') {
        return { ok: false, error: 'เฉพาะผู้ดูแลระบบเท่านั้น', code: 'ERR_ADMIN_ONLY' };
      }
      const nextDb: ClassroomDatabase = {
        ...db,
        settings: { ...db.settings, ...updates },
      };
      saveLocalDatabase(nextDb);
      return { ok: true, data: nextDb };
    });
  },
};
