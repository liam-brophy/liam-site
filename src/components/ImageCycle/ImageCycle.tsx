import React, { useCallback, useEffect, useRef, useState } from 'react';
import styles from './ImageCycle.module.css';

interface ImageCycleProps {
  items: string[];
  /** Used for each image's alt text: "<label>, image 3 of 18". */
  label: string;
  /** Milliseconds each image holds. Videos hold until they end. */
  interval?: number;
}

const isVideo = (src: string) => /\.(mp4|webm|mov)$/i.test(src);
const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Cycles through a project's images with a crossfade. Only the current image
 * and its neighbours are mounted, so a long gallery costs three images.
 * The pause button stops it; arrow keys and clicks step it.
 * With reduced motion it starts paused.
 */
const ImageCycle: React.FC<ImageCycleProps> = ({ items, label, interval = 3200 }) => {
  const count = items.length;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const videoRef = useRef<HTMLVideoElement>(null);

  const go = useCallback((delta: number) => setIndex((i) => (i + delta + count) % count), [count]);

  const current = items[index];
  const running = !paused && count > 1;

  // Images advance on a timer; a video advances when it ends.
  useEffect(() => {
    if (!running || isVideo(current)) return;
    const t = window.setTimeout(() => go(1), interval);
    return () => window.clearTimeout(t);
  }, [running, current, interval, go]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (paused) v.pause();
    else v.play().catch(() => {});
  }, [paused, index]);

  // Warm the cache for the image after next, so every fade lands on a loaded image.
  useEffect(() => {
    const ahead = items[(index + 2) % count];
    if (ahead && !isVideo(ahead)) new Image().src = ahead;
  }, [index, items, count]);

  if (count === 0) return null;

  const mounted = new Set([index, (index + 1) % count, (index - 1 + count) % count]);

  return (
    <section
      className={styles.cycle}
      aria-roledescription="carousel"
      aria-label={label}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') go(1);
        if (e.key === 'ArrowLeft') go(-1);
      }}
    >
      <div className={styles.stage} onClick={() => go(1)}>
        {[...mounted].map((i) => {
          const src = items[i];
          const shown = i === index;
          const common = {
            className: `${styles.media} ${shown ? styles.shown : ''}`,
            'aria-hidden': !shown,
          };
          return isVideo(src) ? (
            <video
              key={src}
              {...common}
              ref={shown ? videoRef : undefined}
              src={src}
              muted
              playsInline
              autoPlay={shown && !paused}
              onEnded={() => shown && running && go(1)}
            />
          ) : (
            <img key={src} {...common} src={src} alt={`${label}, image ${i + 1} of ${count}`} draggable={false} />
          );
        })}
      </div>

      {count > 1 && (
        <div className={styles.controls}>
          <button type="button" className={styles.step} onClick={() => go(-1)} aria-label="Previous image">
            ←
          </button>
          <span className={styles.counter} aria-live={paused ? 'polite' : 'off'}>
            {pad(index + 1)} / {pad(count)}
          </span>
          <button type="button" className={styles.step} onClick={() => go(1)} aria-label="Next image">
            →
          </button>
          <button type="button" className={styles.pause} onClick={() => setPaused((p) => !p)} aria-pressed={paused}>
            {paused ? 'Play' : 'Pause'}
          </button>
        </div>
      )}
    </section>
  );
};

export default ImageCycle;
