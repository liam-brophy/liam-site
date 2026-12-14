import { useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import emailjs from '@emailjs/browser';
import DriftingLinks from '../../components/DriftingLinks/DriftingLinks';
import LinkRow from '../../components/DriftingLinks/LinkRow';
import styles from './Contact.module.css';

/** Phones and touch screens get the icons sitting still in the form; moving targets are no help to a finger. */
const STILL = '(max-width: 768px), (hover: none)';
const subscribe = (onChange: () => void) => {
  const m = window.matchMedia(STILL);
  m.addEventListener('change', onChange);
  return () => m.removeEventListener('change', onChange);
};
const isStill = () => window.matchMedia(STILL).matches;

// EmailJS keys are public by design: the service only sends through this template.
const EMAILJS = { service: 'service_fzes7ia', template: 'template_v4x1sp9', publicKey: 'QXC_gA8JjKOrvtKxl' };

type Status = { ok: boolean; text: string } | null;

/** Connect: a contact form, with the other sites drifting around it (or sitting under it on phones). */
export default function Connect() {
  const formRef = useRef<HTMLFormElement>(null);
  const still = useSyncExternalStore(subscribe, isStill);
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const name = String(data.get('name') ?? '');
    const email = String(data.get('email') ?? '');
    const message = String(data.get('message') ?? '');
    setSending(true);
    setStatus(null);
    try {
      await emailjs.send(
        EMAILJS.service,
        EMAILJS.template,
        { to_email: 'hello@liam.site', name, email, from_name: name, from_email: email, message },
        EMAILJS.publicKey,
      );
      form.reset();
      setStatus({ ok: true, text: 'Sent. I’ll get back to you soon.' });
    } catch (err) {
      console.error('Failed to send message:', err);
      setStatus({ ok: false, text: 'That didn’t go through. Please try again in a moment.' });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className={styles.page}>
      <form ref={formRef} className={styles.form} onSubmit={onSubmit} aria-labelledby="connect-title">
        <h1 id="connect-title" className={styles.title}>
          Say hi
        </h1>

        <div className={styles.field}>
          <label htmlFor="connect-name">Name</label>
          <input id="connect-name" name="name" type="text" autoComplete="name" required />
        </div>

        <div className={styles.field}>
          <label htmlFor="connect-email">Email</label>
          <input id="connect-email" name="email" type="email" autoComplete="email" required />
        </div>

        <div className={styles.field}>
          <label htmlFor="connect-message">Message</label>
          <textarea id="connect-message" name="message" rows={5} required />
        </div>

        <button type="submit" className={styles.send} disabled={sending}>
          {sending ? 'Sending…' : 'Send'}
        </button>

        <p className={styles.status} role="status" data-ok={status?.ok}>
          {status?.text}
        </p>

        {still && <LinkRow />}
      </form>

      {!still && <DriftingLinks obstacleRef={formRef} />}
    </div>
  );
}
