import { layoutNextLineRange, materializeLineRange, type LayoutCursor } from '@chenglou/pretext';
import type { Column, ColumnMode, Rect } from './types';
import { cursorOffset, type PreparedParagraph } from './prepare';

/**
 * The layout engine: threads paragraphs through a set of columns, like linked
 * text frames in InDesign, avoiding any exclusion rects (the drop cap, and a
 * word being dragged through the text). Pure functions over pretext handles, no DOM.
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
  /** Let the last column run past the frame instead of oversetting (used while text is displaced). */
  unboundedLast?: boolean;
}

/** What the flow needs from a paragraph: its text and pretext handle. */
export type FlowParagraph = Pick<PreparedParagraph, 'text' | 'prepared' | 'segStarts'>;

interface FlowResult {
  lines: SetLine[];
  overset: boolean;
}

/**
 * The spans of a column left free at one row, left to right. A shape in the
 * middle of a column splits the row, and text is set on both sides of it.
 */
function freeSpans(col: Column, y: number, h: number, exclusions: Rect[]): { x: number; w: number }[] {
  let spans = [{ l: col.x, r: col.x + col.w }];
  for (const ex of exclusions) {
    if (ex.y >= y + h || ex.y + ex.h <= y) continue;
    const next: { l: number; r: number }[] = [];
    for (const sp of spans) {
      if (ex.x + ex.w <= sp.l || ex.x >= sp.r) {
        next.push(sp);
        continue;
      }
      if (ex.x > sp.l) next.push({ l: sp.l, r: ex.x });
      if (ex.x + ex.w < sp.r) next.push({ l: ex.x + ex.w, r: sp.r });
    }
    spans = next;
  }
  return spans.map((sp) => ({ x: sp.l, w: sp.r - sp.l }));
}

const START: LayoutCursor = { segmentIndex: 0, graphemeIndex: 0 };

/**
 * Fill columns top to bottom, left to right, until the text runs out or the
 * frame (each column `frameHeight` tall) does. `materialize` is off while
 * balancing: only the final pass needs offsets and hyphen flags.
 */
export function flow(
  paras: FlowParagraph[],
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
  // The free spans of the current row, and which one is next.
  let row: { x: number; w: number }[] | null = null;
  let si = 0;
  const nextRow = () => {
    y += lh;
    row = null;
    si = 0;
  };

  while (pi < paras.length) {
    if (col >= columns.length) return { lines, overset: true };
    const bounded = !opts.unboundedLast || col < columns.length - 1;
    if (bounded && y + lh > frameHeight + 0.01) {
      col++;
      y = 0;
      row = null;
      si = 0;
      continue;
    }
    if (!bounded && y > frameHeight + 4000 * lh) return { lines, overset: true };

    row ??= freeSpans(columns[col], y, lh, opts.exclusions);
    if (si >= row.length) {
      nextRow();
      continue;
    }
    const span = row[si];
    const p = paras[pi];
    const indent = lineInPara === 0 && pi > 0 ? opts.indent : 0;
    const width = span.w - indent;
    if (width < opts.minLineWidth) {
      si++;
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
    if (range.end.graphemeIndex > 0 && span.w < columns[col].w - 0.5) {
      // Beside a shape, leave a span empty rather than break a word letter by letter to fill it.
      si++;
      continue;
    }

    const last = range.end.segmentIndex >= p.prepared.segments.length;
    if (materialize) {
      const start = cursorOffset(p, range.start);
      const end = cursorOffset(p, range.end);
      // Pretext appends '-' to a line that breaks at a soft hyphen; a hard hyphen is already in the text.
      const shown = p.text.slice(start, end).replace(/\u00AD/g, '').trimEnd();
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
    si++;
    if (last) {
      pi++;
      cursor = START;
      lineInPara = 0;
      nextRow();
      if (pi < paras.length) y += opts.paragraphSpace;
    } else if (si >= row.length) {
      nextRow();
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
export function balance(paras: FlowParagraph[], columns: Column[], opts: FlowOptions): BalancedLayout {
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
  /** Right edge of the letter's ink, from its left edge (swashes can pass the advance). */
  inkRight: number;
}

/**
 * Size a drop cap the way InDesign does: it runs from the cap height of
 * line 1 down to the baseline of line N. The letter is set in its own face
 * (the display face), so it is sized by its own ink rather than by a cap
 * height: script capitals rarely stop at the font's nominal cap height.
 *
 * It drops exactly N lines and never further: a swash that dips below its
 * baseline lifts the whole letter until the lowest ink sits on line N's
 * baseline, so any extra height rises above line 1 instead.
 *
 * Baselines come from the CSS line-box model: in a box `lh` tall, the
 * baseline sits half the leftover space below the font's ascent.
 */
export function dropCapMetrics(
  measure: (font: string, text: string) => TextMetrics,
  bodyAt: (size: number) => string,
  dropAt: (size: number) => string,
  bodySize: number,
  lh: number,
  lines: number,
  letter: string,
): DropCapMetrics {
  const body = measure(bodyAt(bodySize), 'H');
  const bodyAsc = body.fontBoundingBoxAscent;
  const bodyDesc = body.fontBoundingBoxDescent;
  const bodyCap = body.actualBoundingBoxAscent;
  const baseline0 = (lh - (bodyAsc + bodyDesc)) / 2 + bodyAsc;
  const baselineN = baseline0 + (lines - 1) * lh;

  const ref = measure(dropAt(100), letter);
  const inkPerPx = (ref.actualBoundingBoxAscent > 0 ? ref.actualBoundingBoxAscent : 70) / 100;
  const fontSize = ((lines - 1) * lh + bodyCap) / inkPerPx;

  const drop = measure(dropAt(fontSize), letter);
  const dAsc = drop.fontBoundingBoxAscent;
  const dDesc = drop.fontBoundingBoxDescent;
  const lineHeight = Math.ceil(dAsc + dDesc);
  const ownBaseline = (lineHeight - (dAsc + dDesc)) / 2 + dAsc;

  const tail = Math.max(0, drop.actualBoundingBoxDescent);

  return {
    fontSize,
    top: baselineN - ownBaseline - tail,
    advance: drop.width,
    lineHeight,
    inkRight: drop.actualBoundingBoxRight,
  };
}
