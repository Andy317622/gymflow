
// ========================================
// GymFlow Firebase 會員驗證系統
// ========================================

import { auth, db } from "./firebase-config.js";

import {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut,
    updateProfile,
    sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";

import {
    doc,
    getDoc,
    setDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";

// ========================================
// 顯示操作訊息
// ========================================

function showMessage(message, success = false) {

    const element = document.getElementById(
        "auth-message"
    );

    element.textContent = message;

    element.style.color = success
        ? "#4ade80"
        : "#f87171";

}

// ========================================
// Firebase 錯誤訊息中文化
// ========================================

function getErrorMessage(error) {

    const errors = {

        "auth/email-already-in-use":
            "此電子郵件已經註冊。",

        "auth/invalid-email":
            "電子郵件格式不正確。",

        "auth/weak-password":
            "密碼強度不足。",

        "auth/invalid-credential":
            "電子郵件或密碼錯誤。",

        "auth/wrong-password":
            "電子郵件或密碼錯誤。",

        "auth/user-not-found":
            "電子郵件或密碼錯誤。",

        "auth/too-many-requests":
            "操作次數過多，請稍後重試。",

        "auth/network-request-failed":
            "網路連線失敗。",

        "auth/operation-not-allowed":
            "尚未啟用電子郵件登入功能。",

        "permission-denied":
            "資料庫權限不足，請確認 Security Rules。"

    };

    return errors[error.code] ||
        "操作失敗，請確認 Firebase 設定。";

}

// ========================================
// 根據帳號角色導向不同頁面
// ========================================

async function redirectByRole(user) {

    const snapshot = await getDoc(
        doc(db, "users", user.uid)
    );

    if (!snapshot.exists()) {

        await signOut(auth);

        showMessage(
            "找不到會員資料，請聯絡管理者。"
        );

        return;
    }

    const profile = snapshot.data();

    if (profile.role === "admin") {

        window.location.replace("admin.html");

    } else if (profile.role === "member") {

        window.location.replace("member.html");

    } else {

        await signOut(auth);

        showMessage("帳號角色權限錯誤。");

    }

}

// ========================================
// 會員登入
// ========================================

const loginForm = document.getElementById(
    "login-form"
);

if (loginForm) {

    loginForm.addEventListener(
        "submit",
        async event => {

            event.preventDefault();

            const email = document.getElementById(
                "email"
            ).value.trim();

            const password = document.getElementById(
                "password"
            ).value;

            const button = document.getElementById(
                "login-button"
            );

            button.disabled = true;
            button.textContent = "登入中...";

            showMessage("");

            try {

                const credential =
                    await signInWithEmailAndPassword(
                        auth,
                        email,
                        password
                    );

                await redirectByRole(
                    credential.user
                );

            } catch (error) {

                console.error(error);

                if (auth.currentUser) {
                    await signOut(auth).catch(console.error);
                }

                showMessage(
                    getErrorMessage(error)
                );

            } finally {

                button.disabled = false;
                button.textContent = "登入 GymFlow";

            }

        }
    );

}

// ========================================
// 會員註冊
// ========================================

const registerForm = document.getElementById(
    "register-form"
);

if (registerForm) {

    registerForm.addEventListener(
        "submit",
        async event => {

            event.preventDefault();

            const name = document.getElementById(
                "name"
            ).value.trim();

            const email = document.getElementById(
                "email"
            ).value.trim();

            const password = document.getElementById(
                "password"
            ).value;

            const confirmPassword =
                document.getElementById(
                    "confirm-password"
                ).value;

            if (!name || name.length > 40) {

                showMessage("請輸入有效的會員名稱。");
                return;

            }

            if (password !== confirmPassword) {

                showMessage("兩次輸入的密碼不一致。");
                return;

            }

            if (password.length < 6) {

                showMessage("密碼至少需要 6 個字元。");
                return;

            }

            const button = document.getElementById(
                "register-button"
            );

            button.disabled = true;
            button.textContent = "建立帳號中...";

            let createdUser = null;

            try {

                // 建立 Firebase Authentication 帳號

                const credential =
                    await createUserWithEmailAndPassword(
                        auth,
                        email,
                        password
                    );

                createdUser = credential.user;

                // 建立 Firestore 會員文件

                await setDoc(

                    doc(db, "users", createdUser.uid),

                    {
                        name: name,
                        email: createdUser.email,
                        role: "member",
                        createdAt: serverTimestamp()
                    }

                );

                // 更新會員顯示名稱

                await updateProfile(createdUser, {
                    displayName: name
                }).catch(console.warn);

                // 註冊完成

                window.location.replace(
                    "member.html"
                );

            } catch (error) {

                console.error(error);

                if (createdUser) {

                    await signOut(auth).catch(console.error);

                    showMessage(
                        "帳號已建立，但會員資料建立失敗。" +
                        "請聯絡管理者檢查 Firestore。"
                    );

                } else {

                    showMessage(
                        getErrorMessage(error)
                    );

                }

            } finally {

                button.disabled = false;
                button.textContent = "建立 GymFlow 帳號";

            }

        }
    );

}

// ========================================
// 忘記密碼
// ========================================

const forgotPasswordButton =
    document.getElementById("forgot-password");

if (forgotPasswordButton) {

    forgotPasswordButton.addEventListener(
        "click",
        async () => {

            const email = document.getElementById(
                "email"
            ).value.trim();

            if (!email) {

                showMessage("請先輸入電子郵件。");
                return;

            }

            forgotPasswordButton.disabled = true;

            try {

                await sendPasswordResetEmail(
                    auth,
                    email
                );

                showMessage(
                    "若此帳號存在，將收到密碼重設郵件。",
                    true
                );

            } catch (error) {

                console.error(error);

                if (error.code === "auth/user-not-found") {

                    showMessage(
                        "若此帳號存在，將收到密碼重設郵件。",
                        true
                    );

                } else {

                    showMessage(
                        getErrorMessage(error)
                    );

                }

            } finally {

                forgotPasswordButton.disabled = false;

            }

        }
    );

}
