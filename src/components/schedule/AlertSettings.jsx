import { useState } from 'react';
import { askForNotifications, notificationState } from '../../utils/notifications';
import { logError } from '../../utils/reportError';

const EXPLANATIONS = {
  granted: 'Browser notifications are on. To turn them off, use the settings of your browser for this site.',
  denied: 'Browser notifications are blocked for this site, so alerts show inside BitHab only. You can allow them in the settings of your browser.',
  unsupported: 'This browser cannot show notifications for BitHab, so alerts show inside the app only.'
};

export default function AlertSettings() {
  const [state, setState] = useState(notificationState);
  const [asked, setAsked] = useState(false);

  const turnOn = async () => {
    setAsked(true);
    try {
      setState(await askForNotifications());
    } catch (error) {
      logError('Could not ask for notifications:', error);
      setState(notificationState());
    }
  };

  return (
    <div className="alert-settings">
      <p>Alerts show only while BitHab is open in your browser.</p>
      {state === 'default'
        ? <button type="button" onClick={turnOn}>Also show browser notifications</button>
        : <p role={asked ? 'status' : undefined}>{EXPLANATIONS[state]}</p>}
    </div>
  );
}
