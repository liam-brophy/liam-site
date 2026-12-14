import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { EMAIL, type Site } from './sites';
import { SiteIcon } from './SiteIcon';
import styles from './DriftingLinks.module.css';

interface Props {
  site: Site;
  className: string;
  style?: CSSProperties;
  /** Marks the element for the drift engine to move. */
  drift?: boolean;
}

/** Clipboard API first; the old execCommand route for browsers that refuse it. */
async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.opacity = '0';
    document.body.appendChild(field);
    field.select();
    const ok = document.execCommand('copy');
    field.remove();
    return ok;
  }
}

/** One icon: a link that opens in a new tab, or (mail) a button that copies the address. */
export function SiteLink({ site, className, style, drift }: Props) {
  const [copied, setCopied] = useState<boolean | null>(null);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  if (site.href) {
    return (
      <a
        data-drift={drift || undefined}
        className={className}
        style={style}
        href={site.href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${site.name} (opens in a new tab)`}
      >
        <SiteIcon kind={site.kind} className={styles.glyph} />
      </a>
    );
  }

  const onCopy = async () => {
    const ok = await copy(EMAIL);
    setCopied(ok);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(null), 2200);
  };

  return (
    <>
      <button
        type="button"
        data-drift={drift || undefined}
        data-copied={copied !== null || undefined}
        className={className}
        style={style}
        onClick={onCopy}
        aria-label={`Copy email address, ${EMAIL}`}
      >
        <SiteIcon kind={site.kind} className={styles.glyph} />
        {/* Shows what was copied (or, if the browser refused, the address to copy by hand). */}
        <span className={styles.toast} aria-hidden="true">
          {copied === false ? EMAIL : `Copied ${EMAIL}`}
        </span>
      </button>
      <span className={styles.srOnly} role="status">
        {copied === true ? 'Email address copied' : copied === false ? `Copy failed. The address is ${EMAIL}` : ''}
      </span>
    </>
  );
}
