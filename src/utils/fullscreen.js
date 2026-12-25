export const isFullscreenActive = () => {
  if (typeof document === 'undefined') return false;
  return Boolean(
    document.fullscreenElement ||
    document.webkitFullscreenElement ||
    document.mozFullScreenElement ||
    document.msFullscreenElement
  );
};

// Some browsers, such as Safari on iPhone, cannot show a page in fullscreen at all.
// Checked on each call, because a refused request does not mean the browser lacks it.
export const isFullscreenSupported = () => {
  if (typeof document === 'undefined') return false;
  if (document.fullscreenEnabled === false || document.webkitFullscreenEnabled === false) return false;
  const el = document.documentElement;
  return Boolean(
    el.requestFullscreen ||
    el.webkitRequestFullscreen ||
    el.mozRequestFullScreen ||
    el.msRequestFullscreen
  );
};

export const requestBrowserFullscreen = async () => {
  if (typeof document === 'undefined') return;
  try {
    const el = document.documentElement;
    if (el.requestFullscreen) {
      await el.requestFullscreen();
    } else if (el.webkitRequestFullscreen) {
      await el.webkitRequestFullscreen();
    } else if (el.mozRequestFullScreen) {
      await el.mozRequestFullScreen();
    } else if (el.msRequestFullscreen) {
      await el.msRequestFullscreen();
    }
  } catch (err) {
    console.warn('Fullscreen entry failed or denied:', err);
  }
};

export const exitBrowserFullscreen = async () => {
  if (typeof document === 'undefined') return;
  try {
    if (document.exitFullscreen) {
      await document.exitFullscreen();
    } else if (document.webkitExitFullscreen) {
      await document.webkitExitFullscreen();
    } else if (document.mozCancelFullScreen) {
      await document.mozCancelFullScreen();
    } else if (document.msExitFullscreen) {
      await document.msExitFullscreen();
    }
  } catch (err) {
    console.warn('Fullscreen exit failed:', err);
  }
};
