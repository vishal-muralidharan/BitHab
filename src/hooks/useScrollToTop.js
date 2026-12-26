import { useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

const KEYBOARD_CLOSES_MS = 1500;

const toTop = () => window.scrollTo({ top: 0, left: 0, behavior: 'instant' });

// Safari on iPhone scrolls on its own while the keyboard closes, for example after a sign in, and can undo toTop.
// The visible part of the page grows when the keyboard is gone. A touch means the user scrolls: then it is left alone.
function toTopAfterKeyboard() {
  const view = window.visualViewport;
  if (!view || view.height > document.documentElement.clientHeight * 0.8) return;
  const stop = () => {
    clearTimeout(timer);
    view.removeEventListener('resize', onResize);
    window.removeEventListener('touchstart', stop);
  };
  const onResize = () => { stop(); toTop(); };
  const timer = setTimeout(stop, KEYBOARD_CLOSES_MS);
  view.addEventListener('resize', onResize);
  window.addEventListener('touchstart', stop, { passive: true });
}

/**
 * A page that is opened starts at its top, not where the page before it was scrolled to.
 * Back, Forward and a reload are left to the browser, which returns to the old place.
 */
export function useScrollToTop() {
  const { pathname } = useLocation();
  const type = useNavigationType();
  const shownRef = useRef(pathname);

  useLayoutEffect(() => {
    if (shownRef.current === pathname) return;
    shownRef.current = pathname;
    if (type === 'POP') return;
    toTop();
    toTopAfterKeyboard();
  }, [pathname, type]);
}
