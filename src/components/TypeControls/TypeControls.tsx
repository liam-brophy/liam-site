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
  /** Drop one override, returning that setting to its breakpoint default. */
  onClear: (key: keyof TypeSettings) => void;
  displayColorFallback: string;
  waving: boolean;
  onToggleWave: () => void;
  shuffled: boolean;
  onToggleShuffle: () => void;
  showGuides: boolean;
  onToggleGuides: () => void;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const decimalsOf = (step: number) => (String(step).split('.')[1] ?? '').length;
/** Snap to the step grid and strip float noise (0.1 + 0.2 → 0.3, not 0.30000000000000004). */
const snap = (v: number, step: number, min: number, max: number) =>
  clamp(Number((Math.round(v / step) * step).toFixed(decimalsOf(step))), min, max);
/** Accepts "18", "18px", " 1,5 ", "-20"; anything else is null. */
const parse = (raw: string) => {
  const m = raw.trim().replace(',', '.').match(/^[-+]?\d*\.?\d+/);
  return m ? parseFloat(m[0]) : null;
};

/**
 * A number field you can type into, step with the arrow keys, or scrub by
 * dragging its label, the way Figma and InDesign fields work.
 *
 * - Typing edits a draft. In-range values preview live; nothing is clamped
 *   until you press Enter or leave the field, so "1" on the way to "18" is fine.
 * - Escape restores the value the field had when you entered it.
 * - ↑/↓ step by one step, Shift+↑/↓ by ten.
 * - Dragging the label moves the value; Shift drags finely. A press without
 *   movement just selects the field. Double-click the label to reset it.
 */
const Scrub: React.FC<{
  name: NumericSetting;
  label: React.ReactNode;
  title: string;
  value: number;
  changed: boolean;
  disabled?: boolean;
  onChange: (v: number) => void;
  onClear: () => void;
}> = ({ name, label, title, value, changed, disabled, onChange, onClear }) => {
  const { min, max, step, unit } = LIMITS[name];
  const fmt = (v: number) => String(Number(v.toFixed(decimalsOf(step))));
  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const entryValue = useRef(value);
  const entryChanged = useRef(changed);
  const cancelled = useRef(false);

  const commit = () => {
    if (cancelled.current) {
      cancelled.current = false;
    } else if (draft !== null) {
      const v = parse(draft);
      if (v !== null) onChange(snap(v, step, min, max));
    }
    setDraft(null);
  };

  // Drop an in-progress typed edit without committing it, so a drag or a
  // reset isn't overwritten by a stale draft when the field loses focus.
  const abandonEdit = () => {
    if (draft === null) return;
    cancelled.current = true;
    inputRef.current?.blur();
    setDraft(null);
  };

  const stepBy = (dir: number, big: boolean) => {
    const base = parse(draft ?? '') ?? value;
    const v = snap(base + dir * step * (big ? 10 : 1), step, min, max);
    onChange(v);
    setDraft(fmt(v));
  };

  // Scrubbing: about 240px of travel covers the whole range, kept between
  // 1.5px and 14px per step so short ranges (columns) don't jump.
  const pxPerStep = clamp(240 / ((max - min) / step), 1.5, 14);
  const drag = useRef<{ x: number; v: number; moved: boolean } | null>(null);

  const onPointerDown = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (disabled || e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, v: value, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLSpanElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) < 3) return; // a click, not a drag
    if (!d.moved) abandonEdit();
    d.moved = true;
    const steps = Math.round(dx / (pxPerStep * (e.shiftKey ? 4 : 1)));
    const v = snap(d.v + steps * step, step, min, max);
    if (v !== value) onChange(v);
  };
  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (d && !d.moved) inputRef.current?.select();
  };

  return (
    <div
      className={`${styles.scrub} ${changed ? styles.changed : ''} ${disabled ? styles.disabled : ''}`}
      title={`${title}. Drag to adjust, double-click to reset.`}
    >
      <span
        className={styles.scrubLabel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={() => {
          if (disabled) return;
          abandonEdit();
          onClear();
        }}
        aria-hidden="true"
      >
        {label}
      </span>
      <input
        ref={inputRef}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        className={styles.scrubInput}
        aria-label={`${title}${unit ? ` (${unit})` : ''}`}
        role="spinbutton"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        value={draft ?? fmt(value)}
        disabled={disabled}
        onFocus={(e) => {
          entryValue.current = value;
          entryChanged.current = changed;
          setDraft(fmt(value));
          e.currentTarget.select();
        }}
        onChange={(e) => {
          setDraft(e.target.value);
          const v = parse(e.target.value);
          if (v !== null && v >= min && v <= max) onChange(snap(v, step, min, max));
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.currentTarget.blur();
          } else if (e.key === 'Escape') {
            // Cancel this edit only; don't let the tray's Escape close the tools too.
            e.stopPropagation();
            cancelled.current = true;
            // A field that was on its default goes back to following the defaults.
            if (entryChanged.current) onChange(entryValue.current);
            else onClear();
            e.currentTarget.blur();
          } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            stepBy(e.key === 'ArrowUp' ? 1 : -1, e.shiftKey);
          }
        }}
      />
      {unit && <span className={styles.unit}>{unit}</span>}
    </div>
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
    onClear: () => props.onClear(name),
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
