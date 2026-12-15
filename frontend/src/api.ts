import {
  buildStudentProfile,
  cloneCatalog,
  MAX_CREDITS,
  type Course,
  type StudentProfile,
} from './catalog';

/**
 * Backend API Wiring Configuration
 * Points to live DTU SETU-ZERO backend at  by default.
 * Automatically falls back to local state if the backend is offline or unreachable.
 */
export const USE_MOCK_API = false;
export const API_BASE_URL = '';
const REQUEST_TIMEOUT_MS = 2200;
const LOCAL_STATE_PREFIX = 'dtu.setuzero.state.v1.';

export type BackendMode = 'live' | 'fallback';

export interface ApiResult<T> {
  ok: boolean;
  mode: BackendMode;
  latencyMs: number;
  data?: T;
  error?: string;
}

export interface LoginResponse {
  student: StudentProfile;
  token?: string;
}

export interface CoursesResponse {
  courses: Course[];
}

export interface MutationResponse {
  courses: Course[];
  message: string;
}

// ── Local Fallback Engine (persisted per roll number in localStorage) ────────

interface StoredLocalState {
  courses: Course[];
}

function getStorageKey(rollNumber: string): string {
  return `${LOCAL_STATE_PREFIX}${rollNumber.trim().toUpperCase()}`;
}

function loadLocalCourses(rollNumber: string): Course[] {
  try {
    const raw = localStorage.getItem(getStorageKey(rollNumber));
    if (raw) {
      const parsed = JSON.parse(raw) as StoredLocalState;
      if (Array.isArray(parsed.courses) && parsed.courses.length === 24) {
        return parsed.courses;
      }
    }
  } catch {
    // Ignore storage errors
  }
  return cloneCatalog();
}

function saveLocalCourses(rollNumber: string, courses: Course[]): void {
  try {
    const payload: StoredLocalState = { courses };
    localStorage.setItem(getStorageKey(rollNumber), JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

function simulatedRedisLatencyMs(base = 1.6, jitter = 2.4): number {
  return Number((base + Math.random() * jitter).toFixed(1));
}

function localRegister(rollNumber: string, courseCode: string): ApiResult<MutationResponse> {
  const courses = loadLocalCourses(rollNumber);
  const target = courses.find((c) => c.code === courseCode);
  if (!target) {
    return { ok: false, mode: 'fallback', latencyMs: simulatedRedisLatencyMs(1.1, 0.9), error: `Course ${courseCode} not found.` };
  }
  if (target.kind === 'core') {
    return { ok: false, mode: 'fallback', latencyMs: simulatedRedisLatencyMs(1.0, 0.8), error: 'Compulsory core courses are pre-allotted.' };
  }
  if (target.locked) {
    return { ok: false, mode: 'fallback', latencyMs: simulatedRedisLatencyMs(1.1, 0.7), error: `Seat already locked in ${target.code}.` };
  }
  const clash = courses.find((c) => c.kind !== 'core' && c.locked && c.slot === target.slot);
  if (clash) {
    return {
      ok: false,
      mode: 'fallback',
      latencyMs: simulatedRedisLatencyMs(1.3, 1.0),
      error: `Slot ${target.slot} clash with ${clash.code} (${clash.title}).`,
    };
  }
  const currentCredits = courses.filter((c) => c.locked).reduce((sum, c) => sum + c.credits, 0);
  if (currentCredits + target.credits > MAX_CREDITS) {
    return {
      ok: false,
      mode: 'fallback',
      latencyMs: simulatedRedisLatencyMs(1.2, 0.9),
      error: `Credit cap exceeded (${currentCredits + target.credits} / ${MAX_CREDITS} credits).`,
    };
  }
  if (target.filled >= target.capacity) {
    return {
      ok: false,
      mode: 'fallback',
      latencyMs: simulatedRedisLatencyMs(1.4, 1.1),
      error: `${target.code} has 0 seats remaining.`,
    };
  }

  target.mySeatIndex = target.filled;
  target.filled += 1;
  target.locked = true;
  saveLocalCourses(rollNumber, courses);

  return {
    ok: true,
    mode: 'fallback',
    latencyMs: simulatedRedisLatencyMs(1.8, 2.3),
    data: {
      courses,
      message: `Locked seat #${target.filled} in ${target.code} (${target.title}) · Slot ${target.slot}.`,
    },
  };
}

function localDrop(rollNumber: string, courseCode: string): ApiResult<MutationResponse> {
  const courses = loadLocalCourses(rollNumber);
  const target = courses.find((c) => c.code === courseCode);
  if (!target || target.kind === 'core') {
    return { ok: false, mode: 'fallback', latencyMs: simulatedRedisLatencyMs(1.0, 0.8), error: 'Cannot drop a compulsory core course.' };
  }
  if (!target.locked) {
    return { ok: false, mode: 'fallback', latencyMs: simulatedRedisLatencyMs(1.0, 0.8), error: `${courseCode} is not currently locked.` };
  }

  target.filled = Math.max(0, target.filled - 1);
  target.locked = false;
  target.mySeatIndex = null;
  saveLocalCourses(rollNumber, courses);

  return {
    ok: true,
    mode: 'fallback',
    latencyMs: simulatedRedisLatencyMs(1.5, 1.8),
    data: {
      courses,
      message: `Released seat in ${target.code} (${target.title}) · Slot ${target.slot} is now free.`,
    },
  };
}

function localReset(rollNumber: string): ApiResult<MutationResponse> {
  const fresh = cloneCatalog();
  saveLocalCourses(rollNumber, fresh);
  return {
    ok: true,
    mode: 'fallback',
    latencyMs: simulatedRedisLatencyMs(1.4, 1.6),
    data: {
      courses: fresh,
      message: `All elective locks cleared for ${rollNumber}. Core allotment (16 credits) preserved.`,
    },
  };
}

/**
 * Simulates a burst of concurrent peer registrations across open electives
 * (only invoked when user explicitly clicks "Simulate Burst" to test seat depletion).
 */
export function simulateConcurrencyBurst(rollNumber: string): { courses: Course[]; claimed: number; latencyMs: number } {
  const courses = loadLocalCourses(rollNumber);
  const electives = courses.filter((c) => c.kind !== 'core' && c.filled < c.capacity);
  let claimed = 0;

  for (let i = 0; i < 6 && electives.length > 0; i++) {
    const idx = Math.floor(Math.random() * electives.length);
    const course = electives[idx];
    if (course.filled < course.capacity) {
      course.filled += 1;
      claimed += 1;
    }
    if (course.filled >= course.capacity) {
      electives.splice(idx, 1);
    }
  }
  saveLocalCourses(rollNumber, courses);
  return {
    courses,
    claimed,
    latencyMs: simulatedRedisLatencyMs(2.4, 3.2),
  };
}

// ── Live Fetch Helper with Timeout & Automatic Normalization ─────────────────

async function fetchWithTimeout(url: string, init: RequestInit): Promise<{ res: Response; elapsedMs: number }> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const t0 = performance.now();
  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(init.headers || {}),
      },
    });
    const elapsedMs = Number((performance.now() - t0).toFixed(1));
    return { res, elapsedMs };
  } finally {
    window.clearTimeout(timer);
  }
}

