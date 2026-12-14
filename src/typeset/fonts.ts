/**
 * Font menu for the type controls, plus helpers that keep pretext's canvas
 * measurements and the CSS that paints the text describing the same face.
 *
 * Google faces are loaded from index.html; the Adobe kit (kbv3wdg) supplies
 * adso, rl-limo, arial-nova and every display face.
 * TODO: the mockups set the text in a Garamond; add it to the kit and list it here.
 */

export interface FontOption {
  id: string;
  label: string;
  family: string;
  style: 'normal' | 'italic';
  weight: number;
  fallback: string;
}

export const BODY_FONTS: FontOption[] = [
  { id: 'eb-garamond', label: 'EB Garamond', family: 'EB Garamond', style: 'normal', weight: 400, fallback: 'serif' },
  { id: 'cormorant', label: 'Cormorant Garamond', family: 'Cormorant Garamond', style: 'normal', weight: 500, fallback: 'serif' },
  { id: 'libre-caslon', label: 'Libre Caslon', family: 'Libre Caslon Text', style: 'normal', weight: 400, fallback: 'serif' },
  { id: 'crimson', label: 'Crimson Pro', family: 'Crimson Pro', style: 'normal', weight: 400, fallback: 'serif' },
  { id: 'rl-limo', label: 'RL Limo', family: 'rl-limo', style: 'normal', weight: 400, fallback: 'serif' },
  { id: 'adso', label: 'Adso', family: 'adso', style: 'normal', weight: 400, fallback: 'sans-serif' },
  { id: 'arial-nova', label: 'Arial Nova', family: 'arial-nova', style: 'normal', weight: 400, fallback: 'sans-serif' },
];

/** The headline faces, all from the Adobe kit (kbv3wdg). Venganza first: it is the default. */
export const DISPLAY_FONTS: FontOption[] = [
  { id: 'venganza', label: 'Venganza', family: 'venganza-vf', style: 'normal', weight: 400, fallback: 'serif' },
  { id: 'tt-cometus', label: 'TT Cometus', family: 'tt-cometus', style: 'normal', weight: 400, fallback: 'sans-serif' },
  { id: 'cofo-cinema', label: 'CoFo Cinema', family: 'cofo-cinema1909', style: 'normal', weight: 100, fallback: 'sans-serif' },
  { id: 'cisne', label: 'Cisne VF', family: 'cisne-vf', style: 'normal', weight: 400, fallback: 'serif' },
  { id: 'at-kyrios', label: 'AT Kyrios', family: 'at-kyrios-display', style: 'normal', weight: 400, fallback: 'serif' },
  { id: 'schmaltzy', label: 'Schmaltzy', family: 'schmaltzy', style: 'normal', weight: 400, fallback: 'serif' },
];

const byId = (list: FontOption[], id: string) => list.find((f) => f.id === id) ?? list[0];
export const bodyFont = (id: string) => byId(BODY_FONTS, id);
export const displayFont = (id: string) => byId(DISPLAY_FONTS, id);

/** The canvas `font` shorthand pretext measures with. No fallback on purpose. */
export const canvasFont = (f: FontOption, size: number) =>
  `${f.style} ${f.weight} ${size}px "${f.family}"`;

export const cssFamily = (f: FontOption) => `"${f.family}", ${f.fallback}`;

/**
 * Wait until a face can paint. Pretext measures with canvas, which silently
 * falls back to a default face while a web font is still loading, so every
 * width measured before this resolves would be wrong.
 */
export async function ensureFont(f: FontOption, sample = 'Hamburgefontsiv'): Promise<boolean> {
  if (typeof document === 'undefined' || !document.fonts) return true;
  try {
    const faces = await document.fonts.load(canvasFont(f, 16), sample);
    return faces.length > 0;
  } catch {
    return false;
  }
}

let ctx: CanvasRenderingContext2D | null = null;
/** Canvas text metrics for one string, in the given canvas font. */
export function measureText(font: string, text: string): TextMetrics {
  if (!ctx) ctx = document.createElement('canvas').getContext('2d');
  ctx!.font = font;
  return ctx!.measureText(text);
}
