export type SlotId = 'CORE' | 'A' | 'B' | 'C' | 'D' | 'E';

export type CourseKind = 'core' | 'departmental' | 'open';

export interface Course {
  code: string;
  title: string;
  credits: number;
  kind: CourseKind;
  department: string;
  slot: SlotId;
  schedule: string;
  faculty: string;
  room: string;
  capacity: number;
  filled: number;
  locked: boolean;
  /** Seat index (0-based) owned by the authenticated student when locked */
  mySeatIndex: number | null;
  waitlistCount: number;
  waitlistPosition: number | null;
}

export interface StudentProfile {
  rollNumber: string;
  name: string;
  branch: string;
  semester: number;
  maxCredits: number;
  coreCredits: number;
  passId: string;
  authenticatedAt: string;
}

export interface SlotMeta {
  id: Exclude<SlotId, 'CORE'>;
  label: string;
  days: string;
  time: string;
}

export const MAX_CREDITS = 22;
export const CORE_CREDITS_TOTAL = 16;

export const SLOTS: SlotMeta[] = [
  { id: 'A', label: 'Slot A', days: 'Mon / Wed', time: '09:00–10:30' },
  { id: 'B', label: 'Slot B', days: 'Mon / Wed', time: '11:00–12:30' },
  { id: 'C', label: 'Slot C', days: 'Tue / Thu', time: '09:00–10:30' },
  { id: 'D', label: 'Slot D', days: 'Tue / Thu', time: '11:00–12:30' },
  { id: 'E', label: 'Slot E', days: 'Fri', time: '14:00–17:00' },
];

export const SLOT_MAP: Record<Exclude<SlotId, 'CORE'>, SlotMeta> = {
  A: SLOTS[0],
  B: SLOTS[1],
  C: SLOTS[2],
  D: SLOTS[3],
  E: SLOTS[4],
};

/**
 * Complete 24-course DTU Spring 2026 catalog:
 * - 6 Compulsory Core subjects (pre-allotted, 16 credits total)
 * - 18 Open & Departmental Electives across Slots A, B, C, D, and E
 */
