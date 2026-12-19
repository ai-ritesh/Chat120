import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, GoogleAuthProvider, signInWithPopup, signInAnonymously, onAuthStateChanged, signOut, signInWithEmailAndPassword, createUserWithEmailAndPassword } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore, collection, doc, setDoc, getDoc, getDocFromServer, query, where, onSnapshot, addDoc, serverTimestamp, orderBy, limit, updateDoc, getDocs, deleteDoc } from 'firebase/firestore';
import { getStorage, ref, uploadBytes, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
export { arrayRemove, arrayUnion, writeBatch, getDocsFromServer, deleteField, runTransaction } from 'firebase/firestore';
import firebaseConfigRaw from '../../firebase-applet-config.json';

const metaEnv = typeof import.meta !== 'undefined' ? (import.meta as any).env || {} : {};
const useEmulators = metaEnv.DEV && metaEnv.VITE_CHAT120_USE_EMULATORS === 'true';

const firebaseConfig = {
  projectId: useEmulators ? 'demo-chat120-local' : metaEnv.VITE_FIREBASE_PROJECT_ID || firebaseConfigRaw.projectId,
  appId: metaEnv.VITE_FIREBASE_APP_ID || firebaseConfigRaw.appId,
  apiKey: metaEnv.VITE_FIREBASE_API_KEY || firebaseConfigRaw.apiKey,
  authDomain: metaEnv.VITE_FIREBASE_AUTH_DOMAIN || firebaseConfigRaw.authDomain,
  firestoreDatabaseId: metaEnv.VITE_FIREBASE_DATABASE_ID || firebaseConfigRaw.firestoreDatabaseId,
  storageBucket: metaEnv.VITE_FIREBASE_STORAGE_BUCKET || firebaseConfigRaw.storageBucket,
  messagingSenderId: metaEnv.VITE_FIREBASE_MESSAGING_SENDER_ID || firebaseConfigRaw.messagingSenderId,
  measurementId: metaEnv.VITE_FIREBASE_MEASUREMENT_ID || firebaseConfigRaw.measurementId || '',
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
if (useEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099');
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}
export const storage = getStorage(app);
storage.maxUploadRetryTime = 2000;
storage.maxOperationRetryTime = 2000;
export const googleProvider = new GoogleAuthProvider();

export { 
  signInWithPopup, 
  signInAnonymously, 
  onAuthStateChanged, 
  signOut,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  getDocFromServer,
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  serverTimestamp, 
  orderBy, 
  limit, 
  updateDoc,
  getDocs,
  deleteDoc,
  ref,
  uploadBytes,
  uploadBytesResumable,
  getDownloadURL
};
