import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../config/firebase';
import { DEFAULT_FEATURE_FLAGS, resolveFlags } from '../utils/featureFlags';
import { logError } from '../utils/reportError';

/** A key without a flag counts as on, so a feature is never lost by mistake. */
const check = (flags) => ({ flags, isEnabled: (key) => flags[key] !== false });

const FeatureFlagContext = createContext(check(DEFAULT_FEATURE_FLAGS));

/** { flags, isEnabled('goals') }. Flags are changed on the admin page only (src/admin). */
export const useFeatureFlags = () => useContext(FeatureFlagContext);

/**
 * Starts with the defaults, so there is no loading state, and then follows system_config/feature_flags. That
 * document is public and the same for everyone, so this does not depend on who is signed in.
 */
export function FeatureFlagProvider({ children }) {
  const [flags, setFlags] = useState(DEFAULT_FEATURE_FLAGS);

  useEffect(() => onSnapshot(
    doc(db, 'system_config', 'feature_flags'),
    (snapshot) => setFlags(resolveFlags(snapshot.exists() ? snapshot.data() : null)),
    // Everything keeps working with the flags we have
    (error) => logError('Could not read the feature flags', error)
  ), []);

  const value = useMemo(() => check(flags), [flags]);
  return <FeatureFlagContext.Provider value={value}>{children}</FeatureFlagContext.Provider>;
}
