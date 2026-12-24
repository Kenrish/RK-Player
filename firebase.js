// firebase.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAQtvLytcxDbMe2mB-9kUeoJebyqKN_Sv8",
  authDomain: "rk-player-b9fef.firebaseapp.com",
  projectId: "rk-player-b9fef",
  storageBucket: "rk-player-b9fef.firebasestorage.app",
  messagingSenderId: "135145180016",
  appId: "1:135145180016:web:a2a7b5aab91b6b322bddb5"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

export const login = () => signInWithPopup(auth, new GoogleAuthProvider());
export const logout = () => signOut(auth);
export { onAuthStateChanged };
