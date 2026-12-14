/**
 * Shared types for the pretext typesetting engine that drives the home page.
 *
 * Coordinates are in CSS pixels relative to the top-left of the text frame
 * (the box inside the page margins that holds every column).
 */

export type ColumnMode = 'even' | 'major-left' | 'major-right';

/** Everything a visitor can change from the type controls. */
export interface TypeSettings {
  /* Display (the headline) */
  displayFont: string;
  displaySize: number;
  displayColor: string; // '' = follow the theme

  /* Text (the bio) */
  bodyFont: string;
  bodySize: number;
  /** Absolute leading in px, like InDesign: changing size does not change it. */
  leading: number;
  /** Tracking in 1/1000 em, like InDesign. */
  tracking: number;
  /** First-line indent of every paragraph after the first, in em. */
  indent: number;
  /** Space between paragraphs, in lines (0.5 steps keep a half-line grid). */
  paragraphSpace: number;
  /** Lines the drop cap spans; 0 turns it off. */
  dropLines: number;
  justify: boolean;
  hyphenate: boolean;

  /* Grid */
  columns: number;
  columnMode: ColumnMode;
  /** How many times wider the major column is than a minor one. */
  majorRatio: number;
  gutter: number;
  margin: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Column {
  x: number;
  w: number;
}

/** A run of bio copy as authored; `href` makes it an underlined link. */
export interface BioRun {
  text: string;
  href?: string;
  /** Internal routes go through react-router; everything else opens a new tab. */
  internal?: boolean;
  /** A word the visitor can pick up and drag through the text. */
  grab?: boolean;
}

export type BioParagraph = BioRun[];

/** A link's place in a prepared paragraph's text, as UTF-16 offsets. */
export interface LinkRange {
  id: string;
  start: number;
  end: number;
  href: string;
  internal: boolean;
}
