import type { GasModuleSpec, SheetSchemaSpec } from '../types/classroom';

export interface UnlockAdminResponse {
  ok: boolean;
  token?: string;
  error?: string;
  retryAfterSec?: number;
}

export interface ProtectedGasResponse {
  ok: boolean;
  modules?: GasModuleSpec[];
  schemas?: SheetSchemaSpec[];
  error?: string;
}

export async function unlockAdminSession(passcode: string): Promise<UnlockAdminResponse> {
  try {
    const res = await fetch('/api/admin/unlock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode }),
    });
    const data = (await res.json()) as UnlockAdminResponse;
    if (!res.ok || !data.ok || !data.token) {
      return {
        ok: false,
        error: data.error || 'รหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง',
        retryAfterSec: data.retryAfterSec,
      };
    }
    return { ok: true, token: data.token };
  } catch {
    return {
      ok: false,
      error: 'ไม่สามารถเชื่อมต่อระบบตรวจสอบรหัสผ่านได้ กรุณาลองใหม่อีกครั้ง',
    };
  }
}

export async function checkAdminSession(token: string): Promise<boolean> {
  try {
    const res = await fetch('/api/admin/session', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { ok?: boolean; unlocked?: boolean };
    return Boolean(data.ok && data.unlocked);
  } catch {
    return false;
  }
}

export async function fetchProtectedGasData(token: string): Promise<ProtectedGasResponse> {
  try {
    const res = await fetch('/api/admin/gas-modules', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = (await res.json()) as ProtectedGasResponse;
    if (!res.ok || !data.ok || !data.modules || !data.schemas) {
      return {
        ok: false,
        error: data.error || 'ไม่สามารถโหลดข้อมูลสคริปต์ผู้ดูแลได้',
      };
    }
    return {
      ok: true,
      modules: data.modules,
      schemas: data.schemas,
    };
  } catch {
    return {
      ok: false,
      error: 'ไม่สามารถเชื่อมต่อเพื่อโหลดข้อมูลผู้ดูแลได้',
    };
  }
}

export async function lockAdminSession(token: string | null): Promise<void> {
  if (!token) return;
  try {
    await fetch('/api/admin/lock', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // ignore network error; local state is cleared
  }
}
