import { useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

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
    if (type !== 'POP') window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname, type]);
}
