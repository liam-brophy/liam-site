import type { TypeSettings } from './types';

/**
 * Default spec per window width. A visitor's changes are kept as overrides on
 * top of these, so an untouched setting keeps following the breakpoints while
 * the window resizes, and Reset just drops the overrides.
 *
 * `width` is the width the page has to work with (the window minus the rail).
 */
interface Breakpoint {
  min: number;
  spec: Omit<TypeSettings, 'displaySize'> & { displayScale: number; displayMin: number; displayMax: number };
}

const shared = {
  displayFont: 'venganza',
  displayColor: '',
  bodyFont: 'eb-garamond',
  tracking: 0,
  indent: 1.5,
  paragraphSpace: 0,
  dropLines: 2,
  justify: true,
  hyphenate: true,
  majorRatio: 2.6,
} as const;

const BREAKPOINTS: Breakpoint[] = [
  // Wide desktop: four even columns, as in the second and third mockups.
  {
    min: 1500,
    spec: { ...shared, bodySize: 20, leading: 30, columns: 4, columnMode: 'even', gutter: 36, margin: 112, displayScale: 0.085, displayMin: 96, displayMax: 168 },
  },
  {
    min: 1180,
    spec: { ...shared, bodySize: 19, leading: 28, columns: 4, columnMode: 'even', gutter: 32, margin: 80, displayScale: 0.09, displayMin: 88, displayMax: 150 },
  },
  // Laptop / landscape tablet: a major and a minor column, as in the first mockup.
  {
    min: 860,
    spec: { ...shared, bodySize: 18, leading: 27, columns: 2, columnMode: 'major-left', gutter: 40, margin: 56, displayScale: 0.095, displayMin: 72, displayMax: 120 },
  },
  {
    min: 560,
    spec: { ...shared, bodySize: 17, leading: 25, columns: 2, columnMode: 'even', gutter: 24, margin: 36, displayScale: 0.11, displayMin: 56, displayMax: 96 },
  },
  {
    min: 0,
    spec: { ...shared, bodySize: 17, leading: 25, columns: 1, columnMode: 'even', gutter: 20, margin: 20, displayScale: 0.13, displayMin: 40, displayMax: 72, indent: 1.2 },
  },
];

export function defaultsForWidth(width: number): TypeSettings {
  const bp = BREAKPOINTS.find((b) => width >= b.min) ?? BREAKPOINTS[BREAKPOINTS.length - 1];
  const { displayScale, displayMin, displayMax, ...spec } = bp.spec;
  const displaySize = Math.round(Math.min(displayMax, Math.max(displayMin, width * displayScale)));
  return { ...spec, displaySize };
}

/** Ranges for the scrub fields; also used to clamp typed values. */
export const LIMITS = {
  displaySize: { min: 24, max: 240, step: 1, unit: 'px' },
  bodySize: { min: 10, max: 40, step: 0.5, unit: 'px' },
  leading: { min: 10, max: 72, step: 0.5, unit: 'px' },
  tracking: { min: -100, max: 300, step: 5, unit: '' },
  indent: { min: 0, max: 6, step: 0.25, unit: 'em' },
  paragraphSpace: { min: 0, max: 3, step: 0.5, unit: 'ln' },
  dropLines: { min: 0, max: 5, step: 1, unit: 'ln' },
  columns: { min: 1, max: 6, step: 1, unit: '' },
  majorRatio: { min: 1.25, max: 4, step: 0.05, unit: '×' },
  gutter: { min: 0, max: 120, step: 1, unit: 'px' },
  margin: { min: 0, max: 240, step: 1, unit: 'px' },
} as const;

export type NumericSetting = keyof typeof LIMITS;
