import React, { useEffect, useRef, useState } from 'react';
import styles from './TypeControls.module.css';
import type { ColumnMode, TypeSettings } from '../../typeset/types';
import { BODY_FONTS, DISPLAY_FONTS } from '../../typeset/fonts';
import { LIMITS, type NumericSetting } from '../../typeset/defaults';
import { useTheme } from '../../context/ThemeContext';

interface TypeControlsProps {
  settings: TypeSettings;
  /** Keys the visitor has changed from the breakpoint defaults. */
  overridden: Set<keyof TypeSettings>;
  onChange: (patch: Partial<TypeSettings>) => void;
  onReset: () => void;
  displayColorFallback: string;
  waving: boolean;
  onToggleWave: () => void;
  shuffled: boolean;
  onToggleShuffle: () => void;
  showGuides: boolean;
  onToggleGuides: () => void;
}

const round = (v: number, step: number) => Math.round(v / step) * step;
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/**
 * A number field whose label you can drag sideways to scrub the value, the
 * way Figma and InDesign fields work. Typing and arrow keys still work, since
 * the input underneath is an ordinary number input.
 */
const Scrub: React.FC<{
  name: NumericSetting;
  label: React.ReactNode;
  title: string;
  value: number;
  changed: boolean;
  disabled?: boolean;
  onChange: (v: number) => void;
}> = ({ name, label, title, value, changed, disabled, onChange }) => {
  const { min, max, step, unit } = LIMITS[name];
  const drag = useRef<{ x: number; v: number } | null>(null);
  const decimals = step < 1 ? (String(step).split('.')[1]?.length ?? 0) : 0;
  const set = (v: number) => onChange(clamp(Number(round(v, step).toFixed(decimals)), min, max));

  const onPointerDown = (e: React.PointerEvent) => {
    if (disabled) return;
    e.preventDefault();
    (e.target as Element).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, v: value };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    // One step per 4px of travel; hold Shift for fine control.
    const perPx = (step / 4) * (e.shiftKey ? 0.25 : 1);
    set(drag.current.v + (e.clientX - drag.current.x) * perPx);
  };
  const onPointerUp = () => {
    drag.current = null;
  };

  return (
    <label className={`${styles.scrub} ${changed ? styles.changed : ''} ${disabled ? styles.disabled : ''}`} title={title}>
      <span
        className={styles.scrubLabel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        aria-hidden="true"
      >
        {label}
      </span>
      <input
        type="number"
        className={styles.scrubInput}
        aria-label={title}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => {
          const v = parseFloat(e.target.value);
          if (!Number.isNaN(v)) set(v);
        }}
      />
      {unit && <span className={styles.unit}>{unit}</span>}
    </label>
  );
};

const Toggle: React.FC<{
  on: boolean;
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}> = ({ on, title, onClick, children }) => (
  <button type="button" className={`${styles.iconButton} ${on ? styles.on : ''}`} aria-pressed={on} title={title} aria-label={title} onClick={onClick}>
    {children}
  </button>
);

/** Tiny column diagrams for the grid mode switch. */
const ColumnGlyph: React.FC<{ mode: ColumnMode }> = ({ mode }) => {
  const widths = mode === 'even' ? [5, 5, 5] : mode === 'major-left' ? [9, 4] : [4, 9];
  let x = 1;
  return (
    <svg width="20" height="14" viewBox="0 0 20 14" aria-hidden="true">
      {widths.map((w, i) => {
        const r = <rect key={i} x={x} y={1} width={w} height={12} fill="none" stroke="currentColor" strokeWidth="1" />;
        x += w + 1.5;
        return r;
      })}
    </svg>
  );
};

const MODES: { mode: ColumnMode; label: string }[] = [
  { mode: 'even', label: 'Even columns' },
  { mode: 'major-left', label: 'Major column on the left' },
  { mode: 'major-right', label: 'Major column on the right' },
];

type Collection = 'display' | 'text' | 'grid';

const COLLECTIONS: { id: Collection; label: string; keys: (keyof TypeSettings)[] }[] = [
  { id: 'display', label: 'Display', keys: ['displayFont', 'displaySize', 'displayColor'] },
  {
    id: 'text',
    label: 'Text',
    keys: ['bodyFont', 'bodySize', 'leading', 'tracking', 'indent', 'paragraphSpace', 'dropLines', 'justify', 'hyphenate'],
  },
  { id: 'grid', label: 'Grid', keys: ['columns', 'columnMode', 'majorRatio', 'gutter', 'margin'] },
];

/**
 * The type tools, folded into collections. At rest only the collection tabs,
 * night mode and Reset show; a tab opens its controls in a tray below. A dot
 * marks a collection with changes from the defaults.
 */
