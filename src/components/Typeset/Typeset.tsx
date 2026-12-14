import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { clearCache } from '@chenglou/pretext';
import styles from './Typeset.module.css';
import type { BioParagraph, LinkRange, Rect, TypeSettings } from '../../typeset/types';
import { bodyFont, canvasFont, cssFamily, displayFont, ensureFont, measureText } from '../../typeset/fonts';
import { prepareBio, lineRuns, type LinePiece } from '../../typeset/prepare';
import { balance, computeColumns, dropCapMetrics, type FlowOptions } from '../../typeset/layout';
import type { MotionContext } from '../../typeset/motion';
import { useWordMotion } from './useWordMotion';

interface TypesetProps {
  bio: BioParagraph[];
  settings: TypeSettings;
  /** Width of the text frame: the page width less both margins. */
  frameWidth: number;
  /** Link focused in the accessible copy, outlined here so keyboard focus shows. */
  focusedLink: string | null;
  showGuides: boolean;
}

/**
 * Paints the bio as absolutely positioned lines computed by pretext. The
 * browser never wraps anything here: each line is `white-space: pre`, and
 * justification is `word-spacing` sized from pretext's measured line width.
 *
 * Every word is its own span, so it can be measured and picked up: when the
 * words move (see typeset/motion.ts), they are lifted into a motion layer and
 * these set lines stay underneath, hidden but laid out, as the record of home.
 *
 * This layer is aria-hidden; the Home page renders the same copy as plain
 * paragraphs for assistive tech and keyboard users.
 */
