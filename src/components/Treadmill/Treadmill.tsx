import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import styles from './Treadmill.module.css';

interface TreadmillProps {
  items: string[];
  /** Used in labels: "<label>, image 3 of 18". */
  label: string;
  /** Drift speed in px per second. */
  speed?: number;
}

const isVideo = (src: string) => /\.(mp4|webm|mov)$/i.test(src);

const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * All of a project's images on one strip that drifts across the window like
 * a treadmill. The set is repeated so the loop has no seam: once the strip
 * has moved one set's width, it jumps back by exactly that much.
 *
 * It can be pushed: a scroll wheel or trackpad over the strip, a drag with
 * the mouse, or a swipe of the thumb moves it directly, and on letting go it
 * keeps that momentum and eases back to its own pace. Vertical swipes are
 * left to the page, so a phone can still scroll past it.
 *
 * Clicking a tile brings it forward in a modal <dialog> (focus trap, Escape
 * and an inert page come built in), which stops the strip until it closes.
 * The strip also stops drifting while a tile has keyboard focus. With reduced
 * motion it doesn't drift at all and scrolls by hand instead.
 */

/** How fast a push eases back to the drift speed (per second). */
const SETTLE = 1.6;
/** Fastest a fling or wheel spin may send the strip, px per second. */
const MAX_SPEED = 4000;
/** Movement before a press counts as a drag rather than a click, px. */
const DRAG_SLOP = 6;