const TypeControls: React.FC<TypeControlsProps> = (props) => {
  const { settings: s, overridden, onChange, onReset } = props;
  const { theme, toggleTheme } = useTheme();
  const [open, setOpen] = useState<Collection | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  // Close the tray on Escape or on a press outside the tools.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(null);
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  const num = (name: NumericSetting) => ({
    name,
    value: s[name] as number,
    changed: overridden.has(name),
    onChange: (v: number) => onChange({ [name]: v }),
  });

  return (
    <div className={styles.controls} ref={rootRef}>
      <div className={styles.bar} role="toolbar" aria-label="Type tools">
        {COLLECTIONS.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`${styles.tab} ${open === c.id ? styles.tabOpen : ''}`}
            aria-expanded={open === c.id}
            aria-controls={`type-tray-${c.id}`}
            onClick={() => setOpen((o) => (o === c.id ? null : c.id))}
          >
            {c.label}
            {c.keys.some((k) => overridden.has(k)) && <span className={styles.dot} aria-label="(changed)" />}
          </button>
        ))}
        <span className={styles.divider} aria-hidden="true" />
        <Toggle on={theme === 'dark'} title="Night mode" onClick={toggleTheme}>
          ◐
        </Toggle>
        <button type="button" className={styles.reset} onClick={onReset} disabled={overridden.size === 0}>
          Reset
        </button>
      </div>

      {open === 'display' && (
        <div id="type-tray-display" className={styles.tray} role="group" aria-label="Display">
          <select
            className={`${styles.select} ${overridden.has('displayFont') ? styles.changed : ''}`}
            aria-label="Display typeface"
            value={s.displayFont}
            onChange={(e) => onChange({ displayFont: e.target.value })}
          >
            {DISPLAY_FONTS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
          <Scrub {...num('displaySize')} label={<span className={styles.aa}>Aa</span>} title="Display size" />
          <label className={styles.swatch} title="Display color">
            <input
              type="color"
              aria-label="Display color"
              value={s.displayColor || props.displayColorFallback}
              onChange={(e) => onChange({ displayColor: e.target.value })}
            />
          </label>
          <Toggle on={props.waving} title="Wave" onClick={props.onToggleWave}>
            ≋
          </Toggle>
          <Toggle on={props.shuffled} title="Shuffle letters" onClick={props.onToggleShuffle}>
            ⤨
          </Toggle>
        </div>
      )}

      {open === 'text' && (
        <div id="type-tray-text" className={styles.tray} role="group" aria-label="Text">
          <select
            className={`${styles.select} ${overridden.has('bodyFont') ? styles.changed : ''}`}
            aria-label="Text typeface"
            value={s.bodyFont}
            onChange={(e) => onChange({ bodyFont: e.target.value })}
          >
            {BODY_FONTS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
          <Scrub {...num('bodySize')} label={<span className={styles.aa}>Aa</span>} title="Text size" />
          <Scrub {...num('leading')} label={<span className={styles.glyph}>↕A</span>} title="Leading" />
          <Scrub {...num('tracking')} label={<span className={styles.glyph}>V/A</span>} title="Tracking (1/1000 em)" />
          <Scrub {...num('indent')} label={<span className={styles.glyph}>⇥</span>} title="First-line indent" />
          <Scrub {...num('paragraphSpace')} label={<span className={styles.glyph}>¶</span>} title="Space between paragraphs" />
          <Scrub {...num('dropLines')} label={<span className={styles.glyph}>A̲</span>} title="Drop cap lines (0 for none)" />
          <Toggle on={s.justify} title="Justify" onClick={() => onChange({ justify: !s.justify })}>
            ≡
          </Toggle>
          <Toggle on={s.hyphenate} title="Hyphenate" onClick={() => onChange({ hyphenate: !s.hyphenate })}>
            hy‐
          </Toggle>
        </div>
      )}

      {open === 'grid' && (
        <div id="type-tray-grid" className={styles.tray} role="group" aria-label="Grid">
          <Scrub {...num('columns')} label={<span className={styles.glyph}>▥</span>} title="Columns" />
          <div className={styles.segmented} role="radiogroup" aria-label="Column widths">
            {MODES.map(({ mode, label }) => (
              <button
                key={mode}
                type="button"
                role="radio"
                aria-checked={s.columnMode === mode}
                aria-label={label}
                title={label}
                className={`${styles.iconButton} ${s.columnMode === mode ? styles.on : ''}`}
                onClick={() => onChange({ columnMode: mode })}
              >
                <ColumnGlyph mode={mode} />
              </button>
            ))}
          </div>
          <Scrub {...num('majorRatio')} label={<span className={styles.glyph}>◧</span>} title="Major column ratio" disabled={s.columnMode === 'even' || s.columns < 2} />
          <Scrub {...num('gutter')} label={<span className={styles.glyph}>⟷</span>} title="Gutter" />
          <Scrub {...num('margin')} label={<span className={styles.glyph}>⇤⇥</span>} title="Margins" />
          <Toggle on={props.showGuides} title="Show guides" onClick={props.onToggleGuides}>
            #
          </Toggle>
        </div>
      )}
    </div>
  );
};

export default TypeControls;
