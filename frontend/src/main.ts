import {
  API_BASE_URL,
  USE_MOCK_API,
  apiDropCourse,
  apiFetchActivity,
  apiFetchCourses,
  apiJoinWaitlist,
  apiLeaveWaitlist,
  apiLogin,
  apiRegisterCourse,
  apiResetRegistrations,
  simulateConcurrencyBurst,
  type ActivityEvent,
  type BackendMode,
} from './api';
import {
  MAX_CREDITS,
  SLOTS,
  buildStudentProfile,
  cloneCatalog,
  type Course,
  type StudentProfile,
} from './catalog';
import {
  REDUCED_MOTION,
  createCreditStackBar,
  createElectiveCatalogGrid,
  createHeroSeatMatrix,
  createOccupancyHeatmap,
  createScheduleLedger,
  createSeatWaffle,
  createSlotDemandBars,
  downloadScheduleIcs,
  el,
  fmt,
  renderCoreTable,
  type TooltipController,
  type TooltipData,
} from './charts';

interface SectionMeta {
  id: string;
  num: string;
  short: string;
  folioL: string;
  folioR: string;
}

const SECTIONS: SectionMeta[] = [
  { id: 's01', num: '01', short: 'Pass & Matrix', folioL: '002', folioR: '003' },
  { id: 's02', num: '02', short: 'Core Allotment', folioL: '008', folioR: '009' },
  { id: 's03', num: '03', short: 'Seat Locking', folioL: '014', folioR: '015' },
  { id: 's04', num: '04', short: 'Slot Demand', folioL: '020', folioR: '021' },
  { id: 's05', num: '05', short: 'Waffle & Heat', folioL: '026', folioR: '027' },
  { id: 's06', num: '06', short: 'Full Ledger', folioL: '032', folioR: '033' },
];

const THEMES = [
  { id: 'lavender-press', name: 'Lavender Press', desc: 'The house edition: violet masthead, lilac stock, vermilion signal.' },
  { id: 'newsprint', name: 'Newsprint', desc: 'Warm uncoated stock, black masthead, cobalt and brick inks.' },
  { id: 'night-edition', name: 'Night Edition', desc: 'Charcoal pages and an amber masthead for after-hours registration.' },
  { id: 'gazette-mono', name: 'Gazette Mono', desc: 'Black on white; greys carry the seat density, labels carry meaning.' },
  { id: 'swiss-poster', name: 'Swiss Poster', desc: 'International Style red and black with one cobalt counterpoint.' },
  { id: 'forest-ochre', name: 'Forest & Ochre', desc: 'Field-guide greens, ochre and rust on oat-coloured paper.' },
  { id: 'riso-pastel', name: 'Riso Pastel', desc: 'Two-drum risograph: fluoro pink and medium blue on cream.' },
];

// ── Tooltip Controller ───────────────────────────────────────────────────────

function initTooltip(): TooltipController {
  const tt = document.getElementById('tt')!;
  const ttCat = document.getElementById('ttCat')!;
  const ttVal = document.getElementById('ttVal')!;
  const ttSub = document.getElementById('ttSub')!;
  const live = document.getElementById('liveRegion')!;
  let activeOwner: Element | null = null;

  function clampPosition(x: number, y: number): { x: number; y: number } {
    const pad = 12;
    const rect = tt.getBoundingClientRect();
    const maxX = window.innerWidth - rect.width - pad;
    const maxY = window.innerHeight - rect.height - pad;
    return {
      x: Math.max(pad, Math.min(x, maxX)),
      y: Math.max(48, Math.min(y, maxY)),
    };
  }

  function show(owner: Element | null, data: TooltipData, pointerEvent?: PointerEvent): void {
    if (activeOwner && activeOwner !== owner) {
      activeOwner.removeAttribute('aria-describedby');
    }
    activeOwner = owner;
    ttCat.textContent = data.cat || '';
    ttVal.textContent = data.val || '';
    ttSub.textContent = data.sub || '';
    tt.hidden = false;
    tt.classList.add('is-visible');
    if (owner) owner.setAttribute('aria-describedby', 'tt');
    live.textContent = [data.cat, data.val, data.sub].filter(Boolean).join('. ');

    let x: number;
    let y: number;
    if (pointerEvent && typeof pointerEvent.clientX === 'number') {
      x = pointerEvent.clientX + 16;
      y = pointerEvent.clientY + 16;
      const rect = tt.getBoundingClientRect();
      if (x + rect.width > window.innerWidth - 12) x = pointerEvent.clientX - rect.width - 16;
      if (y + rect.height > window.innerHeight - 12) y = pointerEvent.clientY - rect.height - 16;
    } else if (owner) {
      const or = owner.getBoundingClientRect();
      const tr = tt.getBoundingClientRect();
      x = or.left + or.width / 2 - tr.width / 2;
      y = or.top - tr.height - 10;
      if (y < 48) y = or.bottom + 10;
    } else {
      x = 16;
      y = 56;
    }
    const pos = clampPosition(x, y);
    tt.style.transform = `translate3d(${Math.round(pos.x)}px, ${Math.round(pos.y)}px, 0)`;
  }

  function hide(): void {
    if (activeOwner) {
      activeOwner.removeAttribute('aria-describedby');
      activeOwner = null;
    }
    tt.classList.remove('is-visible');
    tt.hidden = true;
  }

  window.addEventListener('scroll', hide, { passive: true });
  document.addEventListener('pointerdown', (e) => {
    if (activeOwner && e.target instanceof Node && !activeOwner.contains(e.target) && !tt.contains(e.target)) {
      hide();
    }
  });

  return { show, hide };
}

