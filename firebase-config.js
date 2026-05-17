import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.4/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/10.12.4/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/10.12.4/firebase-firestore.js';

const firebaseConfig = {
apiKey: "AIzaSyB-dPljaAcBo_zDmMCH2wm0xJRjsc5mih4",
authDomain: "cabanacriativaadmin.firebaseapp.com",
projectId: "cabanacriativaadmin",
storageBucket: "cabanacriativaadmin.firebasestorage.app",
messagingSenderId: "400626320109",
appId: "1:400626320109:web:2d668b594dbfa1a555c2e4"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
