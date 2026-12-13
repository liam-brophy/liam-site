import { layoutNextLineRange, materializeLineRange, type LayoutCursor } from '@chenglou/pretext';
import type { Column, ColumnMode, Rect } from './types';
import { cursorOffset, type PreparedParagraph } from './prepare';

/**
 * The layout engine: threads paragraphs through a set of columns, like linked
 * text frames in InDesign, avoiding any exclusion rects (the drop cap today,
 * moving shapes later). Pure functions over pretext handles, no DOM.
 */

export function computeColumns(
  frameWidth: number,
  count: number,
  gutter: number,
  mode: ColumnMode,
  majorRatio: number,
): Column[] {
  const n = Math.max(1, Math.round(count));
  const weights = Array.from({ length: n }, () => 1);
  if (n > 1 && mode === 'major-left') weights[0] = majorRatio;
  if (n > 1 && mode === 'major-right') weights[n - 1] = majorRatio;

  const total = weights.reduce((a, b) => a + b, 0);
  const unit = Math.max(0, frameWidth - gutter * (n - 1)) / total;
  let x = 0;
  return weights.map((w) => {
    const col = { x, w: unit * w };
    x += col.w + gutter;
    return col;
  });
}

/** One set line. Offsets index into its paragraph's `text`. */
export interface SetLine {
  /** Stable across re-layouts while the line starts at the same text. */
  key: string;
  para: number;
  column: number;
  x: number;
  y: number;
  /** The measure this line was set to. */
  width: number;
  /** The width its text actually takes. */
  natural: number;
  start: number;
  end: number;
  firstOfParagraph: boolean;
  lastOfParagraph: boolean;
  hyphenated: boolean;
}

export interface FlowOptions {
  lineHeight: number;
  /** First-line indent in px for paragraphs after the first. */
  indent: number;
  /** Extra space between paragraphs in px. */
  paragraphSpace: number;
  exclusions: Rect[];
  /** Rows narrower than this are skipped rather than set. */
  minLineWidth: number;
}

interface FlowResult {
  lines: SetLine[];
  overset: boolean;
}

/**
 * The span of a column left free at one row. An exclusion touching the
 * column's left or right edge trims that side; one in the middle keeps the
 * wider side. (Setting text on both sides of a shape is a later step.)
 */
function freeSpan(col: Column, y: number, h: number, exclusions: Rect[]): { x: number; w: number } {
  let left = col.x;
  let right = col.x + col.w;
  for (const ex of exclusions) {
    if (ex.y >= y + h || ex.y + ex.h <= y) continue;
    const exL = ex.x;
    const exR = ex.x + ex.w;
    if (exR <= left || exL >= right) continue;
    if (exL <= left) left = Math.max(left, exR);
    else if (exR >= right) right = Math.min(right, exL);
    else if (exL - left >= right - exR) right = exL;
    else left = exR;
  }
  return { x: left, w: Math.max(0, right - left) };
}

const START: LayoutCursor = { segmentIndex: 0, graphemeIndex: 0 };

/**
 * Fill columns top to bottom, left to right, until the text runs out or the
 * frame (each column `frameHeight` tall) does. `materialize` is off while
 * balancing: only the final pass needs offsets and hyphen flags.
 */
