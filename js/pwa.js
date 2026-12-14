// ========================================
// GymFlow PWA 手機應用程式
// Version 2.0
// ========================================

let deferredPrompt = null;

// ========================================
// 判斷是否為獨立 APP 模式
// ========================================

function standalone() {

    return (
        window.matchMedia(
            "(display-mode: standalone)"
        ).matches ||

        window.navigator.standalone === true
    );

}

// ========================================
// 註冊 Service Worker
// ========================================

async function registerServiceWorker() {

    if (!("serviceWorker" in navigator)) {

        console.warn(
            "[GymFlow PWA] 不支援 Service Worker"
        );

        return;

    }

    if (!window.isSecureContext) {

        console.warn(
            "[GymFlow PWA] 必須使用 HTTPS 或 localhost"
        );

        return;

    }

    try {

        const registration =
            await navigator.serviceWorker.register(
                "./service-worker.js",
                {
                    scope: "./"
                }
            );

        console.log(
            "[GymFlow PWA] Service Worker 已註冊",
            registration.scope
        );

    } catch (error) {

        console.error(
            "[GymFlow PWA] Service Worker 註冊失敗",
            error
        );

    }

}

// ========================================
// 建立 PWA 專屬樣式
// ========================================

function createStyles() {

    if (document.getElementById("gymflow-pwa-style")) {
        return;
    }

    const style = document.createElement("style");

    style.id = "gymflow-pwa-style";

    style.textContent = `

        .pwa-panel {

            background: #20252d;
            color: #f5f5f5;
            border: 1px solid #363c46;
            border-radius: 14px;
            padding: 18px;
            margin: 16px 0;
            text-align: center;

        }

        .pwa-panel h3 {

            color: #ffb020;
            font-size: 18px;
            margin: 0 0 8px;

        }

        .pwa-panel p {

            color: #aab0bb;
            font-size: 13px;
            line-height: 1.7;
            margin: 8px 0;

        }

        .pwa-install-button {

            width: 100%;
            background: #ffb020;
            color: #101318;
            border: none;
            border-radius: 9px;
            padding: 13px;
            font-size: 15px;
            font-weight: bold;
            cursor: pointer;
            margin-top: 8px;

        }

        .pwa-install-button:hover {

            background: #ffc04d;

        }

        .pwa-install-button:disabled {

            opacity: 0.5;
            cursor: not-allowed;

        }

        .pwa-network-warning {

            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            padding: 12px;
            color: white;
            background: #b45309;
            text-align: center;
            font-size: 13px;
            z-index: 9999;

        }

        .pwa-network-warning[hidden],

        .pwa-panel[hidden] {

            display: none !important;

        }

        #pwa-install-message {

            margin-top: 12px;
            font-size: 12px;
            color: #ffb020;

        }

        #pwa-install-message:empty {

            display: none;

        }

        @media (max-width: 520px) {

            .pwa-panel {

                padding: 14px;

            }

            .pwa-panel h3 {

                font-size: 16px;

            }

            .pwa-install-button {

                font-size: 14px;

            }

        }

    `;

    document.head.appendChild(style);

}

// ========================================
// 建立 APP 安裝介面
// ========================================

function createInstallPanel() {

    if (document.getElementById("pwa-panel")) {

        return;

    }

    const panel = document.createElement("section");

    panel.id = "pwa-panel";

    panel.className = "pwa-panel";

    panel.hidden = standalone();

    panel.innerHTML = `

        <h3>將 GymFlow 安裝到手機</h3>

        <p>

            從手機主畫面直接開啟 GymFlow，
            享受獨立 APP 操作體驗。

        </p>

        <button
            type="button"
            id="pwa-install-button"
            class="pwa-install-button">

            安裝 GymFlow APP

        </button>

        <p
            id="pwa-install-message"
            role="status">

        </p>

    `;

    const authCard =
        document.querySelector(".auth-card");

    const hero =
        document.querySelector(".hero");

    const main =
        document.querySelector("main");

    // 登入頁面

    if (authCard) {

        authCard.appendChild(panel);

    // 會員頁面

    } else if (hero) {

        hero.insertAdjacentElement(
            "afterend",
            panel
        );

    // 其他頁面

    } else if (main) {

        main.appendChild(panel);

    } else {

        document.body.appendChild(panel);

    }

    const button = document.getElementById(
        "pwa-install-button"
    );

    if (button) {

        button.addEventListener(
            "click",
            installApp
        );

    }

}

