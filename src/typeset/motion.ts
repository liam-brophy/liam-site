import { prepareWithSegments } from '@chenglou/pretext';
import { flow, type FlowOptions, type FlowParagraph } from './layout';
import type { PreparedParagraph } from './prepare';
import type { Column, Rect } from './types';

/**
 * Word motion for the typeset bio.
 *
 * At rest the bio is the set lines Typeset renders. The moment anything moves,
 * every word is lifted into a motion layer: one element per word (or per part
 * of a hyphenated word), each a body with a position, velocity and spin. When
 * every body is back home, the motion layer goes away and the set lines show
 * again; homes are measured from those lines, so the swap is invisible.
 *
 * Home is a cache that lasts only while the text is displaced: it is read from
 * the set lines (still laid out underneath, just hidden), and read again if a
 * setting changes mid-flight, in which case everything hurries to the new home.
 */

export interface FragmentSpec {
  /** `${para}:${word}:${part}`, or 'drop' for the drop cap. */
  key: string;
  /** `${para}:${word}`; every part of a hyphenated word shares it. */
  word: string;
  text: string;
  /** Ends in a soft-hyphen break: carries a '-' that hides when the word is whole. */
  hyphen: boolean;
  link: boolean;
  grab: boolean;
  drop: boolean;
  /** Home, in frame px: where the set line paints it. */
  x: number;
  y: number;
  w: number;
  h: number;
  hyphenWidth: number;
  /** Distance from the start of its word when the word is set whole. */
  joined: number;
}

/** What the engine needs to re-set the text around a dragged word. */
export interface MotionContext {
  paragraphs: PreparedParagraph[];
  columns: Column[];
  frameHeight: number;
  flowOptions: FlowOptions;
  justify: boolean;
  font: string;
  letterSpacing: number;
  bodySize: number;
  lineHeight: number;
}

type Mode = 'rest' | 'flow' | 'assemble' | 'explode' | 'gravity' | 'float';

interface Body {
  spec: FragmentSpec;
  /** Reading order, for the staggered return. */
  order: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  vr: number;
  /** The line box is taller than the ink; collisions use the ink. */
  inset: number;
  delay: number;
  /** Inside the window, so the walls apply (words start below the fold too). */
  walled: boolean;
  landed: boolean;
  resting: boolean;
  restY: number;
  /** Started past the floor: falls out of sight instead of landing. */
  lost: boolean;
  /** Where gravity will lay it to rest: planned before anything falls. */
  slotX: number;
  /** Its slot is above where it starts (the pile is that high): it climbs instead of falling. */
  climb: boolean;
  startY: number;
  phase: number;
}

interface FlowPara extends FlowParagraph {
  /** Offset in `text` where each word starts → that word's index in the bio. */
  wordAt: Map<number, number>;
  /** Width the word joiners add to a segment (only under tracking), to take back out. */
  joinerWidth: Map<number, number>;
}

/** U+2060 WORD JOINER: zero width, forbids a break on either side. */
const JOINER = '\u2060';

interface Ground {
  bins: Float32Array;
  x0: number;
  dir: 1 | -1;
}

const BIN = 3;
const GRAVITY = 2600;
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * One step of a critically damped spring, integrated exactly, so it is
 * stable at any frame rate and never overshoots.
 */
function spring(x: number, v: number, target: number, omega: number, dt: number): [number, number] {
  const dx = x - target;
  const temp = (v + omega * dx) * dt;
  const e = Math.exp(-omega * dt);
  return [target + (dx + temp) * e, (v - omega * temp) * e];
}

/** Index of the segment containing UTF-16 offset `off`. */
function segmentAt(starts: number[], off: number): number {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= off) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/**
 * The bio as it is set while a word is being dragged: without that word, and
 * without hyphenation, so a word never splits differently from its home and
 * each one has a single place to go.
 */
