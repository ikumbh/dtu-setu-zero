import {
  MAX_CREDITS,
  SLOTS,
  type Course,
  type SlotId,
} from './catalog';

export interface TooltipData {
  cat: string;
  val: string;
  sub: string;
}

export interface TooltipController {
  show: (owner: Element | null, data: TooltipData, pointerEvent?: PointerEvent) => void;
  hide: () => void;
}

export const REDUCED_MOTION =
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function fmt(val: number, dec = 0): string {
  return new Intl.NumberFormat('en-GB', {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  }).format(val);
}

export function scaleLinear(d0: number, d1: number, r0: number, r1: number): (v: number) => number {
  const span = d1 - d0 || 1;
  return (v: number) => r0 + ((v - d0) / span) * (r1 - r0);
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number | boolean | null | undefined> = {},
  children: Array<Node | string | null | undefined> | Node | string = []
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'text') node.textContent = String(v);
    else if (k === 'html') node.innerHTML = String(v);
    else if (k === 'class') node.className = String(v);
    else if (v === true) node.setAttribute(k, '');
    else node.setAttribute(k, String(v));
  }
  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    if (child !== null && child !== undefined) {
      node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    }
  }
  return node;
}

export function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number | null | undefined> = {},
  children: Array<Node | null | undefined> | Node = []
): SVGElementTagNameMap[K] {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined) continue;
    if (k === 'text') node.textContent = String(v);
    else node.setAttribute(k, String(v));
  }
  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    if (child !== null && child !== undefined) {
      node.appendChild(child);
    }
  }
  return node;
}

export function renderFigureCaption(
  targetId: string,
  opts: {
    fig: string;
    caption: string;
    source?: string;
    cols: Array<{ label: string; num?: boolean }>;
    rows?: string[][];
    getRows?: () => string[][];
  }
): { refreshTable: () => void } {
  const host = document.getElementById(targetId);
  if (!host) return { refreshTable: () => {} };
  const tblId = `${targetId}-tbl`;
  const btn = el('button', {
    type: 'button',
    class: 'fig-table-btn',
    'aria-expanded': 'false',
    'aria-controls': tblId,
    text: 'Show data table ↓',
  });
  const wrap = el('div', { class: 'fig-table-wrap', id: tblId, hidden: true });

  function buildTable(): void {
    wrap.innerHTML = '';
    const rows = typeof opts.getRows === 'function' ? opts.getRows() : opts.rows || [];
    const thead = el(
      'thead',
      {},
      el(
        'tr',
        {},
        opts.cols.map((c) => el('th', { class: c.num ? 'is-num' : '', scope: 'col', text: c.label }))
      )
    );
    const tbody = el(
      'tbody',
      {},
      rows.map((r) =>
        el(
          'tr',
          {},
          r.map((cell, idx) =>
            el('td', { class: opts.cols[idx] && opts.cols[idx].num ? 'is-num' : '', text: String(cell) })
          )
        )
      )
    );
    wrap.appendChild(el('table', { class: 'data-table' }, [thead, tbody]));
  }

  btn.addEventListener('click', () => {
    const open = btn.getAttribute('aria-expanded') === 'true';
    if (!open) buildTable();
    btn.setAttribute('aria-expanded', String(!open));
    btn.textContent = open ? 'Show data table ↓' : 'Hide data table ↑';
    wrap.hidden = open;
  });

  const cap = el('div', { class: 'fig-caption' }, [
    el('div', { class: 'fig-meta' }, [
      el('span', { class: 'micro-upper', text: opts.fig }),
      el('span', { class: 'fig-text', text: opts.caption }),
      el('span', { class: 'mono-meta', text: opts.source || 'Source: DTU SETU-ZERO live seat inventory · Spring 2026' }),
    ]),
    btn,
  ]);
  host.innerHTML = '';
  host.appendChild(cap);
  host.appendChild(wrap);
  return {
    refreshTable: () => {
      if (btn.getAttribute('aria-expanded') === 'true') buildTable();
    },
  };
}

// ── 1. HERO UNIT SEAT MATRIX (FIG. 01) ──────────────────────────────────────

interface SeatUnit {
  courseCode: string;
  slot: SlotId;
  kind: 'departmental' | 'open';
  status: 'mine' | 'occupied' | 'open';
}

