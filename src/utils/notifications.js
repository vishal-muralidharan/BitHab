/** Browser notifications, shown by the page itself while it is open. No push and no service worker. */

const shown = new Map();
let failed = false;

// On Android the permission can be granted, but only a service worker may show a notification
const isSupported = () => (
  !failed && typeof window.Notification === 'function' && !/Android/i.test(navigator.userAgent)
);

/** 'unsupported' | 'default' (not asked yet) | 'granted' | 'denied' */
export const notificationState = () => (isSupported() ? window.Notification.permission : 'unsupported');

/** Returns whether it was shown. */
export function showNotification(key, title, body = '') {
  if (notificationState() !== 'granted') return false;
  try {
    const notification = new window.Notification(title, { body, tag: key });
    notification.onclick = () => {
      window.focus();
      notification.close();
    };
    shown.set(key, notification);
    return true;
  } catch {
    failed = true;
    return false;
  }
}

/** Without a key, all of them. */
export function closeNotifications(key) {
  const keys = key === undefined ? [...shown.keys()] : [key];
  keys.forEach(each => {
    shown.get(each)?.close?.();
    shown.delete(each);
  });
}

/** Call it from a click only. Shows one notification at once, because a granted permission does not prove it works. */
export async function askForNotifications() {
  if (!isSupported()) return 'unsupported';
  const answer = await window.Notification.requestPermission();
  if (answer === 'granted') showNotification('confirmation', 'BitHab notifications are on');
  return notificationState();
}
