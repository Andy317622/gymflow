
// ========================================
// GymFlow 智慧訓練助理
// ========================================

import { db } from "./firebase-config.js";

import {
    collection,
    onSnapshot
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";

const $ = id => document.getElementById(id);

let equipment = [];
let target = "胸部";
let uid = null;
let initialized = false;
let hasGenerated = false;
let dataReady = false;

let planSettings = null;

// ========================================
// 狀態名稱
// ========================================

const statusLabels = {

    available: "空閒",

    busy: "使用中",

    checking_in: "等待到場",

    maintenance: "維修中"

};

// ========================================
// 防止 HTML 注入
// ========================================

function escapeText(value) {

    return String(value ?? "").replace(
        /[&<>"']/g,

        c => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[c]
    );

}

// ========================================
// 取得器材等待人數
// ========================================

function queueLength(machine) {

    return Array.isArray(machine.queue)
        ? machine.queue.length
        : 0;

}

// ========================================
// 智慧器材評分
// ========================================

function calculateScore(machine) {

    // 維修器材不推薦

    if (machine.status === "maintenance") {
        return -1000;
    }

    // 目前會員正在使用

    if (machine.active === uid) {
        return 130;
    }

    // 目前會員具有報到資格

    if (
        machine.status === "checking_in" &&
        machine.called === uid
    ) {

        const calledAt = machine.calledAt?.toMillis();

        if (
            calledAt &&
            Date.now() - calledAt < 180000
        ) {
            return 120;
        }

    }

    // 空閒器材優先

    if (machine.status === "available") {
        return 100;
    }

    // 使用中器材

    if (machine.status === "busy") {

        return 40 - queueLength(machine) * 8;

    }

    // 等待其他會員到場

    if (machine.status === "checking_in") {

        return 25 - queueLength(machine) * 8;

    }

    return -1000;

}

// ========================================
// 設定可替代器材
// ========================================

const alternatives = {

    "GYM-001": ["GYM-002", "GYM-004"],

    "GYM-002": ["GYM-001", "GYM-004"],

    "GYM-003": ["GYM-001", "GYM-002"],

    "GYM-004": ["GYM-001", "GYM-002"],

    "GYM-005": ["GYM-006"],

    "GYM-006": ["GYM-005"],

    "GYM-009": ["GYM-010"],

    "GYM-010": ["GYM-009"],

    "GYM-016": ["GYM-017"],

    "GYM-017": ["GYM-016"],

    "GYM-020": ["GYM-021", "GYM-022"],

    "GYM-021": ["GYM-020", "GYM-022"],

    "GYM-022": ["GYM-020", "GYM-021"]

};

function findAlternative(machine) {

    const codes = alternatives[machine.code] || [];

    return equipment.find(item =>

        codes.includes(item.code) &&

        item.status === "available"

    );

}

// ========================================
// 取得訓練內容
// ========================================

function workoutDescription(category, level, minutes) {

    if (category === "有氧") {

        return `
            約 ${minutes} 分鐘，
            依個人體能調整運動強度。
        `;

    }

    if (level === "beginner") {

        return `
            建議 2 組 × 10–12 下，
            組間休息約 60–90 秒。
        `;

    }

    return `
        建議 3 組 × 8–12 下，
        依負重調整休息時間。
    `;

}

// ========================================
// 產生推薦操作按鈕
// ========================================

function actionButtons(machine) {

    const code = escapeText(machine.code);

    const queue = Array.isArray(machine.queue)
        ? machine.queue
        : [];

    if (machine.active === uid) {

        return `

            <button class="primary"
                    data-code="${code}"
                    data-action="finish">

                已完成訓練

            </button>

        `;

    }

    if (machine.called === uid) {

        return `

            <button class="primary"
                    data-code="${code}"
                    data-action="pick">

                前往報到

            </button>

            <button data-code="${code}"
                    data-action="cancel">

                取消預約

            </button>

        `;

    }

    if (queue.includes(uid)) {

        return `

            <span class="checking_in">

                等待順位：第 ${queue.indexOf(uid) + 1} 位

            </span>

            <button data-code="${code}"
                    data-action="cancel">

                取消預約

            </button>

        `;

    }

    if (machine.status === "available") {

        return `

            <button class="primary"
                    data-code="${code}"
                    data-action="join">

                預約器材

            </button>

            <button data-code="${code}"
                    data-action="pick">

                前往掃碼

            </button>

        `;

    }

    return `

        <button data-code="${code}"
                data-action="join">

            加入等待排程

        </button>

    `;

}

// ========================================
// 建立推薦器材卡片
// ========================================

function recommendationCard(
    machine,
    index,
    level,
    minutes
) {

    const status = statusLabels[machine.status]
        || "未知";

    return `

        <article class="recommendation-card">

            <div class="recommendation-header">

                <div class="recommendation-number">
                    ${index + 1}
                </div>

                <div class="recommendation-name">

                    <small>
                        ${escapeText(machine.code)}
                    </small>

                    <h3>
                        ${escapeText(machine.name)}
                    </h3>

                </div>

                <span class="status
                    ${escapeText(machine.status)}">

                    ● ${status}

                </span>

            </div>

            <div class="recommendation-info">

                <span>

                    預計 ${minutes} 分鐘

                </span>

                <span>

                    等待 ${queueLength(machine)} 人

                </span>

            </div>

            <p class="muted">

                ${workoutDescription(
                    machine.category,
                    level,
                    minutes
                )}

            </p>

            <div class="row">

                ${actionButtons(machine)}

            </div>

        </article>

    `;

}

// ========================================
// 產生智慧訓練計畫
// ========================================

function generatePlan(useSavedSettings = false) {

    const result = $("assistant-result");

    if (!result) return;

    if (!dataReady) {

        result.textContent = "正在讀取雲端器材資料...";

        return;

    }

    if (!useSavedSettings || !planSettings) {

        planSettings = {

            target,

            level: $("training-level").value,

            duration: Number(
                $("training-duration").value
            )

        };

    }

    hasGenerated = true;

    const settings = planSettings;

    // 篩選訓練部位及可用器材

    const candidates = equipment

        .filter(machine =>

            machine.category === settings.target &&

            calculateScore(machine) > -1000

        )

        .sort((a, b) =>

            calculateScore(b) - calculateScore(a)

            || queueLength(a) - queueLength(b)

        );

    if (!candidates.length) {

        result.innerHTML = `

            <div class="assistant-notice">

                目前此訓練區沒有可推薦的器材，
                請選擇其他訓練部位。

            </div>

        `;

        return;

    }

    // 保留部分時間供暖身及轉換器材

    const exerciseTime = Math.max(
        10,
        settings.duration - 5
    );

    const count = Math.max(
        1,
        Math.floor(exerciseTime / 10)
    );

    // 避免將同類型的 A、B 器材重複排入

    const selected = [];

    const usedTypes = new Set();

    for (const machine of candidates) {

        const type = String(machine.name)
            .replace(/\s+[A-Z]$/, "");

        if (usedTypes.has(type)) continue;

        selected.push(machine);

        usedTypes.add(type);

        if (selected.length >= count) break;

    }

    const minutesPerMachine = Math.floor(
        exerciseTime / selected.length
    );

    const immediatelyAvailable = selected.filter(

        machine =>
            calculateScore(machine) >= 100

    ).length;

    const busyMachines = candidates.filter(

        machine =>

            machine.status !== "available" &&

            machine.active !== uid &&

            machine.called !== uid

    );

    // 尋找空閒替代器材

    const substitutionHTML = busyMachines

        .map(machine => {

            const replacement =
                findAlternative(machine);

            if (!replacement) return "";

            return `

                <div class="substitution-item">

                    <span class="busy">

                        ${escapeText(machine.name)}
                        · 目前非空閒

                    </span>

                    <span>↓ 建議替代</span>

                    <strong class="available">

                        ${escapeText(replacement.name)}

                    </strong>

                </div>

            `;

        })

        .filter(Boolean)

        .join("");

    result.innerHTML = `

        <div class="plan-summary">

            <small>YOUR SMART TRAINING PLAN</small>

            <h2>

                ${escapeText(settings.target)}訓練計畫

            </h2>

            <p>

                ${settings.level === "beginner"
                    ? "初學者"
                    : "進階者"}

                ｜${settings.duration} 分鐘

            </p>

            <div class="plan-stat-grid">

                <div>

                    <strong>${selected.length}</strong>

                    <small>推薦器材</small>

                </div>

                <div>

                    <strong>${immediatelyAvailable}</strong>

                    <small>可立即開始或繼續</small>

                </div>

                <div>

                    <strong>5 min</strong>

                    <small>預留時間</small>

                </div>

            </div>

        </div>

        <div class="assistant-notice">

            ✦ 系統已依據器材狀態及等待人數排序。

            器材實際等待時間不固定，
            建議依即時狀況調整訓練順序。

        </div>

        ${selected.map(

            (machine, index) => recommendationCard(

                machine,

                index,

                settings.level,

                minutesPerMachine

            )

        ).join("")}

        ${substitutionHTML ? `

            <div class="substitution-panel">

                <h3>智慧替代器材推薦</h3>

                ${substitutionHTML}

            </div>

        ` : ""}

        <p class="muted assistant-disclaimer">

            本計畫為規則式訓練建議，
            請依個人體能及健康狀況調整。

        </p>

    `;

}

// ========================================
// 啟動智慧訓練助理
// ========================================

function startAssistant() {

    if (

        initialized ||

        !window.currentGymUser ||

        !$("assistant")

    ) return;

    initialized = true;

    uid = window.currentGymUser.uid;

    // 選擇訓練部位

    document.querySelectorAll(".target-button")

        .forEach(button => {

            button.addEventListener("click", () => {

                target = button.dataset.target;

                document.querySelectorAll(
                    ".target-button"
                ).forEach(item => {

                    item.classList.remove("selected");

                });

                button.classList.add("selected");

            });

        });

    // 產生計畫

    $("generate-plan").onclick = () => {

        generatePlan();

    };

    // 即時同步 Firestore 器材資料

    onSnapshot(

        collection(db, "equipment"),

        snapshot => {

            equipment = snapshot.docs.map(
                item => item.data()
            );

            dataReady = true;

            console.log(

                "[GymFlow Assistant] 器材資料已更新：",

                equipment.length

            );

            // 依照即時器材狀態自動更新推薦

            if (hasGenerated) {

                generatePlan(true);

            }

        },

        error => {

            console.error(error);

            $("assistant-result").textContent =

                "智慧助理無法讀取器材資料：" +

                error.message;

        }

    );

}

// 等待會員登入驗證

window.addEventListener(

    "gymflow-auth-ready",

    startAssistant

);

startAssistant();