export function createHeroSeatMatrix(
  initialCourses: Course[],
  tooltip: TooltipController
): { reveal: () => void; update: (courses: Course[]) => void } {
  const host = document.getElementById('chart01');
  if (!host) return { reveal: () => {}, update: () => {} };

  let courses = initialCourses;
  let mode: 'all' | 'slot' | 'category' | 'status' = 'all';

  const svgEl = svg('svg', {
    class: 'matrix-svg',
    role: 'group',
    'aria-labelledby': 'matrixTitle matrixDesc',
  });
  svgEl.appendChild(svg('title', { id: 'matrixTitle', text: 'DTU elective seat unit matrix' }));
  svgEl.appendChild(
    svg('desc', {
      id: 'matrixDesc',
      text: 'Interactive unit matrix of all elective seats across 18 DTU courses, switchable by slot, elective category, and seat status.',
    })
  );

  const labelsLayer = svg('g', { class: 'matrix-labels' });
  const squaresLayer = svg('g', { class: 'matrix-squares' });
  const hitLayer = svg('g', { class: 'matrix-hits' });
  svgEl.appendChild(labelsLayer);
  svgEl.appendChild(squaresLayer);
  svgEl.appendChild(hitLayer);
  host.innerHTML = '';
  host.appendChild(svgEl);

  let rects: SVGRectElement[] = [];

  function buildSeatUnits(): SeatUnit[] {
    const units: SeatUnit[] = [];
    courses
      .filter((c) => c.kind !== 'core')
      .forEach((c) => {
        const myIdx = c.locked && c.mySeatIndex !== null ? c.mySeatIndex : -1;
        for (let i = 0; i < c.capacity; i++) {
          let status: 'mine' | 'occupied' | 'open' = 'open';
          if (i === myIdx) status = 'mine';
          else if (i < c.filled) status = 'occupied';
          units.push({
            courseCode: c.code,
            slot: c.slot,
            kind: c.kind === 'departmental' ? 'departmental' : 'open',
            status,
          });
        }
      });
    return units;
  }

  function ensureRects(count: number): void {
    while (rects.length < count) {
      const r = svg('rect', { class: 'matrix-sq', width: 7, height: 7, 'aria-hidden': 'true' });
      squaresLayer.appendChild(r);
      rects.push(r);
    }
    while (rects.length > count) {
      const r = rects.pop();
      r?.remove();
    }
  }

  function seatColor(unit: SeatUnit): string {
    if (unit.status === 'mine') return 'var(--vermilion)';
    if (unit.status === 'occupied') return 'var(--violet)';
    return 'var(--neutral-data)';
  }

  function computeGroups(units: SeatUnit[]): Array<{ name: string; items: SeatUnit[]; color?: string }> {
    if (mode === 'slot') {
      return SLOTS.map((s) => ({
        name: `${s.label} (${s.days})`,
        items: units.filter((u) => u.slot === s.id),
      }));
    }
    if (mode === 'category') {
      return [
        { name: 'Departmental Electives', items: units.filter((u) => u.kind === 'departmental') },
        { name: 'Open & FEC Electives', items: units.filter((u) => u.kind === 'open') },
      ];
    }
    if (mode === 'status') {
      return [
        { name: 'Peer Occupied', items: units.filter((u) => u.status === 'occupied'), color: 'var(--violet)' },
        { name: 'Available Seats', items: units.filter((u) => u.status === 'open'), color: 'var(--neutral-data)' },
        { name: 'Your Locked Seats', items: units.filter((u) => u.status === 'mine'), color: 'var(--vermilion)' },
      ];
    }
    return [{ name: 'All Elective Seats', items: units }];
  }

  const capApi = renderFigureCaption('cap01', {
    fig: 'FIG. 01',
    caption: 'Live seat unit matrix across all 18 DTU electives (1 square = 1 seat). Violet: peer occupied · Vermilion: your locked seats · Grey: open.',
    cols: [
      { label: 'Grouping', num: false },
      { label: 'Total seats', num: true },
      { label: 'Occupied', num: true },
      { label: 'Open', num: true },
    ],
    getRows: () => {
      const units = buildSeatUnits();
      const groups = computeGroups(units);
      return groups.map((g) => {
        const occ = g.items.filter((u) => u.status !== 'open').length;
        const open = g.items.length - occ;
        return [g.name, String(g.items.length), String(occ), String(open)];
      });
    },
  });

  function layout(): void {
    const units = buildSeatUnits();
    const total = units.length;
    ensureRects(total);

    const w = Math.max(260, host!.clientWidth || 500);
    const gap = w < 440 ? 2.5 : 3.5;
    const allCols = w >= 540 ? 38 : w >= 400 ? 30 : 24;
    const sq = (w - (allCols - 1) * gap) / allCols;
    const step = sq + gap;

    labelsLayer.innerHTML = '';
    hitLayer.innerHTML = '';

    if (mode === 'all') {
      const cols = allCols;
      const rows = Math.ceil(total / cols);
      const h = rows * step - gap;
      svgEl.setAttribute('viewBox', `0 0 ${w} ${h}`);
      const maxDiag = cols + rows - 2 || 1;

      const sortedUnits = [...units].sort((a, b) => {
        const rank = { mine: 0, occupied: 1, open: 2 };
        return rank[a.status] - rank[b.status];
      });

      for (let i = 0; i < total; i++) {
        const c = i % cols;
        const r = Math.floor(i / cols);
        const node = rects[i];
        node.setAttribute('width', sq.toFixed(2));
        node.setAttribute('height', sq.toFixed(2));
        node.setAttribute('fill', seatColor(sortedUnits[i]));
        node.style.transform = `translate3d(${(c * step).toFixed(2)}px, ${(r * step).toFixed(2)}px, 0)`;
        node.style.transitionDelay = REDUCED_MOTION ? '0ms' : `${Math.round(((c + r) / maxDiag) * 420)}ms`;
      }

      const occ = units.filter((u) => u.status !== 'open').length;
      const mine = units.filter((u) => u.status === 'mine').length;
      const open = total - occ;

      const hit = svg('rect', {
        x: 0,
        y: 0,
        width: w,
        height: h,
        fill: 'transparent',
        tabindex: 0,
        role: 'img',
        class: 'matrix-group-hit',
        'aria-label': `All 18 electives: ${occ} occupied, ${open} available, ${mine} locked by you out of ${total} seats`,
      });
      const info: TooltipData = {
        cat: 'Live DTU Elective Pool',
        val: `${open} open / ${total} seats`,
        sub: `${occ - mine} peer occupied · ${mine} locked by you (${fmt((occ / total) * 100, 1)}% full)`,
      };
      hit.addEventListener('pointerenter', (e) => tooltip.show(hit, info, e));
      hit.addEventListener('pointermove', (e) => tooltip.show(hit, info, e));
      hit.addEventListener('pointerleave', tooltip.hide);
      hit.addEventListener('focus', () => tooltip.show(hit, info));
      hit.addEventListener('blur', tooltip.hide);
      hitLayer.appendChild(hit);
      return;
    }

    const groups = computeGroups(units);
    const twoCol = w >= 480 && groups.length > 1;
    const colGap = 22;
    const blockW = twoCol ? (w - colGap) / 2 : w;
    const blockCols = Math.max(12, Math.floor((blockW + gap) / step));
    const bSq = (blockW - (blockCols - 1) * gap) / blockCols;
    const bStep = bSq + gap;

    let idxCursor = 0;
    let rowY = 0;
    const rowStride = twoCol ? 2 : 1;

    for (let rowIdx = 0; rowIdx < groups.length; rowIdx += rowStride) {
      const rowGroups = groups.slice(rowIdx, rowIdx + rowStride);
      let maxRowH = 0;

      rowGroups.forEach((grp, colPos) => {
        const baseX = twoCol ? colPos * (blockW + colGap) : 0;
        const occ = grp.items.filter((u) => u.status !== 'open').length;
        const pct = grp.items.length > 0 ? fmt((occ / grp.items.length) * 100, 0) : '0';

        const lbl = svg('text', {
          x: baseX,
          y: rowY + 13,
          class: 'svg-label',
          text:
            mode === 'status'
              ? `${grp.name} · ${grp.items.length}`
              : `${grp.name} · ${occ}/${grp.items.length} (${pct}%)`,
        });
        labelsLayer.appendChild(lbl);

        const gridTop = rowY + 22;
        const count = grp.items.length;
        const rows = Math.max(1, Math.ceil(count / blockCols));
        const blockH = rows * bStep - gap;
        if (blockH > maxRowH) maxRowH = blockH;

        const ordered = [...grp.items].sort((a, b) => {
          const rank = { mine: 0, occupied: 1, open: 2 };
          return rank[a.status] - rank[b.status];
        });

        for (let j = 0; j < count; j++) {
          const node = rects[idxCursor + j];
          if (!node) continue;
          const c = j % blockCols;
          const r = Math.floor(j / blockCols);
          node.setAttribute('width', bSq.toFixed(2));
          node.setAttribute('height', bSq.toFixed(2));
          node.setAttribute('fill', grp.color || seatColor(ordered[j]));
          node.style.transform = `translate3d(${(baseX + c * bStep).toFixed(2)}px, ${(gridTop + r * bStep).toFixed(2)}px, 0)`;
          node.style.transitionDelay = REDUCED_MOTION ? '0ms' : `${Math.min(360, Math.round(((idxCursor + j) / total) * 320))}ms`;
        }

        const hit = svg('rect', {
          x: baseX,
          y: gridTop,
          width: blockW,
          height: Math.max(18, blockH),
          fill: 'transparent',
          tabindex: 0,
          role: 'img',
          class: 'matrix-group-hit',
          'aria-label': `${grp.name}: ${occ} of ${count} seats filled`,
        });
        const info: TooltipData = {
          cat: grp.name,
          val: mode === 'status' ? `${count} seats` : `${count - occ} open of ${count}`,
          sub: mode === 'status' ? `${fmt((count / total) * 100, 1)}% of total elective capacity` : `${occ} filled (${pct}% occupancy)`,
        };
        hit.addEventListener('pointerenter', (e) => tooltip.show(hit, info, e));
        hit.addEventListener('pointermove', (e) => tooltip.show(hit, info, e));
        hit.addEventListener('pointerleave', tooltip.hide);
        hit.addEventListener('focus', () => tooltip.show(hit, info));
        hit.addEventListener('blur', tooltip.hide);
        hitLayer.appendChild(hit);

        idxCursor += count;
      });

      rowY += 22 + maxRowH + 22;
    }

    svgEl.setAttribute('viewBox', `0 0 ${w} ${Math.max(120, rowY - 14)}`);
  }

  document.querySelectorAll<HTMLButtonElement>('[data-matrix-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = btn.getAttribute('data-matrix-mode') as typeof mode;
      if (!m) return;
      mode = m;
      document.querySelectorAll('[data-matrix-mode]').forEach((b) =>
        b.setAttribute('aria-pressed', String(b === btn))
      );
      layout();
      capApi.refreshTable();
    });
  });

  const ro = new ResizeObserver(() => requestAnimationFrame(layout));
  ro.observe(host);
  layout();

  return {
    reveal: () => svgEl.classList.add('is-revealed'),
    update: (nextCourses: Course[]) => {
      courses = nextCourses;
      layout();
      capApi.refreshTable();
    },
  };
}

// ── 2A. 100% CREDIT ALLOCATION STACKED BAR (FIG. 02A) ───────────────────────

export function createCreditStackBar(
  initialCourses: Course[],
  tooltip: TooltipController
): { reveal: () => void; update: (courses: Course[]) => void } {
  const host = document.getElementById('chart02a');
  if (!host) return { reveal: () => {}, update: () => {} };

  let courses = initialCourses;
  let revealed = REDUCED_MOTION;

  const svgEl = svg('svg', {
    style: 'width:100%;height:auto;display:block;overflow:visible;',
    role: 'group',
    'aria-labelledby': 'stackTitle stackDesc',
  });
  svgEl.appendChild(svg('title', { id: 'stackTitle', text: 'Semester 2 credit allocation breakdown' }));
  svgEl.appendChild(svg('desc', { id: 'stackDesc', text: 'Horizontal 100% stacked bar of the 22-credit DTU semester cap.' }));
  const gBars = svg('g');
  svgEl.appendChild(gBars);
  const legendDiv = el('div', { class: 'hm-ramp', style: 'margin-top:var(--s-3);' });
  host.innerHTML = '';
  host.appendChild(svgEl);
  host.appendChild(legendDiv);

  function getSegments() {
    const core = courses.filter((c) => c.kind === 'core').reduce((s, c) => s + c.credits, 0);
    const dept = courses.filter((c) => c.kind === 'departmental' && c.locked).reduce((s, c) => s + c.credits, 0);
    const open = courses.filter((c) => c.kind === 'open' && c.locked).reduce((s, c) => s + c.credits, 0);
    const remaining = Math.max(0, MAX_CREDITS - core - dept - open);
    return [
      { name: 'Compulsory Core', credits: core, color: 'var(--violet)', text: 'var(--on-violet)' },
      { name: 'Dept. Electives', credits: dept, color: 'var(--vermilion)', text: 'var(--on-vermilion)' },
      { name: 'Open / FEC', credits: open, color: 'var(--magenta)', text: 'var(--on-magenta)' },
      { name: 'Remaining Budget', credits: remaining, color: 'var(--neutral-data)', text: 'var(--ink)' },
    ];
  }

  const capApi = renderFigureCaption('cap02a', {
    fig: 'FIG. 02A',
    caption: 'Live allocation of the 22-credit DTU Semester 2 ceiling across compulsory core, departmental electives, and open/FEC electives.',
    cols: [
      { label: 'Credit Category', num: false },
      { label: 'Credits', num: true },
      { label: 'Share of 22 cr', num: true },
    ],
    getRows: () =>
      getSegments().map((s) => [s.name, `${s.credits} cr`, `${fmt((s.credits / MAX_CREDITS) * 100, 1)} %`]),
  });

  function layout(): void {
    const items = getSegments();
    const w = Math.max(260, host!.clientWidth || 500);
    const h = 56;
    const barTop = 4;
    const barH = 44;
    svgEl.setAttribute('viewBox', `0 0 ${w} ${h}`);
    gBars.innerHTML = '';

    const innerG = svg('g', {
      style: `transform-origin:0 ${barTop + barH / 2}px;transform:scaleX(${revealed ? 1 : 0});transition:transform var(--d-3) var(--ease-out);`,
    });

    let x = 0;
    items.forEach((seg) => {
      if (seg.credits <= 0) return;
      const segW = (seg.credits / MAX_CREDITS) * w;
      const r = svg('rect', {
        x,
        y: barTop,
        width: segW,
        height: barH,
        fill: seg.color,
        tabindex: 0,
        role: 'img',
        'aria-label': `${seg.name}: ${seg.credits} of ${MAX_CREDITS} credits`,
        style: 'cursor:pointer;',
      });
      const info: TooltipData = {
        cat: seg.name,
        val: `${seg.credits} / ${MAX_CREDITS} cr`,
        sub: `${fmt((seg.credits / MAX_CREDITS) * 100, 1)} % of semester credit limit`,
      };
      r.addEventListener('pointerenter', (e) => tooltip.show(r, info, e));
      r.addEventListener('pointermove', (e) => tooltip.show(r, info, e));
      r.addEventListener('pointerleave', tooltip.hide);
      r.addEventListener('focus', () => tooltip.show(r, info));
      r.addEventListener('blur', tooltip.hide);
      innerG.appendChild(r);

      if (segW >= 44) {
        innerG.appendChild(
          svg('text', {
            x: x + 8,
            y: barTop + 27,
            style: `fill:${seg.text};font-size:13px;font-weight:500;pointer-events:none;`,
            text: `${seg.credits} cr`,
          })
        );
      }
      x += segW;
    });

    gBars.appendChild(innerG);

    legendDiv.innerHTML = '';
    items.forEach((seg) => {
      legendDiv.appendChild(
        el('span', { class: 'hm-ramp-item' }, [
          el('span', { class: 'hm-ramp-box', style: `background:${seg.color};width:10px;height:10px;` }),
          document.createTextNode(`${seg.name} (${seg.credits} cr)`),
        ])
      );
    });
  }

  const ro = new ResizeObserver(() => requestAnimationFrame(layout));
  ro.observe(host);
  layout();

  return {
    reveal: () => {
      revealed = true;
      const g = gBars.firstChild as SVGGElement | null;
      if (g) g.style.transform = 'scaleX(1)';
    },
    update: (nextCourses: Course[]) => {
      courses = nextCourses;
      layout();
      capApi.refreshTable();
    },
  };
}