function buildFlowParas(ctx: MotionContext, skip: { para: number; word: number } | null): FlowPara[] {
  const measure = (text: string) => {
    const p = prepareWithSegments(text, ctx.font, { letterSpacing: ctx.letterSpacing });
    let w = 0;
    for (let i = 0; i < p.widths.length; i++) w += p.widths[i];
    return w;
  };
  return ctx.paragraphs.map((p, pi) => {
    const words = p.text.split('\u00AD').join('').split(' ');
    let text = '';
    const wordAt = new Map<number, number>();
    words.forEach((w, wi) => {
      if (skip && skip.para === pi && skip.word === wi) return;
      if (text) text += ' ';
      wordAt.set(text.length, wi);
      // A word travels as one piece, so it must not break at a dash or slash here either.
      text += w.replace(/[\u2014\u2013/-]/g, (c) => JOINER + c + JOINER);
    });
    const prepared = prepareWithSegments(text, ctx.font, { letterSpacing: ctx.letterSpacing });
    const segStarts: number[] = [];
    const joinerWidth = new Map<number, number>();
    let o = 0;
    prepared.segments.forEach((seg, i) => {
      segStarts.push(o);
      o += seg.length;
      if (ctx.letterSpacing && seg.includes(JOINER)) {
        joinerWidth.set(i, prepared.widths[i] - measure(seg.split(JOINER).join('')));
      }
    });
    return { text, prepared, segStarts, wordAt, joinerWidth };
  });
}

export class MotionEngine {
  private ctx: MotionContext | null = null;
  private frame: HTMLElement | null = null;
  private readonly onSpecs: (specs: FragmentSpec[] | null) => void;

  private bodies: Body[] = [];
  private fallOrder: Body[] = [];
  private els = new Map<string, HTMLElement>();
  private mode: Mode = 'rest';
  private raf = 0;
  private last = 0;
  private assembleAt = Infinity;
  private assembleStart = 0;
  private fast = false;
  private settled = false;

  private pending: { id: number; x: number; y: number } | null = null;
  private drag: { id: number; dx: number; dy: number } | null = null;
  /** Where the grabbed word sits (frame px) while the text flows around it. */
  private hold: { x: number; y: number } | null = null;
  private grabWidth = 0;
  private flowParas: FlowPara[] | null = null;
  private targets: Map<string, { x: number; y: number }> | null = null;
  private targetRect: Rect | null = null;

  private bounds = { x0: 0, y0: 0, x1: 0, y1: 0 };
  private ground: Ground | null = null;

  constructor(onSpecs: (specs: FragmentSpec[] | null) => void) {
    this.onSpecs = onSpecs;
  }

  get active() {
    return this.mode !== 'rest';
  }

  get dragging() {
    return this.drag !== null;
  }

  setFrame(el: HTMLElement | null) {
    this.frame = el;
  }

  setContext(ctx: MotionContext) {
    const prev = this.ctx;
    if (!prev || prev.paragraphs !== ctx.paragraphs || prev.font !== ctx.font || prev.letterSpacing !== ctx.letterSpacing) {
      this.flowParas = null;
    }
    if (prev !== ctx) this.targetRect = null;
    this.ctx = ctx;
  }

  /** The motion layer's elements, once React has rendered them. */
  attach(els: Map<string, HTMLElement>) {
    this.els = els;
    this.writeJoined();
    this.write();
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.endDrag();
  }

  /* ------------------------------------------------------------ triggers */

  /** Pointer down on the grabbable word. Dragging starts after a few px of travel. */
  grabDown(e: PointerEvent) {
    if (e.button !== 0 || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
    e.preventDefault();
    this.endDrag();
    this.pending = { id: e.pointerId, x: e.clientX, y: e.clientY };
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onUp);
  }

  /** Blow up from a point on screen. */
  explodeAt(clientX: number, clientY: number) {
    if (!this.frame) return;
    const fr = this.frame.getBoundingClientRect();
    this.explode(clientX - fr.left, clientY - fr.top);
  }