export function flow(
  paras: PreparedParagraph[],
  columns: Column[],
  frameHeight: number,
  opts: FlowOptions,
  materialize = true,
): FlowResult {
  const lines: SetLine[] = [];
  const { lineHeight: lh } = opts;
  let pi = 0;
  let cursor = START;
  let lineInPara = 0;
  let col = 0;
  let y = 0;

  while (pi < paras.length) {
    if (col >= columns.length) return { lines, overset: true };
    if (y + lh > frameHeight + 0.01) {
      col++;
      y = 0;
      continue;
    }
    const p = paras[pi];
    const span = freeSpan(columns[col], y, lh, opts.exclusions);
    const indent = lineInPara === 0 && pi > 0 ? opts.indent : 0;
    const width = span.w - indent;
    if (width < opts.minLineWidth) {
      y += lh;
      continue;
    }

    const range = layoutNextLineRange(p.prepared, width, cursor);
    if (range === null) {
      // Empty paragraph, or the cursor already sat at its end.
      pi++;
      cursor = START;
      lineInPara = 0;
      continue;
    }

    const last = range.end.segmentIndex >= p.prepared.segments.length;
    if (materialize) {
      const start = cursorOffset(p, range.start);
      const end = cursorOffset(p, range.end);
      // Pretext appends '-' to a line that breaks at a soft hyphen; a hard hyphen is already in the text.
      const shown = p.text.slice(start, end).replace(/­/g, '').trimEnd();
      lines.push({
        key: `${pi}:${start}`,
        para: pi,
        column: col,
        x: span.x + indent,
        y,
        width,
        natural: range.width,
        start,
        end,
        firstOfParagraph: lineInPara === 0,
        lastOfParagraph: last,
        hyphenated: !shown.endsWith('-') && materializeLineRange(p.prepared, range).text.endsWith('-'),
      });
    }

    cursor = range.end;
    lineInPara++;
    y += lh;
    if (last) {
      pi++;
      cursor = START;
      lineInPara = 0;
      if (pi < paras.length) y += opts.paragraphSpace;
    }
  }
  return { lines, overset: false };
}

export interface BalancedLayout {
  lines: SetLine[];
  /** Height of the tallest column, i.e. the frame. */
  height: number;
  overset: boolean;
}

/**
 * Balanced columns: the shortest frame that holds all the text. Each trial is
 * a full re-flow, which only works because pretext line-breaking is
 * arithmetic over cached widths — a DOM version would reflow every probe.
 */
export function balance(paras: PreparedParagraph[], columns: Column[], opts: FlowOptions): BalancedLayout {
  const lh = opts.lineHeight;
  const fits = (rows: number) => !flow(paras, columns, rows * lh, opts, false).overset;

  let hi = 4;
  const MAX_ROWS = 4000;
  while (!fits(hi) && hi < MAX_ROWS) hi *= 2;
  let lo = 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (fits(mid)) hi = mid;
    else lo = mid + 1;
  }

  const result = flow(paras, columns, hi * lh, opts, true);
  const bottom = result.lines.reduce((m, l) => Math.max(m, l.y + lh), 0);
  const exclusionBottom = opts.exclusions.reduce((m, e) => Math.max(m, e.y + e.h), 0);
  return { lines: result.lines, height: Math.max(bottom, exclusionBottom), overset: result.overset };
}

export interface DropCapMetrics {
  fontSize: number;
  /** Top of the drop cap's line box, so its baseline sits on line N's. */
  top: number;
  advance: number;
  lineHeight: number;
}

/**
 * Size a drop cap the way InDesign does: its cap height runs from the cap
 * height of line 1 down to the baseline of line N.
 *
 * Baselines come from the CSS line-box model: in a box `lh` tall, the
 * baseline sits half the leftover space below the font's ascent.
 */
export function dropCapMetrics(
  measure: (font: string, text: string) => TextMetrics,
  fontAt: (size: number) => string,
  bodySize: number,
  lh: number,
  lines: number,
  letter: string,
): DropCapMetrics {
  const body = measure(fontAt(bodySize), 'H');
  const bodyAsc = body.fontBoundingBoxAscent;
  const bodyDesc = body.fontBoundingBoxDescent;
  const bodyCap = body.actualBoundingBoxAscent;
  const baseline0 = (lh - (bodyAsc + bodyDesc)) / 2 + bodyAsc;
  const baselineN = baseline0 + (lines - 1) * lh;

  const ref = measure(fontAt(100), 'H');
  const capPerPx = ref.actualBoundingBoxAscent / 100;
  const fontSize = ((lines - 1) * lh + bodyCap) / capPerPx;

  const drop = measure(fontAt(fontSize), letter);
  const dAsc = drop.fontBoundingBoxAscent;
  const dDesc = drop.fontBoundingBoxDescent;
  const lineHeight = Math.ceil(dAsc + dDesc);
  const ownBaseline = (lineHeight - (dAsc + dDesc)) / 2 + dAsc;

  return { fontSize, top: baselineN - ownBaseline, advance: drop.width, lineHeight };
}