// ── 2B. COMPULSORY CORE ALLOTMENT TABLE (FIG. 02B) ──────────────────────────

export function renderCoreTable(courses: Course[]): void {
  const host = document.getElementById('chart02b');
  if (!host) return;
  const coreCourses = courses.filter((c) => c.kind === 'core');

  type CoreSortCol = 'code' | 'title' | 'department' | 'credits';
  let sortCol: CoreSortCol = 'credits';
  let sortDir: 'asc' | 'desc' = 'desc';

  const cols: Array<{ key: CoreSortCol; label: string; num: boolean }> = [
    { key: 'code', label: 'Code', num: false },
    { key: 'title', label: 'Compulsory Subject', num: false },
    { key: 'department', label: 'Dept.', num: false },
    { key: 'credits', label: 'Credits', num: true },
  ];

  function draw(): void {
    const sorted = [...coreCourses].sort((a, b) => {
      const av = a[sortCol];
      const bv = b[sortCol];
      const cmp = typeof av === 'string' && typeof bv === 'string' ? av.localeCompare(bv) : Number(av) - Number(bv);
      return sortDir === 'asc' ? cmp : -cmp;
    });

    const thead = el(
      'thead',
      {},
      el(
        'tr',
        {},
        cols.map((c) => {
          const isSorted = sortCol === c.key;
          const ariaSort = isSorted ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none';
          const btn = el('button', {
            type: 'button',
            class: 'sort-btn',
            html: `${c.label} <span aria-hidden="true">${isSorted ? (sortDir === 'asc' ? '↑' : '↓') : '↕'}</span>`,
          });
          btn.addEventListener('click', () => {
            if (sortCol === c.key) sortDir = sortDir === 'desc' ? 'asc' : 'desc';
            else {
              sortCol = c.key;
              sortDir = c.num ? 'desc' : 'asc';
            }
            draw();
          });
          return el('th', { class: c.num ? 'is-num' : '', scope: 'col', 'aria-sort': ariaSort }, btn);
        })
      )
    );

    const tbody = el(
      'tbody',
      {},
      sorted.map((c) =>
        el('tr', {}, [
          el('td', { class: 'mono-meta', style: 'color:var(--ink);font-weight:500;', text: c.code }),
          el('td', {}, [
            el('div', { style: 'font-weight:500;color:var(--ink);', text: c.title }),
            el('div', { class: 'mono-meta', text: `${c.faculty} · ${c.schedule}` }),
          ]),
          el('td', { text: c.department }),
          el(
            'td',
            { class: 'is-num' },
            el('span', { class: 'inline-bar-cell' }, [
              el(
                'span',
                { class: 'inline-bar-track', 'aria-hidden': 'true' },
                el('span', { class: 'inline-bar-fill', style: `width:${(c.credits / 4) * 100}%` })
              ),
              el('span', { text: `${c.credits} cr` }),
            ])
          ),
        ])
      )
    );

    const totalCredits = coreCourses.reduce((s, c) => s + c.credits, 0);
    const tfoot = el(
      'tfoot',
      {},
      el('tr', {}, [
        el('td', { text: 'PRE-ALLOTTED' }),
        el('td', { text: `${coreCourses.length} Compulsory Core Subjects (Locked by Registrar)` }),
        el('td', { text: 'Sem 2' }),
        el('td', { class: 'is-num', text: `${totalCredits} cr` }),
      ])
    );

    host!.innerHTML = '';
    host!.appendChild(el('div', { class: 'table-scroll' }, el('table', { class: 'data-table' }, [thead, tbody, tfoot])));
  }

  draw();

  const capHost = document.getElementById('cap02b');
  if (capHost) {
    capHost.innerHTML = '';
    capHost.appendChild(
      el(
        'div',
        { class: 'fig-caption' },
        el('div', { class: 'fig-meta' }, [
          el('span', { class: 'micro-upper', text: 'FIG. 02B' }),
          el('span', { class: 'fig-text', text: 'Six compulsory B.Tech CSE Semester 2 core courses pre-allotted prior to elective window.' }),
          el('span', { class: 'mono-meta', text: 'DTU Academic Ordinance · 16 mandatory core credits' }),
        ])
      )
    );
  }
}

// ── 3. INTERACTIVE SEAT WAFFLE MATRIX CATALOG (18 ELECTIVES) ────────────────

export interface ElectiveGridCallbacks {
  onLock: (courseCode: string) => void;
  onDrop: (courseCode: string) => void;
  onJoinWaitlist: (courseCode: string) => void;
  onLeaveWaitlist: (courseCode: string) => void;
}

