
// ========================================
// GymFlow Firebase 雲端平台設定
// ========================================

// Firebase 核心模組
import { initializeApp } from
"https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";

// Firebase 帳號登入驗證
import { getAuth } from
"https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";

// Firebase 雲端資料庫
import { getFirestore } from
"https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";

// GymFlow Firebase 專案設定
const firebaseConfig = {
    apiKey: "AIzaSyCBGpSu5zZqjFWmq1skjgnM03qUt0FJhL0",
    authDomain: "gymflow-c3344.firebaseapp.com",
    projectId: "gymflow-c3344",
    storageBucket: "gymflow-c3344.firebasestorage.app",
    messagingSenderId: "916296054454",
    appId: "1:916296054454:web:8c45ef8b8036fbfec1d817",
    measurementId: "G-2DBPGCPY5N"
};

// 初始化 Firebase
const firebaseApp = initializeApp(firebaseConfig);

// 初始化登入驗證
const auth = getAuth(firebaseApp);

// 初始化雲端資料庫
const db = getFirestore(firebaseApp);

// 提供其他 JavaScript 模組使用
export { firebaseApp, auth, db };

console.log("GymFlow Firebase Initialized");
