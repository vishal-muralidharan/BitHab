import { describe, it, expect, afterEach, vi } from 'vitest';
import { isFullscreenActive, isFullscreenSupported, requestBrowserFullscreen, exitBrowserFullscreen } from '../../src/utils/fullscreen';

describe('fullscreen helpers', () => {
  afterEach(() => {
    delete document.documentElement.requestFullscreen;
    delete document.exitFullscreen;
    delete document.webkitFullscreenElement;
    delete document.fullscreenEnabled;
    delete document.documentElement.webkitRequestFullscreen;
    vi.restoreAllMocks();
  });

  it('reports fullscreen from a prefixed browser property', () => {
    expect(isFullscreenActive()).toBe(false);
    Object.defineProperty(document, 'webkitFullscreenElement', { value: document.body, configurable: true });
    expect(isFullscreenActive()).toBe(true);
  });

  it('tells whether the browser can show the page in fullscreen', () => {
    delete document.documentElement.requestFullscreen;
    expect(isFullscreenSupported()).toBe(false);

    document.documentElement.webkitRequestFullscreen = vi.fn();
    expect(isFullscreenSupported()).toBe(true);

    Object.defineProperty(document, 'fullscreenEnabled', { value: false, configurable: true });
    expect(isFullscreenSupported()).toBe(false);
  });

  it('asks the browser to enter and leave fullscreen', async () => {
    document.documentElement.requestFullscreen = vi.fn();
    document.exitFullscreen = vi.fn();

    await requestBrowserFullscreen();
    await exitBrowserFullscreen();

    expect(document.documentElement.requestFullscreen).toHaveBeenCalled();
    expect(document.exitFullscreen).toHaveBeenCalled();
  });

  it('does not throw when the browser refuses', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    document.documentElement.requestFullscreen = vi.fn().mockRejectedValue(new Error('denied'));

    await expect(requestBrowserFullscreen()).resolves.toBeUndefined();
  });
});