const Typeset: React.FC<TypesetProps> = ({ bio, settings, frameWidth, focusedLink, showGuides }) => {
  const s = settings;
  const face = bodyFont(s.bodyFont);
  const font = canvasFont(face, s.bodySize);
  const fontAt = (size: number) => canvasFont(face, size);
  // The drop cap is always set in the display face, so it matches the headline.
  const dropFace = displayFont(s.displayFont);
  const dropAt = (size: number) => canvasFont(dropFace, size);
  const letterSpacing = (s.tracking / 1000) * s.bodySize;
  const lh = s.leading;

  // Re-measure once the face has loaded: canvas measured the fallback before.
  const [fontEpoch, setFontEpoch] = useState(0);
  useEffect(() => {
    let live = true;
    ensureFont(face).then(() => {
      if (!live) return;
      clearCache();
      setFontEpoch((e) => e + 1);
    });
    return () => {
      live = false;
    };
  }, [face]);

  // Same for the display face the drop cap is set in (canvas only; pretext never measures it).
  const [dropEpoch, setDropEpoch] = useState(0);
  useEffect(() => {
    let live = true;
    ensureFont(dropFace, 'HAMBURGEFONTSIV').then(() => {
      if (live) setDropEpoch((e) => e + 1);
    });
    return () => {
      live = false;
    };
  }, [dropFace]);

  const { paragraphs, dropLetter } = useMemo(
    () => prepareBio(bio, { font, letterSpacing, hyphenate: s.hyphenate, dropCap: s.dropLines > 0 }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bio, font, letterSpacing, s.hyphenate, s.dropLines > 0, fontEpoch],
  );

  const columns = useMemo(
    () => computeColumns(frameWidth, s.columns, s.gutter, s.columnMode, s.majorRatio),
    [frameWidth, s.columns, s.gutter, s.columnMode, s.majorRatio],
  );

  const baseline0 = useMemo(() => {
    const m = measureText(font, 'H');
    return (lh - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)) / 2 + m.fontBoundingBoxAscent;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [font, lh, fontEpoch]);

  const drop = useMemo(() => {
    if (!dropLetter || s.dropLines < 1) return null;
    return dropCapMetrics(measureText, fontAt, dropAt, s.bodySize, lh, s.dropLines, dropLetter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dropLetter, font, dropFace, lh, s.dropLines, fontEpoch, dropEpoch]);

  const dropStyle: React.CSSProperties | null = drop && {
    fontFamily: cssFamily(dropFace),
    fontStyle: dropFace.style,
    fontWeight: dropFace.weight,
    fontSize: drop.fontSize,
    lineHeight: `${drop.lineHeight}px`,
    letterSpacing: 0,
  };

  const flowOptions = useMemo<FlowOptions>(() => {
    const exclusions: Rect[] = [];
    if (drop && columns[0]) {
      // Clear the letter's ink, not just its advance: swash capitals reach right and below.
      exclusions.push({
        x: columns[0].x,
        y: 0,
        w: Math.max(drop.advance, drop.inkRight) + s.bodySize * 0.12,
        h: Math.max(s.dropLines * lh, drop.inkBottom + s.bodySize * 0.15),
      });
    }
    return {
      lineHeight: lh,
      indent: s.indent * s.bodySize,
      paragraphSpace: s.paragraphSpace * lh,
      exclusions,
      minLineWidth: s.bodySize * 2,
    };
  }, [columns, drop, lh, s.indent, s.bodySize, s.paragraphSpace, s.dropLines]);

  const layout = useMemo(() => balance(paragraphs, columns, flowOptions), [paragraphs, columns, flowOptions]);

  const [hoveredLink, setHoveredLink] = useState<string | null>(null);

  /*
   * Optical correction. Pretext measures each word apart, so kerning between
   * a word and its neighbouring space (comma-space, period-space) is not in
   * its widths; the browser applies it, and a justified line can land up to a
   * pixel or two short. After paint, read every justified line once (all
   * reads, then all writes: a single reflow) and true up its word spacing.
   * Line breaks stay pure pretext; this only nudges spacing.
   */
  const frameRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const els = Array.from(frame.querySelectorAll<HTMLElement>('[data-spaces]'));
    const range = document.createRange();
    const actual = els.map((el) => {
      range.selectNodeContents(el);
      return range.getBoundingClientRect().width;
    });
    els.forEach((el, i) => {
      // Build on what is painted now: React leaves an unchanged style alone,
      // so the inline value may already carry an earlier correction.
      const spaces = Number(el.dataset.spaces);
      const painted = parseFloat(el.style.wordSpacing) || 0;
      const ws = painted + (parseFloat(el.style.width) - actual[i]) / spaces;
      el.style.wordSpacing = `${ws}px`;
    });
  });

  // Word motion. A new context means a new layout: home has moved.
  const layerRef = useRef<HTMLDivElement>(null);
  const motionCtx = useMemo<MotionContext>(
    () => ({
      paragraphs,
      columns,
      frameHeight: layout.height,
      flowOptions,
      justify: s.justify,
      font,
      letterSpacing,
      bodySize: s.bodySize,
      lineHeight: lh,
    }),
    [paragraphs, columns, layout, flowOptions, s.justify, font, letterSpacing, s.bodySize, lh],
  );
  const { specs, engine } = useWordMotion(frameRef, layerRef, motionCtx);
  const grabProps = {
    onPointerDown: (e: React.PointerEvent) => engine.grabDown(e.nativeEvent),
    onDoubleClick: () => engine.explodeFromWord(),
  };

  const renderPieces = (pieces: LinePiece[], para: number, grab: boolean) =>
    pieces.map((pc, j) =>
      pc.word === null ? (
        pc.text
      ) : (
        <span
          key={j}
          data-w={`${para}:${pc.word}`}
          data-grab={grab || undefined}
          className={grab ? styles.grab : undefined}
          {...(grab ? grabProps : null)}
        >
          {pc.text}
          {pc.hyphen && <span data-hy>-</span>}
        </span>
      ),
    );

  const renderLink = (link: LinkRange, children: React.ReactNode, key: number) => {
    const className = [
      styles.link,
      hoveredLink === link.id ? styles.linkHover : '',
      focusedLink === link.id ? styles.linkFocus : '',
    ].join(' ');
    const handlers = {
      onMouseEnter: () => setHoveredLink(link.id),
      onMouseLeave: () => setHoveredLink(null),
      tabIndex: -1,
      className,
    };
    return link.internal ? (
      <Link key={key} to={link.href} {...handlers}>
        {children}
      </Link>
    ) : (
      <a key={key} href={link.href} target="_blank" rel="noopener noreferrer" {...handlers}>
        {children}
      </a>
    );
  };

  return (
    <div
      ref={frameRef}
      className={`${styles.frame} ${specs ? styles.moving : ''}`}
      aria-hidden="true"
      style={{
        width: frameWidth,
        height: layout.height,
        fontFamily: cssFamily(face),
        fontSize: s.bodySize,
        fontStyle: face.style,
        fontWeight: face.weight,
        letterSpacing,
        lineHeight: `${lh}px`,
      }}
    >
      {showGuides && (
        <div className={styles.guides}>
          <div
            className={styles.baselines}
            style={{
              backgroundSize: `100% ${lh}px`,
              backgroundPositionY: baseline0 - lh + 0.5,
            }}
          />
          {columns.map((c, i) => (
            <div key={i} className={styles.columnGuide} style={{ left: c.x, width: c.w }} />
          ))}
        </div>
      )}

      <div data-set className={styles.setLayer}>
        {drop && dropLetter && columns[0] && (
          <div
            data-drop
            className={styles.dropCap}
            style={{ ...dropStyle, left: columns[0].x, top: drop.top }}
          >
            {dropLetter}
          </div>
        )}

        {layout.lines.map((line) => {
          const p = paragraphs[line.para];
          const runs = lineRuns(p, line.start, line.end, line.hyphenated);
          const spaces = runs.reduce(
            (n, r) => n + r.pieces.reduce((m, pc) => m + (pc.word === null ? pc.text.length : 0), 0),
            0,
          );
          const justify = s.justify && !line.lastOfParagraph && spaces > 0;
          const wordSpacing = justify ? (line.width - line.natural) / spaces : 0;
          return (
            <div
              key={line.key}
              className={styles.line}
              data-y={line.y}
              data-spaces={justify ? spaces : undefined}
              style={{
                transform: `translate(${line.x}px, ${line.y}px)`,
                width: line.width,
                height: lh,
                wordSpacing: wordSpacing || undefined,
              }}
            >
              {runs.map((r, i) => {
                const pieces = renderPieces(r.pieces, line.para, r.grab);
                return r.link ? renderLink(r.link, pieces, i) : <React.Fragment key={i}>{pieces}</React.Fragment>;
              })}
            </div>
          );
        })}
      </div>

      {specs && (
        <div ref={layerRef} className={styles.motionLayer}>
          {specs.map((f) => (
            <div
              key={f.key}
              data-k={f.key}
              className={[styles.frag, f.link && styles.fragLink, f.grab && styles.grab].filter(Boolean).join(' ')}
              style={{
                transform: `translate(${f.x}px, ${f.y}px)`,
                height: f.h,
                ...(f.drop ? dropStyle : null),
              }}
              {...(f.grab ? grabProps : null)}
            >
              {f.text}
              {f.hyphen && (
                <span data-hy className={styles.hy}>
                  -
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {layout.overset && <div className={styles.overset} title="Overset text" />}
    </div>
  );
};

export default Typeset;
