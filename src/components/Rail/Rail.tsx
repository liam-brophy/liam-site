import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import styles from './Rail.module.css';
import { LINKS } from '../../data/links';

/**
 * Site navigation. At rest it is a thin black rule down the left edge; on
 * hover (or keyboard focus) it opens into the color rail, each section in its
 * own band: yellow, cyan, magenta. Touch screens, which cannot hover, always
 * show it, as a band across the top on phones.
 *
 * The slot for the section you are in reads "Home" instead, so the way back
 * sits where you came in (Work ↔ Home, Connect ↔ Home).
 */
const Rail: React.FC = () => {
  const { pathname } = useLocation();
  const inWork = pathname.startsWith('/work');
  const inConnect = pathname.startsWith('/connect');

  return (
    <nav className={styles.rail} aria-label="Main">
      <div className={styles.rule} aria-hidden="true" />
      <div className={styles.panel}>
        <div className={styles.wash} aria-hidden="true" />
        <div className={`${styles.zone} ${styles.top}`} />
        <div className={`${styles.zone} ${styles.work}`}>
          <NavLink to={inWork ? '/' : '/work'} className={styles.label} end>
            {inWork ? 'Home' : 'Work'}
          </NavLink>
        </div>
        <div className={`${styles.zone} ${styles.connect}`}>
          <NavLink to={inConnect ? '/' : '/connect'} className={styles.label} end>
            {inConnect ? 'Home' : 'Connect'}
          </NavLink>
        </div>
        <div className={`${styles.zone} ${styles.resume}`}>
          <a href={LINKS.resume} target="_blank" rel="noopener noreferrer" className={styles.label}>
            Resume
          </a>
        </div>
        <div className={`${styles.zone} ${styles.bottom}`} />
      </div>
    </nav>
  );
};

export default Rail;
