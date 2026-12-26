import { act, render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useScrollToTop } from '../../src/hooks/useScrollToTop';

function Page() {
  useScrollToTop();
  return null;
}

describe('useScrollToTop', () => {
  let router;
  const go = (...args) => act(async () => { await router.navigate(...args); });

  beforeEach(() => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    router = createMemoryRouter([{ path: '*', element: <Page /> }], { initialEntries: ['/'] });
    render(<RouterProvider router={router} />);
  });

  afterEach(() => { vi.restoreAllMocks(); });

  it('leaves the first page where the browser put it', () => {
    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it('starts an opened or redirected page at the top, without an animation', async () => {
    await go('/goals');
    expect(window.scrollTo).toHaveBeenCalledExactlyOnceWith({ top: 0, left: 0, behavior: 'instant' });
    await go('/login', { replace: true });
    expect(window.scrollTo).toHaveBeenCalledTimes(2);
  });

  it('keeps the place on Back, also when that page then replaces its own state', async () => {
    await go('/goals');
    await go(-1);
    await go('/', { replace: true, state: null });
    expect(window.scrollTo).toHaveBeenCalledTimes(1);
  });

  it('does not move when only the state, search or hash of the same page changes', async () => {
    await go('/goals');
    await go('/goals', { replace: true, state: null });
    await go('/goals?a=1#b');
    expect(window.scrollTo).toHaveBeenCalledTimes(1);
  });

  describe('while the keyboard of a phone is open', () => {
    let view;
    beforeEach(() => {
      view = Object.assign(new EventTarget(), { height: 384 });
      vi.stubGlobal('visualViewport', view);
      vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(714);
    });
    afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
    const keyboardCloses = () => { view.height = 714; view.dispatchEvent(new Event('resize')); };

    it('goes to the top once more when the keyboard has closed, and only once', async () => {
      await go('/goals');
      await go('/goals', { replace: true });
      expect(window.scrollTo).toHaveBeenCalledTimes(1);
      keyboardCloses();
      keyboardCloses();
      expect(window.scrollTo).toHaveBeenCalledTimes(2);
    });

    it('leaves the page alone when the user touches it first', async () => {
      await go('/goals');
      window.dispatchEvent(new Event('touchstart'));
      keyboardCloses();
      expect(window.scrollTo).toHaveBeenCalledTimes(1);
    });

    it('does not wait for a keyboard that stays open', async () => {
      vi.useFakeTimers();
      await go('/goals');
      vi.advanceTimersByTime(2000);
      keyboardCloses();
      expect(window.scrollTo).toHaveBeenCalledTimes(1);
    });
  });
});
