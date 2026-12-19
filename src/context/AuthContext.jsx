import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, GoogleAuthProvider, signInWithPopup, sendPasswordResetEmail } from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../config/firebase';
import { CURRENT_TERMS_VERSION } from '../config/legal';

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

  function login(email, password) {
    return signInWithEmailAndPassword(auth, email, password);
  }

  async function signup(email, password, options = {}) {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    if (options.agreedToTerms && cred?.user) {
      try {
        const userRef = doc(db, 'users', cred.user.uid);
        await setDoc(userRef, {
          agreed_to_terms: true,
          agreed_to_terms_at: serverTimestamp(),
          terms_version: options.termsVersion || CURRENT_TERMS_VERSION
        }, { merge: true });
      } catch (err) {
        console.error('Failed to set initial terms consent on signup:', err);
      }
    }
    return cred;
  }

  function logout() {
    return signOut(auth);
  }

  function resetPassword(email) {
    return sendPasswordResetEmail(auth, email);
  }

  function signInWithGoogle() {
    const provider = new GoogleAuthProvider();
    return signInWithPopup(auth, provider);
  }

  const acceptTerms = useCallback(async (version = CURRENT_TERMS_VERSION) => {
    if (!currentUser) return;
    const userRef = doc(db, 'users', currentUser.uid);
    await setDoc(userRef, {
      agreed_to_terms: true,
      agreed_to_terms_at: serverTimestamp(),
      terms_version: version
    }, { merge: true });
    setAgreedToTerms(true);
    setTermsVersion(version);
  }, [currentUser]);

  useEffect(() => {
    let isMounted = true;

    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setLoading(false);

      if (user) {
        // Every user hydrates consent from Firestore
        const userRef = doc(db, 'users', user.uid);
        getDoc(userRef)
          .then((snapshot) => {
            if (!isMounted) return;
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
            console.error('Profile fetch error:', err);
            if (isMounted) {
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
    login,
    signup,
    logout,
    signInWithGoogle,
    resetPassword,
    acceptTerms
  };

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  );
}
