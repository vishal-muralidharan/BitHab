import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

/**
 * Shows the item that a search result opened this page for: navigate(path, { state: { open: { id, openId } } }).
 * Once the page's data is ready, prepare({ id, openId }) makes it visible (opens a section, a dialog), and then the
 * element with that data-id gets focus in the middle of the screen. It happens once: a reload or Back does not repeat it.
 */
export function useOpenedItem(isReady, prepare) {
  const { pathname, state } = useLocation();
  const navigate = useNavigate();
  const open = state?.open;
  const toFocusRef = useRef(null);
  const prepareRef = useRef(prepare);

  useEffect(() => {
    prepareRef.current = prepare;
  });

  useEffect(() => {
    if (!isReady || !open) return;
    prepareRef.current?.(open);
    toFocusRef.current = open.openId;
    navigate(pathname, { replace: true, state: null });
  }, [isReady, open, navigate, pathname]);

  // The state is gone, so everything prepared is on the page
  useEffect(() => {
    if (open || !toFocusRef.current) return;
    const element = [...document.querySelectorAll('[data-id]')].find(el => el.dataset.id === toFocusRef.current);
    toFocusRef.current = null;
    if (!element) return;
    element.tabIndex = -1;
    element.focus({ preventScroll: true });
    element.scrollIntoView?.({ block: 'center' });
  }, [open]);
}