export function createElectiveCatalogGrid(
  initialCourses: Course[],
  tooltip: TooltipController,
  callbacks: ElectiveGridCallbacks
): {
  update: (courses: Course[], busyCode?: string | null) => void;
} {
  const host = document.getElementById('electiveGrid');
  const countEl = document.getElementById('electiveCount');
  const searchInput = document.getElementById('electiveSearch') as HTMLInputElement | null;

  let courses = initialCourses;
  let busyCode: string | null = null;
  let slotFilter: 'ALL' | 'A' | 'B' | 'C' | 'D' | 'E' = 'ALL';
  let typeFilter: 'all' | 'departmental' | 'open' | 'locked' | 'clashfree' | 'available' = 'all';
  let searchQuery = '';

  function buildSeatMatrixSvg(
    course: Course,
    isClashed: boolean,
    isCapExceeded: boolean
  ): SVGSVGElement {
    const cols = 10;
    const rows = Math.ceil(course.capacity / cols);
    const cell = 14;
    const gap = 3;
    const step = cell + gap;
    const w = cols * step - gap;
    const h = rows * step - gap;

    const svgEl = svg('svg', {
      class: 'seat-waffle-svg',
      viewBox: `0 0 ${w} ${h}`,
      role: 'group',
      'aria-label': `${course.code} seat matrix: ${course.filled} of ${course.capacity} seats filled`,
    });

    const fillRatio = course.filled / course.capacity;
    const highDemand = fillRatio >= 0.85;
    const myIdx = course.locked && course.mySeatIndex !== null ? course.mySeatIndex : -1;

    for (let i = 0; i < course.capacity; i++) {
      const c = i % cols;
      const r = Math.floor(i / cols);
      const x = c * step;
      const y = r * step;

      const isMine = i === myIdx;
      const isFilled = i < course.filled && !isMine;
      const isAvailable = !isMine && !isFilled;

      let fill = 'var(--paper)';
      let stroke = 'var(--ink-3)';
      let cls = 'seat-cell seat-cell--open';

      if (isMine) {
        fill = 'var(--vermilion)';
        stroke = 'var(--ink)';
        cls = 'seat-cell seat-cell--mine';
      } else if (isFilled) {
        fill = highDemand ? 'var(--violet-600)' : 'var(--violet)';
        stroke = fill;
        cls = 'seat-cell seat-cell--filled';
      }

      const rect = svg('rect', {
        x,
        y,
        width: cell,
        height: cell,
        fill,
        stroke,
        'stroke-width': isMine ? 1.5 : 1,
        class: cls,
        tabindex: isAvailable && !isClashed && !isCapExceeded && !course.locked ? 0 : -1,
      });

      const seatNum = i + 1;
      const info: TooltipData = {
        cat: `${course.code} · Slot ${course.slot} · Seat #${seatNum}/${course.capacity}`,
        val: isMine ? 'Your Locked Seat' : isFilled ? 'Occupied (Peer)' : 'Available Seat',
        sub: isMine
          ? 'Locked via Redis atomic mutex · Click DROP to release'
          : isFilled
            ? `${course.capacity - course.filled} seats remaining in ${course.code}`
            : isClashed
              ? `Blocked by Slot ${course.slot} clash`
              : isCapExceeded
                ? `Requires ${course.credits} cr (exceeds ${MAX_CREDITS} cr cap)`
                : course.locked
                  ? 'You already hold a seat in this section'
                  : 'Click seat or LOCK SEAT to reserve immediately',
      };

      rect.addEventListener('pointerenter', (e) => tooltip.show(rect, info, e));
      rect.addEventListener('pointermove', (e) => tooltip.show(rect, info, e));
      rect.addEventListener('pointerleave', tooltip.hide);

      if (isAvailable && !isClashed && !isCapExceeded && !course.locked) {
        rect.style.cursor = 'pointer';
        rect.addEventListener('click', () => {
          tooltip.hide();
          callbacks.onLock(course.code);
        });
      } else if (isMine) {
        rect.style.cursor = 'pointer';
        rect.addEventListener('click', () => {
          tooltip.hide();
          callbacks.onDrop(course.code);
        });
      }

      svgEl.appendChild(rect);

      // Crisp inner dot marker for student's own locked seat so state is never hue-only
      if (isMine) {
        svgEl.appendChild(
          svg('rect', {
            x: x + 4.5,
            y: y + 4.5,
            width: 5,
            height: 5,
            fill: 'var(--on-vermilion)',
            style: 'pointer-events:none;',
          })
        );
      }
    }

    return svgEl;
  }

  function render(): void {
    if (!host) return;
    const electives = courses.filter((c) => c.kind !== 'core');
    const lockedElectives = electives.filter((c) => c.locked);
    const lockedBySlot = new Map<SlotId, Course>();
    lockedElectives.forEach((c) => lockedBySlot.set(c.slot, c));

    const totalCredits = courses.filter((c) => c.locked).reduce((sum, c) => sum + c.credits, 0);
    const q = searchQuery.trim().toLowerCase();

    const filtered = electives.filter((c) => {
      if (slotFilter !== 'ALL' && c.slot !== slotFilter) return false;
      if (typeFilter === 'departmental' && c.kind !== 'departmental') return false;
      if (typeFilter === 'open' && c.kind !== 'open') return false;
      if (typeFilter === 'locked' && !c.locked) return false;
      if (typeFilter === 'clashfree' && !c.locked && lockedBySlot.has(c.slot)) return false;
      if (typeFilter === 'available' && (c.locked || c.filled >= c.capacity || lockedBySlot.has(c.slot))) return false;
      if (q) {
        const hay = `${c.code} ${c.title} ${c.department} slot ${c.slot} ${c.faculty}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (countEl) {
      countEl.textContent = `Showing ${filtered.length} of ${electives.length} electives · ${lockedElectives.length} locked · ${totalCredits} / ${MAX_CREDITS} credits`;
    }

    host.innerHTML = '';

    if (filtered.length === 0) {
      const clearBtn = el('button', { type: 'button', class: 'seg-btn', text: 'Clear filters' });
      clearBtn.addEventListener('click', () => {
        slotFilter = 'ALL';
        typeFilter = 'all';
        searchQuery = '';
        if (searchInput) searchInput.value = '';
        document.querySelectorAll('[data-slot-filter]').forEach((b) =>
          b.setAttribute('aria-pressed', String(b.getAttribute('data-slot-filter') === 'ALL'))
        );
        document.querySelectorAll('[data-type-filter]').forEach((b) =>
          b.setAttribute('aria-pressed', String(b.getAttribute('data-type-filter') === 'all'))
        );
        render();
      });
      host.appendChild(
        el('div', { class: 'empty-state' }, [
          el('span', { text: 'No electives match the active slot, type, or search filter.' }),
          clearBtn,
        ])
      );
      return;
    }

    filtered.forEach((course) => {
      const seatsLeft = Math.max(0, course.capacity - course.filled);
      const fillPct = Math.round((course.filled / course.capacity) * 100);
      const clashCourse = lockedBySlot.get(course.slot);
      const isClashed = Boolean(clashCourse && clashCourse.code !== course.code);
      const isFull = !course.locked && seatsLeft === 0;
      const isCapExceeded = !course.locked && totalCredits + course.credits > MAX_CREDITS;
      const isBusy = busyCode === course.code;

      const cardClasses = ['course-card'];
      if (course.locked) cardClasses.push('is-locked');
      if (isClashed) cardClasses.push('is-clashed');
      if (isFull) cardClasses.push('is-full');

      // Top metadata row (clean unboxed text with middot separators)
      const metaLeft = el('span', { class: 'course-meta-line' }, [
        el('strong', { class: 'num', text: course.code }),
        document.createTextNode(' · '),
        el('span', { text: `Slot ${course.slot}` }),
        document.createTextNode(' · '),
        el('span', { class: 'num', text: `${course.credits} cr` }),
        document.createTextNode(' · '),
        el('span', { text: course.kind === 'departmental' ? `Dept. (${course.department})` : `Open (${course.department})` }),
      ]);

      const seatCountText = el('span', {
        class: `course-seat-ratio num ${seatsLeft <= 4 && !course.locked ? 'is-urgent' : ''}`,
        text: `${course.filled}/${course.capacity} (${fillPct}%)`,
      });

      const headerRow = el('div', { class: 'course-card-head' }, [metaLeft, seatCountText]);

      const titleEl = el('h3', { class: 'course-title', text: course.title });
      const subMeta = el('p', {
        class: 'mono-meta course-faculty',
        text: `${course.faculty} · ${course.room} · ${course.schedule}`,
      });

      const matrixWrap = el('div', { class: 'course-matrix-wrap' }, [
        buildSeatMatrixSvg(course, isClashed, isCapExceeded),
      ]);

      // Explicit non-hue-only status & action row
      let statusLabel = `${seatsLeft} seat${seatsLeft === 1 ? '' : 's'} available`;
      let statusClass = 'course-status-text';

      const isWaitlisted = !course.locked && course.waitlistPosition !== null && course.waitlistPosition > 0;
      const canJoinWaitlist = isFull && !isClashed && !isCapExceeded && !isWaitlisted;

      if (course.locked) {
        statusLabel = `LOCKED · Seat #${(course.mySeatIndex ?? course.filled - 1) + 1} reserved`;
        statusClass = 'course-status-text is-locked';
      } else if (isWaitlisted) {
        statusLabel = `WAITLISTED · #${course.waitlistPosition} in queue (${course.waitlistCount} waiting)`;
        statusClass = 'course-status-text is-urgent';
      } else if (isClashed && clashCourse) {
        statusLabel = `CLASH · Slot ${course.slot} held by ${clashCourse.code}`;
        statusClass = 'course-status-text is-clashed';
      } else if (isFull) {
        statusLabel = course.waitlistCount > 0 ? `FULL · ${course.waitlistCount} on waitlist` : 'FULL · Waitlist open';
        statusClass = 'course-status-text is-urgent';
      } else if (isCapExceeded) {
        statusLabel = `CREDIT CAP · ${totalCredits}+${course.credits} > ${MAX_CREDITS} cr`;
        statusClass = 'course-status-text is-clashed';
      } else if (seatsLeft <= 4) {
        statusLabel = `HIGH DEMAND · Only ${seatsLeft} left`;
        statusClass = 'course-status-text is-urgent';
      }

      const actionBtn = el('button', {
        type: 'button',
        class: `lock-btn ${course.locked || isWaitlisted ? 'lock-btn--drop' : 'lock-btn--lock'}`,
        disabled: isBusy || (!course.locked && !isWaitlisted && !canJoinWaitlist && (isClashed || isFull || isCapExceeded)),
        text: isBusy
          ? 'SYNCING…'
          : course.locked
            ? 'DROP'
            : isWaitlisted
              ? 'LEAVE WAITLIST'
              : canJoinWaitlist
                ? 'JOIN WAITLIST'
                : isClashed
                  ? `SLOT ${course.slot} CLASH`
                  : isCapExceeded
                    ? 'MAX 22 CR'
                    : 'LOCK SEAT',
      });

      actionBtn.addEventListener('click', () => {
        if (course.locked) callbacks.onDrop(course.code);
        else if (isWaitlisted) callbacks.onLeaveWaitlist(course.code);
        else if (canJoinWaitlist) callbacks.onJoinWaitlist(course.code);
        else callbacks.onLock(course.code);
      });

      const footerRow = el('div', { class: 'course-card-foot' }, [
        el('span', { class: `${statusClass} num`, text: statusLabel }),
        actionBtn,
      ]);

      const card = el('article', { class: cardClasses.join(' '), 'data-course': course.code }, [
        headerRow,
        titleEl,
        subMeta,
        matrixWrap,
        footerRow,
      ]);
      host.appendChild(card);
    });
  }

  document.querySelectorAll<HTMLButtonElement>('[data-slot-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      slotFilter = (btn.getAttribute('data-slot-filter') as typeof slotFilter) || 'ALL';
      document.querySelectorAll('[data-slot-filter]').forEach((b) =>
        b.setAttribute('aria-pressed', String(b === btn))
      );
      render();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-type-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      typeFilter = (btn.getAttribute('data-type-filter') as typeof typeFilter) || 'all';
      document.querySelectorAll('[data-type-filter]').forEach((b) =>
        b.setAttribute('aria-pressed', String(b === btn))
      );
      render();
    });
  });

  if (searchInput) {
    searchInput.addEventListener('input', () => {
      searchQuery = searchInput.value;
      render();
    });
  }

  render();

  return {
    update: (nextCourses: Course[], nextBusyCode: string | null = null) => {
      courses = nextCourses;
      busyCode = nextBusyCode;
      render();
    },
  };
}

