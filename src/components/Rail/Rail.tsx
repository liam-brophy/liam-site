import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import styles from './Rail.module.css';
import { LINKS } from '../../data/links';

/**
 * Site navigation.
 *
 * Desktop: at rest a thin black rule down the left edge; on hover (or
 * keyboard focus) it opens into the color rail, each section in its own band.
 * The slot for the section you are in reads "Home" instead (Work ↔ Home,
 * Connect ↔ Home).
 *
 * Phones: a plain bar with a Menu button that opens a full-screen list.
 * Only one of the two is displayed at a time, so assistive tech sees one.
 */
const Rail: React.FC = () => {
  const { pathname } = useLocation();
  const inWork = pathname.startsWith('/work');
  const inConnect = pathname.startsWith('/connect');

  const [menuOpen, setMenuOpen] = useState(false);
  const firstLinkRef = useRef<HTMLAnchorElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Close on navigation.
  useEffect(() => setMenuOpen(false), [pathname]);

  // On open, move focus into the menu; Escape closes and returns it to the button.
  useEffect(() => {
    if (!menuOpen) return;
    firstLinkRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setMenuOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const mobileLink = ({ isActive }: { isActive: boolean }) => `${styles.menuLink} ${isActive ? styles.current : ''}`;

  return (
    <nav className={styles.rail} aria-label="Main">
      {/* Desktop */}
      <div className={styles.desktop}>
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
      </div>

      {/* Phones */}
      <div className={styles.mobile}>
        <div className={styles.bar}>
          <NavLink to="/" className={styles.brand} end>
            Liam
          </NavLink>
          <button
            ref={buttonRef}
            type="button"
            className={styles.menuButton}
            aria-expanded={menuOpen}
            aria-controls="site-menu"
            onClick={() => setMenuOpen((o) => !o)}
          >
            <span className={styles.burger} aria-hidden="true" data-open={menuOpen} />
            {menuOpen ? 'Close' : 'Menu'}
          </button>
        </div>
        <div id="site-menu" className={styles.menu} hidden={!menuOpen}>
          <ul>
            <li>
              <NavLink ref={firstLinkRef} to="/" className={mobileLink} end onClick={() => setMenuOpen(false)}>
                Home
              </NavLink>
            </li>
            <li>
              <NavLink to="/work" className={mobileLink} onClick={() => setMenuOpen(false)}>
                Work
              </NavLink>
            </li>
            <li>
              <NavLink to="/connect" className={mobileLink} onClick={() => setMenuOpen(false)}>
                Connect
              </NavLink>
            </li>
            <li>
              <a href={LINKS.resume} target="_blank" rel="noopener noreferrer" className={styles.menuLink}>
                Resume ↗
              </a>
            </li>
          </ul>
        </div>
      </div>
    </nav>
  );
};

export default Rail;
