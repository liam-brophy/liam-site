import { LINKS } from '../../data/links';
import type { SiteKind } from './SiteIcon';

/** The address the mail icon copies. */
export const EMAIL = 'hello@liam.site';

export interface Site {
  kind: SiteKind;
  /** For assistive tech only: nothing is labelled on screen. */
  name: string;
  /** A link to open, or (for mail) nothing: the icon copies EMAIL instead. */
  href?: string;
}

export const SITES: Site[] = [
  { kind: 'mail', name: 'Email' },
  { kind: 'github', name: 'GitHub', href: LINKS.github },
  { kind: 'medium', name: 'Medium', href: LINKS.medium },
  { kind: 'instagram', name: 'Instagram', href: LINKS.instagram },
  { kind: 'linkedin', name: 'LinkedIn', href: LINKS.linkedin },
];