// ── 4. ROTATED-NUMERAL VERTICAL KPI BARS (FIG. 04) ──────────────────────────

export function createSlotDemandBars(
  initialCourses: Course[],
  tooltip: TooltipController
): { reveal: () => void; update: (courses: Course[]) => void } {
  const host = document.getElementById('chart04');
  const kickerEl = document.getElementById('limitsLeadKicker');
  const numEl = document.getElementById('limitsLeadNum');
  const capEl = document.getElementById('limitsLeadCap');
  const liveEl = document.getElementById('limitsLive');

  if (!host) return { reveal: () => {}, update: () => {} };

  let courses = initialCourses;
  let activeSlot: 'ALL' | 'A' | 'B' | 'C' | 'D' | 'E' = 'ALL';
  let revealed = REDUCED_MOTION;

  const labels = ['Dept. filled', 'Open/FEC filled', 'Headroom left'];
  const colors = ['var(--violet)', 'var(--vermilion)', 'var(--magenta)'];
  const onColors = ['var(--on-violet)', 'var(--on-vermilion)', 'var(--on-magenta)'];

  function computeMetrics(slot: typeof activeSlot) {
    const pool = courses.filter((c) => c.kind !== 'core' && (slot === 'ALL' || c.slot === slot));
    const deptPool = pool.filter((c) => c.kind === 'departmental');
    const openPool = pool.filter((c) => c.kind === 'open');

    const totalCap = pool.reduce((s, c) => s + c.capacity, 0) || 1;
    const totalFilled = pool.reduce((s, c) => s + c.filled, 0);
    const deptCap = deptPool.reduce((s, c) => s + c.capacity, 0) || 1;
    const deptFilled = deptPool.reduce((s, c) => s + c.filled, 0);
    const openCap = openPool.reduce((s, c) => s + c.capacity, 0) || 1;
    const openFilled = openPool.reduce((s, c) => s + c.filled, 0);

    const deptPct = Math.round((deptFilled / deptCap) * 100);
    const openPct = Math.round((openFilled / openCap) * 100);
    const headroomPct = Math.round(((totalCap - totalFilled) / totalCap) * 100);
    const overallPct = Math.round((totalFilled / totalCap) * 100);

    return {
      values: [deptPct, openPct, headroomPct],
      overallPct,
      totalCap,
      totalFilled,
      openSeats: totalCap - totalFilled,
      courseCount: pool.length,
    };
  }

  let currentMetrics = computeMetrics(activeSlot);

  const wrap = el('div', { class: 'rot-bars-wrap' });
  const stage = el('div', {
    class: 'rot-bars-stage',
    role: 'group',
    'aria-label': 'Live slot occupancy rotated-numeral KPI bars',
  });
  const labelsRow = el('div', { class: 'rot-bars-labels' });

  const barRefs = labels.map((label, idx) => {
    const val = currentMetrics.values[idx];
    const delayMs = REDUCED_MOTION ? 0 : idx * 60;
    const fill = el('div', {
      class: 'rot-bar-fill',
      style: `background:${colors[idx]};transition-delay:${delayMs}ms;`,
    });
    const anchor = el('div', {
      class: 'rot-num-anchor',
      style: `transition-delay:${REDUCED_MOTION ? 0 : idx * 60 + 200}ms;`,
    });
    const numText = el('span', { class: 'rot-num-text is-active', text: `${val}%` });
    anchor.appendChild(numText);

    const anchorIn = el('div', {
      class: 'rot-num-anchor',
      style: `transition-delay:${REDUCED_MOTION ? 0 : idx * 60 + 200}ms;`,
    });
    const numTextIn = el('span', {
      class: 'rot-num-text is-active',
      style: `color:${onColors[idx]};`,
      text: `${val}%`,
    });
    anchorIn.appendChild(numTextIn);

    const clipLayer = el(
      'div',
      { class: 'rot-bar-clip', 'aria-hidden': 'true', style: `transition-delay:${delayMs}ms;` },
      anchorIn
    );

    const btn = el(
      'button',
      { type: 'button', class: 'rot-bar-btn', 'aria-label': `${label}: ${val} percent` },
      [fill, anchor, clipLayer]
    );

    const getInfo = (): TooltipData => ({
      cat: `${activeSlot === 'ALL' ? 'All Slots (A–E)' : `Slot ${activeSlot}`} · ${label}`,
      val: `${currentMetrics.values[idx]} %`,
      sub: `${currentMetrics.totalFilled} of ${currentMetrics.totalCap} seats occupied across ${currentMetrics.courseCount} courses`,
    });

    btn.addEventListener('pointerenter', (e) => tooltip.show(btn, getInfo(), e));
    btn.addEventListener('pointermove', (e) => tooltip.show(btn, getInfo(), e));
    btn.addEventListener('pointerleave', tooltip.hide);
    btn.addEventListener('focus', () => tooltip.show(btn, getInfo()));
    btn.addEventListener('blur', tooltip.hide);

    stage.appendChild(btn);
    labelsRow.appendChild(el('span', { class: 'rot-bar-label', text: label }));

    return { btn, fill, anchor, numText, anchorIn, numTextIn, clipLayer };
  });

  wrap.appendChild(stage);
  wrap.appendChild(labelsRow);
  host.innerHTML = '';
  host.appendChild(wrap);

  function rollDigit(anchor: HTMLElement, oldEl: HTMLSpanElement, newStr: string, colorStyle?: string): HTMLSpanElement {
    if (oldEl.textContent === newStr) return oldEl;
    if (REDUCED_MOTION) {
      oldEl.textContent = newStr;
      return oldEl;
    }
    oldEl.classList.remove('is-active');
    oldEl.classList.add('is-exiting');
    const fresh = el('span', {
      class: 'rot-num-text is-entering',
      style: colorStyle || undefined,
      text: newStr,
    });
    anchor.appendChild(fresh);
    void fresh.offsetWidth;
    fresh.classList.remove('is-entering');
    fresh.classList.add('is-active');
    window.setTimeout(() => {
      if (oldEl.parentNode === anchor) oldEl.remove();
    }, 620);
    return fresh;
  }

  function applyHeights(): void {
    currentMetrics = computeMetrics(activeSlot);
    barRefs.forEach((ref, idx) => {
      const val = currentMetrics.values[idx];
      const ratio = revealed ? Math.max(0.06, Math.min(1, val / 100)) : 0;
      ref.fill.style.transform = `scaleY(${ratio.toFixed(4)})`;
      ref.clipLayer.style.setProperty('--bar-ratio', ratio.toFixed(4));
      ref.btn.setAttribute('aria-label', `${labels[idx]}: ${val} percent`);
      const nextText = `${val}%`;
      ref.numText = rollDigit(ref.anchor, ref.numText, nextText);
      ref.numTextIn = rollDigit(ref.anchorIn, ref.numTextIn, nextText, `color:${onColors[idx]};`);
    });

    const scopeLabel = activeSlot === 'ALL' ? 'All Slots A–E' : `Slot ${activeSlot}`;
    if (kickerEl) kickerEl.textContent = `Live Demand · ${scopeLabel} (${currentMetrics.courseCount} courses)`;
    if (numEl) numEl.textContent = `${currentMetrics.overallPct} %`;
    if (capEl) {
      capEl.textContent = `of elective seats in ${scopeLabel} are currently claimed (${currentMetrics.totalFilled} / ${currentMetrics.totalCap}), leaving ${currentMetrics.openSeats} seats open for instant lock.`;
    }
    if (liveEl) {
      liveEl.textContent = `${scopeLabel}: ${currentMetrics.values[0]}% departmental filled, ${currentMetrics.values[1]}% open elective filled, ${currentMetrics.values[2]}% headroom left.`;
    }
  }

  const capApi = renderFigureCaption('cap04', {
    fig: 'FIG. 04',
    caption: 'Live elective seat utilization split by Departmental fill %, Open/FEC fill %, and open seat headroom per slot.',
    cols: [
      { label: 'Slot', num: false },
      { label: 'Dept. Fill (%)', num: true },
      { label: 'Open/FEC Fill (%)', num: true },
      { label: 'Open Headroom (%)', num: true },
    ],
    getRows: () =>
      (['ALL', 'A', 'B', 'C', 'D', 'E'] as const).map((s) => {
        const m = computeMetrics(s);
        return [s === 'ALL' ? 'All Slots' : `Slot ${s}`, `${m.values[0]} %`, `${m.values[1]} %`, `${m.values[2]} %`];
      }),
  });

  document.querySelectorAll<HTMLButtonElement>('[data-limit-slot]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeSlot = (btn.getAttribute('data-limit-slot') as typeof activeSlot) || 'ALL';
      document.querySelectorAll('[data-limit-slot]').forEach((b) =>
        b.setAttribute('aria-pressed', String(b === btn))
      );
      applyHeights();
      capApi.refreshTable();
    });
  });

  applyHeights();

  return {
    reveal: () => {
      revealed = true;
      applyHeights();
    },
    update: (nextCourses: Course[]) => {
      courses = nextCourses;
      applyHeights();
      capApi.refreshTable();
    },
  };
}

