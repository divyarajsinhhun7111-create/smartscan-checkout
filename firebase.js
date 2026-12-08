
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";

import {
  getFirestore
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

import {
  getAuth,
  setPersistence,
  browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

import {
  getFunctions
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";

const firebaseConfig = {
  apiKey: "AIzaSyDZ-_9TcDXQITKRrg7LXDJpLQzxzNax-RE",
  authDomain: "smartscan-checkout.firebaseapp.com",
  projectId: "smartscan-checkout",
  storageBucket: "smartscan-checkout.firebasestorage.app",
  messagingSenderId: "1057827757965",
  appId: "1:1057827757965:web:dd3533d6750eb3347b27c4",
  measurementId: "G-7MBE0NST5N"
};

// Employee Firebase App
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);
const functions = getFunctions(app);

const authReady = setPersistence(
  auth,
  browserLocalPersistence
);

// Customer Firebase App
const customerApp = initializeApp(firebaseConfig, "customerApp");
const customerDb = getFirestore(customerApp);
const customerAuth = getAuth(customerApp);
const customerFunctions = getFunctions(customerApp);

const customerAuthReady = setPersistence(
  customerAuth,
  browserLocalPersistence
);

export {
  app,
  db,
  auth,
  functions,
  authReady,
  customerApp,
  customerDb,
  customerAuth,
  customerFunctions,
  customerAuthReady
};
