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
const endsParagraph = (p: FlowParagraph, c: LayoutCursor) => c.segmentIndex >= p.prepared.segments.length;

/** Per paragraph, the width of its text from each segment to the end. */
const suffixCache = new WeakMap<object, Float64Array>();
function restWidth(p: FlowParagraph, c: LayoutCursor): number {
  let suffix = suffixCache.get(p.prepared);
  if (!suffix) {
    const { widths } = p.prepared;
    suffix = new Float64Array(widths.length + 1);
    for (let i = widths.length - 1; i >= 0; i--) suffix[i] = suffix[i + 1] + widths[i];
    suffixCache.set(p.prepared, suffix);
  }
  return suffix[Math.min(c.segmentIndex, suffix.length - 1)];
}

/** If the rest of the paragraph from `c` fits on one line of `width`, that line. */
function finalLine(p: FlowParagraph, c: LayoutCursor, width: number) {
  // Cheap test first: most lines are nowhere near their paragraph's end.
  if (c.graphemeIndex === 0 && restWidth(p, c) > width + 0.5) return null;
  const line = layoutNextLineRange(p.prepared, width, c);
  return line && endsParagraph(p, line.end) ? line : null;
}

/** Whether the text from `a` to `b` holds a word space after a word, i.e. two words or more. */
function hasWordSpace(p: FlowParagraph, a: LayoutCursor, b: LayoutCursor): boolean {
  const { kinds } = p.prepared;
  let word = false;
  for (let i = a.segmentIndex; i < Math.min(b.segmentIndex, kinds.length); i++) {
    if (kinds[i] === 'text') word = true;
    else if (kinds[i] === 'space' && word) return true;
  }
  return false;
}

/**
 * Re-break the second-to-last line of a paragraph short, one break at a time,
 * until the last line holds at least two words. The shortened line is still
 * justified to the full measure, so it sets a little looser: the trade a
 * typesetter makes by hand. Returns null when no earlier break works.
 */
function keepEnd(p: FlowParagraph, cursor: LayoutCursor, range: LineRange, width: number, nextWidth: number) {
  let current = range;
  for (let i = 0; i < 24; i++) {
    // Narrow until the break moves back. Reported widths can run a touch past what the fit test
    // needs (a line ending in a hyphen under tracking), so shave on until it does.
    let narrower = current.width - 0.5;
    let shorter = layoutNextLineRange(p.prepared, narrower, cursor);
    while (shorter && shorter.end.segmentIndex >= current.end.segmentIndex && narrower >= width * 0.4) {
      narrower -= 1;
      shorter = layoutNextLineRange(p.prepared, narrower, cursor);
    }
    if (narrower < width * 0.4) return null;
    if (!shorter || shorter.end.graphemeIndex > 0 || shorter.end.segmentIndex >= current.end.segmentIndex) return null;
    current = shorter;
    const tail = finalLine(p, shorter.end, nextWidth);
    if (!tail) return null;
    if (hasWordSpace(p, shorter.end, tail.end)) return shorter;
  }
  return null;
}

type LineRange = NonNullable<ReturnType<typeof layoutNextLineRange>>;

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

    let range = layoutNextLineRange(p.prepared, width, cursor);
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

    // Keep every paragraph's end together, whatever the settings (see keepEnd).
    if (!endsParagraph(p, range.end)) {
      const foot = bounded && si === row.length - 1 && y + 2 * lh > frameHeight + 0.01;
      const nextWidth = foot ? columns[col + 1]?.w : columns[col].w;
      const tail = nextWidth === undefined ? null : finalLine(p, range.end, nextWidth);
      if (tail) {
        // Widow: the paragraph's last line would open the next column alone. Send this line over with it.
        if (foot && y > 0) {
          col++;
          y = 0;
          row = null;
          si = 0;
          continue;
        }
        // Runt: the last line would hold one word, or the tail of a hyphenated one. Bring a word down to it.
        if (!hasWordSpace(p, range.end, tail.end)) range = keepEnd(p, cursor, range, width, nextWidth!) ?? range;
      }
    }

    const last = endsParagraph(p, range.end);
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
