// Entrada usada para gerar vendor/firebase.js (só é preciso refazer para atualizar o Firebase):
// npx esbuild ferramentas/firebase-entrada.js --bundle --minify --format=esm --outfile=vendor/firebase.js
export { initializeApp } from "firebase/app";
export { getAuth, connectAuthEmulator, GoogleAuthProvider, signInWithPopup, signInWithCredential, signOut, onAuthStateChanged } from "firebase/auth";
export { getFirestore, connectFirestoreEmulator, doc, collection, getDoc, setDoc, updateDoc, deleteDoc, onSnapshot, query, orderBy, limit, FieldPath, deleteField, serverTimestamp } from "firebase/firestore";
