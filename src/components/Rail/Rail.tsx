import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import InstagramIcon from '@mui/icons-material/Instagram';
import styles from './Rail.module.css';
import ThemeToggle from '../ThemeToggle/ThemeToggle';
import { LINKS } from '../../data/links';

/**
 * The site's navigation: a blurred CMYK-ish color rail with each section
 * sitting in its own band (Work in yellow, Connect in cyan, Resume in
 * magenta). On narrow screens it turns into a band across the top.
 */
const Rail: React.FC = () => {
  const { pathname } = useLocation();
  const onHome = pathname === '/';
  const cls = ({ isActive }: { isActive: boolean }) => `${styles.label} ${isActive ? styles.active : ''}`;

  return (
    <nav className={styles.rail} aria-label="Main">
      <div className={styles.wash} aria-hidden="true" />
      <div className={`${styles.zone} ${styles.home}`}>
        {!onHome && (
          <NavLink to="/" className={cls} end>
            Home
          </NavLink>
        )}
      </div>
      <div className={`${styles.zone} ${styles.work}`}>
        <NavLink to="/work" className={cls}>
          Work
        </NavLink>
      </div>
      <div className={`${styles.zone} ${styles.connect}`}>
        <NavLink to="/connect" className={cls}>
          Connect
        </NavLink>
      </div>
      <div className={`${styles.zone} ${styles.resume}`}>
        <a href={LINKS.resume} target="_blank" rel="noopener noreferrer" className={styles.label}>
          Resume
        </a>
      </div>
      <div className={styles.foot}>
        <a href={LINKS.instagram} target="_blank" rel="noopener noreferrer" className={styles.icon} aria-label="Instagram">
          <InstagramIcon fontSize="inherit" />
        </a>
        <div className={styles.theme}>
          <ThemeToggle />
        </div>
      </div>
    </nav>
  );
};

export default Rail;
