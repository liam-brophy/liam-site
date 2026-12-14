import { SITES } from './sites';
import { SiteLink } from './SiteLink';
import styles from './DriftingLinks.module.css';

/** The same icons, sitting still on one line: for phones and touch screens. */
export default function LinkRow() {
  return (
    <nav className={styles.row} aria-label="Elsewhere">
      {SITES.map((site) => (
        <SiteLink key={site.kind} site={site} className={styles.rowIcon} />
      ))}
    </nav>
  );
}