  /** Blow up from the grabbable word. */
  explodeFromWord() {
    if (!this.frame) return;
    const grab = this.bodies.filter((b) => b.spec.grab);
    if (grab.length) {
      const b = grab[0];
      this.explode(b.x - b.spec.joined + this.grabWidthOf() / 2, b.y + b.spec.h / 2);
      return;
    }
    const el = this.frame.querySelector('[data-set] [data-grab]');
    if (!el) return;
    const r = el.getBoundingClientRect();
    this.explodeAt(r.left + r.width / 2, r.top + r.height / 2);
  }

  /** Blow up from the middle of the visible window. */
  explodeCenter() {
    this.explodeAt(document.documentElement.clientWidth / 2, window.innerHeight / 2);
  }

  explode(ox: number, oy: number) {
    if (reducedMotion() || !this.activate()) return;
    this.setMode('explode');
    for (const b of this.bodies) {
      const cx = b.x + b.spec.w / 2;
      const cy = b.y + b.spec.h / 2;
      let dx = cx - ox;
      let dy = cy - oy;
      let d = Math.hypot(dx, dy);
      if (d < 1) {
        const a = rand(0, Math.PI * 2);
        dx = Math.cos(a);
        dy = Math.sin(a);
        d = 1;
      }
      const j = rand(-0.4, 0.4);
      const ux = (dx * Math.cos(j) - dy * Math.sin(j)) / d;
      const uy = (dx * Math.sin(j) + dy * Math.cos(j)) / d;
      const speed = (1500 / (1 + d / 160) + 140) * rand(0.6, 1.25);
      b.vx += ux * speed;
      b.vy += uy * speed - rand(0, 160);
      b.vr += rand(-1, 1) * (speed / 110);
    }
    this.assembleAt = performance.now() + 2800;
  }

  /**
   * Drop the gravity: everything falls to the bottom of the window (dir 1)
   * or the top (dir -1) and piles up.
   *
   * The pile is planned before anything moves. Lowest word first, each takes
   * the deepest spot it fits anywhere across the window, less a small charge
   * for how far it has to drift sideways to get there; then it falls with
   * just the sideways speed that lands it in that spot. Planned slots mean no
   * two words ever race for the same gap, so the pile settles level.
   */
  gravity(dir: 1 | -1 = 1) {
    if (reducedMotion() || !this.activate()) return;
    this.setMode('gravity');
    this.updateBounds();
    const { x0, x1, y0, y1 } = this.bounds;
    const floor = dir > 0 ? y1 : y0;
    const g: Ground = { bins: new Float32Array(Math.ceil((x1 - x0) / BIN) + 1).fill(floor), x0, dir };
    this.ground = g;
    this.fallOrder = [...this.bodies].sort((a, b) => dir * (this.lead(b, dir) - this.lead(a, dir)));

    for (const b of this.fallOrder) {
      b.landed = false;
      b.resting = false;
      b.climb = false;
      b.startY = b.y;
      b.vr += rand(-1.2, 1.2);
      b.lost = dir * (this.lead(b, dir) - floor) > 0;
      if (b.lost) {
        b.vx += rand(-60, 60);
        continue;
      }

      const w = b.spec.w;
      const leadOffset = dir > 0 ? b.spec.h - b.inset : b.inset;
      let slot = b.x;
      let best = -Infinity;
      for (let x = x0; x <= x1 - w; x += BIN) {
        const score = dir * this.surfaceAt(g, x, w) - 0.35 * Math.abs(x - b.x);
        if (score > best) {
          best = score;
          slot = x;
        }
      }
      b.slotX = slot;
      b.restY = this.surfaceAt(g, slot, w) - leadOffset;
      const trail = dir > 0 ? b.restY + b.inset : b.restY + b.spec.h - b.inset;
      for (let i = this.bin(g, slot), i1 = this.bin(g, slot + w); i <= i1; i++) {
        g.bins[i] = dir > 0 ? Math.min(g.bins[i], trail) : Math.max(g.bins[i], trail);
      }

      // Fall with a little hop, drifting sideways just enough to land on the slot.
      b.vy = dir > 0 ? rand(-110, 0) : rand(0, 110);
      const drop = dir * (b.restY - b.y);
      if (drop <= 0) {
        b.climb = true;
        continue;
      }
      const t = Math.max(0.15, (-dir * b.vy + Math.sqrt(b.vy * b.vy + 2 * GRAVITY * drop)) / GRAVITY);
      b.vx = (slot - b.x) / t;
    }
    this.settled = false;
    this.assembleAt = Infinity;
  }

