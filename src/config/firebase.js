import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import { connectLocalEmulators, localConfig } from '../utils/emulators';

export const firebaseConfig = localConfig(import.meta.env, {
  "apiKey": "AIzaSyAQRnqdskwVceXQvkmJEHfy_pqBxZErojE",
  "authDomain": "bithab-12345.firebaseapp.com",
  "projectId": "bithab-12345",
  "storageBucket": "bithab-12345.firebasestorage.app",
  "messagingSenderId": "796242878993",
  "appId": "1:796242878993:web:0d3e4c80569d79175e07b0"
});

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
connectLocalEmulators(import.meta.env, auth, db);