interface RawRemoteCourse {
  code?: string;
  courseCode?: string;
  id?: string;
  capacity?: number;
  totalSeats?: number;
  maxSeats?: number;
  filled?: number;
  enrolledCount?: number;
  seatsTaken?: number;
  seatsLeft?: number;
  availableSeats?: number;
  locked?: boolean;
  registered?: boolean;
  isEnrolled?: boolean;
  isLocked?: boolean;
  waitlistCount?: number;
  waitlistPosition?: number | null;
}

/**
 * Merges remote API course state onto the authoritative 24-course DTU catalog
 * so all 24 courses always render cleanly even if the backend returns partial fields.
 */
function mergeRemoteCourses(payload: unknown, fallbackCourses: Course[]): Course[] {
  const base = fallbackCourses.map((c) => ({ ...c }));
  let list: RawRemoteCourse[] = [];
  const lockedSet = new Set<string>();

  if (Array.isArray(payload)) {
    list = payload as RawRemoteCourse[];
  } else if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj.lockedCourseIds)) {
      obj.lockedCourseIds.forEach((id) => {
        if (typeof id === 'string') lockedSet.add(id.trim().toUpperCase());
      });
    }
    if (Array.isArray(obj.courses)) {
      list = obj.courses as RawRemoteCourse[];
    } else if (Array.isArray(obj.core) || Array.isArray(obj.electives)) {
      list = [
        ...(Array.isArray(obj.core) ? (obj.core as RawRemoteCourse[]) : []),
        ...(Array.isArray(obj.electives) ? (obj.electives as RawRemoteCourse[]) : []),
      ];
    }
  }

  if (list.length === 0) return base;

  const byCode = new Map<string, RawRemoteCourse>();
  list.forEach((item) => {
    const code = (item.code || item.courseCode || item.id || '').toUpperCase();
    if (code) byCode.set(code, item);
  });

  return base.map((course) => {
    const remote = byCode.get(course.code);
    if (!remote) return course;

    const capacity = typeof remote.capacity === 'number'
      ? remote.capacity
      : typeof remote.totalSeats === 'number'
        ? remote.totalSeats
        : typeof remote.maxSeats === 'number'
          ? remote.maxSeats
          : course.capacity;

    let filled = course.filled;
    if (typeof remote.filled === 'number') filled = remote.filled;
    else if (typeof remote.enrolledCount === 'number') filled = remote.enrolledCount;
    else if (typeof remote.seatsTaken === 'number') filled = remote.seatsTaken;
    else if (typeof remote.seatsLeft === 'number') filled = Math.max(0, capacity - remote.seatsLeft);
    else if (typeof remote.availableSeats === 'number') filled = Math.max(0, capacity - remote.availableSeats);

    const locked = course.kind === 'core'
      ? true
      : lockedSet.has(course.code.toUpperCase()) || Boolean(remote.locked ?? remote.registered ?? remote.isEnrolled ?? remote.isLocked ?? course.locked);

    return {
      ...course,
      capacity,
      filled: Math.min(capacity, Math.max(0, filled)),
      locked,
      mySeatIndex: locked ? Math.max(0, Math.min(capacity - 1, filled - 1)) : null,
      waitlistCount: typeof remote.waitlistCount === 'number' ? remote.waitlistCount : course.waitlistCount,
      waitlistPosition: typeof remote.waitlistPosition === 'number' ? remote.waitlistPosition : null,
    };
  });
}

