import React, { createContext, useContext, useEffect, useState, useCallback, useRef, Fragment } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, GoogleAuthProvider, signInWithPopup, sendPasswordResetEmail } from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../config/firebase';
import { CURRENT_TERMS_VERSION } from '../config/legal';
import { logError } from '../utils/reportError';

const AuthContext = createContext();

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [userProfile, setUserProfile] = useState(null);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [agreedToTermsAt, setAgreedToTermsAt] = useState(null);
  const [termsVersion, setTermsVersion] = useState(null);
  // True from sign-in until the stored consent is read, so that nobody is asked before it is known
  const [consentPending, setConsentPending] = useState(false);
  // Goes up when a different account signs in. Everything below is keyed on it, so it is built again
  // and no state, pending write or unsaved text of the previous account is left to save into this one.
  const [accountNumber, setAccountNumber] = useState(0);
  const lastUidRef = useRef(null);
  // Who is signed in now, so that a late answer about somebody else is ignored
  const currentUidRef = useRef(null);

  function login(email, password) {
    return signInWithEmailAndPassword(auth, email, password);
  }

  // Records the consent ticked on the sign-up form. The user comes from the sign-in result, because
  // currentUser here is still the signed-out one of the render that started the sign-in.
  async function recordSignupConsent(user, options) {
    if (!options.agreedToTerms || !user) return;
    const version = options.termsVersion || CURRENT_TERMS_VERSION;
    try {
      await setDoc(doc(db, 'users', user.uid), {
        agreed_to_terms: true,
        agreed_to_terms_at: serverTimestamp(),
        terms_version: version
      }, { merge: true });
      if (currentUidRef.current !== user.uid) return;
      setAgreedToTerms(true);
      setTermsVersion(version);
    } catch (err) {
      logError('Failed to set initial terms consent on signup:', err);
    }
  }

  async function signup(email, password, options = {}) {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    await recordSignupConsent(cred?.user, options);
    return cred;
  }

  function logout() {
    return signOut(auth);
  }

  function resetPassword(email) {
    return sendPasswordResetEmail(auth, email);
  }

  // options are the same consent options as signup's; without them nothing is recorded
  async function signInWithGoogle(options = {}) {
    const provider = new GoogleAuthProvider();
    const cred = await signInWithPopup(auth, provider);
    await recordSignupConsent(cred?.user, options);
    return cred;
  }

  const acceptTerms = useCallback(async (version = CURRENT_TERMS_VERSION) => {
    if (!currentUser) return;
    const userRef = doc(db, 'users', currentUser.uid);
    await setDoc(userRef, {
      agreed_to_terms: true,
      agreed_to_terms_at: serverTimestamp(),
      terms_version: version
    }, { merge: true });
    if (currentUidRef.current !== currentUser.uid) return;
    setAgreedToTerms(true);
    setTermsVersion(version);
  }, [currentUser]);

  useEffect(() => {
    let isMounted = true;

    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      currentUidRef.current = user ? user.uid : null;
      // Signing out keeps the last account, so A to signed out to B counts as a change too
      if (user) {
        if (lastUidRef.current && lastUidRef.current !== user.uid) {
          setAccountNumber(number => number + 1);
          setUserProfile(null);
          setAgreedToTerms(false);
          setAgreedToTermsAt(null);
          setTermsVersion(null);
        }
        lastUidRef.current = user.uid;
      }
      setCurrentUser(user);
      setConsentPending(Boolean(user));
      setLoading(false);

      if (user) {
        // Every user hydrates consent from Firestore
        const userRef = doc(db, 'users', user.uid);
        getDoc(userRef)
          .then((snapshot) => {
            if (!isMounted || currentUidRef.current !== user.uid) return;
            setConsentPending(false);
            // data() is undefined when the document does not exist
            const data = snapshot && typeof snapshot.data === 'function' ? snapshot.data() : undefined;
            if (data) {
              setUserProfile(data);
              setAgreedToTerms(Boolean(data.agreed_to_terms));
              setAgreedToTermsAt(data.agreed_to_terms_at || null);
              setTermsVersion(data.terms_version || null);
            } else {
              setUserProfile(null);
              setAgreedToTerms(false);
              setAgreedToTermsAt(null);
              setTermsVersion(null);
            }
          })
          .catch((err) => {
            logError('Profile fetch error:', err);
            if (isMounted && currentUidRef.current === user.uid) {
              // Not knowing is not consent: the dialog asks
              setConsentPending(false);
              setUserProfile(null);
              setAgreedToTerms(false);
            }
          });
      } else {
        if (isMounted) {
          setUserProfile(null);
          setAgreedToTerms(false);
          setAgreedToTermsAt(null);
          setTermsVersion(null);
        }
      }
    });

    return () => {
      isMounted = false;
      unsubscribeAuth();
    };
  }, []);

  const value = {
    currentUser,
    loading,
    userProfile,
    agreedToTerms,
    agreedToTermsAt,
    termsVersion,
    consentPending,
    login,
    signup,
    logout,
    signInWithGoogle,
    resetPassword,
    acceptTerms
  };

  return (
    <AuthContext.Provider value={value}>
      {/* The data providers below mount only once it is known who is signed in: with no user they count as loaded and empty */}
      {loading
        ? <div className="auth-loading" role="status">Loading...</div>
        : <Fragment key={accountNumber}>{children}</Fragment>}
    </AuthContext.Provider>
  );
}
