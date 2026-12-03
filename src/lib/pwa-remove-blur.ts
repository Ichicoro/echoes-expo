// iOS draws a blur over the status-bar strip of an installed (standalone) PWA.
// An invisible, text-clipped layer pinned across that strip suppresses it.
// Web export is a single-page app with no HTML template to edit, so the
// element and its rule are injected here once at startup.
//
// Imported only from web-specific code paths.

const CSS = `
@media (display-mode: standalone) {
  .remove-blur {
    position: fixed;
    inset: 0 0 auto;
    height: 11px;
    z-index: 2147483647;
    pointer-events: none;
    background-color: #fff;
    -webkit-background-clip: text;
    background-clip: text;
  }
}
`;

export function installPwaRemoveBlur() {
  if (typeof document === 'undefined' || document.querySelector('.remove-blur')) return;

  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  const el = document.createElement('div');
  el.className = 'remove-blur';
  el.setAttribute('aria-hidden', 'true');
  document.body.appendChild(el);
}