function extractLatency(json: Record<string, unknown> | null, measuredMs: number): number {
  if (!json) return measuredMs;
  const candidate = json.redisLatencyMs ?? json.redis_latency_ms ?? json.latencyMs ?? json.latency_ms;
  if (typeof candidate === 'number' && Number.isFinite(candidate)) {
    return Number(candidate.toFixed(1));
  }
  return measuredMs;
}

// ── Public API Methods (All 5 Endpoints) ─────────────────────────────────────

export async function apiLogin(rollNumber: string, password: string): Promise<ApiResult<LoginResponse>> {
  const cleanRoll = (rollNumber || '26/A02/031').trim().toUpperCase();
  if (!USE_MOCK_API) {
    try {
      const { res, elapsedMs } = await fetchWithTimeout(`${API_BASE_URL}/api/login`, {
        method: 'POST',
        body: JSON.stringify({ rollNumber: cleanRoll, password }),
      });
      const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      const latencyMs = extractLatency(json, elapsedMs);
      if (res.ok && json) {
        const studentObj = (json.student && typeof json.student === 'object'
          ? json.student
          : json) as Partial<StudentProfile>;
        const student = buildStudentProfile(cleanRoll, studentObj);
        return {
          ok: true,
          mode: 'live',
          latencyMs,
          data: {
            student,
            token: typeof json.token === 'string' ? json.token : undefined,
          },
        };
      }
      if (res.status === 401 || res.status === 403) {
        return {
          ok: false,
          mode: 'live',
          latencyMs,
          error: (json && typeof json.detail === 'string' && json.detail || typeof json.error === 'string' && json.error) || 'Invalid roll number or password.',
        };
      }
    } catch {
      // Backend offline — fall through cleanly to local fallback
    }
  }

  if (!password.trim()) {
    return {
      ok: false,
      mode: 'fallback',
      latencyMs: simulatedRedisLatencyMs(1.0, 0.8),
      error: 'Enter your DTU portal password to authenticate.',
    };
  }

  return {
    ok: true,
    mode: 'fallback',
    latencyMs: simulatedRedisLatencyMs(1.7, 2.1),
    data: {
      student: buildStudentProfile(cleanRoll),
    },
  };
}

export async function apiFetchCourses(rollNumber: string): Promise<ApiResult<CoursesResponse>> {
  const cleanRoll = (rollNumber || '26/A02/031').trim().toUpperCase();
  const localFallback = loadLocalCourses(cleanRoll);

  if (!USE_MOCK_API) {
    try {
      const { res, elapsedMs } = await fetchWithTimeout(
        `${API_BASE_URL}/api/courses?rollNumber=${encodeURIComponent(cleanRoll)}`,
        { method: 'GET' }
      );
      const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      const latencyMs = extractLatency(json, elapsedMs);
      if (res.ok && json) {
        const merged = mergeRemoteCourses(json, localFallback);
        saveLocalCourses(cleanRoll, merged);
        return {
          ok: true,
          mode: 'live',
          latencyMs,
          data: { courses: merged },
        };
      }
    } catch {
      // Offline fallback
    }
  }

  return {
    ok: true,
    mode: 'fallback',
    latencyMs: simulatedRedisLatencyMs(1.5, 1.9),
    data: { courses: localFallback },
  };
}