export const INITIAL_CATALOG: ReadonlyArray<Course> = [
  // ── 6 COMPULSORY CORE SUBJECTS (16 CREDITS TOTAL) ─────────────────────────
  {
    code: 'CO102',
    title: 'Data Structures',
    credits: 4,
    kind: 'core',
    department: 'CSE',
    slot: 'CORE',
    schedule: 'Mon / Wed / Fri · 08:00–09:00',
    faculty: 'Prof. D. K. Vishwakarma',
    room: 'PB-GF-02',
    capacity: 120,
    filled: 120,
    locked: true,
    mySeatIndex: 30,
    waitlistCount: 0,
    waitlistPosition: null,
  },
  {
    code: 'AM102',
    title: 'Mathematics-II',
    credits: 4,
    kind: 'core',
    department: 'Applied Math',
    slot: 'CORE',
    schedule: 'Mon / Tue / Thu · 13:00–14:00',
    faculty: 'Prof. S. Sivaprasad Kumar',
    room: 'SPS-04',
    capacity: 120,
    filled: 120,
    locked: true,
    mySeatIndex: 30,
    waitlistCount: 0,
    waitlistPosition: null,
  },
  {
    code: 'EC102',
    title: 'Digital Electronics',
    credits: 3,
    kind: 'core',
    department: 'ECE',
    slot: 'CORE',
    schedule: 'Tue / Thu · 14:00–15:30',
    faculty: 'Prof. Rajeshwari Pandey',
    room: 'TW-GF-01',
    capacity: 120,
    filled: 120,
    locked: true,
    mySeatIndex: 30,
    waitlistCount: 0,
    waitlistPosition: null,
  },
  {
    code: 'ME106',
    title: 'Workshop Practice',
    credits: 2,
    kind: 'core',
    department: 'Mechanical',
    slot: 'CORE',
    schedule: 'Wed · 14:00–16:00',
    faculty: 'Dr. R. S. Mishra',
    room: 'Central Workshop B',
    capacity: 120,
    filled: 120,
    locked: true,
    mySeatIndex: 30,
    waitlistCount: 0,
    waitlistPosition: null,
  },
  {
    code: 'CS104',
    title: 'Web Engineering',
    credits: 2,
    kind: 'core',
    department: 'CSE',
    slot: 'CORE',
    schedule: 'Fri · 10:00–12:00',
    faculty: 'Dr. Manoj Kumar',
    room: 'CSE Lab-3',
    capacity: 120,
    filled: 120,
    locked: true,
    mySeatIndex: 30,
    waitlistCount: 0,
    waitlistPosition: null,
  },
  {
    code: 'HU102',
    title: 'Technical Communication',
    credits: 1,
    kind: 'core',
    department: 'Humanities',
    slot: 'CORE',
    schedule: 'Thu · 16:00–17:00',
    faculty: 'Dr. Seema Singh',
    room: 'PB-FF-08',
    capacity: 120,
    filled: 120,
    locked: true,
    mySeatIndex: 30,
    waitlistCount: 0,
    waitlistPosition: null,
  },

  // ── 18 OPEN & DEPARTMENTAL ELECTIVES ACROSS SLOTS A, B, C, D, E ───────────
  // SLOT A (4 courses)
  {
    code: 'CO214',
    title: 'Python for Data Science',
    credits: 3,
    kind: 'departmental',
    department: 'CSE',
    slot: 'A',
    schedule: 'Mon / Wed · 09:00–10:30',
    faculty: 'Prof. R. K. Yadav',
    room: 'SPS-11',
    capacity: 40,
    filled: 35,
    locked: false,
    mySeatIndex: null,
    waitlistCount: 0,
    waitlistPosition: null,
  },
  {
    code: 'EC216',
    title: 'IoT & Embedded Systems',
    credits: 3,
    kind: 'departmental',
    department: 'ECE',
    slot: 'A',
    schedule: 'Mon / Wed · 09:00–10:30',
    faculty: 'Dr. Neeta Pandey',
    room: 'ECE-204',
    capacity: 30,
    filled: 21,
    locked: false,
    mySeatIndex: null,
    waitlistCount: 0,
    waitlistPosition: null,
  },
  {
    code: 'FEC07',
    title: 'Financial Literacy',
    credits: 2,
    kind: 'open',
    department: 'FEC',
    slot: 'A',
    schedule: 'Mon / Wed · 09:00–10:30',
    faculty: 'Dr. Archana Singh',
    room: 'PB-GF-06',
    capacity: 40,
    filled: 37,
    locked: false,
    mySeatIndex: null,
    waitlistCount: 0,
    waitlistPosition: null,
  },
  {
    code: 'FEC36',
    title: 'Game Design & Unity',
    credits: 2,
    kind: 'open',
    department: 'FEC',
    slot: 'A',
    schedule: 'Mon / Wed · 09:00–10:30',
    faculty: 'Dr. Rohit Beniwal',
    room: 'Design Studio-2',
    capacity: 30,
    filled: 26,
    locked: false,
    mySeatIndex: null,
    waitlistCount: 0,
    waitlistPosition: null,
  },

  // SLOT B (4 courses)
  {
    code: 'CO218',
    title: 'Operating Systems',
    credits: 3,
    kind: 'departmental',
    department: 'CSE',
    slot: 'B',
    schedule: 'Mon / Wed · 11:00–12:30',
    faculty: 'Prof. Rajni Jindal',
    room: 'SPS-09',
    capacity: 40,
    filled: 32,
    locked: false,
    mySeatIndex: null,
    waitlistCount: 0,
    waitlistPosition: null,
  },
  {
    code: 'EC220',
    title: 'VLSI Design',
    credits: 3,
    kind: 'departmental',
    department: 'ECE',
    slot: 'B',
    schedule: 'Mon / Wed · 11:00–12:30',
    faculty: 'Prof. Jeebananda Panda',
    room: 'ECE-301',
    capacity: 30,
    filled: 18,
    locked: false,
    mySeatIndex: null,
    waitlistCount: 0,
    waitlistPosition: null,
  },
  {
    code: 'FEC12',
    title: 'Logical Reasoning',
    credits: 2,
    kind: 'open',
    department: 'FEC',
    slot: 'B',
    schedule: 'Mon / Wed · 11:00–12:30',
    faculty: 'Dr. Vivek Kumar',
    room: 'PB-FF-03',
    capacity: 40,
    filled: 29,
    locked: false,
    mySeatIndex: null,
    waitlistCount: 0,
    waitlistPosition: null,
  },
  {
    code: 'FEC40',
    title: 'German Language-I',
    credits: 2,
    kind: 'open',
    department: 'FEC',
    slot: 'B',
    schedule: 'Mon / Wed · 11:00–12:30',
    faculty: 'Ms. Ananya Mehta',
    room: 'AB-4-105',
    capacity: 30,
    filled: 24,
    locked: false,
    mySeatIndex: null,
    waitlistCount: 0,
    waitlistPosition: null,
  },

  // SLOT C (4 courses)
  {
    code: 'CO222',
    title: 'Computer Networks',
    credits: 3,
    kind: 'departmental',
    department: 'CSE',
    slot: 'C',
    schedule: 'Tue / Thu · 09:00–10:30',
    faculty: 'Prof. Daya Gupta',
    room: 'SPS-12',
    capacity: 40,
    filled: 34,
    locked: false,
    mySeatIndex: null,
    waitlistCount: 0,
    waitlistPosition: null,
  },
  {
    code: 'HU202',
    title: 'Engineering Economics',
    credits: 2,
    kind: 'open',
    department: 'Humanities',
    slot: 'C',
    schedule: 'Tue / Thu · 09:00–10:30',
    faculty: 'Dr. Nand Kumar',
    room: 'PB-GF-09',
    capacity: 40,
    filled: 27,
    locked: false,
    mySeatIndex: null,
    waitlistCount: 0,
    waitlistPosition: null,
  },
  {
    code: 'FEC18',
    title: 'Entrepreneurship Essentials',
    credits: 2,
    kind: 'open',
    department: 'FEC',
    slot: 'C',
    schedule: 'Tue / Thu · 09:00–10:30',
    faculty: 'Prof. Rajan Yadav',
    room: 'DSM-102',
    capacity: 30,
    filled: 28,
    locked: false,
    mySeatIndex: null,
    waitlistCount: 0,
    waitlistPosition: null,
  },
  {
    code: 'FEC44',
    title: 'Japanese N5 Basics',
    credits: 2,
    kind: 'open',
    department: 'FEC',
    slot: 'C',
    schedule: 'Tue / Thu · 09:00–10:30',
    faculty: 'Dr. Kenji Takahashi',
    room: 'AB-4-108',
    capacity: 30,
    filled: 19,
    locked: false,
    mySeatIndex: null,
    waitlistCount: 0,
    waitlistPosition: null,
  },

  // SLOT D (3 courses)
  {
    code: 'CO226',
    title: 'Machine Learning Foundations',
    credits: 3,
    kind: 'departmental',
    department: 'CSE',
    slot: 'D',
    schedule: 'Tue / Thu · 11:00–12:30',
    faculty: 'Prof. Shailender Kumar',
    room: 'SPS-14',
    capacity: 40,
    filled: 38,
    locked: false,
    mySeatIndex: null,
    waitlistCount: 0,
    waitlistPosition: null,
  },
  {
    code: 'FEC24',
    title: 'Photography & Visual Storytelling',
    credits: 2,
    kind: 'open',
    department: 'FEC',
    slot: 'D',
    schedule: 'Tue / Thu · 11:00–12:30',
    faculty: 'Mr. Kabir Sen',
    room: 'Media Lab-1',
    capacity: 30,
    filled: 25,
    locked: false,
    mySeatIndex: null,
    waitlistCount: 0,
    waitlistPosition: null,
  },
  {
    code: 'MG204',
    title: 'Product Management',
    credits: 2,
    kind: 'open',
    department: 'Management',
    slot: 'D',
    schedule: 'Tue / Thu · 11:00–12:30',
    faculty: 'Dr. Shikha N. Khera',
    room: 'DSM-201',
    capacity: 40,
    filled: 31,
    locked: false,
    mySeatIndex: null,
    waitlistCount: 0,
    waitlistPosition: null,
  },

  // SLOT E (3 courses)
  {
    code: 'CO230',
    title: 'Cloud & Distributed Systems',
    credits: 3,
    kind: 'departmental',
    department: 'CSE',
    slot: 'E',
    schedule: 'Fri · 14:00–17:00',
    faculty: 'Dr. Rahul Katarya',
    room: 'CSE-107',
    capacity: 40,
    filled: 33,
    locked: false,
    mySeatIndex: null,
    waitlistCount: 0,
    waitlistPosition: null,
  },
  {
    code: 'FEC32',
    title: 'Cognitive Psychology',
    credits: 2,
    kind: 'open',
    department: 'FEC',
    slot: 'E',
    schedule: 'Fri · 14:00–17:00',
    faculty: 'Dr. Prerna Sharma',
    room: 'PB-FF-11',
    capacity: 30,
    filled: 16,
    locked: false,
    mySeatIndex: null,
    waitlistCount: 0,
    waitlistPosition: null,
  },
  {
    code: 'DS201',
    title: 'Data Visualization',
    credits: 3,
    kind: 'departmental',
    department: 'Data Science',
    slot: 'E',
    schedule: 'Fri · 14:00–17:00',
    faculty: 'Dr. Abhilasha Sharma',
    room: 'SPS-07',
    capacity: 30,
    filled: 23,
    locked: false,
    mySeatIndex: null,
    waitlistCount: 0,
    waitlistPosition: null,
  },
];

