/**
 * The cheat sheet for the home page's type tricks. It is never shown on the
 * page: Typeset tucks it into the DOM as a comment beside the bio, and prints
 * it to the console, so anyone who inspects the page finds it.
 */
export const SECRET_GUIDE = `
   ┌──────────────────────────────────────────────────────────────┐
   │  You inspected the type. Here's the composing room's secret. │
   └──────────────────────────────────────────────────────────────┘

   drag "word" ................ the text parts around it; let go, and it re-sets
   double-click "word" ........ blow the page up from that word
   Shift + click .............. blow it up from wherever you click
   Ctrl + click ............... drop the gravity
   Alt (Option) + click ....... free float
   type  b o o m .............. blow it up from the middle
   type  d r o p .............. drop the gravity
   type  f l o a t ............ free float
   ↑ ↑ ↓ ↓ ← → ← → B A ........ gravity, the other way
   Esc, or a plain click ...... put every word back

   Change any type setting mid-flight and the words hurry home to the
   new settings. Nothing is saved: home is whatever the type tools say now.
`;

let logged = false;

/** Print the guide to the console, once per visit. */
export function logSecretGuide() {
  if (logged || typeof console === 'undefined') return;
  logged = true;
  console.log(
    `%c${SECRET_GUIDE}`,
    'font: 12px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace; color: #ff33ff;',
  );
}