// ── 5A. 10×10 LIVE SEAT WAFFLE + OVERSIZED ROTATED STAT (FIG. 05A) ──────────

export function createSeatWaffle(
  initialCourses: Course[],
  tooltip: TooltipController
): { update: (courses: Course[]) => void } {
  const host = document.getElementById('chart05a');
  const statHost = document.getElementById('waffleRotStat');
  if (!host || !statHost) return { update: () => {} };

  let courses = initialCourses;
  let activeSeg: 'ALL' | 'A' | 'B' | 'C' | 'D' | 'E' = 'ALL';
  let statControl: { anchor: HTMLElement; numText: HTMLSpanElement } | null = null;

  function computeWaffle(seg: typeof activeSeg) {
    const pool = courses.filter((c) => c.kind !== 'core' && (seg === 'ALL' || c.slot === seg));
    const cap = pool.reduce((s, c) => s + c.capacity, 0) || 1;
    const filled = pool.reduce((s, c) => s + c.filled, 0);
    const mine = pool.filter((c) => c.locked).length;
    const peerFilled = Math.max(0, filled - mine);
    const open = Math.max(0, cap - filled);

    const peerPct = Math.round((peerFilled / cap) * 100);
    const minePct = mine > 0 ? Math.max(1, Math.round((mine / cap) * 100)) : 0;
    const openPct = Math.max(0, 100 - peerPct - minePct);
    const filledPct = Math.min(100, peerPct + minePct);

    return { peerPct, minePct, openPct, filledPct, filled, cap, open, mine };
  }

  function renderStat(val: number): void {
    const newStr = String(val);
    if (!statControl) {
      const anchor = el('div', { class: 'rot-num-anchor' });
      const numText = el('span', { class: 'rot-num-text is-active', text: newStr });
      anchor.appendChild(numText);
      statHost!.innerHTML = '';
      statHost!.appendChild(anchor);
      statControl = { anchor, numText };
      return;
    }
    if (statControl.numText.textContent === newStr) return;
    if (REDUCED_MOTION) {
      statControl.numText.textContent = newStr;
      return;
    }
    const oldEl = statControl.numText;
    oldEl.classList.remove('is-active');
    oldEl.classList.add('is-exiting');
    const fresh = el('span', { class: 'rot-num-text is-entering', text: newStr });
    statControl.anchor.appendChild(fresh);
    void fresh.offsetWidth;
    fresh.classList.remove('is-entering');
    fresh.classList.add('is-active');
    statControl.numText = fresh;
    window.setTimeout(() => {
      if (oldEl.parentNode === statControl?.anchor) oldEl.remove();
    }, 620);
  }

  const svgEl = svg('svg', {
    style: 'width:100%;max-width:260px;height:auto;display:block;overflow:visible;',
    role: 'group',
    'aria-labelledby': 'waffleTitle waffleDesc',
  });
  svgEl.appendChild(svg('title', { id: 'waffleTitle', text: '10x10 live seat occupancy waffle chart' }));
  svgEl.appendChild(svg('desc', { id: 'waffleDesc', text: '100-square lattice showing occupied, your locked, and open seats per 100 elective seats.' }));

  const defs = svg('defs');
  const pat = svg('pattern', {
    id: 'waffle-hatch',
    width: 5,
    height: 5,
    patternUnits: 'userSpaceOnUse',
    patternTransform: 'rotate(45)',
  });
  pat.appendChild(svg('rect', { width: 5, height: 5, fill: 'var(--paper)' }));
  pat.appendChild(svg('line', { x1: 0, y1: 0, x2: 0, y2: 5, stroke: 'var(--violet)', 'stroke-width': 2 }));
  defs.appendChild(pat);
  svgEl.appendChild(defs);

  const cellsG = svg('g');
  const hitG = svg('g');
  svgEl.appendChild(cellsG);
  svgEl.appendChild(hitG);
  const legendDiv = el('div', { class: 'hm-ramp' });
  host.innerHTML = '';
  host.appendChild(svgEl);
  host.appendChild(legendDiv);

  const cellSize = 20;
  const gap = 4;
  const step = cellSize + gap;
  const gridSize = 10 * step - gap;
  svgEl.setAttribute('viewBox', `0 0 ${gridSize} ${gridSize}`);

  const cells: SVGRectElement[] = [];
  for (let c = 0; c < 10; c++) {
    for (let r = 0; r < 10; r++) {
      const yRow = 9 - r;
      const rect = svg('rect', {
        x: c * step,
        y: yRow * step,
        width: cellSize,
        height: cellSize,
        fill: 'none',
        stroke: 'var(--ink-3)',
        'stroke-width': 1,
        style: 'transition:fill 120ms linear, stroke 120ms linear;',
      });
      cellsG.appendChild(rect);
      cells.push(rect);
    }
  }

  const capApi = renderFigureCaption('cap05a', {
    fig: 'FIG. 05A',
    caption: '10×10 waffle lattice translating live elective occupancy into 100 proportional blocks (solid: peer filled, vermilion: your locks, outline: open).',
    cols: [
      { label: 'Scope', num: false },
      { label: 'Filled (%)', num: true },
      { label: 'Your Locks', num: true },
      { label: 'Open (%)', num: true },
    ],
    getRows: () =>
      (['ALL', 'A', 'B', 'C', 'D', 'E'] as const).map((s) => {
        const d = computeWaffle(s);
        return [s === 'ALL' ? 'All Electives' : `Slot ${s}`, `${d.filledPct} %`, String(d.mine), `${d.openPct} %`];
      }),
  });

  function applySegment(animateSeq = false): void {
    const d = computeWaffle(activeSeg);
    renderStat(d.openPct);

    cells.forEach((rect, idx) => {
      const delay = animateSeq && !REDUCED_MOTION ? idx * 5 : 0;
      const run = () => {
        if (idx < d.minePct) {
          rect.setAttribute('fill', 'var(--vermilion)');
          rect.setAttribute('stroke', 'var(--ink)');
        } else if (idx < d.minePct + d.peerPct) {
          rect.setAttribute('fill', 'var(--violet)');
          rect.setAttribute('stroke', 'var(--violet)');
        } else {
          rect.setAttribute('fill', 'var(--paper)');
          rect.setAttribute('stroke', 'var(--ink-3)');
        }
      };
      if (delay > 0) window.setTimeout(run, delay);
      else run();
    });

    hitG.innerHTML = '';
    const summaryHit = svg('rect', {
      x: 0,
      y: 0,
      width: gridSize,
      height: gridSize,
      fill: 'transparent',
      tabindex: 0,
      role: 'img',
      'aria-label': `${activeSeg === 'ALL' ? 'All electives' : `Slot ${activeSeg}`}: ${d.openPct} of 100 seats open, ${d.filledPct} filled`,
      style: 'cursor:pointer;',
    });
    const info: TooltipData = {
      cat: activeSeg === 'ALL' ? 'All Electives (18 courses)' : `Slot ${activeSeg}`,
      val: `${d.open} open (${d.openPct}%)`,
      sub: `${d.filled - d.mine} peer occupied · ${d.mine} locked by you`,
    };
    summaryHit.addEventListener('pointerenter', (e) => tooltip.show(summaryHit, info, e));
    summaryHit.addEventListener('pointermove', (e) => tooltip.show(summaryHit, info, e));
    summaryHit.addEventListener('pointerleave', tooltip.hide);
    summaryHit.addEventListener('focus', () => tooltip.show(summaryHit, info));
    summaryHit.addEventListener('blur', tooltip.hide);
    hitG.appendChild(summaryHit);

    legendDiv.innerHTML = '';
    [
      { label: `Your locks (${d.mine})`, style: 'background:var(--vermilion);border:1px solid var(--ink);width:12px;height:12px;' },
      { label: `Peer filled (${d.peerPct}%)`, style: 'background:var(--violet);border:1px solid var(--violet);width:12px;height:12px;' },
      { label: `Open (${d.openPct}%)`, style: 'background:var(--paper);border:1px solid var(--ink-3);width:12px;height:12px;' },
    ].forEach((item) => {
      legendDiv.appendChild(
        el('span', { class: 'hm-ramp-item' }, [
          el('span', { class: 'hm-ramp-box', style: item.style }),
          document.createTextNode(item.label),
        ])
      );
    });
  }

  document.querySelectorAll<HTMLButtonElement>('[data-waffle-slot]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeSeg = (btn.getAttribute('data-waffle-slot') as typeof activeSeg) || 'ALL';
      document.querySelectorAll('[data-waffle-slot]').forEach((b) =>
        b.setAttribute('aria-pressed', String(b === btn))
      );
      applySegment(true);
      capApi.refreshTable();
    });
  });

  applySegment(false);

  return {
    update: (nextCourses: Course[]) => {
      courses = nextCourses;
      applySegment(false);
      capApi.refreshTable();
    },
  };
}

