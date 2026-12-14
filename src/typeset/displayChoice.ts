import { useSyncExternalStore } from 'react';
import { DISPLAY_FONTS, displayFont, type FontOption } from './fonts';

/**
 * The display face the visitor last chose on the home page, shared with the
 * rest of the site (the phone menu is set in it). It lives for the visit: it
 * survives moving between pages, and the home page picks it back up on return.
 */
let current = DISPLAY_FONTS[0].id;
const listeners = new Set<() => void>();

export const getDisplayChoice = () => current;

export function setDisplayChoice(id: string) {
  if (id === current) return;
  current = id;
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useDisplayFace = (): FontOption => displayFont(useSyncExternalStore(subscribe, getDisplayChoice));