// ── Pager & Scroll Tracking ──────────────────────────────────────────────────

function initPager() {
  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('.pager-link'));
  const circle = document.getElementById('pagerCircle');
  const folioL = document.getElementById('bandFolioLeft');
  const folioR = document.getElementById('bandFolioRight');
  const bandTitle = document.getElementById('bandTitle');
  const mobileNum = document.getElementById('pagerMobileNum');
  const toggleBtn = document.getElementById('pagerToggle');
  const dropdown = document.getElementById('pagerMenu');
  const dropdownList = document.getElementById('pagerDropdownList');
  const prevBtn = document.getElementById('pagerPrev');
  const nextBtn = document.getElementById('pagerNext');
  const sections = SECTIONS.map((s) => document.getElementById(s.id)).filter(Boolean) as HTMLElement[];
  let activeIdx = 0;

  if (dropdownList) {
    SECTIONS.forEach((s, idx) => {
      const a = el('a', { href: `#${s.id}`, 'data-msec': idx }, [
        el('span', { class: 'num', text: s.num }),
        el('span', { text: s.short }),
      ]);
      a.addEventListener('click', (e) => {
        e.preventDefault();
        closeDropdown();
        jumpTo(idx);
      });
      dropdownList.appendChild(el('li', {}, a));
    });
  }

  function updateCircle(idx: number): void {
    if (!links[idx] || !circle) return;
    circle.style.transform = `translate3d(${idx * 24 + 2}px, 0, 0)`;
  }

  function setActive(idx: number, updateHash = true): void {
    if (idx < 0 || idx >= SECTIONS.length) return;
    const changed = idx !== activeIdx;
    activeIdx = idx;
    const sec = SECTIONS[idx];
    links.forEach((a, i) => {
      if (i === idx) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
    dropdownList?.querySelectorAll('a').forEach((a, i) => {
      if (i === idx) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
    updateCircle(idx);
    if (folioL) folioL.textContent = sec.folioL;
    if (folioR) folioR.textContent = sec.folioR;
    if (mobileNum) mobileNum.textContent = sec.num;
    if (changed && bandTitle) {
      if (REDUCED_MOTION) {
        bandTitle.textContent = sec.short;
      } else {
        bandTitle.classList.add('is-fading');
        window.setTimeout(() => {
          bandTitle.textContent = sec.short;
          bandTitle.classList.remove('is-fading');
        }, 90);
      }
    }
    if (updateHash && window.location.hash !== `#${sec.id}`) {
      try {
        history.replaceState(null, '', `#${sec.id}`);
      } catch {
        // Ignore history restriction
      }
    }
  }

  function jumpTo(idx: number): void {
    if (idx < 0 || idx >= sections.length) return;
    const secEl = sections[idx];
    const heading = secEl.querySelector<HTMLElement>('h1, h2');
    secEl.scrollIntoView({ behavior: REDUCED_MOTION ? 'auto' : 'smooth', block: 'start' });
    if (heading) {
      window.setTimeout(() => heading.focus({ preventScroll: true }), REDUCED_MOTION ? 0 : 350);
    }
  }

  function openDropdown(): void {
    if (!dropdown || !toggleBtn) return;
    dropdown.hidden = false;
    toggleBtn.setAttribute('aria-expanded', 'true');
  }

  function closeDropdown(returnFocus = false): void {
    if (!dropdown || dropdown.hidden || !toggleBtn) return;
    dropdown.hidden = true;
    toggleBtn.setAttribute('aria-expanded', 'false');
    if (returnFocus) toggleBtn.focus();
  }

  links.forEach((a, idx) => {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      jumpTo(idx);
    });
  });

  toggleBtn?.addEventListener('click', () => {
    if (toggleBtn.getAttribute('aria-expanded') === 'true') closeDropdown();
    else openDropdown();
  });
  prevBtn?.addEventListener('click', () => jumpTo(Math.max(0, activeIdx - 1)));
  nextBtn?.addEventListener('click', () => jumpTo(Math.min(sections.length - 1, activeIdx + 1)));

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          const idx = parseInt(entry.target.getAttribute('data-sec-index') || '', 10);
          if (!Number.isNaN(idx)) setActive(idx, true);
        }
      });
    },
    { rootMargin: '-40% 0px -50% 0px', threshold: 0 }
  );
  sections.forEach((s) => io.observe(s));

  setActive(0, false);

  return {
    getActive: () => activeIdx,
    jumpTo,
    closeDropdown,
    isDropdownOpen: () => Boolean(dropdown && !dropdown.hidden),
  };
}

