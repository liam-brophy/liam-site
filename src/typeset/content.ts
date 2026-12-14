import type { BioParagraph } from './types';
import { LINKS } from '../data/links';

export const HEADLINE = "I'm Liam, a designer and developer.";

/**
 * The bio, as paragraphs of runs. Runs with an `href` are set underlined.
 * Keep each link phrase as its own run so it stays a link, and start the
 * first paragraph with a letter: it becomes the drop cap. A run with `grab`
 * is the word visitors can drag through the text (keep it to one word).
 */
export const BIO: BioParagraph[] = [
  [
    { text: "Hello! I'm Liam, a designer and developer working in publishing. You can see " },
    { text: 'my work', href: '/work', internal: true },
    { text: ' here, or keep reading for the longer version.' },
  ],
  [
    { text: 'In publishing, I design and typeset book interiors, currently for ' },
    { text: 'HarperCollins', href: LINKS.harpercollins },
    { text: ' and previously for ' },
    { text: 'Penguin Random House', href: LINKS.penguin },
    {
      text:
        '. As many book designers would say, when the work is done well, it is mostly invisible and aids the experience of the reader.',
    },
  ],
  [
    { text: 'On the development side, I build websites, tools, and plugins. Most of the code lives on ' },
    { text: 'GitHub', href: LINKS.github },
    { text: '.' },
  ],
  [
    {
      text:
        "As disparate as they might seem, I find both disciplines to involve similar processes: start from the content, find the structure it already has, then build a system (a grid, a set of styles, a component library) so whoever comes next can get at what's being said. This is something I’m very passionate about, I've had the opportunity to ",
    },
    { text: 'speak about design', href: LINKS.talk },
    { text: ', and look forward to speaking more.' },
  ],
  [
    {
      text:
        'From this point on, I will be pedantic for the sake of providing this site with enough text to show off the text editing tools. Though it is all true, feel free to stop reading.',
    },
  ],
  [
    {
      text:
        "This site is built with React, TypeScript and Vite, and your browser isn't what is laying out the text you're currently reading. Normally a browser finds line breaks by rendering the text and then measuring it. Asking for those measurements is one of the slowest things a web page can do. This page sidesteps that with ",
    },
    { text: 'Pretext', href: LINKS.pretext },
    {
      text:
        ', a text layout library by developer Cheng Lou. Every word is measured once, using canvas, and the result is cached.',
    },
  ],
  [
    {
      text:
        "Because that is computationally cheaper, this page can handle reflowing in novel and interesting ways. What you'd do by hand in InDesign—adjusting column sizes, kerning, tracking, leading, etc.—can now happen even when the window changes size.",
    },
  ],
  [
    { text: 'Hyphenation comes from ' },
    { text: "Frank Liang's patterns", href: LINKS.liang },
    {
      text:
        ', written for TeX at Stanford in 1983. They still underpin much of the software that allows for hyphenation today. There is no stored dictionary, but rather a small set of letter patterns that say where a word may and may not break, so the page can hyphenate words it has never seen.',
    },
  ],
  [
    {
      text:
        "The drop cap is set by spanning a fixed number of lines, every justified line has its word spacing trued up once the breaks are set, and each line's extra space is shared evenly among its words. Because Pretext knows every line before it is drawn, a typesetter's specs can be written into the code too: whatever settings you choose, no paragraph here will end on a widow. This way of rendering text does more than arrange well and render effectively, it also opens the door to some new kinds of interaction. To see what I mean, take this ",
    },
    { text: 'word', grab: true },
    {
      text: ' and drag it around the text. Double click on it. Shift+Click on this page, Ctrl+Click, see what other combinations make things happen.',
    },
  ],
  [
    {
      text:
        'By now you can probably tell I find all of this very fascinating. I hope it shows how excited I am about where type, design, and development are headed.',
    },
  ],
  [
    { text: "And when you're done playing around, " },
    { text: 'say hi', href: '/connect', internal: true },
    { text: ' anytime.' },
  ],
];
