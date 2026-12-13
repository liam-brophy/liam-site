import type { BioParagraph } from './types';
import { LINKS } from '../data/links';

export const HEADLINE = "I'm Liam, a designer and developer.";

/**
 * The bio, as paragraphs of runs. Runs with an `href` are set underlined.
 *
 * DRAFT: written from the copy already on the site (project pages, Connect).
 * Check the facts and voice. Keep each link phrase as its own run so it stays
 * a link, and start the first paragraph with a letter: it becomes the drop cap.
 */
export const BIO: BioParagraph[] = [
  [
    {
      text:
        "Hello. I'm Liam, a designer and developer working where publishing meets software. Most days that means book interiors, covers and reports on one side, and websites and small tools on the other, and quite often both at once: setting type by hand in the morning and writing code that sets type by itself in the afternoon. You can see ",
    },
    { text: 'my work', href: '/work', internal: true },
    { text: ' in the directory, or keep reading for the longer version.' },
  ],
  [
    {
      text:
        "In publishing, I design and typeset book interiors, most recently for HarperCollins and Penguin Random House. Before that I worked with authors and illustrators on children's books, taking each title from cover concepts through printer specs, paper stocks and proofs, and produced reports, infographics and data visualizations for organizations like the Atlantic Council and Amplify Publishing Group. Done well, the work is mostly invisible: a page that simply reads, a running head that never gets in the way, a widow nobody notices because it isn't there.",
    },
  ],
  [
    {
      text:
        "On the development side, I build websites and content tools in React and TypeScript, like the content management and asset system for Garde's Gallery of Contemporary Art and the site for Primer, a magazine. I prototype digital reading experiences, and keep a fine art practice in digital illustration and creative coding that tends to leak into everything else. Most of the code lives on ",
    },
    { text: 'GitHub', href: LINKS.github },
    { text: '.' },
  ],
  [
    {
      text:
        "The method is the same in both: start from the text, find the structure it already has, then build a system (a grid, a set of styles, a component library) that lets that structure do the work instead of me. I've ",
    },
    { text: 'given a talk about design', href: LINKS.talk },
    { text: ' and would happily give more.' },
  ],
  [
    {
      text:
        "This site is built with React, TypeScript and Vite, and the text you are reading is not laid out by your browser. Every word is measured once with canvas by pretext, Cheng Lou's text layout library, and from then on each line break is plain arithmetic. That makes it cheap enough to re-flow this entire bio a dozen times or so in a single frame, which is how the columns balance: the page tries column heights until it finds the shortest one that holds everything. Hyphenation comes from Frank Liang's TeX patterns, the drop cap is sized the way InDesign sizes one, and every justified line has its word spacing trued up after it is painted.",
    },
  ],
  [
    {
      text:
        "I'll admit I'm writing rather more than strictly necessary. Most of this paragraph is ballast, here so the type tools above have something to push around. Open Grid and drag the column count, or tighten the gutter until it hurts; the text will rearrange itself without complaint, which is more than most writers can say. And when you're done rearranging, ",
    },
    { text: 'say hi', href: '/connect', internal: true },
    { text: ' anytime.' },
  ],
];
