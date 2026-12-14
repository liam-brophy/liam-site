import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { Drift } from './drift';
import { SITES } from './sites';
import { SiteLink } from './SiteLink';
import styles from './DriftingLinks.module.css';

/** One size for all five marks, scaled to the room they have. */
const sizeFor = (w: number, h: number) => Math.round(Math.min(76, Math.max(44, Math.min(w, h) * 0.08)));

/** The site's other homes, one icon each, drifting around an obstacle (the contact form). */
export default function DriftingLinks({ obstacleRef }: { obstacleRef: RefObject<HTMLElement | null> }) {
  const stageRef = useRef<HTMLElement>(null);
  const [size, setSize] = useState(0);

  // Size from the stage itself (the page minus the rail), before the first paint.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (stage) setSize(sizeFor(stage.clientWidth, stage.clientHeight));
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !size) return;
    const drift = new Drift(stage, () => obstacleRef.current);
    drift.start([...stage.querySelectorAll<HTMLElement>('[data-drift]')]);
    return () => drift.dispose();
  }, [size, obstacleRef]);

  return (
    <nav ref={stageRef} className={styles.stage} aria-label="Elsewhere">
      {size > 0 &&
        SITES.map((site) => (
          <SiteLink key={site.kind} site={site} drift className={styles.icon} style={{ width: size, height: size }} />
        ))}
    </nav>
  );
}
