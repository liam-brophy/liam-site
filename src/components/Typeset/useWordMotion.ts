import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { MotionEngine, type FragmentSpec, type MotionContext } from '../../typeset/motion';
import { SECRET_GUIDE, logSecretGuide } from '../../typeset/secrets';

/** Key sequences, typed anywhere on the page (outside form fields). */
const KEY_TOKENS: Record<string, string> = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
const KONAMI = '↑↑↓↓←→←→ba';

const INTERACTIVE =
  'a, button, input, select, textarea, label, summary, nav, [contenteditable], [role="button"], [role="spinbutton"], [role="slider"], [role="tab"], [role="dialog"]';

const isEditable = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/**
 * Connects the motion engine to Typeset: keeps it up to date with the layout,
 * hands it the motion layer's elements, and listens for the tricks.
 *
 * `ctx` changes identity whenever the layout does; that is the signal that
 * home has moved and any displaced words should hurry back to it.
 */
export function useWordMotion(
  frameRef: RefObject<HTMLDivElement | null>,
  layerRef: RefObject<HTMLDivElement | null>,
  ctx: MotionContext,
) {
  const [specs, setSpecs] = useState<FragmentSpec[] | null>(null);
  const [engine] = useState(() => new MotionEngine(setSpecs));

  useLayoutEffect(() => {
    engine.setFrame(frameRef.current);
    engine.setContext(ctx);
  });

  // Declared after Typeset's optical correction, so the set lines are final when this reads them.
  const mounted = useRef(false);
  useLayoutEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    engine.rehome();
  }, [engine, ctx]);

  useLayoutEffect(() => {
    const els = new Map<string, HTMLElement>();
    layerRef.current?.querySelectorAll<HTMLElement>('[data-k]').forEach((el) => els.set(el.dataset.k!, el));
    engine.attach(els);
  }, [engine, specs, layerRef]);

  useEffect(() => {
    const inScope = (t: EventTarget | null) =>
      t instanceof Element && (!!t.closest('[data-typeset-scope]') || !!frameRef.current?.contains(t));
    const skip = (t: EventTarget | null) =>
      !(t instanceof Element) || !!t.closest(INTERACTIVE) || !!t.closest('[data-grab]');

    let lastGravity = 0;
    const dropGravity = () => {
      if (performance.now() - lastGravity < 400) return;
      lastGravity = performance.now();
      engine.gravity(1);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 || !inScope(e.target) || skip(e.target)) return;
      if (e.shiftKey) {
        e.preventDefault();
        engine.explodeAt(e.clientX, e.clientY);
      } else if (e.ctrlKey) {
        e.preventDefault();
        dropGravity();
      } else if (e.altKey) {
        e.preventDefault();
        engine.float();
      }
    };

    // On a Mac, Ctrl+click is a right-click: keep the menu away and drop the gravity anyway.
    const onContextMenu = (e: MouseEvent) => {
      if (!e.ctrlKey || !inScope(e.target) || skip(e.target)) return;
      e.preventDefault();
      dropGravity();
    };

    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
      if (!engine.active || engine.dragging || !inScope(e.target) || skip(e.target)) return;
      if (window.getSelection()?.toString()) return;
      engine.assemble();
    };

    let typed = '';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isEditable(e.target)) return;
      if (e.key === 'Escape') {
        engine.assemble();
        return;
      }
      const token = KEY_TOKENS[e.key] ?? (e.key.length === 1 ? e.key.toLowerCase() : '·');
      typed = (typed + token).slice(-12);
      const fire = (fn: () => void) => {
        typed = '';
        fn();
      };
      if (typed.endsWith('boom')) fire(() => engine.explodeCenter());
      else if (typed.endsWith('drop')) fire(() => engine.gravity(1));
      else if (typed.endsWith('float')) fire(() => engine.float());
      else if (typed.endsWith(KONAMI)) fire(() => engine.gravity(-1));
    };

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKeyDown);
      engine.dispose();
    };
  }, [engine, frameRef]);

  // The easter egg: the cheat sheet as a comment right beside the bio, for anyone who inspects it.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const note = document.createComment(SECRET_GUIDE);
    frame.insertBefore(note, frame.firstChild);
    logSecretGuide();
    return () => note.remove();
  }, [frameRef]);

  return { specs, engine };
}
