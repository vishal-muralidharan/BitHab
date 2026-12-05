import { useState } from 'react';

// Runs `reset` while rendering when nobody is signed in: on the first render, and when the user signs out.
// The provider's state is cleared before the screen is drawn, so the old user's data is never shown.
// Going from one user straight to another does not call it, the same as before.
export function useOnSignOut(currentUser, reset) {
  const signedIn = Boolean(currentUser);
  const [seen, setSeen] = useState(null);
  if (seen !== signedIn) {
    setSeen(signedIn);
    if (!signedIn) reset();
  }
}
