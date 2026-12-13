/**
 * Inlined first thing in every course file's <head> at build time. Inside the
 * Courses app (a same-origin frame) it marks the document as embedded and
 * defines window.__osSkin(opts), which copies the desktop's --os-* tokens,
 * scheme and chosen style onto this document; the app calls it again when the
 * theme, scheme or accent changes. Opened on its own, it does nothing.
 */
export const STYLE_KEY = 'os.courses.style'

export const BRIDGE = `(function () {
  var r = document.documentElement, p;
  try { p = window.parent !== window && window.parent.document && window.parent.document.documentElement; } catch (e) { p = null; }
  if (!p) return;
  r.setAttribute('data-embed', '');
  var T = ['bg', 'bg-2', 'fg', 'fg-muted', 'border', 'accent', 'accent-fg', 'font', 'font-mono', 'field-bg', 'danger'];
  window.__osSkin = function (o) {
    o = o || {};
    try {
      var cs = window.parent.getComputedStyle(p);
      for (var i = 0; i < T.length; i++) r.style.setProperty('--os-' + T[i], cs.getPropertyValue('--os-' + T[i]));
      r.setAttribute('data-scheme', p.getAttribute('data-scheme') || 'light');
      r.setAttribute('data-ostheme', p.getAttribute('data-theme') || '');
      r.style.setProperty('--t-rgb', cs.getPropertyValue('--t-rgb'));
      r.setAttribute('data-skin', o.skin || localStorage.getItem('${STYLE_KEY}') || 'os');
      var nav = 'nav' in o ? o.nav : false;
      if (nav) r.removeAttribute('data-nonav'); else r.setAttribute('data-nonav', '');
    } catch (e) {}
  };
  window.__osSkin();
})();`
