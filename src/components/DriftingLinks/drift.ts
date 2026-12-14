/**
 * A slow drift of circles: each one cruises at its own speed, bounces off
 * the stage's walls, an obstacle (the contact form) and the others, and
 * turns "attentive" when the pointer is over it: it stops drifting and
 * leans in under the cursor, while the others bounce off it as off a wall.
 *
 * Like the word motion on Home, it is a plain class that owns one rAF loop
 * and writes transforms directly, so React never re-renders per frame.
 */

/** Space kept between two icons, and between an icon and the obstacle. */
const GAP = 12;
const PAD = 18;
/** Attentive when the pointer is within ENTER radii; released past EXIT. */
const ENTER = 1;
const EXIT = 1.45;
/** Stiffness of the lean toward the pointer (rad/s). */
const LEAN = 5;
/** How fast a body regains its cruise speed after a bounce (1/s). */
const RECOVER = 0.7;
/** How much a path meanders (rad per √s, roughly). */
const WANDER = 2.4;

interface Body {
  el: HTMLElement;
  size: number;
  /** Collision radius: a little over half the box, so square marks do not touch at the corners. */
  r: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  cruise: number;
  attentive: boolean;
  shown: boolean;
}

interface Box {
  l: number;
  t: number;
  r: number;
  b: number;
}

export class Drift {
  private bodies: Body[] = [];
  private raf = 0;
  private last = 0;
  private w = 0;
  private h = 0;
  private ox = 0;
  private oy = 0;
  private ob: Box | null = null;
  private pointer: { x: number; y: number } | null = null;
  private readonly still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(
    private readonly stage: HTMLElement,
    private readonly obstacle: () => HTMLElement | null,
  ) {}

  start(els: HTMLElement[]) {
    this.measure();
    for (const el of els) this.bodies.push(this.place(el));
    this.paint();
    this.stage.setAttribute('data-ready', '');
    window.addEventListener('pointermove', this.onPointer, { passive: true });
    window.addEventListener('pointerdown', this.onPointer, { passive: true });
    window.addEventListener('pointerup', this.onRelease, { passive: true });
    window.addEventListener('pointercancel', this.onRelease, { passive: true });
    document.addEventListener('mouseout', this.onLeave);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('pointermove', this.onPointer);
    window.removeEventListener('pointerdown', this.onPointer);
    window.removeEventListener('pointerup', this.onRelease);
    window.removeEventListener('pointercancel', this.onRelease);
    document.removeEventListener('mouseout', this.onLeave);
  }

  private onPointer = (e: PointerEvent) => {
    this.pointer = { x: e.clientX, y: e.clientY };
  };