export async function apiRegisterCourse(rollNumber: string, courseCode: string): Promise<ApiResult<MutationResponse>> {
  const cleanRoll = (rollNumber || '26/A02/031').trim().toUpperCase();

  if (!USE_MOCK_API) {
    try {
      const { res, elapsedMs } = await fetchWithTimeout(`${API_BASE_URL}/api/register`, {
        method: 'POST',
        body: JSON.stringify({ rollNumber: cleanRoll, courseId: courseCode }),
      });
      const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      const latencyMs = extractLatency(json, elapsedMs);
      if (res.ok) {
        const refreshed = await apiFetchCourses(cleanRoll);
        const courses = refreshed.data?.courses || mergeRemoteCourses(json, loadLocalCourses(cleanRoll));
        return {
          ok: true,
          mode: 'live',
          latencyMs,
          data: {
            courses,
            message: (json && typeof json.message === 'string' && json.message) || `Locked seat in ${courseCode}.`,
          },
        };
      }
      if (res.status >= 400 && res.status < 500) {
        return {
          ok: false,
          mode: 'live',
          latencyMs,
          error: (json && typeof json.detail === 'string' && json.detail || typeof json.error === 'string' && json.error)
            || (json && typeof json.message === 'string' && json.message)
            || `Could not lock seat in ${courseCode}.`,
        };
      }
    } catch {
      // Backend offline — seamlessly execute local fallback
    }
  }

  return localRegister(cleanRoll, courseCode);
}

export async function apiDropCourse(rollNumber: string, courseCode: string): Promise<ApiResult<MutationResponse>> {
  const cleanRoll = (rollNumber || '26/A02/031').trim().toUpperCase();

  if (!USE_MOCK_API) {
    try {
      const { res, elapsedMs } = await fetchWithTimeout(`${API_BASE_URL}/api/drop`, {
        method: 'POST',
        body: JSON.stringify({ rollNumber: cleanRoll, courseId: courseCode }),
      });
      const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      const latencyMs = extractLatency(json, elapsedMs);
      if (res.ok) {
        const refreshed = await apiFetchCourses(cleanRoll);
        const courses = refreshed.data?.courses || mergeRemoteCourses(json, loadLocalCourses(cleanRoll));
        return {
          ok: true,
          mode: 'live',
          latencyMs,
          data: {
            courses,
            message: (json && typeof json.promotedRoll === 'string' && json.promotedRoll)
              ? `Dropped ${courseCode} · Auto-promoted ${json.promotedRoll} from waitlist!`
              : (json && typeof json.message === 'string' && json.message) || `Dropped ${courseCode}.`,
          },
        };
      }
      if (res.status === 400 && json && typeof json.detail === 'string' && json.detail.includes("not in your locked list")) {
      localDrop(cleanRoll, courseCode);
      const refreshed = await apiFetchCourses(cleanRoll);
      const courses = refreshed.data?.courses || loadLocalCourses(cleanRoll);
      return {
        ok: true,
        mode: 'live',
        latencyMs,
        data: {
          courses,
          message: `Synced & dropped ${courseCode}.`,
        },
      };
    }
    if (res.status >= 400 && res.status < 500) {
        return {
          ok: false,
          mode: 'live',
          latencyMs,
          error: (json && typeof json.detail === 'string' && json.detail || typeof json.error === 'string' && json.error)
            || (json && typeof json.message === 'string' && json.message)
            || `Could not drop ${courseCode}.`,
        };
      }
    } catch {
      // Backend offline — seamlessly execute local fallback
    }
  }

  return localDrop(cleanRoll, courseCode);
}

export async function apiResetRegistrations(rollNumber: string): Promise<ApiResult<MutationResponse>> {
  const cleanRoll = (rollNumber || '26/A02/031').trim().toUpperCase();

  if (!USE_MOCK_API) {
    try {
      const { res, elapsedMs } = await fetchWithTimeout(`${API_BASE_URL}/api/reset`, {
        method: 'POST',
        body: JSON.stringify({ rollNumber: cleanRoll }),
      });
      const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      const latencyMs = extractLatency(json, elapsedMs);
      if (res.ok) {
        const refreshed = await apiFetchCourses(cleanRoll);
        const courses = refreshed.data?.courses || cloneCatalog();
        saveLocalCourses(cleanRoll, courses);
        return {
          ok: true,
          mode: 'live',
          latencyMs,
          data: {
            courses,
            message: (json && typeof json.message === 'string' && json.message) || `Reset elective locks for ${cleanRoll}.`,
          },
        };
      }
    } catch {
      // Backend offline — execute local fallback
    }
  }

  return localReset(cleanRoll);
}


