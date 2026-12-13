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
 * Clicking a tile brings it forward in a modal <dialog> (focus trap, Escape
 * and an inert page come built in), which stops the strip until it closes.
 * The strip also holds still while a tile has keyboard focus. With reduced
 * motion it doesn't drift at all and scrolls by hand instead.
 */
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

  // The drift. Writes the transform directly, so React never re-renders per frame.
  useEffect(() => {
    if (still) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!pausedRef.current && setWidth.current > 0) {
        offset.current = (offset.current + speed * dt) % setWidth.current;
        if (trackRef.current) trackRef.current.style.transform = `translate3d(${-offset.current}px, 0, 0)`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [still, speed]);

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
        onFocus={() => setFocusInside(true)}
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