  /** Free float: zero gravity, every word drifting slowly away from the rest. */
  float() {
    if (reducedMotion() || !this.activate()) return;
    this.setMode('float');
    let cx = 0;
    let cy = 0;
    for (const b of this.bodies) {
      cx += b.x + b.spec.w / 2;
      cy += b.y + b.spec.h / 2;
    }
    cx /= this.bodies.length;
    cy /= this.bodies.length;
    for (const b of this.bodies) {
      const dx = b.x + b.spec.w / 2 - cx;
      const dy = b.y + b.spec.h / 2 - cy;
      const d = Math.hypot(dx, dy) || 1;
      const s = rand(6, 22);
      b.vx = b.vx * 0.3 + (dx / d) * s + rand(-8, 8);
      b.vy = b.vy * 0.3 + (dy / d) * s + rand(-8, 8);
      b.vr = rand(-0.22, 0.22);
    }
    this.assembleAt = performance.now() + 14000;
  }

  /** Send every word home. `fast` is for when the home itself just changed. */
  assemble(fast = false) {
    if (this.mode === 'rest') return;
    if (this.mode === 'assemble' && (this.fast || !fast)) return;
    this.endDrag();
    this.hold = null;
    this.setMode('assemble');
    this.fast = fast;
    this.assembleStart = performance.now();
    const n = this.bodies.length;
    for (const b of this.bodies) b.delay = fast ? 0 : (b.order / n) * 0.5;
    if (reducedMotion()) this.finish();
  }

  /**
   * The settings changed while words were displaced. The set lines underneath
   * already show the new settings: read the new homes from them, carry every
   * word over from where it is, and hurry home.
   */
  rehome() {
    if (this.mode === 'rest' || !this.frame || !this.ctx) return;
    const specs = this.measure();
    if (!specs.length) return this.finish();
    const byKey = new Map(this.bodies.map((b) => [b.spec.key, b]));
    const byWord = new Map<string, Body>();
    for (const b of this.bodies) if (!byWord.has(b.spec.word)) byWord.set(b.spec.word, b);
    this.bodies = specs.map((s, i) => {
      const prev = byKey.get(s.key) ?? byWord.get(s.word);
      const b = this.makeBody(s, i, prev ? prev.x - prev.spec.joined + s.joined : s.x, prev ? prev.y : s.y);
      if (prev) {
        b.vx = prev.vx;
        b.vy = prev.vy;
        b.r = prev.r;
        b.vr = prev.vr;
      }
      return b;
    });
    this.onSpecs(specs);
    this.mode = 'flow'; // so assemble() below always restarts, now fast
    this.assemble(true);
  }

  /* ------------------------------------------------------------- set-up */

  /** Read every word's home from the set lines. */
  private measure(): FragmentSpec[] {
    const frame = this.frame!;
    const lh = this.ctx!.lineHeight;
    const fr = frame.getBoundingClientRect();
    const specs: FragmentSpec[] = [];

    const drop = frame.querySelector<HTMLElement>('[data-set] [data-drop]');
    if (drop) {
      const r = drop.getBoundingClientRect();
      specs.push({
        key: 'drop',
        word: 'drop',
        text: drop.textContent ?? '',
        hyphen: false,
        link: false,
        grab: false,
        drop: true,
        x: r.left - fr.left,
        y: r.top - fr.top,
        w: r.width,
        h: r.height,
        hyphenWidth: 0,
        joined: 0,
      });
    }

    const parts = new Map<string, number>();
    const widths = new Map<string, number>();
    for (const el of frame.querySelectorAll<HTMLElement>('[data-set] [data-w]')) {
      const word = el.dataset.w!;
      const r = el.getBoundingClientRect();
      const hy = el.querySelector('[data-hy]');
      const hyphenWidth = hy ? hy.getBoundingClientRect().width : 0;
      const part = parts.get(word) ?? 0;
      const joined = widths.get(word) ?? 0;
      parts.set(word, part + 1);
      widths.set(word, joined + r.width - hyphenWidth);
      const text = el.textContent ?? '';
      const line = el.closest<HTMLElement>('[data-y]');
      specs.push({
        key: `${word}:${part}`,
        word,
        text: hy ? text.slice(0, -1) : text,
        hyphen: !!hy,
        link: !!el.closest('a'),
        grab: el.hasAttribute('data-grab'),
        drop: false,
        x: r.left - fr.left,
        y: line ? Number(line.dataset.y) : r.top - fr.top,
        w: r.width,
        h: lh,
        hyphenWidth,
        joined,
      });
    }
    return specs;
  }