// ── Theme Control Panel (All 7 WCAG AA Themes Preserved) ─────────────────────

function initThemePanel(pager: ReturnType<typeof initPager>, tooltip: TooltipController) {
  const STORAGE_KEY = 'folio.theme.v1';
  const DEFAULT_THEME = 'lavender-press';
  const panel = document.getElementById('themePanel') as HTMLDialogElement | null;
  const inner = document.getElementById('themePanelInner');
  const btn = document.getElementById('themePanelBtn');
  const closeBtn = document.getElementById('themePanelClose');
  const list = document.getElementById('themeList');
  const resetBtn = document.getElementById('themeReset') as HTMLButtonElement | null;
  const storageNote = document.getElementById('themeStorageNote');
  const statusEl = document.getElementById('themeStatus');
  const themeMeta = document.querySelector('meta[name="theme-color"]');

  if (!panel || !inner || !btn || !closeBtn || !list || !resetBtn) {
    return { isOpen: () => false, open: () => {}, close: () => {} };
  }

  let storageOk = true;
  try {
    localStorage.setItem('folio.theme.test', '1');
    localStorage.removeItem('folio.theme.test');
  } catch {
    storageOk = false;
  }
  if (!storageOk && storageNote) storageNote.textContent = 'Not saved: storage unavailable';

  THEMES.forEach((t) => {
    const radio = el('input', { type: 'radio', name: 'theme', value: t.id, class: 'theme-radio' });
    const swatch = el('span', { class: 'theme-swatch', 'data-swatch': t.id, 'aria-hidden': 'true' }, [
      el('span', { class: 'sw-band' }),
      el('span', { class: 'sw-mid' }, [
        el('span', { class: 'sw-line' }),
        el('span', { class: 'sw-bars' }, [el('i'), el('i'), el('i')]),
      ]),
      el('span', { class: 'sw-ramp' }, [el('i'), el('i'), el('i'), el('i'), el('i'), el('i')]),
    ]);
    const body = el('span', { class: 'theme-opt-body' }, [
      swatch,
      el('span', { class: 'theme-opt-text' }, [
        el('span', { class: 'theme-opt-name', text: t.name }),
        el('span', { class: 'theme-opt-desc', text: t.desc }),
      ]),
      el('span', { class: 'theme-opt-mark', 'aria-hidden': 'true' }),
    ]);
    list.appendChild(el('label', { class: 'theme-opt' }, [radio, body]));
  });

  const radios = Array.from(list.querySelectorAll<HTMLInputElement>('.theme-radio'));
  let persistTimer: number | undefined;
  let fadeTimer: number | undefined;
  let lastFocus: HTMLElement | null = null;
  let closing = false;

  function syncThemeColorMeta(): void {
    if (!themeMeta) return;
    const bandColor = getComputedStyle(document.documentElement).getPropertyValue('--band').trim();
    if (bandColor) themeMeta.setAttribute('content', bandColor);
  }

  function applyTheme(id: string, opts: { persist?: boolean; remove?: boolean; immediate?: boolean; announce?: boolean } = {}): void {
    const themeObj = THEMES.find((t) => t.id === id) || THEMES[0];
    const safeId = themeObj.id;
    document.documentElement.dataset.theme = safeId;
    radios.forEach((r) => {
      r.checked = r.value === safeId;
    });
    const isDefault = safeId === DEFAULT_THEME;
    resetBtn!.disabled = isDefault;
    resetBtn!.setAttribute('aria-disabled', String(isDefault));
    syncThemeColorMeta();
    if (opts.announce !== false && statusEl) statusEl.textContent = `Theme: ${themeObj.name}`;
    if (opts.persist !== false && storageOk) {
      window.clearTimeout(persistTimer);
      persistTimer = window.setTimeout(() => {
        try {
          if (opts.remove) localStorage.removeItem(STORAGE_KEY);
          else localStorage.setItem(STORAGE_KEY, safeId);
        } catch {
          storageOk = false;
        }
      }, opts.immediate ? 0 : 150);
    }
  }

  function switchTheme(id: string, opts: { persist?: boolean; remove?: boolean; immediate?: boolean; announce?: boolean } = {}): void {
    const current = document.documentElement.dataset.theme || DEFAULT_THEME;
    if (current === id) return;
    if (REDUCED_MOTION) {
      applyTheme(id, opts);
      return;
    }
    const docWithVT = document as Document & { startViewTransition?: (cb: () => void) => void };
    if (typeof docWithVT.startViewTransition === 'function') {
      try {
        docWithVT.startViewTransition(() => applyTheme(id, opts));
        return;
      } catch {
        // fallback below
      }
    }
    window.clearTimeout(fadeTimer);
    document.documentElement.classList.add('theme-fading');
    applyTheme(id, opts);
    fadeTimer = window.setTimeout(() => {
      document.documentElement.classList.remove('theme-fading');
    }, 450);
  }

  radios.forEach((r) => {
    r.addEventListener('change', () => {
      if (r.checked) switchTheme(r.value, { persist: true, announce: true });
    });
  });

  resetBtn.addEventListener('click', () => {
    switchTheme(DEFAULT_THEME, { persist: true, remove: true, immediate: true, announce: true });
  });

  function openPanel(): void {
    if (panel!.open) return;
    closing = false;
    if (pager.isDropdownOpen()) pager.closeDropdown(false);
    tooltip.hide();
    const ae = document.activeElement;
    lastFocus = ae instanceof HTMLElement && ae !== document.body ? ae : btn;
    document.documentElement.classList.add('panel-open');
    panel!.showModal();
    btn!.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => {
      panel!.classList.add('is-open');
      const checked = panel!.querySelector<HTMLInputElement>('.theme-radio:checked') || radios[0];
      checked?.focus({ preventScroll: true });
    });
  }

  function finishClose(): void {
    if (!panel!.open) return;
    panel!.close();
    btn!.setAttribute('aria-expanded', 'false');
    document.documentElement.classList.remove('panel-open');
    closing = false;
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
  }

  function closePanel(): void {
    if (!panel!.open || closing) return;
    closing = true;
    panel!.classList.remove('is-open');
    let done = false;
    const onDone = (e?: Event) => {
      if (e && e.target !== panel) return;
      if (done) return;
      done = true;
      panel!.removeEventListener('transitionend', onDone);
      finishClose();
    };
    panel!.addEventListener('transitionend', onDone);
    window.setTimeout(() => {
      if (!done) {
        done = true;
        panel!.removeEventListener('transitionend', onDone);
        finishClose();
      }
    }, REDUCED_MOTION ? 140 : 300);
  }

  btn.addEventListener('click', () => (panel.open ? closePanel() : openPanel()));
  closeBtn.addEventListener('click', closePanel);
  panel.addEventListener('cancel', (e) => {
    e.preventDefault();
    closePanel();
  });
  panel.addEventListener('click', (e) => {
    if (e.target !== panel) return;
    const rect = inner.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) {
      closePanel();
    }
  });

  const initial = document.documentElement.getAttribute('data-theme') || DEFAULT_THEME;
  applyTheme(initial, { persist: false, announce: false });

  return { isOpen: () => panel.open, open: openPanel, close: closePanel };
}

