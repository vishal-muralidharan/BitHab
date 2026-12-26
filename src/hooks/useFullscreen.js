import { useEffect, useRef, useState } from 'react';
import { isFullscreenActive, isFullscreenSupported, requestBrowserFullscreen, exitBrowserFullscreen } from '../utils/fullscreen';

/**
 * Asks for fullscreen on mount and follows it from then on. `onLeave` runs when fullscreen ends; pass a stable function,
 * because a new one makes the hook ask for fullscreen again.
 */
export function useFullscreen(onLeave) {
  const [isFullscreen, setIsFullscreen] = useState(() => isFullscreenActive());
  // Where the browser has no fullscreen, the page works without it
  const [canFullscreen] = useState(() => isFullscreenSupported());
  const wasFullscreenRef = useRef(isFullscreenActive());

  useEffect(() => {
    const updateFullscreenState = () => {
      const active = isFullscreenActive();
      const previouslyActive = wasFullscreenRef.current;
      wasFullscreenRef.current = active;
      setIsFullscreen(active);

      if (previouslyActive && !active) onLeave();
    };

    document.addEventListener('fullscreenchange', updateFullscreenState);
    document.addEventListener('webkitfullscreenchange', updateFullscreenState);
    document.addEventListener('mozfullscreenchange', updateFullscreenState);
    document.addEventListener('MSFullscreenChange', updateFullscreenState);

    updateFullscreenState();
    if (!isFullscreenActive()) {
      requestBrowserFullscreen();
    }

    return () => {
      document.removeEventListener('fullscreenchange', updateFullscreenState);
      document.removeEventListener('webkitfullscreenchange', updateFullscreenState);
      document.removeEventListener('mozfullscreenchange', updateFullscreenState);
      document.removeEventListener('MSFullscreenChange', updateFullscreenState);
    };
  }, [onLeave]);

  const exitDeepWork = async () => {
    if (isFullscreenActive()) {
      await exitBrowserFullscreen();
    }
  };

  const toggleFullscreen = async () => {
    if (isFullscreenActive()) {
      await exitBrowserFullscreen();
    } else {
      await requestBrowserFullscreen();
    }
  };

  return { isFullscreen, canFullscreen, exitDeepWork, toggleFullscreen };
}