  private makeBody(spec: FragmentSpec, order: number, x: number, y: number): Body {
    const ink = spec.drop ? spec.h * 0.64 : Math.min(spec.h, this.ctx!.bodySize * 1.1);
    return {
      spec,
      order,
      x,
      y,
      vx: 0,
      vy: 0,
      r: 0,
      vr: 0,
      inset: (spec.h - ink) / 2,
      delay: 0,
      walled: false,
      landed: false,
      resting: false,
      restY: 0,
      lost: false,
      slotX: x,
      climb: false,
      startY: y,
      phase: Math.random() * Math.PI * 2,
    };
  }

  /** Lift the words off the set lines, if they aren't already. */
  private activate(): boolean {
    if (this.mode !== 'rest') return true;
    if (!this.frame || !this.ctx) return false;
    const specs = this.measure();
    if (!specs.length) return false;
    this.bodies = specs.map((s, i) => this.makeBody(s, i, s.x, s.y));
    this.mode = 'assemble';
    this.onSpecs(specs);
    this.last = performance.now();
    if (!this.raf) this.raf = requestAnimationFrame(this.tick);
    return true;
  }

  private setMode(mode: Mode) {
    if (mode !== 'flow') {
      this.endDrag();
      this.hold = null;
    }
    this.updateBounds();
    for (const b of this.bodies) {
      const { x0, y0, x1, y1 } = this.bounds;
      b.walled = b.x >= x0 && b.x + b.spec.w <= x1 && b.y + b.inset >= y0 && b.y + b.spec.h - b.inset <= y1;
    }
    this.mode = mode;
    if (mode !== 'gravity') this.ground = null;
    this.writeJoined();
  }