// ========================================
// 顯示 APP 安裝訊息
// ========================================

function showInstallMessage(text) {

    const message = document.getElementById(
        "pwa-install-message"
    );

    if (message) {

        message.textContent = text;

    }

}

// ========================================
// 判斷 iPhone 或 iPad
// ========================================

function isIOS() {

    return (

        /iphone|ipad|ipod/i.test(
            navigator.userAgent
        )

        ||

        (

            navigator.platform === "MacIntel"

            &&

            navigator.maxTouchPoints > 1

        )

    );

}

// ========================================
// 執行 APP 安裝
// ========================================

async function installApp() {

    // 已經處於獨立 APP 模式

    if (standalone()) {

        showInstallMessage(
            "GymFlow 已在 APP 模式中執行。"
        );

        return;

    }

    // Chrome、Edge、Android 安裝提示

    if (deferredPrompt) {

        const promptEvent = deferredPrompt;

        deferredPrompt = null;

        try {

            await promptEvent.prompt();

            const result =
                await promptEvent.userChoice;

            if (result.outcome === "accepted") {

                showInstallMessage(
                    "已接受 GymFlow 安裝。"
                );

            } else {

                showInstallMessage(
                    "你可以稍後再次安裝。"
                );

            }

        } catch (error) {

            console.error(
                "[GymFlow PWA] 安裝提示失敗",
                error
            );

            showInstallMessage(
                "請使用瀏覽器選單安裝 GymFlow。"
            );

        }

        return;

    }

    // iPhone 與 iPad 安裝方式

    if (isIOS()) {

        showInstallMessage(

            "請使用 Safari 開啟網站，" +

            "點擊分享按鈕，" +

            "選擇「加入主畫面」，" +

            "再按下「新增」。"

        );

        return;

    }

    // 非安全連線

    if (!window.isSecureContext) {

        showInstallMessage(

            "目前不是 HTTPS 安全連線。" +

            "請使用 GymFlow 正式網站進行安裝。"

        );

        return;

    }

    // 其他瀏覽器

    showInstallMessage(

        "請開啟 Chrome 或 Edge 的瀏覽器選單，" +

        "選擇「安裝應用程式」或「加入主畫面」。"

    );

}

// ========================================
// 接收瀏覽器安裝事件
// ========================================

window.addEventListener(

    "beforeinstallprompt",

    event => {

        event.preventDefault();

        deferredPrompt = event;

        console.log(
            "[GymFlow PWA] APP 已符合安裝條件"
        );

    }

);

// ========================================
// APP 安裝成功事件
// ========================================

window.addEventListener(

    "appinstalled",

    () => {

        deferredPrompt = null;

        const panel = document.getElementById(
            "pwa-panel"
        );

        if (panel) {

            panel.hidden = true;

        }

        console.log(
            "[GymFlow PWA] APP 安裝完成"
        );

    }

);

// ========================================
// 建立網路狀態提醒
// ========================================

function createNetworkWarning() {

    if (
        document.getElementById(
            "pwa-network-warning"
        )
    ) {

        return;

    }

    const warning = document.createElement("div");

    warning.id = "pwa-network-warning";

    warning.className = "pwa-network-warning";

    warning.setAttribute(
        "role",
        "status"
    );

    warning.textContent =

        "目前沒有網路連線，" +

        "器材狀態可能不是最新資料，" +

        "請重新連線後再進行預約。";

    document.body.appendChild(warning);

    function updateNetworkStatus() {

        warning.hidden = navigator.onLine;

        if (navigator.onLine) {

            console.log(
                "[GymFlow PWA] 網路已連線"
            );

        } else {

            console.warn(
                "[GymFlow PWA] 目前處於離線狀態"
            );

        }

    }

    window.addEventListener(
        "online",
        updateNetworkStatus
    );

    window.addEventListener(
        "offline",
        updateNetworkStatus
    );

    updateNetworkStatus();

}

// ========================================
// 初始化 PWA
// ========================================

function initPWA() {

    createStyles();

    createInstallPanel();

    createNetworkWarning();

    registerServiceWorker();

    console.log(
        "[GymFlow PWA] 系統初始化完成"
    );

}

// ========================================
// 等待 HTML 載入完成
// ========================================

if (document.readyState === "loading") {

    document.addEventListener(
        "DOMContentLoaded",
        initPWA
    );

} else {

    initPWA();

}