export function cloneCatalog(): Course[] {
  return INITIAL_CATALOG.map((c) => ({ ...c }));
}

export function buildStudentProfile(rollNumber: string, overrides?: Partial<StudentProfile>): StudentProfile {
  const cleanRoll = (rollNumber || '26/A02/031').trim().toUpperCase();
  const knownProfiles: Record<string, { name: string; branch: string; semester: number }> = {
    '26/A02/031': { name: 'Aarav Sharma', branch: 'B.Tech CSE', semester: 2 },
    '26/CO/042': { name: 'Meera Nair', branch: 'B.Tech CSE', semester: 2 },
    '26/EC/019': { name: 'Rohan Malhotra', branch: 'B.Tech ECE', semester: 2 },
    '26/SE/108': { name: 'Diya Verma', branch: 'B.Tech Software Engg.', semester: 2 },
  };
  const match = knownProfiles[cleanRoll];

  let branch = match?.branch || 'B.Tech CSE';
  if (!match) {
    if (cleanRoll.includes('/EC/')) branch = 'B.Tech ECE';
    else if (cleanRoll.includes('/SE/')) branch = 'B.Tech Software Engg.';
    else if (cleanRoll.includes('/IT/')) branch = 'B.Tech IT';
    else if (cleanRoll.includes('/ME/')) branch = 'B.Tech Mechanical';
    else if (cleanRoll.includes('/MC/')) branch = 'B.Tech MCE';
  }

  const hash = cleanRoll.split('').reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) % 9999, 1000);
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');

  return {
    rollNumber: cleanRoll,
    name: overrides?.name || match?.name || `DTU Scholar (${cleanRoll.split('/').pop() || '031'})`,
    branch: overrides?.branch || branch,
    semester: overrides?.semester ?? match?.semester ?? 2,
    maxCredits: overrides?.maxCredits ?? MAX_CREDITS,
    coreCredits: overrides?.coreCredits ?? CORE_CREDITS_TOTAL,
    passId: overrides?.passId || `DTU-S26-${String(hash).padStart(4, '0')}`,
    authenticatedAt: `${hh}:${mm}:${ss} IST`,
  };
}
