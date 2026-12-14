import { prepareWithSegments, type LayoutCursor, type PreparedTextWithSegments } from '@chenglou/pretext';
import { hyphenateSync } from 'hyphen/en';
import type { BioParagraph, LinkRange } from './types';

const SOFT_HYPHEN = '­';

/** One paragraph, measured once and reusable at any column width. */
export interface PreparedParagraph {
  index: number;
  /** The exact text handed to pretext: whitespace collapsed, soft hyphens in. */
  text: string;
  prepared: PreparedTextWithSegments;
  /** UTF-16 offset where each pretext segment starts in `text`. */
  segStarts: number[];
  links: LinkRange[];
  /** The grabbable word's place in `text`, if this paragraph has it. */
  grab: { start: number; end: number } | null;
  /** Spaces before each offset of `text`, i.e. the index of the word there. */
  spaceBefore: Uint16Array;
}

export interface PrepareOptions {
  font: string;
  letterSpacing: number;
  hyphenate: boolean;
  /** Pull the first letter of the first paragraph out for a drop cap. */
  dropCap: boolean;
}

export interface PreparedBio {
  paragraphs: PreparedParagraph[];
  dropLetter: string | null;
}

/**
 * Turn authored runs into pretext handles. This is the expensive step (canvas
 * measures every segment), so callers memoize on font, tracking and hyphenation
 * only; column width, leading and the grid never re-run it.
 */
export function prepareBio(bio: BioParagraph[], opts: PrepareOptions): PreparedBio {
  let dropLetter: string | null = null;

  const paragraphs = bio.map((runs, index) => {
    let text = '';
    const links: LinkRange[] = [];
    let grab: { start: number; end: number } | null = null;

    runs.forEach((run, r) => {
      let piece = run.text.replace(/\s+/g, ' ');
      // Collapse a space shared across a run boundary, as CSS would.
      if (text.endsWith(' ') && piece.startsWith(' ')) piece = piece.slice(1);
      if (text.length === 0) piece = piece.trimStart();

      if (index === 0 && opts.dropCap && text.length === 0 && dropLetter === null) {
        const first = Array.from(piece)[0];
        if (first && /\p{L}/u.test(first)) {
          dropLetter = first;
          piece = piece.slice(first.length);
        }
      }

      if (opts.hyphenate) piece = hyphenateSync(piece);

      const start = text.length;
      text += piece;
      if (run.href) {
        links.push({ id: `${index}-${r}`, start, end: text.length, href: run.href, internal: !!run.internal });
      }
      if (run.grab) grab = { start, end: text.length };
    });

    text = text.trimEnd();
    const prepared = prepareWithSegments(text, opts.font, { letterSpacing: opts.letterSpacing });

    const segStarts: number[] = [];
    let offset = 0;
    for (const seg of prepared.segments) {
      segStarts.push(offset);
      offset += seg.length;
    }
    if (import.meta.env.DEV && prepared.segments.join('') !== text) {
      // Offsets below assume pretext kept every character; warn if it didn't.
      console.warn('[typeset] segments differ from source text in paragraph', index);
    }

    const spaceBefore = new Uint16Array(text.length + 1);
    for (let i = 0; i < text.length; i++) spaceBefore[i + 1] = spaceBefore[i] + (text[i] === ' ' ? 1 : 0);

    return { index, text, prepared, segStarts, links, grab, spaceBefore };
  });

  return { paragraphs, dropLetter };
}

// The project's TS lib predates Intl.Segmenter's typings; every target browser has it.
interface GraphemeSegmenter {
  segment(text: string): Iterable<{ index: number }>;
}
let segmenter: GraphemeSegmenter | null = null;

/** A pretext cursor as a UTF-16 offset into the paragraph's `text`. */
export function cursorOffset(p: Pick<PreparedParagraph, 'text' | 'prepared' | 'segStarts'>, c: LayoutCursor): number {
  if (c.segmentIndex >= p.segStarts.length) return p.text.length;
  const base = p.segStarts[c.segmentIndex];
  if (c.graphemeIndex === 0) return base;
  // Only reached when a word is broken mid-way (overflow-wrap in a very narrow column).
  segmenter ??= new (Intl as unknown as { Segmenter: new (l?: string, o?: object) => GraphemeSegmenter }).Segmenter(
    undefined,
    { granularity: 'grapheme' },
  );
  let n = 0;
  for (const g of segmenter.segment(p.prepared.segments[c.segmentIndex])) {
    if (n === c.graphemeIndex) return base + g.index;
    n++;
  }
  return base + p.prepared.segments[c.segmentIndex].length;
}

/** A word (or the part of one that fits on this line), or the space between words. */
export interface LinePiece {
  text: string;
  /** Index of the word in its paragraph; null for a space. */
  word: number | null;
  /** The line breaks inside this word at a soft hyphen: show a '-' after it. */
  hyphen: boolean;
}

export interface LineRun {
  link: LinkRange | null;
  grab: boolean;
  pieces: LinePiece[];
}

/**
 * The visible runs of one line, split wherever a link or the grabbable word
 * starts or ends, and into words and spaces so each word can be measured and
 * picked up on its own. Soft hyphens are dropped; the piece the line breaks
 * in is flagged for a real hyphen.
 */
export function lineRuns(p: PreparedParagraph, start: number, end: number, hyphenated: boolean): LineRun[] {
  const cuts = new Set([start, end]);
  const bounds = [...p.links, ...(p.grab ? [p.grab] : [])];
  for (const l of bounds) {
    if (l.start > start && l.start < end) cuts.add(l.start);
    if (l.end > start && l.end < end) cuts.add(l.end);
  }
  const points = [...cuts].sort((a, b) => a - b);
  const runs: LineRun[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const link = p.links.find((l) => l.start <= a && l.end >= b) ?? null;
    const grab = !!p.grab && p.grab.start <= a && p.grab.end >= b;
    let word = p.spaceBefore[a];
    const pieces: LinePiece[] = [];
    for (const tok of p.text.slice(a, b).split(/( +)/)) {
      if (!tok) continue;
      if (tok[0] === ' ') {
        pieces.push({ text: tok, word: null, hyphen: false });
        word += tok.length;
      } else {
        const text = tok.split(SOFT_HYPHEN).join('');
        if (text) pieces.push({ text, word, hyphen: false });
      }
    }
    if (pieces.length) runs.push({ link, grab, pieces });
  }
  // Spaces hanging past the line end are not part of its width.
  while (runs.length) {
    const last = runs[runs.length - 1];
    while (last.pieces.length && last.pieces[last.pieces.length - 1].word === null) last.pieces.pop();
    if (last.pieces.length) break;
    runs.pop();
  }
  if (hyphenated && runs.length) {
    const pieces = runs[runs.length - 1].pieces;
    pieces[pieces.length - 1].hyphen = true;
  }
  return runs;
}