// ── 5B. INTERACTIVE SLOT × METRIC OCCUPANCY HEATMAP (FIG. 05B) ──────────────

export function createOccupancyHeatmap(
  initialCourses: Course[],
  tooltip: TooltipController
): { update: (courses: Course[]) => void } {
  const host = document.getElementById('chart05b');
  const slider = document.getElementById('hmThreshold') as HTMLInputElement | null;
  const threshValEl = document.getElementById('hmThresholdVal');
  const liveCount = document.getElementById('hmLiveCount');

  if (!host) return { update: () => {} };

  let courses = initialCourses;
  let sortCol: number | null = null;
  let sortDir: 'asc' | 'desc' = 'desc';
  let threshold = 0;

  const cols = ['Avg Fill', 'Peak Course', 'Dept. Fill', 'Open Fill', 'Contention'];

  function binStyle(v: number): { bg: string; fg: string } {
    if (v >= 85) return { bg: 'var(--violet-600)', fg: 'var(--white)' };
    if (v >= 72) return { bg: 'var(--violet-500)', fg: 'var(--white)' };
    if (v >= 58) return { bg: 'var(--violet-400)', fg: 'var(--ink)' };
    if (v >= 42) return { bg: 'var(--violet-300)', fg: 'var(--ink)' };
    if (v >= 25) return { bg: 'var(--violet-200)', fg: 'var(--ink)' };
    return { bg: 'var(--violet-100)', fg: 'var(--ink)' };
  }

  function buildRows() {
    const rows = SLOTS.map((slot) => {
      const list = courses.filter((c) => c.slot === slot.id);
      const cap = list.reduce((s, c) => s + c.capacity, 0) || 1;
      const filled = list.reduce((s, c) => s + c.filled, 0);
      const avgFill = Math.round((filled / cap) * 100);
      const peak = Math.max(...list.map((c) => Math.round((c.filled / c.capacity) * 100)), 0);
      const dept = list.filter((c) => c.kind === 'departmental');
      const deptPct = dept.length
        ? Math.round((dept.reduce((s, c) => s + c.filled, 0) / dept.reduce((s, c) => s + c.capacity, 0)) * 100)
        : 0;
      const open = list.filter((c) => c.kind === 'open');
      const openPct = open.length
        ? Math.round((open.reduce((s, c) => s + c.filled, 0) / open.reduce((s, c) => s + c.capacity, 0)) * 100)
        : 0;
      const contention = Math.min(99, Math.round(avgFill * 0.55 + peak * 0.45));
      return {
        label: `${slot.label} · ${slot.days}`,
        vals: [avgFill, peak, deptPct, openPct, contention],
      };
    });

    if (sortCol !== null) {
      rows.sort((a, b) =>
        sortDir === 'desc' ? b.vals[sortCol!] - a.vals[sortCol!] : a.vals[sortCol!] - b.vals[sortCol!]
      );
    }
    return rows;
  }

  const capApi = renderFigureCaption('cap05b', {
    fig: 'FIG. 05B',
    caption: 'Live 5×5 slot contention heatmap updating automatically as seats are locked or dropped across Slots A–E.',
    cols: [{ label: 'Time Slot', num: false }, ...cols.map((c) => ({ label: `${c} (%)`, num: true }))],
    getRows: () => buildRows().map((r) => [r.label, ...r.vals.map((v) => `${v} %`)]),
  });

  function updateThresholdCount(): void {
    let count = 0;
    const btns = host!.querySelectorAll<HTMLButtonElement>('.hm-cell-btn');
    btns.forEach((b) => {
      const val = parseInt(b.textContent || '0', 10);
      const pass = val >= threshold;
      b.classList.toggle('is-below', !pass);
      if (pass) count++;
    });
    if (liveCount) liveCount.textContent = `${count} of ${btns.length} cells`;
  }

  function draw(): void {
    const rows = buildRows();
    const scrollWrap = el('div', { class: 'heatmap-scroll' });
    const table = el('table', { class: 'heatmap-table', role: 'grid', 'aria-label': 'Slot contention heatmap' });

    const thead = el(
      'thead',
      {},
      el('tr', {}, [
        el('th', { class: 'hm-sector-col', scope: 'col', text: 'Time Slot' }),
        ...cols.map((c, cIdx) => {
          const sorted = sortCol === cIdx;
          const ariaSort = sorted ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none';
          const btn = el('button', {
            type: 'button',
            class: 'sort-btn',
            html: `${c} <span aria-hidden="true">${sorted ? (sortDir === 'asc' ? '↑' : '↓') : '↕'}</span>`,
          });
          btn.addEventListener('click', () => {
            if (sortCol === cIdx) sortDir = sortDir === 'desc' ? 'asc' : 'desc';
            else {
              sortCol = cIdx;
              sortDir = 'desc';
            }
            draw();
            capApi.refreshTable();
          });
          return el('th', { scope: 'col', 'aria-sort': ariaSort, class: cIdx === 4 ? 'hm-global-col' : '' }, btn);
        }),
      ])
    );

    const cellMatrix: HTMLButtonElement[][] = [];
    const tbody = el(
      'tbody',
      {},
      rows.map((r, rIdx) => {
        const rowBtns: HTMLButtonElement[] = [];
        const tr = el('tr', {}, [
          el('th', { scope: 'row', class: 'hm-row-label', text: r.label }),
          ...r.vals.map((v, cIdx) => {
            const st = binStyle(v);
            const btn = el('button', {
              type: 'button',
              class: `hm-cell-btn${v < threshold ? ' is-below' : ''}`,
              style: `background:${st.bg};color:${st.fg};`,
              tabindex: rIdx === 0 && cIdx === 0 ? '0' : '-1',
              'aria-label': `${r.label}, ${cols[cIdx]}: ${v} percent`,
              text: `${v}`,
            });
            const info: TooltipData = {
              cat: `${r.label} · ${cols[cIdx]}`,
              val: `${v} %`,
              sub: cIdx === 4 ? 'Weighted contention index (Avg + Peak)' : 'Live occupancy across slot sections',
            };
            btn.addEventListener('pointerenter', (e) => {
              highlightCrosshair(rIdx, cIdx);
              tooltip.show(btn, info, e);
            });
            btn.addEventListener('pointermove', (e) => tooltip.show(btn, info, e));
            btn.addEventListener('pointerleave', () => {
              clearCrosshair();
              tooltip.hide();
            });
            btn.addEventListener('focus', () => {
              highlightCrosshair(rIdx, cIdx);
              tooltip.show(btn, info);
            });
            btn.addEventListener('blur', () => {
              clearCrosshair();
              tooltip.hide();
            });
            rowBtns.push(btn);
            return el('td', { class: cIdx === 4 ? 'hm-global-col' : '' }, btn);
          }),
        ]);
        cellMatrix.push(rowBtns);
        return tr;
      })
    );

    function highlightCrosshair(tr: number, tc: number): void {
      cellMatrix.forEach((row, rIdx) =>
        row.forEach((b, cIdx) => {
          b.classList.toggle('is-dim', rIdx !== tr && cIdx !== tc);
        })
      );
    }
    function clearCrosshair(): void {
      cellMatrix.forEach((row) => row.forEach((b) => b.classList.remove('is-dim')));
    }

    table.appendChild(thead);
    table.appendChild(tbody);
    scrollWrap.appendChild(table);
    host!.innerHTML = '';
    host!.appendChild(scrollWrap);
    updateThresholdCount();
  }

  if (slider) {
    slider.addEventListener('input', () => {
      threshold = parseInt(slider.value, 10);
      if (threshValEl) threshValEl.textContent = String(threshold);
      updateThresholdCount();
    });
  }

  draw();

  return {
    update: (nextCourses: Course[]) => {
      courses = nextCourses;
      draw();
      capApi.refreshTable();
    },
  };
}