const clampSpeed = (v: number) => Math.max(-MAX_SPEED, Math.min(MAX_SPEED, v));
const Treadmill: React.FC<TreadmillProps> = ({ items, label, speed = 38 }) => {
  const count = items.length;
  const still = reducedMotion();
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const setRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [copies, setCopies] = useState(still ? 1 : 2);
  const [open, setOpen] = useState<number | null>(null);
  const [origin, setOrigin] = useState({ x: '50%', y: '50%' });
  const [focusInside, setFocusInside] = useState(false);

  const setWidth = useRef(0);
  const offset = useRef(0);
  /** Current speed in px/s; pushes change it, and it settles back to `speed`. */
  const velocity = useRef(speed);
  const drag = useRef<{ id: number; x: number; y: number; start: number; active: boolean; samples: [number, number][] } | null>(null);
  /** Set when a press turned into a drag, so the click that ends it doesn't open a tile. */
  const dragged = useRef(false);
  const paused = open !== null || focusInside || still;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  // Track one set's width (it grows as images load) and keep enough copies
  // that the strip always overfills the window.
  useLayoutEffect(() => {
    const set = setRef.current;
    const viewport = viewportRef.current;
    if (!set || !viewport || still) return;
    const measure = () => {
      setWidth.current = set.getBoundingClientRect().width;
      if (setWidth.current > 0) {
        setCopies(Math.max(2, Math.ceil(viewport.clientWidth / setWidth.current) + 1));
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(set);
    ro.observe(viewport);
    return () => ro.disconnect();
  }, [still, items]);

  // Keep the offset inside one set's width, in either direction, and paint it.
  const place = useCallback(() => {
    const w = setWidth.current;
    if (w <= 0) return;
    offset.current = ((offset.current % w) + w) % w;
    if (trackRef.current) trackRef.current.style.transform = `translate3d(${-offset.current}px, 0, 0)`;
  }, []);

  // The drift. Writes the transform directly, so React never re-renders per frame.
  useEffect(() => {
    if (still) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!drag.current?.active && setWidth.current > 0) {
        const target = pausedRef.current ? 0 : speed;
        velocity.current += (target - velocity.current) * (1 - Math.exp(-SETTLE * dt));
        offset.current += velocity.current * dt;
        place();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [still, speed, place]);

  // Wheel and trackpad over the strip move it. Needs a non-passive listener to keep the page still.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || still) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return; // pinch-zoom
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientWidth : 1;
      const d = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * unit;
      if (d === 0) return;
      e.preventDefault();
      offset.current += d;
      velocity.current = clampSpeed(velocity.current + d * 4);
      place();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [still, place]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (still || e.button !== 0) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, start: offset.current, active: false, samples: [] };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    if (!d.active) {
      if (Math.abs(dx) < DRAG_SLOP) return;
      // A mostly vertical move is the page scrolling; let it be.
      if (Math.abs(e.clientY - d.y) > Math.abs(dx)) {
        drag.current = null;
        return;
      }
      d.active = true;
      dragged.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    offset.current = d.start - dx;
    place();
    const now = performance.now();
    d.samples.push([now, e.clientX]);
    while (d.samples.length > 2 && now - d.samples[0][0] > 80) d.samples.shift();
  };

  const endDrag = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.active) return;
    // Fling: carry on at the speed of the last few moves.
    const [first, lastSample] = [d.samples[0], d.samples[d.samples.length - 1]];
    const ms = lastSample && first ? lastSample[0] - first[0] : 0;
    velocity.current = ms > 0 && performance.now() - lastSample[0] < 100 ? clampSpeed(-((lastSample[1] - first[1]) / ms) * 1000) : 0;
  };

  const show = useCallback((i: number, from?: HTMLElement) => {
    if (from) {
      const r = from.getBoundingClientRect();
      setOrigin({ x: `${r.left + r.width / 2}px`, y: `${r.top + r.height / 2}px` });
    }
    setOpen(i);
  }, []);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open !== null && !d.open) d.showModal();
    if (open === null && d.open) d.close();
  }, [open]);

  const step = (delta: number) => setOpen((i) => (i === null ? i : (i + delta + count) % count));

  if (count === 0) return null;

  const tiles = (copy: number) =>
    items.map((src, i) => {
      const decorative = copy > 0;
      return (
        <button
          key={`${copy}-${i}`}
          type="button"
          className={styles.tile}
          tabIndex={decorative ? -1 : 0}
          aria-hidden={decorative || undefined}
          aria-label={decorative ? undefined : `Open ${label}, image ${i + 1} of ${count}`}
          onClick={(e) => show(i, e.currentTarget)}
        >
          {isVideo(src) ? (
            <video className={styles.media} src={src} muted loop autoPlay playsInline />
          ) : (
            <img className={styles.media} src={src} alt="" draggable={false} loading={copy > 1 ? 'lazy' : 'eager'} />
          )}
        </button>
      );
    });

  const current = open === null ? null : items[open];

  return (
    <div className={styles.treadmill}>
      <div
        ref={viewportRef}
        className={`${styles.viewport} ${still ? styles.manual : ''}`}
        role="region"
        aria-label={`${label} images`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={(e) => {
          if (!dragged.current) return;
          dragged.current = false;
          e.preventDefault();
          e.stopPropagation();
        }}
        onFocus={(e) => {
          // Only keyboard focus stops the drift; a tap or click shouldn't freeze it.
          if (e.target.matches(':focus-visible')) setFocusInside(true);
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) setFocusInside(false);
        }}
      >
        <div ref={trackRef} className={styles.track}>
          {Array.from({ length: copies }, (_, c) => (
            <div key={c} ref={c === 0 ? setRef : undefined} className={styles.set}>
              {tiles(c)}
            </div>
          ))}
        </div>
      </div>

      <dialog
        ref={dialogRef}
        className={styles.dialog}
        aria-label={open === null ? label : `${label}, image ${open + 1} of ${count}`}
        style={{ '--ox': origin.x, '--oy': origin.y } as React.CSSProperties}
        onClose={() => setOpen(null)}
        onClick={(e) => e.target === e.currentTarget && setOpen(null)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') step(1);
          if (e.key === 'ArrowLeft') step(-1);
        }}
      >
        {current && (
          <figure className={styles.figure} onClick={(e) => e.target === e.currentTarget && setOpen(null)}>
            {isVideo(current) ? (
              <video key={current} className={styles.full} src={current} controls autoPlay muted playsInline />
            ) : (
              <img key={current} className={styles.full} src={current} alt={`${label}, image ${open! + 1} of ${count}`} />
            )}
            <figcaption className={styles.caption}>
              <button type="button" onClick={() => step(-1)} aria-label="Previous image">
                ←
              </button>
              <span>
                {open! + 1} / {count}
              </span>
              <button type="button" onClick={() => step(1)} aria-label="Next image">
                →
              </button>
              <button type="button" className={styles.close} onClick={() => setOpen(null)} autoFocus>
                Close
              </button>
            </figcaption>
          </figure>
        )}
      </dialog>
    </div>
  );
};

export default Treadmill;
