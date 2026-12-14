
import { auth, db } from "./firebase-config.js";

import {
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";

import {
    doc,
    getDoc
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";

// 取得頁面要求的角色
const requiredRole = document.body.dataset.role;

// 驗證完成前隱藏頁面
document.body.hidden = true;

onAuthStateChanged(auth, async user => {

    if (!user) {

        window.location.replace("index.html");
        return;

    }

    try {

        const snapshot = await getDoc(
            doc(db, "users", user.uid)
        );

        if (!snapshot.exists()) {

            await signOut(auth);
            window.location.replace("index.html");
            return;

        }

        const profile = snapshot.data();

        if (!["member", "admin"].includes(profile.role)) {

            await signOut(auth);
            window.location.replace("index.html");
            return;

        }

        // 檢查角色權限

        if (profile.role !== requiredRole) {

            window.location.replace(

                profile.role === "admin"
                    ? "admin.html"
                    : "member.html"

            );

            return;

        }

        // 儲存目前登入使用者資訊

        window.currentGymUser = {

            uid: user.uid,
            name: profile.name,
            email: profile.email,
            role: profile.role

        };

        const nameElement = document.getElementById(
            "current-user-name"
        );

        if (nameElement) {

            nameElement.textContent = profile.name;

        }

        const emailElement = document.getElementById(
            "current-user-email"
        );

        if (emailElement) {

            emailElement.textContent = profile.email;

        }

        // 驗證成功，顯示頁面

        document.body.hidden = false;

        window.dispatchEvent(
            new CustomEvent("gymflow-auth-ready")
        );

        console.log("GymFlow 登入驗證成功");

    } catch (error) {

        console.error(error);

        await signOut(auth).catch(console.error);

        window.location.replace("index.html");

    }

});

// 登出功能

window.logoutGymFlow = async function () {

    try {

        await signOut(auth);

        window.location.replace("index.html");

    } catch (error) {

        console.error(error);
        alert("登出失敗，請重新操作。");

    }

};
