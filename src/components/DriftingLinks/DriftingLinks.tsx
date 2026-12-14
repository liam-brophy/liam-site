import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { LINKS } from '../../data/links';
import { Drift } from './drift';
import { SiteIcon, type SiteKind } from './SiteIcon';
import styles from './DriftingLinks.module.css';

interface Site {
  kind: SiteKind;
  name: string;
  handle: string;
  href: string;
}

const SITES: Site[] = [
  { kind: 'github', name: 'GitHub', handle: 'liam-brophy', href: LINKS.github },
  { kind: 'medium', name: 'Medium', handle: '@liam.tech', href: LINKS.medium },
  { kind: 'instagram', name: 'Instagram', handle: '@lamb.wav', href: LINKS.instagram },
  { kind: 'linkedin', name: 'LinkedIn', handle: 'liam--brophy', href: LINKS.linkedin },
];

interface Item {
  site: Site;
  size: number;
  /** One of each site is the real, focusable link; the rest are scenery that also click through. */
  primary: boolean;
}

/** More room, more icons: one of each on a phone, up to three of each on a desktop. */
function plan(w: number, h: number): Item[] {
  const copies = Math.max(1, Math.min(3, Math.round((w * h) / 260000)));
  const base = Math.round(Math.min(88, Math.max(44, Math.min(w, h) * 0.085)));
  const scales = [1, 0.7, 1.3];
  const items: Item[] = [];
  for (let c = 0; c < copies; c++) {
    for (const site of SITES) items.push({ site, size: Math.round(base * scales[c]), primary: c === 0 });
  }
  return items;
}

/** The site's other homes, drifting around an obstacle (the contact form). */
export default function DriftingLinks({ obstacleRef }: { obstacleRef: RefObject<HTMLElement | null> }) {
  const stageRef = useRef<HTMLElement>(null);
  const [items, setItems] = useState<Item[]>([]);

  // Plan from the stage's own size (the page minus the rail), before the first paint.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (stage) setItems(plan(stage.clientWidth, stage.clientHeight));
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || items.length === 0) return;
    const drift = new Drift(stage, () => obstacleRef.current);
    drift.start([...stage.querySelectorAll<HTMLElement>('[data-drift]')]);
    return () => drift.dispose();
  }, [items, obstacleRef]);

  return (
    <nav ref={stageRef} className={styles.stage} aria-label="Elsewhere">
      {items.map(({ site, size, primary }, i) => (
        <a
          key={i}
          data-drift
          className={styles.icon}
          href={site.href}
          target="_blank"
          rel="noopener noreferrer"
          style={{ width: size, height: size }}
          aria-label={primary ? `${site.name}, ${site.handle} (opens in a new tab)` : undefined}
          aria-hidden={primary ? undefined : true}
          tabIndex={primary ? undefined : -1}
        >
          <SiteIcon kind={site.kind} className={styles.glyph} />
          <span className={styles.caption} aria-hidden="true">
            {site.name} <span className={styles.handle}>{site.handle}</span>
          </span>
        </a>
      ))}
    </nav>
  );
}