  /** Finished: snap home and hand the page back to the set lines. */
  private finish() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    for (const b of this.bodies) {
      b.x = b.spec.x;
      b.y = b.spec.y;
      b.r = 0;
    }
    this.write();
    this.mode = 'rest';
    this.bodies = [];
    this.fallOrder = [];
    this.targets = null;
    this.targetRect = null;
    this.hold = null;
    this.ground = null;
    this.onSpecs(null);
  }

  /* -------------------------------------------------------------- drag */

  private onMove = (e: PointerEvent) => {
    if (this.pending && e.pointerId === this.pending.id && !this.drag) {
      if (Math.hypot(e.clientX - this.pending.x, e.clientY - this.pending.y) < 4) return;
      this.beginDrag();
    }
    if (this.drag && e.pointerId === this.drag.id && this.frame) {
      const fr = this.frame.getBoundingClientRect();
      const { x0, y0, x1, y1 } = this.bounds;
      const lh = this.ctx!.lineHeight;
      this.hold = {
        x: Math.min(Math.max(e.clientX - fr.left - this.drag.dx, x0), x1 - this.grabWidth),
        y: Math.min(Math.max(e.clientY - fr.top - this.drag.dy, y0), y1 - lh),
      };
    }
  };

  private onUp = (e: PointerEvent) => {
    if (this.pending && e.pointerId !== this.pending.id) return;
    const wasDragging = this.drag !== null;
    this.endDrag();
    // Left alone for a moment, the type re-sets itself.
    if (wasDragging) this.assembleAt = performance.now() + 1500;
  };

  private beginDrag() {
    const start = this.pending;
    if (!start || !this.frame || !this.activate()) return;
    const grab = this.bodies.find((b) => b.spec.grab);
    if (!grab) return;
    const fr = this.frame.getBoundingClientRect();
    const wordX = grab.x - grab.spec.joined;
    this.grabWidth = this.grabWidthOf();
    this.setMode('flow');
    this.drag = { id: start.id, dx: start.x - fr.left - wordX, dy: start.y - fr.top - grab.y };
    this.hold = { x: wordX, y: grab.y };
    this.assembleAt = Infinity;
    document.documentElement.classList.add('typeset-grabbing');
  }

  private endDrag() {
    this.pending = null;
    this.drag = null;
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onUp);
    document.documentElement.classList.remove('typeset-grabbing');
  }

  private grabWidthOf() {
    return this.bodies.filter((b) => b.spec.grab).reduce((w, b) => w + b.spec.w - b.spec.hyphenWidth, 0);
  }

  private grabWord(): { para: number; word: number } | null {
    const paras = this.ctx!.paragraphs;
    for (let i = 0; i < paras.length; i++) {
      const g = paras[i].grab;
      if (g) return { para: i, word: paras[i].spaceBefore[g.start] };
    }
    return null;
  }

  /** The space the held word keeps clear: its ink, plus a little air. */
  private holdRect(): Rect {
    const ctx = this.ctx!;
    const hold = this.hold!;
    const inset = Math.max(0, (ctx.lineHeight - ctx.bodySize * 1.15) / 2);
    const gx = ctx.bodySize * 0.5;
    const gy = ctx.bodySize * 0.1;
    return {
      x: hold.x - gx,
      y: hold.y + inset - gy,
      w: this.grabWidth + gx * 2,
      h: ctx.lineHeight - inset * 2 + gy * 2,
    };
  }

  /**
   * Re-set the bio around the held word and return where each word starts.
   * A full pretext flow is arithmetic over cached widths, cheap enough to run
   * on every frame the word moves.
   */
  private computeTargets(rect: Rect) {
    const ctx = this.ctx!;
    this.flowParas ??= buildFlowParas(ctx, this.grabWord());
    const paras = this.flowParas;
    const opts: FlowOptions = {
      ...ctx.flowOptions,
      exclusions: [...ctx.flowOptions.exclusions, rect],
      unboundedLast: true,
    };
    const { lines } = flow(paras, ctx.columns, ctx.frameHeight, opts, true);
    const out = new Map<string, { x: number; y: number }>();
    for (const line of lines) {
      const fp = paras[line.para];
      const { segments, kinds, widths } = fp.prepared;
      const segs: number[] = [];
      for (let i = segmentAt(fp.segStarts, line.start); i < segments.length && fp.segStarts[i] < line.end; i++) {
        segs.push(i);
      }
      while (segs.length && kinds[segs[segs.length - 1]] === 'space') segs.pop();
      const spaces = segs.reduce((n, i) => n + (kinds[i] === 'space' ? 1 : 0), 0);
      const joiners = segs.reduce((n, i) => n + (fp.joinerWidth.get(i) ?? 0), 0);
      const natural = line.natural - joiners;
      const extra = ctx.justify && !line.lastOfParagraph && spaces > 0 ? (line.width - natural) / spaces : 0;
      let x = line.x;
      for (const i of segs) {
        const word = fp.wordAt.get(fp.segStarts[i]);
        if (word !== undefined) out.set(`${line.para}:${word}`, { x, y: line.y });
        x += widths[i] - (fp.joinerWidth.get(i) ?? 0) + (kinds[i] === 'space' ? extra : 0);
      }
    }
    return out;
  }

  /* -------------------------------------------------------------- loop */

  private tick = (t: number) => {
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min(1 / 30, Math.max(0, (t - this.last) / 1000));
    this.last = t;
    if (!this.frame || !this.ctx) return;
    this.updateBounds();
    switch (this.mode) {
      case 'flow':
        this.stepFlow(dt, t);
        break;
      case 'assemble':
        this.stepAssemble(dt, t);
        break;
      case 'explode':
        this.stepFree(dt, t, false);
        break;
      case 'float':
        this.stepFree(dt, t, true);
        break;
      case 'gravity':
        this.stepGravity(dt, t);
        break;
    }
    if (this.mode !== 'rest') this.write();
  };

  private updateBounds() {
    if (!this.frame) return;
    const fr = this.frame.getBoundingClientRect();
    this.bounds = {
      x0: -fr.left,
      y0: -fr.top,
      x1: document.documentElement.clientWidth - fr.left,
      y1: window.innerHeight - fr.top,
    };
  }

  private springTo(b: Body, tx: number, ty: number, omega: number, dt: number) {
    if (reducedMotion()) {
      b.x = tx;
      b.y = ty;
      b.vx = b.vy = b.r = b.vr = 0;
      return;
    }
    [b.x, b.vx] = spring(b.x, b.vx, tx, omega, dt);
    [b.y, b.vy] = spring(b.y, b.vy, ty, omega, dt);
    [b.r, b.vr] = spring(b.r, b.vr, 0, omega, dt);
  }

  private stepFlow(dt: number, t: number) {
    const hold = this.hold;
    if (hold) {
      const rect = this.holdRect();
      const moved = this.targetRect ? Math.abs(rect.x - this.targetRect.x) + Math.abs(rect.y - this.targetRect.y) : Infinity;
      if (moved > 0.5) {
        this.targets = this.computeTargets(rect);
        this.targetRect = rect;
      }
    }
    for (const b of this.bodies) {
      if (b.spec.grab && hold) {
        b.x = hold.x + b.spec.joined;
        b.y = hold.y;
        b.vx = b.vy = 0;
        [b.r, b.vr] = spring(b.r, b.vr, 0, 20, dt);
        continue;
      }
      const target = b.spec.drop ? null : this.targets?.get(b.spec.word);
      if (target) this.springTo(b, target.x + b.spec.joined, target.y, 16, dt);
      else this.springTo(b, b.spec.x, b.spec.y, 16, dt);
    }
    if (!this.drag && t >= this.assembleAt) this.assemble();
  }

  private stepAssemble(dt: number, t: number) {
    const omega = this.fast ? 34 : 10;
    const elapsed = (t - this.assembleStart) / 1000;
    let done = true;
    for (const b of this.bodies) {
      if (elapsed < b.delay) {
        // Waiting its turn: coast to a stop.
        const k = Math.exp(-5 * dt);
        b.vx *= k;
        b.vy *= k;
        b.vr *= k;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.r += b.vr * dt;
        done = false;
        continue;
      }
      this.springTo(b, b.spec.x, b.spec.y, omega, dt);
      if (
        Math.abs(b.x - b.spec.x) > 0.15 ||
        Math.abs(b.y - b.spec.y) > 0.15 ||
        Math.abs(b.vx) + Math.abs(b.vy) > 2 ||
        Math.abs(b.r) > 0.002
      ) {
        done = false;
      }
    }
    if (done) this.finish();
  }

  private stepFree(dt: number, t: number, floating: boolean) {
    const { x0, y0, x1, y1 } = this.bounds;
    const k = Math.exp(-(floating ? 0.08 : 1.7) * dt);
    const s = t / 1000;
    for (const b of this.bodies) {
      if (floating) {
        // A slow, smooth wander, and a soft push back from the window edges.
        b.vx += Math.sin(s * 0.7 + b.phase) * 7 * dt;
        b.vy += Math.cos(s * 0.53 + b.phase * 1.3) * 7 * dt;
        if (b.walled) {
          if (b.x < x0 + 12) b.vx += 40 * dt;
          if (b.x + b.spec.w > x1 - 12) b.vx -= 40 * dt;
          if (b.y < y0 + 12) b.vy += 40 * dt;
          if (b.y + b.spec.h > y1 - 12) b.vy -= 40 * dt;
        }
      } else {
        b.vr *= k;
      }
      b.vx *= k;
      b.vy *= k;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.r += b.vr * dt;
      if (!floating) this.bounce(b);
    }
    if (t >= this.assembleAt) this.assemble();
  }

  /** Keep a word inside the window once it is in it. */
  private bounce(b: Body) {
    const { x0, y0, x1, y1 } = this.bounds;
    const top = b.y + b.inset;
    const bottom = b.y + b.spec.h - b.inset;
    if (!b.walled) {
      b.walled = b.x >= x0 && b.x + b.spec.w <= x1 && top >= y0 && bottom <= y1;
      return;
    }
    const e = 0.45;
    if (b.x < x0) {
      b.x = x0;
      b.vx = Math.abs(b.vx) * e;
    } else if (b.x + b.spec.w > x1) {
      b.x = x1 - b.spec.w;
      b.vx = -Math.abs(b.vx) * e;
    }
    if (top < y0) {
      b.y = y0 - b.inset;
      b.vy = Math.abs(b.vy) * e;
    } else if (bottom > y1) {
      b.y = y1 - b.spec.h + b.inset;
      b.vy = -Math.abs(b.vy) * e;
    }
  }

  private stepGravity(dt: number, t: number) {
    const g = this.ground;
    if (!g) return;
    const dir = g.dir;
    let resting = true;
    for (const b of this.fallOrder) {
      if (b.landed) {
        // Lying in the pile: straighten up.
        const k = Math.exp(-9 * dt);
        b.r *= k;
        b.vr *= k;
      }
      if (b.resting) continue;
      resting = false;

      if (b.climb) {
        this.springTo(b, b.slotX, b.restY, 12, dt);
        if (Math.abs(b.x - b.slotX) + Math.abs(b.y - b.restY) < 0.5) {
          b.landed = b.resting = true;
        }
        continue;
      }

      b.vy += GRAVITY * dir * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.r += b.vr * dt;

      if (b.lost) {
        if (Math.abs(b.y - b.startY) > 2500) b.resting = true;
        continue;
      }

      if (dir * (b.y - b.restY) >= 0) {
        b.y = b.restY;
        if (!b.landed) {
          b.landed = true;
          b.x = b.slotX;
          b.vx = 0;
          b.vr *= 0.3;
          b.vy = -b.vy * 0.22;
        } else if (Math.abs(b.vy) < 90) {
          b.vy = 0;
          b.resting = true;
        } else {
          b.vy = -b.vy * 0.22;
        }
      }
    }
    if (resting && !this.settled) {
      this.settled = true;
      this.assembleAt = t + 2200;
    }
    if (t >= this.assembleAt) this.assemble();
  }

  private bin(g: Ground, x: number) {
    return Math.max(0, Math.min(g.bins.length - 1, Math.floor((x - g.x0) / BIN)));
  }

  /** The top of the pile under a span: the highest bin it would rest on. */
  private surfaceAt(g: Ground, x: number, w: number) {
    let s = g.dir > 0 ? Infinity : -Infinity;
    for (let i = this.bin(g, x), i1 = this.bin(g, x + w); i <= i1; i++) {
      s = g.dir > 0 ? Math.min(s, g.bins[i]) : Math.max(s, g.bins[i]);
    }
    return s;
  }

  /** The edge of a word's ink that meets the floor first. */
  private lead(b: Body, dir: 1 | -1) {
    return dir > 0 ? b.y + b.spec.h - b.inset : b.y + b.inset;
  }

  /* ------------------------------------------------------------- paint */

  private write() {
    for (const b of this.bodies) {
      const el = this.els.get(b.spec.key);
      if (!el) continue;
      el.style.transform =
        Math.abs(b.r) > 1e-4
          ? `translate(${b.x}px, ${b.y}px) rotate(${b.r}rad)`
          : `translate(${b.x}px, ${b.y}px)`;
    }
  }

  /** While the text flows around the held word, hyphenated words travel whole. */
  private writeJoined() {
    const joined = this.mode === 'flow';
    for (const b of this.bodies) {
      if (b.spec.hyphen) this.els.get(b.spec.key)?.toggleAttribute('data-joined', joined);
    }
  }
}