export interface ActivityEvent {
  id: string;
  action: 'REGISTER' | 'DROP' | 'WAITLIST_JOIN' | 'AUTO_PROMOTE' | string;
  rollMasked: string;
  courseId: string;
  courseTitle: string;
  slot: string;
  ts: number;
}

export async function apiJoinWaitlist(rollNumber: string, courseCode: string): Promise<ApiResult<MutationResponse>> {
  const cleanRoll = (rollNumber || '26/A02/031').trim().toUpperCase();
  if (!USE_MOCK_API) {
    try {
      const { res, elapsedMs } = await fetchWithTimeout(`${API_BASE_URL}/api/waitlist`, {
        method: 'POST',
        body: JSON.stringify({ rollNumber: cleanRoll, courseId: courseCode }),
      });
      const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      const latencyMs = extractLatency(json, elapsedMs);
      if (res.ok) {
        const refreshed = await apiFetchCourses(cleanRoll);
        const courses = refreshed.data?.courses || loadLocalCourses(cleanRoll);
        const pos = json && typeof json.waitlistPosition === 'number' ? json.waitlistPosition : 1;
        return {
          ok: true,
          mode: 'live',
          latencyMs,
          data: { courses, message: `Joined waitlist for ${courseCode} at position #${pos}.` },
        };
      }
      if (res.status >= 400 && res.status < 500) {
        return {
          ok: false,
          mode: 'live',
          latencyMs,
          error: (json && typeof json.detail === 'string' && json.detail) || `Could not join waitlist for ${courseCode}.`,
        };
      }
    } catch {
      // Offline fallback
    }
  }
  const courses = loadLocalCourses(cleanRoll);
  const target = courses.find((c) => c.code === courseCode);
  if (!target) return { ok: false, mode: 'fallback', latencyMs: 1.2, error: 'Course not found.' };
  target.waitlistCount = (target.waitlistCount || 0) + 1;
  target.waitlistPosition = target.waitlistCount;
  saveLocalCourses(cleanRoll, courses);
  return {
    ok: true,
    mode: 'fallback',
    latencyMs: simulatedRedisLatencyMs(1.4, 1.5),
    data: { courses, message: `Joined waitlist for ${courseCode} at position #${target.waitlistPosition}.` },
  };
}

export async function apiLeaveWaitlist(rollNumber: string, courseCode: string): Promise<ApiResult<MutationResponse>> {
  const cleanRoll = (rollNumber || '26/A02/031').trim().toUpperCase();
  if (!USE_MOCK_API) {
    try {
      const { res, elapsedMs } = await fetchWithTimeout(
        `${API_BASE_URL}/api/waitlist?rollNumber=${encodeURIComponent(cleanRoll)}&courseId=${encodeURIComponent(courseCode)}`,
        { method: 'DELETE' }
      );
      if (res.ok) {
        const refreshed = await apiFetchCourses(cleanRoll);
        const courses = refreshed.data?.courses || loadLocalCourses(cleanRoll);
        return {
          ok: true,
          mode: 'live',
          latencyMs: elapsedMs,
          data: { courses, message: `Left waitlist for ${courseCode}.` },
        };
      }
    } catch {
      // Offline fallback
    }
  }
  const courses = loadLocalCourses(cleanRoll);
  const target = courses.find((c) => c.code === courseCode);
  if (target) {
    target.waitlistCount = Math.max(0, (target.waitlistCount || 1) - 1);
    target.waitlistPosition = null;
    saveLocalCourses(cleanRoll, courses);
  }
  return {
    ok: true,
    mode: 'fallback',
    latencyMs: simulatedRedisLatencyMs(1.2, 1.2),
    data: { courses, message: `Left waitlist for ${courseCode}.` },
  };
}

export async function apiFetchActivity(limit = 16): Promise<ActivityEvent[]> {
  if (USE_MOCK_API) return [];
  try {
    const { res } = await fetchWithTimeout(`${API_BASE_URL}/api/activity?limit=${limit}`, { method: 'GET' });
    if (!res.ok) return [];
    const json = (await res.json().catch(() => null)) as { events?: ActivityEvent[] } | null;
    return Array.isArray(json?.events) ? json!.events : [];
  } catch {
    return [];
  }
}