// ── Main Application State & Controller ──────────────────────────────────────

async function boot(): Promise<void> {
  const tooltip = initTooltip();
  const pager = initPager();
  const themePanel = initThemePanel(pager, tooltip);

  let student: StudentProfile = buildStudentProfile('26/A02/031');
  let courses: Course[] = cloneCatalog();
  let lastLatencyMs = 2.1;
  let backendMode: BackendMode = USE_MOCK_API ? 'fallback' : 'fallback';
  let busyCourseCode: string | null = null;
  let toastTimer: number | undefined;

  // DOM References
  const actionToast = document.getElementById('actionToast');
  const kpiCreditTally = document.getElementById('kpiCreditTally');
  const kpiOpenSeats = document.getElementById('kpiOpenSeats');
  const kpiRedisLatency = document.getElementById('kpiRedisLatency');

  const passRoll = document.getElementById('passRoll');
  const passName = document.getElementById('passName');
  const passBranch = document.getElementById('passBranch');
  const passSemester = document.getElementById('passSemester');
  const passIdEl = document.getElementById('passId');
  const passCredits = document.getElementById('passCredits');
  const passCreditFill = document.getElementById('passCreditFill') as HTMLElement | null;
  const passLatency = document.getElementById('passLatency');
  const passBackendMode = document.getElementById('passBackendMode');
  const passSlotStrip = document.getElementById('passSlotStrip');

  const SESSION_ROLL_KEY = 'dtu.setuzero.session.roll';
  let isAuthenticated = false;

  const authGate = document.getElementById('authGate');
  const gateLoginForm = document.getElementById('gateLoginForm') as HTMLFormElement | null;
  const gateRollInput = document.getElementById('gateRollInput') as HTMLInputElement | null;
  const gatePassInput = document.getElementById('gatePassInput') as HTMLInputElement | null;
  const gateLoginError = document.getElementById('gateLoginError');
  const gateFillDemoBtn = document.getElementById('gateFillDemoBtn');
  const officialPrintSlip = document.getElementById('officialPrintSlip');

  function showToast(msg: string, tone: 'ok' | 'err' = 'ok'): void {
    if (!actionToast) return;
    actionToast.textContent = msg;
    actionToast.className = `action-toast is-visible ${tone === 'err' ? 'is-err' : 'is-ok'}`;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      actionToast.classList.remove('is-visible');
    }, 5200);
  }

  // Instantiate all visualizations
  const heroMatrix = createHeroSeatMatrix(courses, tooltip);
  const creditStack = createCreditStackBar(courses, tooltip);
  renderCoreTable(courses);

  const electiveGrid = createElectiveCatalogGrid(courses, tooltip, {
    onLock: (code) => void handleLockSeat(code),
    onDrop: (code) => void handleDropSeat(code),
    onJoinWaitlist: (code) => void handleJoinWaitlist(code),
    onLeaveWaitlist: (code) => void handleLeaveWaitlist(code),
  });

  const demandBars = createSlotDemandBars(courses, tooltip);
  const seatWaffle = createSeatWaffle(courses, tooltip);
  const heatmap = createOccupancyHeatmap(courses, tooltip);
  const scheduleLedger = createScheduleLedger(courses, () => student.rollNumber);

  function renderStudentPassAndKpis(): void {
    const lockedCourses = courses.filter((c) => c.locked);
    const totalCredits = lockedCourses.reduce((sum, c) => sum + c.credits, 0);
    const electives = courses.filter((c) => c.kind !== 'core');
    const openSeats = electives.reduce((sum, c) => sum + Math.max(0, c.capacity - c.filled), 0);
    const creditPct = Math.min(100, Math.round((totalCredits / MAX_CREDITS) * 100));

    if (passRoll) passRoll.textContent = student.rollNumber;
    if (passName) passName.textContent = student.name;
    if (passBranch) passBranch.textContent = student.branch;
    if (passSemester) passSemester.textContent = `Semester ${student.semester}`;
    if (passIdEl) passIdEl.textContent = `${student.passId} · ${student.authenticatedAt}`;
    if (passCredits) passCredits.textContent = `${totalCredits} / ${MAX_CREDITS} Credits`;
    if (passCreditFill) passCreditFill.style.width = `${creditPct}%`;
    if (passLatency) passLatency.textContent = `${fmt(lastLatencyMs, 1)} ms`;
    if (passBackendMode) {
      passBackendMode.textContent =
        backendMode === 'live'
          ? `API Live · ${API_BASE_URL}`
          : `Local Fallback · ${API_BASE_URL} offline`;
    }

    if (passSlotStrip) {
      passSlotStrip.innerHTML = '';
      SLOTS.forEach((slot) => {
        const match = electives.find((c) => c.slot === slot.id && c.locked);
        passSlotStrip.appendChild(
          el('div', { class: `pass-slot-item ${match ? 'is-locked' : ''}` }, [
            el('span', { class: 'mono-meta', text: `Slot ${slot.id}` }),
            el('strong', { class: 'num', text: match ? match.code : 'Open' }),
          ])
        );
      });
    }

    if (kpiCreditTally) kpiCreditTally.textContent = `${totalCredits} / ${MAX_CREDITS}`;
    if (kpiOpenSeats) kpiOpenSeats.textContent = fmt(openSeats);
    if (kpiRedisLatency) kpiRedisLatency.textContent = `${fmt(lastLatencyMs, 1)} ms`;
  }

  function syncAllViews(): void {
    renderStudentPassAndKpis();
    heroMatrix.update(courses);
    creditStack.update(courses);
    electiveGrid.update(courses, busyCourseCode);
    demandBars.update(courses);
    seatWaffle.update(courses);
    heatmap.update(courses);
    scheduleLedger.update(courses);
  }

  // ── Actions (Wired to Backend API with Local Fallback) ────────────────────

  function lockOutPortal(): void {
    isAuthenticated = false;
    try {
      sessionStorage.removeItem(SESSION_ROLL_KEY);
    } catch {
      // ignore
    }
    document.body.classList.add('is-locked-out');
    if (authGate) authGate.hidden = false;
    if (gatePassInput) gatePassInput.value = '';
    if (gateLoginError) gateLoginError.textContent = '';
    gateRollInput?.focus();
  }

  function unlockPortal(roll: string): void {
    isAuthenticated = true;
    try {
      sessionStorage.setItem(SESSION_ROLL_KEY, roll);
    } catch {
      // ignore
    }
    document.body.classList.remove('is-locked-out');
    if (authGate) authGate.hidden = true;
  }

  async function handleAuthenticate(roll: string, password: string, errorHost: HTMLElement | null): Promise<boolean> {
    if (errorHost) errorHost.textContent = '';
    const cleanRoll = roll.trim().toUpperCase();
    if (!/^(2K\d{2}|\d{2})\/[A-Z0-9]{2,5}\/\d{2,4}$/.test(cleanRoll)) {
      if (errorHost) errorHost.textContent = 'Enter a valid DTU roll number (e.g. 26/A02/031 or 2K26/CO/031).';
      return false;
    }
    if (password.trim().length < 4) {
      if (errorHost) errorHost.textContent = 'Enter a portal password (at least 4 characters).';
      return false;
    }

    const res = await apiLogin(cleanRoll, password);
    lastLatencyMs = res.latencyMs;
    backendMode = res.mode;

    if (!res.ok || !res.data) {
      if (errorHost) errorHost.textContent = res.error || 'Authentication failed.';
      return false;
    }

    student = res.data.student;
    const courseRes = await apiFetchCourses(student.rollNumber);
    lastLatencyMs = courseRes.latencyMs;
    backendMode = courseRes.mode;
    if (courseRes.ok && courseRes.data) {
      courses = courseRes.data.courses;
    }

    unlockPortal(student.rollNumber);
    syncAllViews();
    void refreshTelemetry();
    showToast(
      `Authenticated ${student.rollNumber} (${student.branch}, Sem ${student.semester}) · Redis latency ${fmt(lastLatencyMs, 1)} ms`,
      'ok'
    );
    return true;
  }

  function renderCleanRegistrationSlip(): void {
    if (!officialPrintSlip) return;
    const registered = courses.filter((c) => c.locked);
    const totalCredits = registered.reduce((sum, c) => sum + c.credits, 0);
    const nowStr = new Date().toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

    const rowsHtml = registered
      .map((c) => {
        const typeLabel = c.kind === 'core' ? 'Compulsory Core' : c.kind === 'departmental' ? 'Dept. Elective' : 'Open / FEC';
        const seatLabel = c.kind === 'core' ? 'Pre-Allotted' : `Seat #${(c.mySeatIndex ?? Math.max(0, c.filled - 1)) + 1}`;
        return `
          <tr>
            <td style="font-family:monospace;font-weight:600;">${c.code}</td>
            <td><strong>${c.title}</strong><br><span style="font-size:10px;color:#555;">${c.faculty}</span></td>
            <td>${typeLabel}</td>
            <td>${c.slot === 'CORE' ? 'Core' : 'Slot ' + c.slot}<br><span style="font-size:10px;color:#555;">${c.schedule}</span></td>
            <td>${c.room}</td>
            <td>${seatLabel}</td>
            <td class="slip-num">${c.credits}</td>
          </tr>
        `;
      })
      .join('');

    officialPrintSlip.innerHTML = `
      <div class="slip-header">
        <div>
          <div class="slip-uni">DELHI TECHNOLOGICAL UNIVERSITY</div>
          <div class="slip-sub">DTU SETU-ZERO · Official Semester 2 Course Registration Slip (Spring 2026)</div>
        </div>
        <div style="text-align:right;font-family:monospace;font-size:11px;">
          <div><strong>PASS ID:</strong> ${student.passId}</div>
          <div><strong>ISSUED:</strong> ${nowStr}</div>
        </div>
      </div>

      <div class="slip-meta-grid">
        <div>
          <span class="slip-field-label">Roll Number</span>
          <span class="slip-field-val" style="font-family:monospace;">${student.rollNumber}</span>
        </div>
        <div>
          <span class="slip-field-label">Student Name</span>
          <span class="slip-field-val">${student.name}</span>
        </div>
        <div>
          <span class="slip-field-label">Program &amp; Semester</span>
          <span class="slip-field-val">${student.branch} · Sem ${student.semester}</span>
        </div>
        <div>
          <span class="slip-field-label">Registered Subjects</span>
          <span class="slip-field-val">${registered.length} Courses (${registered.filter((c) => c.kind !== 'core').length} Electives)</span>
        </div>
        <div>
          <span class="slip-field-label">Credit Tally</span>
          <span class="slip-field-val">${totalCredits} / ${MAX_CREDITS} Credits</span>
        </div>
        <div>
          <span class="slip-field-label">Verification Engine</span>
          <span class="slip-field-val">Redis Atomic Lock Verified</span>
        </div>
      </div>

      <table class="slip-table">
        <thead>
          <tr>
            <th>Code</th>
            <th>Course Title &amp; Faculty</th>
            <th>Category</th>
            <th>Slot &amp; Timing</th>
            <th>Venue</th>
            <th>Allotment</th>
            <th class="slip-num">Credits</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
        <tfoot>
          <tr>
            <td colspan="6">TOTAL REGISTERED SEMESTER CREDITS (MAX ${MAX_CREDITS} CREDITS PERMITTED)</td>
            <td class="slip-num">${totalCredits} cr</td>
          </tr>
        </tfoot>
      </table>

      <div class="slip-footer">
        <span>Generated via DTU SETU-ZERO Portal · Shahbad Daulatpur, Bawana Road, Delhi 110042</span>
        <span>Student Signature: ________________________</span>
      </div>
    `;
  }

  async function handleLockSeat(courseCode: string): Promise<void> {
    if (busyCourseCode) return;
    busyCourseCode = courseCode;
    electiveGrid.update(courses, busyCourseCode);

    const res = await apiRegisterCourse(student.rollNumber, courseCode);
    busyCourseCode = null;
    lastLatencyMs = res.latencyMs;
    backendMode = res.mode;

    if (res.ok && res.data) {
      courses = res.data.courses;
      syncAllViews();
      void refreshTelemetry();
      showToast(`${res.data.message} (${fmt(lastLatencyMs, 1)} ms)`, 'ok');
    } else {
      syncAllViews();
      showToast(res.error || `Could not lock ${courseCode}.`, 'err');
    }
  }

  async function handleDropSeat(courseCode: string): Promise<void> {
    if (busyCourseCode) return;
    busyCourseCode = courseCode;
    electiveGrid.update(courses, busyCourseCode);

    const res = await apiDropCourse(student.rollNumber, courseCode);
    busyCourseCode = null;
    lastLatencyMs = res.latencyMs;
    backendMode = res.mode;

    if (res.ok && res.data) {
      courses = res.data.courses;
      syncAllViews();
      void refreshTelemetry();
      showToast(`${res.data.message} (${fmt(lastLatencyMs, 1)} ms)`, 'ok');
    } else {
      syncAllViews();
      showToast(res.error || `Could not drop ${courseCode}.`, 'err');
    }
  }


  const telemetryFeed = document.getElementById('redisTelemetryFeed');
  const telemetryStatus = document.getElementById('redisTelemetryStatus');

  function formatRelativeTime(tsSeconds: number): string {
    if (!tsSeconds) return 'just now';
    const diff = Math.max(0, Math.round(Date.now() / 1000 - tsSeconds));
    if (diff < 5) return 'just now';
    if (diff < 60) return `${diff}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    return `${Math.floor(diff / 3600)}h ago`;
  }

  async function refreshTelemetry(): Promise<void> {
    if (!telemetryFeed) return;
    const events: ActivityEvent[] = await apiFetchActivity(14);
    if (telemetryStatus) {
      telemetryStatus.textContent = events.length > 0
        ? `Redis XREVRANGE · ${events.length} recent stream events`
        : 'Redis Stream ready · Lock or drop a seat to emit XADD events';
    }
    telemetryFeed.innerHTML = '';
    if (events.length === 0) {
      telemetryFeed.appendChild(
        el('div', { class: 'telemetry-empty mono-meta', text: 'No atomic stream entries yet. Click LOCK SEAT or Simulate Peer Burst to generate live Redis Stream telemetry.' })
      );
      return;
    }
    events.forEach((ev) => {
      const badgeTone =
        ev.action === 'REGISTER' ? 'is-reg' :
        ev.action === 'AUTO_PROMOTE' ? 'is-promo' :
        ev.action === 'WAITLIST_JOIN' ? 'is-wait' : 'is-drop';
      telemetryFeed.appendChild(
        el('div', { class: 'telemetry-row' }, [
          el('span', { class: `telemetry-badge ${badgeTone} num`, text: ev.action }),
          el('strong', { class: 'mono-meta', style: 'color:var(--ink);', text: ev.courseId }),
          el('span', { class: 'telemetry-title', text: `${ev.courseTitle}${ev.slot ? ` (${ev.slot})` : ''}` }),
          el('span', { class: 'mono-meta', text: ev.rollMasked }),
          el('span', { class: 'mono-meta num', text: formatRelativeTime(ev.ts) }),
        ])
      );
    });
  }

  async function handleJoinWaitlist(courseCode: string): Promise<void> {
    if (busyCourseCode) return;
    busyCourseCode = courseCode;
    electiveGrid.update(courses, busyCourseCode);
    const res = await apiJoinWaitlist(student.rollNumber, courseCode);
    busyCourseCode = null;
    lastLatencyMs = res.latencyMs;
    backendMode = res.mode;
    if (res.ok && res.data) {
      courses = res.data.courses;
      syncAllViews();
      void refreshTelemetry();
      void refreshTelemetry();
      showToast(`${res.data.message} (${fmt(lastLatencyMs, 1)} ms)`, 'ok');
    } else {
      syncAllViews();
      showToast(res.error || `Could not join waitlist for ${courseCode}.`, 'err');
    }
  }

  async function handleLeaveWaitlist(courseCode: string): Promise<void> {
    if (busyCourseCode) return;
    busyCourseCode = courseCode;
    electiveGrid.update(courses, busyCourseCode);
    const res = await apiLeaveWaitlist(student.rollNumber, courseCode);
    busyCourseCode = null;
    lastLatencyMs = res.latencyMs;
    backendMode = res.mode;
    if (res.ok && res.data) {
      courses = res.data.courses;
      syncAllViews();
      void refreshTelemetry();
      void refreshTelemetry();
      showToast(`${res.data.message} (${fmt(lastLatencyMs, 1)} ms)`, 'ok');
    } else {
      syncAllViews();
      showToast(res.error || `Could not leave waitlist for ${courseCode}.`, 'err');
    }
  }

  async function handleResetAll(): Promise<void> {
    const res = await apiResetRegistrations(student.rollNumber);
    lastLatencyMs = res.latencyMs;
    backendMode = res.mode;
    if (res.ok && res.data) {
      courses = res.data.courses;
      syncAllViews();
      showToast(`${res.data.message} (${fmt(lastLatencyMs, 1)} ms)`, 'ok');
    }
  }

  async function handleRefreshSync(): Promise<void> {
    const res = await apiFetchCourses(student.rollNumber);
    lastLatencyMs = res.latencyMs;
    backendMode = res.mode;
    if (res.ok && res.data) {
      courses = res.data.courses;
      syncAllViews();
      showToast(
        res.mode === 'live'
          ? `Synced 24 courses from ${API_BASE_URL} in ${fmt(lastLatencyMs, 1)} ms.`
          : `Backend ${API_BASE_URL} offline — local state active (${fmt(lastLatencyMs, 1)} ms).`,
        'ok'
      );
    }
  }

  // ── Bind Non-Cancelable Login Wall, Logout & Print Slip ───────────────────

  gateFillDemoBtn?.addEventListener('click', () => {
    if (gateRollInput) gateRollInput.value = '26/A02/031';
    if (gatePassInput) gatePassInput.value = 'dtu@2026';
    if (gateLoginError) gateLoginError.textContent = '';
  });

  gateLoginForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const roll = gateRollInput?.value || '';
    const pass = gatePassInput?.value || '';
    await handleAuthenticate(roll, pass, gateLoginError);
  });

  document.getElementById('logoutBtn')?.addEventListener('click', lockOutPortal);
  document.getElementById('passSwitchBtn')?.addEventListener('click', lockOutPortal);

  document.getElementById('passResetBtn')?.addEventListener('click', () => void handleResetAll());
  document.getElementById('resetLocksBtn')?.addEventListener('click', () => void handleResetAll());
  document.getElementById('passSyncBtn')?.addEventListener('click', () => {
    void handleRefreshSync();
    void refreshTelemetry();
  });
  document.getElementById('downloadIcsBtn')?.addEventListener('click', () => {
    downloadScheduleIcs(courses, student.rollNumber);
    showToast(`Exported Spring 2026 .ics calendar for ${student.rollNumber}.`, 'ok');
  });
  document.getElementById('printSlipBtn')?.addEventListener('click', () => {
    renderCleanRegistrationSlip();
    window.print();
  });

  document.getElementById('simulateBurstBtn')?.addEventListener('click', () => {
    const burst = simulateConcurrencyBurst(student.rollNumber);
    courses = burst.courses;
    lastLatencyMs = burst.latencyMs;
    syncAllViews();
    showToast(
      burst.claimed > 0
        ? `Concurrency burst: ${burst.claimed} peer seats claimed across electives (${fmt(lastLatencyMs, 1)} ms).`
        : 'All open elective sections are at 100% capacity.',
      'ok'
    );
  });

  // ── Section Reveal + Scroll Progress + Keyboard Shortcuts ─────────────────

  const revealCallbacks: Record<string, () => void> = {
    s01: () => heroMatrix.reveal(),
    s02: () => creditStack.reveal(),
    s04: () => demandBars.reveal(),
  };

  const revealEls = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
  if (REDUCED_MOTION) {
    revealEls.forEach((sec) => sec.classList.add('is-in'));
    Object.values(revealCallbacks).forEach((fn) => fn());
  } else {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const sec = entry.target as HTMLElement;
          sec.classList.add('is-in');
          io.unobserve(sec);
          const cb = revealCallbacks[sec.id];
          if (cb) cb();
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -6% 0px' }
    );
    revealEls.forEach((s) => io.observe(s));
  }

  // Ensure hero reveals immediately on initial paint
  document.getElementById('s01')?.classList.add('is-in');
  heroMatrix.reveal();

  // Scroll progress bar
  const progressBar = document.getElementById('scrollProgress');
  let ticking = false;
  function updateProgress(): void {
    ticking = false;
    if (!progressBar) return;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const p = Math.max(0, Math.min(1, window.scrollY / maxScroll));
    progressBar.style.transform = `scaleX(${p.toFixed(4)})`;
  }
  window.addEventListener(
    'scroll',
    () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(updateProgress);
      }
    },
    { passive: true }
  );
  updateProgress();

  // Keyboard shortcuts (J/K, 1-6, G for grid overlay, Escape)
  const gridOverlay = document.getElementById('gridOverlay');
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      tooltip.hide();
      if (pager.isDropdownOpen()) pager.closeDropdown(true);
      return;
    }
    if (!isAuthenticated || themePanel.isOpen()) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const key = e.key.toLowerCase();
    if (key === 'j') {
      e.preventDefault();
      pager.jumpTo(Math.min(SECTIONS.length - 1, pager.getActive() + 1));
    } else if (key === 'k') {
      e.preventDefault();
      pager.jumpTo(Math.max(0, pager.getActive() - 1));
    } else if (key === 'g') {
      e.preventDefault();
      gridOverlay?.classList.toggle('is-on');
    } else if (/^[1-6]$/.test(e.key)) {
      e.preventDefault();
      pager.jumpTo(parseInt(e.key, 10) - 1);
    }
  });

  // Enforce login gate on initial load unless already authenticated in this tab session
  let savedRoll: string | null = null;
  try {
    savedRoll = sessionStorage.getItem(SESSION_ROLL_KEY);
  } catch {
    savedRoll = null;
  }

  if (savedRoll) {
    student = buildStudentProfile(savedRoll);
    const bootFetch = await apiFetchCourses(student.rollNumber);
    lastLatencyMs = bootFetch.latencyMs;
    backendMode = bootFetch.mode;
    if (bootFetch.ok && bootFetch.data) {
      courses = bootFetch.data.courses;
    }
    unlockPortal(student.rollNumber);
    syncAllViews();
    void refreshTelemetry();
  } else {
    lockOutPortal();
  }

  window.setInterval(() => {
    if (isAuthenticated) void refreshTelemetry();
  }, 6000);
}

void boot();