  /** A finger leaves nothing behind to be attentive to. */
  private onRelease = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') this.pointer = null;
  };

  private onLeave = (e: MouseEvent) => {
    if (!e.relatedTarget) this.pointer = null;
  };

  private measure() {
    const s = this.stage.getBoundingClientRect();
    // When the window resizes, scale the scatter with it rather than leaving it bunched up.
    if (this.w > 0 && this.h > 0 && (s.width !== this.w || s.height !== this.h)) {
      const kx = s.width / this.w;
      const ky = s.height / this.h;
      for (const b of this.bodies) {
        b.x *= kx;
        b.y *= ky;
      }
    }
    this.ox = s.left;
    this.oy = s.top;
    this.w = s.width;
    this.h = s.height;
    const o = this.obstacle()?.getBoundingClientRect();
    this.ob = o
      ? { l: o.left - s.left - PAD, t: o.top - s.top - PAD, r: o.right - s.left + PAD, b: o.bottom - s.top + PAD }
      : null;
  }

  /** Somewhere free: clear of the obstacle and of the bodies already placed. */
  private place(el: HTMLElement): Body {
    const size = el.offsetWidth;
    const r = size * 0.58;
    let x = this.w / 2;
    let y = this.h / 2;
    for (let i = 0; i < 400; i++) {
      const cx = r + Math.random() * Math.max(0, this.w - 2 * r);
      const cy = r + Math.random() * Math.max(0, this.h - 2 * r);
      const clearOfBox = !this.ob || boxDistance(this.ob, cx, cy).d >= r;
      const clearOfOthers = this.bodies.every((o) => Math.hypot(o.x - cx, o.y - cy) >= o.r + r + GAP);
      x = cx;
      y = cy;
      if (clearOfBox && clearOfOthers) break;
    }
    // Bigger marks drift slower, which reads as depth.
    const cruise = (12 + Math.random() * 9) * Math.sqrt(56 / size);
    const a = Math.random() * Math.PI * 2;
    return { el, size, r, x, y, vx: Math.cos(a) * cruise, vy: Math.sin(a) * cruise, cruise, attentive: false, shown: false };
  }

  private tick = (now: number) => {
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.measure();
    this.step(dt);
    this.paint();
    this.raf = requestAnimationFrame(this.tick);
  };

  private step(dt: number) {
    const p = this.pointer && { x: this.pointer.x - this.ox, y: this.pointer.y - this.oy };
    const focused = document.activeElement;

    for (const b of this.bodies) {
      const d = p ? Math.hypot(p.x - b.x, p.y - b.y) : Infinity;
      const near = d < b.r * (b.attentive ? EXIT : ENTER);
      b.attentive = near || focused === b.el;
      if (this.still) {
        b.vx = b.vy = 0;
        continue;
      }

      if (b.attentive) {
        if (near && p) {
          // A critically damped spring toward the pointer: it settles under the cursor and follows it.
          b.vx += (LEAN * LEAN * (p.x - b.x) - 2 * LEAN * b.vx) * dt;
          b.vy += (LEAN * LEAN * (p.y - b.y) - 2 * LEAN * b.vy) * dt;
        } else {
          const k = Math.exp(-6 * dt);
          b.vx *= k;
          b.vy *= k;
        }
      } else {
        let s = Math.hypot(b.vx, b.vy);
        if (s < 0.5) {
          const a = Math.random() * Math.PI * 2;
          b.vx = Math.cos(a);
          b.vy = Math.sin(a);
          s = 1;
        }
        const turn = (Math.random() - 0.5) * WANDER * dt;
        const c = Math.cos(turn);
        const sn = Math.sin(turn);
        const next = s + (b.cruise - s) * Math.min(1, RECOVER * dt);
        const vx = b.vx * c - b.vy * sn;
        const vy = b.vx * sn + b.vy * c;
        b.vx = (vx / s) * next;
        b.vy = (vy / s) * next;
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }

    for (let pass = 0; pass < 2; pass++) {
      this.collidePairs();
      for (const b of this.bodies) {
        this.collideBox(b);
        this.collideWalls(b);
      }
    }
  }

  private collideWalls(b: Body) {
    if (b.x < b.r) {
      b.x = b.r;
      b.vx = Math.abs(b.vx);
    } else if (b.x > this.w - b.r) {
      b.x = this.w - b.r;
      b.vx = -Math.abs(b.vx);
    }
    if (b.y < b.r) {
      b.y = b.r;
      b.vy = Math.abs(b.vy);
    } else if (b.y > this.h - b.r) {
      b.y = this.h - b.r;
      b.vy = -Math.abs(b.vy);
    }
  }

  private collideBox(b: Body) {
    if (!this.ob) return;
    const { d, nx, ny } = boxDistance(this.ob, b.x, b.y);
    if (d >= b.r) return;
    const push = b.r - d;
    b.x += nx * push;
    b.y += ny * push;
    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) {
      const k = b.attentive ? 1 : 2;
      b.vx -= k * vn * nx;
      b.vy -= k * vn * ny;
    }
  }

  /** Elastic bounces, mass by area; an attentive body does not budge. */
  private collidePairs() {
    const bs = this.bodies;
    for (let i = 0; i < bs.length; i++) {
      for (let j = i + 1; j < bs.length; j++) {
        const a = bs[i];
        const b = bs[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        const min = a.r + b.r + GAP;
        if (d >= min) continue;
        if (d < 1e-6) {
          dx = 1;
          dy = 0;
          d = 1;
        }
        const nx = dx / d;
        const ny = dy / d;
        const wa = a.attentive ? 0 : 1 / (a.r * a.r);
        const wb = b.attentive ? 0 : 1 / (b.r * b.r);
        const W = wa + wb;
        if (W === 0) continue;
        const over = min - d;
        a.x -= nx * over * (wa / W);
        a.y -= ny * over * (wa / W);
        b.x += nx * over * (wb / W);
        b.y += ny * over * (wb / W);
        const closing = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (closing < 0) {
          const J = (-2 * closing) / W;
          a.vx -= J * wa * nx;
          a.vy -= J * wa * ny;
          b.vx += J * wb * nx;
          b.vy += J * wb * ny;
        }
      }
    }
  }

  private paint() {
    for (const b of this.bodies) {
      b.el.style.transform = `translate3d(${(b.x - b.size / 2).toFixed(2)}px, ${(b.y - b.size / 2).toFixed(2)}px, 0)`;
      if (b.attentive !== b.shown) {
        b.shown = b.attentive;
        b.el.toggleAttribute('data-attentive', b.attentive);
      }
    }
  }
}

/** Distance from a point to a box, with the outward normal (through the nearest side when inside). */
function boxDistance(box: Box, x: number, y: number) {
  const cx = Math.min(box.r, Math.max(box.l, x));
  const cy = Math.min(box.b, Math.max(box.t, y));
  const dx = x - cx;
  const dy = y - cy;
  const d = Math.hypot(dx, dy);
  if (d > 1e-6) return { d, nx: dx / d, ny: dy / d };
  const sides = [
    { d: x - box.l, nx: -1, ny: 0 },
    { d: box.r - x, nx: 1, ny: 0 },
    { d: y - box.t, nx: 0, ny: -1 },
    { d: box.b - y, nx: 0, ny: 1 },
  ];
  const s = sides.reduce((m, q) => (q.d < m.d ? q : m));
  return { d: -s.d, nx: s.nx, ny: s.ny };
}
