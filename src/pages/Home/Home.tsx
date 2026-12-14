import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import styles from './Home.module.css';
import Typeset from '../../components/Typeset/Typeset';
import TypeControls from '../../components/TypeControls/TypeControls';
import { useTheme } from '../../context/ThemeContext';
import { BIO, HEADLINE } from '../../typeset/content';
import { defaultsForWidth } from '../../typeset/defaults';
import { DISPLAY_FONTS, cssFamily, displayFont } from '../../typeset/fonts';
import { getDisplayChoice, setDisplayChoice } from '../../typeset/displayChoice';
import type { TypeSettings } from '../../typeset/types';

const shuffle = (text: string) => {
  const chars = Array.from(text);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
};

/**
 * The home page as a printed page: a display line, a control strip, and the
 * bio set in pretext columns. Settings are breakpoint defaults with the
 * visitor's changes layered on top.
 */
const Home: React.FC = () => {
  const { theme } = useTheme();
  const pageRef = useRef<HTMLDivElement>(null);
  const [pageWidth, setPageWidth] = useState(() => (typeof window === 'undefined' ? 1200 : window.innerWidth - 88));

  useLayoutEffect(() => {
    const el = pageRef.current;
    if (!el) return;
    setPageWidth(el.clientWidth);
    const ro = new ResizeObserver(([entry]) => setPageWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // A display face chosen earlier in the visit comes back with the page.
  const [overrides, setOverrides] = useState<Partial<TypeSettings>>(() => {
    const chosen = getDisplayChoice();
    return chosen === DISPLAY_FONTS[0].id ? {} : { displayFont: chosen };
  });
  const settings = useMemo<TypeSettings>(() => ({ ...defaultsForWidth(pageWidth), ...overrides }), [pageWidth, overrides]);
  useEffect(() => setDisplayChoice(settings.displayFont), [settings.displayFont]);
  const overridden = useMemo(() => new Set(Object.keys(overrides) as (keyof TypeSettings)[]), [overrides]);
  const onChange = useCallback((patch: Partial<TypeSettings>) => setOverrides((o) => ({ ...o, ...patch })), []);
  const onReset = useCallback(() => setOverrides({}), []);
  const onClear = useCallback(
    (key: keyof TypeSettings) =>
      setOverrides((o) => {
        const next = { ...o };
        delete next[key];
        return next;
      }),
    [],
  );

  const [waving, setWaving] = useState(false);
  const [shuffled, setShuffled] = useState<string | null>(null);
  const [showGuides, setShowGuides] = useState(false);
  const [focusedLink, setFocusedLink] = useState<string | null>(null);

  const frameWidth = Math.max(120, pageWidth - settings.margin * 2);
  const display = displayFont(settings.displayFont);
  const headline = shuffled ?? HEADLINE;
  const inkFallback = theme === 'dark' ? '#e6e6e6' : '#000000';

  return (
    <div className={styles.page} ref={pageRef} data-typeset-scope>
      <header className={styles.masthead} style={{ paddingInline: settings.margin }}>
        <h1
          className={`${styles.display} ${waving ? styles.wave : ''}`}
          aria-label={HEADLINE}
          style={
            {
              '--display-family': cssFamily(display),
              '--display-style': display.style,
              '--display-weight': display.weight,
              '--display-color': settings.displayColor || undefined,
              fontSize: settings.displaySize,
            } as React.CSSProperties
          }
        >
          {/* Letters animate one by one, but words must not break apart. */}
          {headline.split(' ').map((word, w, words) => {
            const offset = words.slice(0, w).join(' ').length + (w > 0 ? 1 : 0);
            return (
              <React.Fragment key={w}>
                {w > 0 && ' '}
                <span className={styles.word} aria-hidden="true">
                  {Array.from(word).map((ch, i) => (
                    <span key={i} className={styles.letter} style={{ animationDelay: `${(offset + i) * 0.06}s` }}>
                      {ch}
                    </span>
                  ))}
                </span>
              </React.Fragment>
            );
          })}
        </h1>

        <TypeControls
          settings={settings}
          overridden={overridden}
          onChange={onChange}
          onReset={onReset}
          onClear={onClear}
          displayColorFallback={inkFallback}
          waving={waving}
          onToggleWave={() => setWaving((w) => !w)}
          shuffled={shuffled !== null}
          onToggleShuffle={() => setShuffled((s) => (s === null ? shuffle(HEADLINE) : null))}
          showGuides={showGuides}
          onToggleGuides={() => setShowGuides((g) => !g)}
        />
      </header>

      <section className={styles.body} style={{ paddingInline: settings.margin }} aria-label="About">
        {/* The copy as real paragraphs, for screen readers and keyboard focus. */}
        <div className={styles.srOnly}>
          {BIO.map((runs, p) => (
            <p key={p}>
              {runs.map((run, r) => {
                if (!run.href) return <React.Fragment key={r}>{run.text}</React.Fragment>;
                const id = `${p}-${r}`;
                const focus = { onFocus: () => setFocusedLink(id), onBlur: () => setFocusedLink(null) };
                return run.internal ? (
                  <Link key={r} to={run.href} {...focus}>
                    {run.text}
                  </Link>
                ) : (
                  <a key={r} href={run.href} target="_blank" rel="noopener noreferrer" {...focus}>
                    {run.text}
                  </a>
                );
              })}
            </p>
          ))}
        </div>

        <Typeset bio={BIO} settings={settings} frameWidth={frameWidth} focusedLink={focusedLink} showGuides={showGuides} />
      </section>
    </div>
  );
};

export default Home;