export function downloadScheduleIcs(courses: Course[], rollNumber: string): void {
  const locked = courses.filter((c) => c.locked);
  const slotTimes: Record<string, { byday: string; dtstart: string; dtend: string }> = {
    A: { byday: 'MO,WE', dtstart: '20260112T090000', dtend: '20260112T103000' },
    B: { byday: 'MO,WE', dtstart: '20260112T110000', dtend: '20260112T123000' },
    C: { byday: 'TU,TH', dtstart: '20260113T090000', dtend: '20260113T103000' },
    D: { byday: 'TU,TH', dtstart: '20260113T110000', dtend: '20260113T123000' },
    E: { byday: 'FR', dtstart: '20260116T140000', dtend: '20260116T170000' },
  };
  const coreTimes: Record<string, { byday: string; dtstart: string; dtend: string }> = {
    CO102: { byday: 'MO,WE,FR', dtstart: '20260112T080000', dtend: '20260112T090000' },
    AM102: { byday: 'MO,TU,TH', dtstart: '20260112T130000', dtend: '20260112T140000' },
    EC102: { byday: 'TU,TH', dtstart: '20260113T140000', dtend: '20260113T153000' },
    ME106: { byday: 'WE', dtstart: '20260114T140000', dtend: '20260114T160000' },
    CS104: { byday: 'FR', dtstart: '20260116T100000', dtend: '20260116T120000' },
    HU102: { byday: 'TH', dtstart: '20260115T160000', dtend: '20260115T170000' },
  };
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//DTU SETU-ZERO//Spring 2026 Timetable//EN',
    'CALSCALE:GREGORIAN',
  ];
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  locked.forEach((c) => {
    const timing = c.kind === 'core' ? coreTimes[c.code] : slotTimes[c.slot];
    if (!timing) return;
    lines.push(
      'BEGIN:VEVENT',
      `UID:${c.code}-${rollNumber.replace(/[^A-Z0-9]/gi, '')}@dtu-setu-zero`,
      `DTSTAMP:${stamp}`,
      `DTSTART;TZID=Asia/Kolkata:${timing.dtstart}`,
      `DTEND;TZID=Asia/Kolkata:${timing.dtend}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${timing.byday};COUNT=16`,
      `SUMMARY:${c.code} - ${c.title} (${c.credits} cr)`,
      `LOCATION:${c.room}, Delhi Technological University`,
      `DESCRIPTION:Faculty: ${c.faculty} | Slot: ${c.slot} | Roll: ${rollNumber}`,
      'END:VEVENT'
    );
  });
  lines.push('END:VCALENDAR');
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `DTU_Timetable_${rollNumber.replace(/[^A-Z0-9]/gi, '_')}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ── 6. WEEKLY SLOT TIMETABLE + 24-COURSE LEDGER & CSV EXPORT ────────────────

export function createScheduleLedger(
  initialCourses: Course[],
  getRollNumber: () => string
): { update: (courses: Course[]) => void } {
  const timetableHost = document.getElementById('slotTimetable');
  const tableHost = document.getElementById('chart06b');
  const searchInput = document.getElementById('ledgerSearch') as HTMLInputElement | null;
  const countEl = document.getElementById('ledgerCount');
  const csvBtn = document.getElementById('downloadCsvBtn');

  let courses = initialCourses;
  let filterMode: 'all' | 'core' | 'electives' | 'registered' = 'all';
  let searchQuery = '';
  let sortCol: 'code' | 'title' | 'slot' | 'credits' | 'filledPct' | 'seatsLeft' = 'slot';
  let sortDir: 'asc' | 'desc' = 'asc';

  function renderTimetable(): void {
    if (!timetableHost) return;
    timetableHost.innerHTML = '';

    SLOTS.forEach((slot) => {
      const locked = courses.find((c) => c.slot === slot.id && c.locked);
      const cell = el('div', { class: `slot-board-cell ${locked ? 'is-locked' : ''}` }, [
        el('div', { class: 'slot-board-head' }, [
          el('strong', { text: slot.label }),
          el('span', { class: 'mono-meta', text: `${slot.days} · ${slot.time}` }),
        ]),
        locked
          ? el('div', { class: 'slot-board-course' }, [
              el('span', { class: 'slot-board-code num', text: `${locked.code} · ${locked.credits} cr` }),
              el('span', { class: 'slot-board-title', text: locked.title }),
              el('span', { class: 'mono-meta', text: `${locked.room} · Seat #${(locked.mySeatIndex ?? locked.filled - 1) + 1}` }),
            ])
          : el('div', { class: 'slot-board-empty', text: 'Open slot — no elective locked' }),
      ]);
      timetableHost.appendChild(cell);
    });
  }

  function getFilteredSorted(): Course[] {
    const q = searchQuery.trim().toLowerCase();
    return courses
      .filter((c) => {
        if (filterMode === 'core') return c.kind === 'core';
        if (filterMode === 'electives') return c.kind !== 'core';
        if (filterMode === 'registered') return c.locked;
        return true;
      })
      .filter((c) => {
        if (!q) return true;
        return `${c.code} ${c.title} ${c.department} ${c.slot} ${c.faculty}`.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortCol === 'filledPct') {
          cmp = a.filled / a.capacity - b.filled / b.capacity;
        } else if (sortCol === 'seatsLeft') {
          cmp = (a.capacity - a.filled) - (b.capacity - b.filled);
        } else if (sortCol === 'credits') {
          cmp = a.credits - b.credits;
        } else {
          cmp = String(a[sortCol]).localeCompare(String(b[sortCol]));
        }
        return sortDir === 'asc' ? cmp : -cmp;
      });
  }

  const cols: Array<{ key: 'code' | 'title' | 'slot' | 'credits' | 'filledPct' | 'seatsLeft'; label: string; num: boolean }> = [
    { key: 'code', label: 'Code', num: false },
    { key: 'title', label: 'Course Title & Faculty', num: false },
    { key: 'slot', label: 'Slot', num: false },
    { key: 'credits', label: 'Credits', num: true },
    { key: 'filledPct', label: 'Seat Fill', num: true },
    { key: 'seatsLeft', label: 'Open', num: true },
  ];

  function renderTable(): void {
    if (!tableHost) return;
    const rows = getFilteredSorted();
    if (countEl) {
      const regCount = courses.filter((c) => c.locked).length;
      countEl.textContent = `Showing ${rows.length} of ${courses.length} DTU courses · ${regCount} currently on your registration slip`;
    }

    const thead = el(
      'thead',
      {},
      el('tr', {}, [
        ...cols.map((c) => {
          const isSorted = sortCol === c.key;
          const ariaSort = isSorted ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none';
          const btn = el('button', {
            type: 'button',
            class: 'sort-btn',
            html: `${c.label} <span aria-hidden="true">${isSorted ? (sortDir === 'asc' ? '↑' : '↓') : '↕'}</span>`,
          });
          btn.addEventListener('click', () => {
            if (sortCol === c.key) sortDir = sortDir === 'desc' ? 'asc' : 'desc';
            else {
              sortCol = c.key;
              sortDir = c.num ? 'desc' : 'asc';
            }
            renderTable();
          });
          return el('th', { class: c.num ? 'is-num' : '', scope: 'col', 'aria-sort': ariaSort }, btn);
        }),
        el('th', { scope: 'col', text: 'Status' }),
      ])
    );

    const tbody = el(
      'tbody',
      {},
      rows.map((c) => {
        const pct = Math.round((c.filled / c.capacity) * 100);
        const open = Math.max(0, c.capacity - c.filled);
        const statusText =
          c.kind === 'core'
            ? 'Core · Pre-allotted'
            : c.locked
              ? `Locked · Seat #${(c.mySeatIndex ?? c.filled - 1) + 1}`
              : open === 0
                ? 'Full'
                : 'Available';

        return el('tr', { class: c.locked ? 'ledger-row--locked' : '' }, [
          el('td', { class: 'mono-meta', style: 'color:var(--ink);font-weight:500;', text: c.code }),
          el('td', {}, [
            el('div', { style: 'font-weight:500;color:var(--ink);', text: c.title }),
            el('div', { class: 'mono-meta', text: `${c.department} · ${c.faculty} · ${c.schedule}` }),
          ]),
          el('td', { class: 'mono-meta', style: 'color:var(--ink);', text: c.slot === 'CORE' ? 'Core' : `Slot ${c.slot}` }),
          el('td', { class: 'is-num', text: `${c.credits} cr` }),
          el(
            'td',
            { class: 'is-num' },
            el('span', { class: 'inline-bar-cell' }, [
              el(
                'span',
                { class: 'inline-bar-track', 'aria-hidden': 'true' },
                el('span', {
                  class: 'inline-bar-fill',
                  style: `width:${pct}%;background:${c.locked ? 'var(--vermilion)' : 'var(--violet)'};`,
                })
              ),
              el('span', { text: `${c.filled}/${c.capacity}` }),
            ])
          ),
          el('td', { class: 'is-num', text: c.kind === 'core' ? '—' : String(open) }),
          el('td', {
            style: `font-weight:500;color:${c.locked ? (c.kind === 'core' ? 'var(--violet-ink)' : 'var(--vermilion-ink)') : 'var(--ink-2)'};`,
            text: statusText,
          }),
        ]);
      })
    );

    tableHost.innerHTML = '';
    tableHost.appendChild(
      el('div', { class: 'market-table-scroll' }, el('table', { class: 'data-table' }, [thead, tbody]))
    );
  }

  document.querySelectorAll<HTMLButtonElement>('[data-ledger-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      filterMode = (btn.getAttribute('data-ledger-filter') as typeof filterMode) || 'all';
      document.querySelectorAll('[data-ledger-filter]').forEach((b) =>
        b.setAttribute('aria-pressed', String(b === btn))
      );
      renderTable();
    });
  });

  if (searchInput) {
    searchInput.addEventListener('input', () => {
      searchQuery = searchInput.value;
      renderTable();
    });
  }

  if (csvBtn) {
    csvBtn.addEventListener('click', () => {
      const rows = getFilteredSorted();
      const header = ['Code', 'Title', 'Type', 'Department', 'Slot', 'Schedule', 'Credits', 'Filled', 'Capacity', 'Status'];
      const csvLines = [
        header.join(','),
        ...rows.map((c) =>
          [
            c.code,
            `"${c.title.replace(/"/g, '""')}"`,
            c.kind,
            `"${c.department}"`,
            c.slot,
            `"${c.schedule}"`,
            c.credits,
            c.filled,
            c.capacity,
            c.kind === 'core' ? 'Core Pre-allotted' : c.locked ? 'Locked' : 'Available',
          ].join(',')
        ),
      ];
      const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `dtu-setu-zero-${getRollNumber().replace(/\//g, '-')}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  renderTimetable();
  renderTable();

  return {
    update: (nextCourses: Course[]) => {
      courses = nextCourses;
      renderTimetable();
      renderTable();
    },
  };
}
