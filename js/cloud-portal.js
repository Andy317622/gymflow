
// ========================================
// GymFlow 雲端器材與預約管理系統
// Stage 9 - 個人訓練紀錄整合版
// ========================================

import { db } from "./firebase-config.js";

import {
    saveWorkoutRecord
} from "./workout-records.js";

import {
    collection,
    doc,
    onSnapshot,
    runTransaction,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";


// ========================================
// 基礎設定
// ========================================

const $ = id => document.getElementById(id);

const admin =
    document.body.dataset.role === "admin";

const labels = {
    available: "空閒",
    busy: "使用中",
    checking_in: "等待到場",
    maintenance: "維修中"
};

let machines = [];

let uid;

let initialized = false;

let mapRenderer = null;

const pending = new Set();


// ========================================
// 24 台虛擬健身器材
// ========================================

const groups = {

    "胸部": [
        "胸推機 A",
        "胸推機 B",
        "蝴蝶機",
        "上斜胸推機"
    ],

    "背部": [
        "滑輪下拉機 A",
        "滑輪下拉機 B",
        "坐姿划船機",
        "輔助引體向上機"
    ],

    "腿部": [
        "腿推機 A",
        "腿推機 B",
        "腿部伸展機",
        "腿部彎舉機",
        "臀部外展機"
    ],

    "肩部": [
        "肩推機",
        "側平舉機"
    ],

    "自由重量": [
        "史密斯機 A",
        "史密斯機 B",
        "深蹲架",
        "臥推架"
    ],

    "有氧": [
        "跑步機 A",
        "跑步機 B",
        "跑步機 C",
        "飛輪",
        "橢圓機"
    ]

};


// ========================================
// 器材初始狀態
// ========================================

const blank = () => ({

    status: "available",

    queue: [],

    active: null,

    called: null,

    calledAt: null,

    startedAt: null

});


// ========================================
// 防止 HTML 注入
// ========================================

const escape = value =>

    String(value ?? "").replace(

        /[&<>"']/g,

        c => ({

            "&": "&amp;",

            "<": "&lt;",

            ">": "&gt;",

            '"': "&quot;",

            "'": "&#39;"

        })[c]

    );


// ========================================
// 顯示系統訊息
// ========================================

function message(text) {

    if ($("message")) {

        $("message").textContent = text;

    }

}


// ========================================
// 計算三分鐘剩餘時間
// ========================================

function remaining(machine) {

    const calledAt =
        machine.calledAt?.toMillis();

    if (!calledAt) {

        return 180000;

    }

    return Math.max(

        0,

        180000 - (Date.now() - calledAt)

    );

}


// ========================================
// 獨立載入健身房地圖
// ========================================

async function loadMap() {

    if (admin) return;

    try {

        const module = await import(
            "./gym-map.js"
        );

        mapRenderer = module.renderGymMap;

        if (typeof mapRenderer !== "function") {

            throw new Error(
                "找不到 renderGymMap 函式"
            );

        }

        renderMap();

        console.log(
            "[GymFlow] 地圖模組載入成功"
        );

    } catch (error) {

        console.error(
            "[GymFlow] 地圖載入失敗",
            error
        );

        if ($("gym-map-content")) {

            $("gym-map-content").textContent =

                "地圖載入失敗：" +

                error.message;

        }

    }

}


// ========================================
// 更新健身房即時地圖
// ========================================

function renderMap() {

    if (admin || !mapRenderer) return;

    try {

        mapRenderer(machines, uid);

        tick(false);

    } catch (error) {

        console.error(
            "[GymFlow] 地圖生成失敗",
            error
        );

        if ($("gym-map-content")) {

            $("gym-map-content").textContent =

                "地圖生成失敗：" +

                error.message;

        }

    }

}


// ========================================
// FIFO 自動遞補下一位會員
// ========================================

function next(machine) {

    const queue = [...machine.queue];

    const called = queue.shift();

    // 如果仍有會員等待

    if (called) {

        return {

            ...machine,

            status: "checking_in",

            queue,

            active: null,

            startedAt: null,

            called,

            calledAt: serverTimestamp()

        };

    }

    // 如果沒有會員等待，恢復空閒

    return {

        ...machine,

        ...blank()

    };

}


// ========================================
// 雲端器材操作
// 使用 Firestore Transaction
// ========================================

async function act(code, action) {

    if (pending.has(code)) return;

    pending.add(code);

    try {

        await runTransaction(

            db,

            async tx => {

                const ref = doc(

                    db,

                    "equipment",

                    code

                );

                const snapshot =
                    await tx.get(ref);

                if (!snapshot.exists()) {

                    throw new Error(
                        "器材不存在"
                    );

                }

                const machine =
                    snapshot.data();

                let updated;


                switch (action) {


                    // ========================================
                    // 加入預約排程
                    // ========================================

                    case "join":

                        if (

                            machine.status === "maintenance" ||

                            machine.active === uid ||

                            machine.called === uid ||

                            machine.queue.includes(uid)

                        ) {

                            throw new Error(

                                "無法重複預約或器材維修中"

                            );

                        }

                        if (machine.queue.length >= 50) {

                            throw new Error(
                                "預約排程已滿"
                            );

                        }

                        updated =

                            machine.status === "available"

                                ? next({

                                    ...machine,

                                    queue: [uid]

                                })

                                : {

                                    ...machine,

                                    queue: [

                                        ...machine.queue,

                                        uid

                                    ]

                                };

                        break;


                    // ========================================
                    // 取消預約
                    // ========================================

                    case "cancel":

                        if (machine.called === uid) {

                            updated = next(machine);

                        } else if (

                            machine.queue.includes(uid)

                        ) {

                            updated = {

                                ...machine,

                                queue: machine.queue.filter(

                                    item => item !== uid

                                )

                            };

                        } else {

                            throw new Error(

                                "沒有可取消的預約"

                            );

                        }

                        break;


                    // ========================================
                    // 模擬 QR Code 掃碼
                    // ========================================

                    case "scan":

                        if (

                            machine.status === "available"

                            ||

                            (

                                machine.status === "checking_in"

                                &&

                                machine.called === uid

                                &&

                                remaining(machine) > 0

                            )

                        ) {

                            updated = {

                                ...machine,

                                status: "busy",

                                active: uid,

                                called: null,

                                calledAt: null,

                                startedAt: serverTimestamp()

                            };

                        } else {

                            throw new Error(

                                "器材使用中、維修中、" +

                                "報到逾時或尚未輪到你"

                            );

                        }

                        break;


                    // ========================================
                    // 完成訓練
                    // Stage 9 新增自動儲存紀錄
                    // ========================================

                    case "finish":

                        // 驗證目前登入會員

                        if (

                            machine.active !== uid ||

                            machine.status !== "busy"

                        ) {

                            throw new Error(

                                "只有目前使用者可結束訓練"

                            );

                        }

                        // 確認訓練開始時間

                        if (!machine.startedAt) {

                            throw new Error(

                                "找不到訓練開始時間"

                            );

                        }

                        // 儲存個人訓練紀錄
                        // 與器材狀態更新使用同一個 Transaction

                        saveWorkoutRecord(

                            tx,

                            machine,

                            uid

                        );

                        // 自動遞補下一位會員

                        updated = next(machine);

                        break;


                    // ========================================
                    // 三分鐘逾時自動遞補
                    // ========================================

                    case "expire":

                        if (

                            machine.status !== "checking_in"

                            ||

                            remaining(machine) > 0

                        ) {

                            return;

                        }

                        updated = next(machine);

                        break;


                    // ========================================
                    // 管理者維修及強制釋出
                    // ========================================

                    case "maintenance":

                    case "release":

                        if (!admin) {

                            throw new Error(
                                "權限不足"
                            );

                        }

                        updated = {

                            ...machine,

                            ...blank(),

                            status:

                                action === "maintenance"

                                    ? "maintenance"

                                    : "available"

                        };

                        break;


                    // ========================================
                    // 未知操作
                    // ========================================

                    default:

                        throw new Error(
                            "未知操作"
                        );

                }


                // 將更新後的器材狀態寫入 Firestore

                tx.set(

                    ref,

                    updated

                );

            }

        );


        // ========================================
        // 操作成功訊息
        // ========================================

        switch (action) {

            case "join":

                message(
                    "預約成功，已加入器材排程。"
                );

                break;

            case "cancel":

                message(
                    "預約已成功取消。"
                );

                break;

            case "scan":

                message(
                    "掃碼驗證成功，開始記錄訓練時間。"
                );

                break;

            case "finish":

                message(
                    "訓練完成！已自動儲存個人訓練紀錄。"
                );

                break;

            case "maintenance":

                message(
                    "器材已設定為維修中。"
                );

                break;

            case "release":

                message(
                    "器材已恢復空閒狀態。"
                );

                break;

            case "expire":

                // 自動逾時不顯示操作訊息

                break;

            default:

                message(
                    "操作成功，已同步雲端。"
                );

        }

    } catch (error) {

        console.error(

            "[GymFlow] 器材操作失敗：",

            error

        );

        if (action !== "expire") {

            message(

                "操作失敗：" +

                error.message

            );

        }

    } finally {

        pending.delete(code);

    }

}


// ========================================
// 產生器材操作按鈕
// ========================================

function button(

    machine,

    action,

    label,

    primary = false

) {

    return `

        <button

            ${primary ? 'class="primary"' : ""}

            data-code="${escape(machine.code)}"

            data-action="${action}">

            ${label}

        </button>

    `;

}


// ========================================
// 產生器材卡片
// ========================================

function card(machine) {

    let controls = "";

    const queue = Array.isArray(machine.queue)

        ? machine.queue

        : [];


    // ========================================
    // 管理者操作介面
    // ========================================

    if (admin) {

        controls += button(

            machine,

            "maintenance",

            "設定維修"

        );

        controls += button(

            machine,

            "release",

            "強制釋出／修復"

        );

    } else {


        // ========================================
        // 會員正在使用器材
        // ========================================

        if (machine.active === uid) {

            controls += button(

                machine,

                "finish",

                "已完成訓練",

                true

            );


        // ========================================
        // 會員已加入預約
        // ========================================

        } else if (

            machine.called === uid ||

            queue.includes(uid)

        ) {

            controls += button(

                machine,

                "cancel",

                "取消預約"

            );


        // ========================================
        // 尚未預約
        // ========================================

        } else if (

            machine.status !== "maintenance"

        ) {

            controls += button(

                machine,

                "join",

                "加入預約",

                true

            );

        }


        // ========================================
        // 掃碼入口
        // ========================================

        if (

            machine.status === "available"

            ||

            machine.called === uid

        ) {

            controls += button(

                machine,

                "pick",

                "前往模擬掃碼"

            );

        }

    }


    // ========================================
    // 產生器材卡片 HTML
    // ========================================

    return `

        <article class="machine">

            <small>

                ${escape(machine.code)}

                ·

                ${escape(machine.category)}

            </small>

            <h3>

                ${escape(machine.name)}

            </h3>

            <p class="status ${escape(machine.status)}">

                ● ${labels[machine.status] || "未知"}

            </p>

            <p>

                等待 ${queue.length} 人

                ${
                    machine.active === uid

                        ? "｜你正在使用"

                        : ""
                }

                ${
                    queue.includes(uid)

                        ? "｜你的順位 " +
                          (queue.indexOf(uid) + 1)

                        : ""
                }

            </p>

            ${
                machine.called === uid

                    ? "<p>輪到你了！請於三分鐘內掃碼。</p>"

                    : ""
            }

            ${
                machine.status === "checking_in"

                    ? `

                        <div class="timer"

                             data-timer="${escape(machine.code)}">

                        </div>

                    `

                    : ""
            }

            ${
                machine.active === uid &&
                machine.startedAt

                    ? `

                        <small>

                            訓練開始：

                            ${machine.startedAt.toDate()
                                .toLocaleTimeString(
                                    "zh-TW",
                                    {
                                        hour12: false
                                    }
                                )}

                        </small>

                    `

                    : ""
            }

            ${
                admin

                    ? `

                        <small>

                            使用者：

                            ${escape(machine.active || "無")}

                            <br>

                            報到者：

                            ${escape(machine.called || "無")}

                        </small>

                    `

                    : ""
            }

            <div class="row">

                ${controls}

            </div>

        </article>

    `;

}


// ========================================
// 更新器材下拉選單
// ========================================

function options(id) {

    const element = $(id);

    if (!element) return;

    const old = element.value;

    element.innerHTML = machines.map(

        machine => `

            <option value="${escape(machine.code)}">

                ${escape(machine.name)}

                ｜

                ${escape(machine.code)}

            </option>

        `

    ).join("");

    if (

        machines.some(

            machine => machine.code === old

        )

    ) {

        element.value = old;

    }

}


// ========================================
// 更新網站介面
// ========================================

function render() {

    const keyword =

        $("search")?.value.toLowerCase() || "";

    const filter =

        $("filter")?.value || "all";


    // ========================================
    // 即時器材統計
    // ========================================

    if ($("stats")) {

        $("stats").innerHTML = Object.keys(labels)

            .map(status => `

                <div class="stat">

                    <small>

                        ${labels[status]}

                    </small>

                    <strong>

                        ${
                            machines.filter(

                                machine =>
                                    machine.status === status

                            ).length
                        }

                    </strong>

                </div>

            `)

            .join("");

    }


    // ========================================
    // 搜尋及篩選器材
    // ========================================

    if ($("machines")) {

        $("machines").innerHTML = machines

            .filter(machine => {

                const text = (

                    String(machine.name ?? "") +

                    String(machine.code ?? "") +

                    String(machine.category ?? "")

                ).toLowerCase();

                return (

                    text.includes(keyword)

                    &&

                    (

                        filter === "all"

                        ||

                        machine.status === filter

                    )

                );

            })

            .map(card)

            .join("")

            ||

            "<p>沒有符合條件的器材。</p>";

    }


    // ========================================
    // 個人預約及訓練
    // ========================================

    if (!admin && $("my-list")) {

        $("my-list").innerHTML = machines

            .filter(machine =>

                machine.active === uid

                ||

                machine.called === uid

                ||

                machine.queue?.includes(uid)

            )

            .map(card)

            .join("")

            ||

            `

                <p class="muted">

                    目前沒有預約或使用中的器材。

                </p>

            `;

    }


    // ========================================
    // 更新健身房地圖
    // ========================================

    renderMap();


    // ========================================
    // 更新三分鐘倒數
    // ========================================

    tick(false);

}


// ========================================
// 三分鐘報到倒數
// ========================================

function tick(expire = true) {

    for (const machine of machines) {

        if (

            machine.status !== "checking_in"

            ||

            !machine.calledAt

        ) continue;


        const seconds = Math.ceil(

            remaining(machine) / 1000

        );


        const time =

            String(

                Math.floor(seconds / 60)

            ).padStart(2, "0")

            +

            ":"

            +

            String(

                seconds % 60

            ).padStart(2, "0");


        document.querySelectorAll(

            "[data-timer]"

        ).forEach(element => {

            if (

                element.dataset.timer ===
                machine.code

            ) {

                element.textContent = time;

            }

        });


        // 倒數結束，自動遞補

        if (expire && seconds === 0) {

            act(

                machine.code,

                "expire"

            );

        }

    }

}


// ========================================
// 管理者 QR Code 生成
// ========================================

function qr() {

    if (!admin || !$("qr")) return;

    const element = $("qr");

    element.replaceChildren();

    if (!$("qr-select")?.value) return;

    if (

        typeof window.QRCode === "undefined"

    ) {

        element.textContent =

            "QR Code 套件未載入";

        return;

    }

    new window.QRCode(

        element,

        {

            text: $("qr-select").value,

            width: 200,

            height: 200

        }

    );

}


// ========================================
// 初始化 24 台虛擬健身器材
// ========================================

async function seed() {

    if (!admin) return;

    $("seed").disabled = true;

    try {

        let index = 0;

        let created = 0;

        for (

            const [category, names]

            of Object.entries(groups)

        ) {

            for (const name of names) {

                const code =

                    "GYM-" +

                    String(++index).padStart(3, "0");

                const wasCreated =
                    await runTransaction(

                        db,

                        async tx => {

                            const ref = doc(

                                db,

                                "equipment",

                                code

                            );

                            const snapshot =

                                await tx.get(ref);

                            // 保留已經存在的器材

                            if (!snapshot.exists()) {

                                tx.set(

                                    ref,

                                    {

                                        code,

                                        name,

                                        category,

                                        ...blank()

                                    }

                                );

                                return true;

                            }

                            return false;

                        }

                    );

                if (wasCreated) {

                    created++;

                }

            }

        }

        message(

            "器材初始化完成，本次新增 " +

            created +

            " 台，既有資料已保留。"

        );

    } catch (error) {

        console.error(error);

        message(

            "初始化失敗：" +

            error.message

        );

    } finally {

        $("seed").disabled = false;

    }

}


// ========================================
// QR Code 圖片下載
// ========================================

function downloadQR() {

    const source = $("qr")?.querySelector(

        "canvas"

    );

    if (!source) {

        message(
            "目前沒有可以下載的 QR Code。"
        );

        return;

    }

    const canvas = document.createElement(

        "canvas"

    );

    canvas.width = source.width + 48;

    canvas.height = source.height + 48;

    const context = canvas.getContext(

        "2d"

    );

    context.fillStyle = "white";

    context.fillRect(

        0,

        0,

        canvas.width,

        canvas.height

    );

    context.drawImage(

        source,

        24,

        24

    );

    const link = document.createElement(

        "a"

    );

    link.href = canvas.toDataURL(

        "image/png"

    );

    link.download =

        $("qr-select").value + ".png";

    link.click();

}


// ========================================
// 啟動 GymFlow 雲端系統
// ========================================

function start() {

    if (

        initialized

        ||

        !window.currentGymUser

    ) {

        return;

    }

    initialized = true;


    // ========================================
    // 取得目前登入會員 UID
    // ========================================

    uid = window.currentGymUser.uid;

    console.log(

        "[GymFlow] 雲端系統啟動"

    );

    console.log(

        "[GymFlow] 登入角色：",

        admin ? "admin" : "member"

    );

    console.log(

        "[GymFlow] 訓練紀錄模組已整合"

    );


    // ========================================
    // 共用器材操作事件
    // 器材清單、地圖、智慧助理皆可使用
    // ========================================

    document.addEventListener(

        "click",

        event => {

            const clicked =

                event.target.closest(

                    "button[data-action]"

                );

            if (!clicked) return;

            const {

                code,

                action

            } = clicked.dataset;


            // 前往掃碼區域

            if (action === "pick") {

                if ($("scan-code")) {

                    $("scan-code").value = code;

                    location.hash = "scan";

                }

                return;

            }


            // 管理者特殊操作確認

            if (

                ["maintenance", "release"]

                    .includes(action)

                &&

                !confirm(

                    "此操作將清除器材使用者及預約，確定？"

                )

            ) {

                return;

            }


            // 執行雲端器材操作

            act(

                code,

                action

            );

        }

    );


    // ========================================
    // 搜尋及篩選事件
    // ========================================

    $("search")?.addEventListener(

        "input",

        render

    );

    $("filter")?.addEventListener(

        "change",

        render

    );


    // ========================================
    // 管理者功能
    // ========================================

    if (admin) {

        if ($("seed")) {

            $("seed").onclick = seed;

        }

        if ($("qr-select")) {

            $("qr-select").onchange = qr;

        }

        if ($("download-qr")) {

            $("download-qr").onclick = downloadQR;

        }


    // ========================================
    // 一般會員功能
    // ========================================

    } else {

        if ($("scan-button")) {

            $("scan-button").onclick = () => {

                const code = $("scan-code").value;

                if (!code) {

                    message(
                        "請先選擇要掃描的器材。"
                    );

                    return;

                }

                act(

                    code,

                    "scan"

                );

            };

        }

        // 載入即時健身房地圖

        loadMap();

    }


    // ========================================
    // Firestore 即時資料同步
    // ========================================

    onSnapshot(

        collection(

            db,

            "equipment"

        ),

        snapshot => {

            machines = snapshot.docs

                .map(item => item.data())

                .sort(

                    (a, b) =>

                        String(a.code).localeCompare(

                            String(b.code)

                        )

                );

            console.log(

                "[GymFlow] 雲端器材同步成功：",

                machines.length,

                "台"

            );


            // 更新器材選單

            options("scan-code");

            options("qr-select");


            // 更新管理者 QR Code

            qr();


            // 更新所有網站介面

            render();

        },

        error => {

            console.error(

                "[GymFlow] 雲端資料讀取失敗",

                error

            );

            message(

                "讀取資料失敗：" +

                error.message

            );

            if ($("gym-map-content")) {

                $("gym-map-content").textContent =

                    "無法讀取雲端器材：" +

                    error.message;

            }

        }

    );


    // ========================================
    // 每秒更新預約倒數
    // ========================================

    setInterval(

        () => tick(),

        1000

    );

}


// ========================================
// 等待 Firebase 帳號驗證完成
// ========================================

window.addEventListener(

    "gymflow-auth-ready",

    start

);

start();


// ========================================
// GymFlow Stage 9
// 雲端器材、智慧預約、訓練紀錄整合完成
// ========================================
