
// ========================================
// GymFlow 個人訓練紀錄
// ========================================

import { db } from "./firebase-config.js";

import {
    collection,
    doc,
    query,
    where,
    onSnapshot,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";

const $ = id => document.getElementById(id);

let records = [];
let initialized = false;
let detailUI = null;
let recordsReady = false;

// ========================================
// 安全文字處理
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
// 建立雲端訓練紀錄
// 由原本的 Firestore Transaction 呼叫
// ========================================

export function saveWorkoutRecord(
    transaction,
    machine,
    uid
) {

    if (
        machine.active !== uid ||
        machine.status !== "busy" ||
        !machine.startedAt
    ) {
        throw new Error("無效的訓練紀錄");
    }

    const recordId =
        machine.code + "-" +
        Math.floor(machine.startedAt.toMillis());

    const reference = doc(
        db,
        "workout_records",
        recordId
    );

    transaction.set(reference, {

        uid: uid,

        equipmentCode: machine.code,

        equipmentName: machine.name,

        category: machine.category,

        startedAt: machine.startedAt,

        endedAt: serverTimestamp(),

        status: "completed"

    });

}

// ========================================
// 計算訓練時間
// ========================================

function getSeconds(record) {

    if (!record.startedAt || !record.endedAt) {
        return 0;
    }

    return Math.max(

        0,

        Math.floor(
            (
                record.endedAt.toMillis() -
                record.startedAt.toMillis()
            ) / 1000
        )

    );

}

function formatDuration(seconds) {

    const hours = Math.floor(seconds / 3600);

    const minutes = Math.floor(
        (seconds % 3600) / 60
    );

    const remaining = seconds % 60;

    if (hours > 0) {

        return `${hours} 小時 ${minutes} 分`;

    }

    if (minutes > 0) {

        return `${minutes} 分 ${remaining} 秒`;

    }

    return `${remaining} 秒`;

}

// ========================================
// 日期與時間格式
// ========================================

function formatDate(timestamp) {

    if (!timestamp) return "同步中";

    return timestamp.toDate().toLocaleDateString(
        "zh-TW"
    );

}

function formatTime(timestamp) {

    if (!timestamp) return "--:--";

    return timestamp.toDate().toLocaleTimeString(
        "zh-TW",
        {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: false
        }
    );

}

// ========================================
// 自動建立訓練紀錄介面
// ========================================

function createInterface() {

    if ($("records")) return;

    const section = document.createElement(
        "section"
    );

    section.id = "records";

    section.className = "panel";

    section.innerHTML = `

        <div class="records-heading">

            <div class="records-logo">▤</div>

            <div>

                <small>WORKOUT RECORDS</small>

                <h2>我的訓練紀錄</h2>

            </div>

        </div>

        <p class="muted">

            自動記錄每一次完成的器材訓練，
            掌握個人運動歷程。

        </p>

        <div id="record-stats"
             class="record-stats">
        </div>

        <h3>訓練部位分布</h3>

        <div id="record-chart"
             class="record-chart">
        </div>

        <div class="record-list-heading">

            <h3>歷史訓練紀錄</h3>

            <select id="record-filter">

                <option value="all">全部部位</option>

                <option value="胸部">胸部</option>

                <option value="背部">背部</option>

                <option value="腿部">腿部</option>

                <option value="肩部">肩部</option>

                <option value="自由重量">自由重量</option>

                <option value="有氧">有氧</option>

            </select>

        </div>

        <div id="record-list">

            正在讀取訓練紀錄...

        </div>

    `;

    document.querySelector("main")
        .appendChild(section);

    const nav = document.querySelector("nav");

    if (nav) {

        const link = document.createElement("a");

        link.href = "#records";

        link.textContent = "紀錄";

        nav.appendChild(link);

    }

    $("record-filter").addEventListener(
        "change",
        renderRecords
    );

    // 載入紀錄專屬 CSS

    const stylesheet =
        document.createElement("link");

    stylesheet.rel = "stylesheet";

    stylesheet.href = "css/records.css";

    document.head.appendChild(stylesheet);

}

// ========================================
// 訓練統計
// ========================================

function renderStats() {

    const totalSeconds = records.reduce(

        (total, record) =>
            total + getSeconds(record),

        0

    );

    const categories = new Set(

        records.map(record => record.category)

    );

    $("record-stats").innerHTML = `

        <div class="record-stat">

            <strong>${records.length}</strong>

            <small>累計訓練次數</small>

        </div>

        <div class="record-stat">

            <strong>
                ${(totalSeconds / 60).toFixed(1)}
            </strong>

            <small>累計分鐘</small>

        </div>

        <div class="record-stat">

            <strong>${categories.size}</strong>

            <small>訓練部位</small>

        </div>

    `;

}

// ========================================
// 訓練部位分布圖
// ========================================

function renderChart() {

    const categories = [

        "胸部",
        "背部",
        "腿部",
        "肩部",
        "自由重量",
        "有氧"

    ];

    const totals = {};

    for (const category of categories) {

        totals[category] = records

            .filter(
                record => record.category === category
            )

            .reduce(

                (total, record) =>
                    total + getSeconds(record),

                0

            );

    }

    const maximum = Math.max(
        1,
        ...Object.values(totals)
    );

    $("record-chart").innerHTML = categories

        .map(category => {

            const seconds = totals[category];

            const percentage =
                seconds / maximum * 100;

            return `

                <div class="record-chart-row">

                    <span>

                        ${category}

                    </span>

                    <div class="record-bar-track">

                        <div class="record-bar"

                             style="width:${percentage}%">

                        </div>

                    </div>

                    <small>

                        ${(seconds / 60).toFixed(1)} min

                    </small>

                </div>

            `;

        })

        .join("");

}

// ========================================
// 歷史訓練紀錄
// ========================================

function renderRecords() {

    renderStats();

    renderChart();

    const filter = $("record-filter").value;

    const filtered = records.filter(

        record =>

            filter === "all" ||

            record.category === filter

    );

    $("record-list").innerHTML = filtered

        .map(record => `

            <article class="workout-card" data-gf-record-id="${escapeText(record.id)}">

                <div class="workout-card-header">

                    <div class="workout-icon">

                        ${record.category === "有氧"
                            ? "🏃"
                            : "🏋️"}

                    </div>

                    <div class="workout-name">

                        <h3>

                            ${escapeText(
                                record.equipmentName
                            )}

                        </h3>

                        <small>

                            ${escapeText(
                                record.equipmentCode
                            )}

                            ·

                            ${escapeText(
                                record.category
                            )}

                        </small>

                    </div>

                    <strong class="workout-duration">

                        ${formatDuration(
                            getSeconds(record)
                        )}

                    </strong>

                </div>

                <p class="muted">

                    ${formatDate(record.startedAt)}

                </p>

                <p class="muted">

                    ${formatTime(record.startedAt)}

                    —

                    ${formatTime(record.endedAt)}

                </p>

                <span class="available">

                    ✓ 已完成訓練

                </span>

            </article>

        `)

        .join("")

        ||

        `<div class="records-empty">

            目前沒有符合條件的訓練紀錄。

            完成器材訓練後，
            系統將自動儲存。

        </div>`;

    detailUI?.renderDetails(records);

}

// ========================================
// 啟動訓練紀錄系統
// ========================================

function startRecords() {

    if (
        initialized ||
        !window.currentGymUser ||
        document.body.dataset.role !== "member"
    ) {
        return;
    }

    initialized = true;

    const uid = window.currentGymUser.uid;

    createInterface();

    // Optional details module: base workout logging remains functional
    // even when the supplemental module or its permissions are unavailable.
    import("./workout-details.js")
        .then(module => {
            module.startWorkoutDetails(uid);
            detailUI = module;
            if (recordsReady) renderRecords();
        })
        .catch(error => console.warn("[GymFlow] 詳細訓練紀錄模組未啟用", error));

    const recordQuery = query(

        collection(db, "workout_records"),

        where("uid", "==", uid)

    );

    // 即時同步個人訓練紀錄

    onSnapshot(

        recordQuery,

        snapshot => {

            records = snapshot.docs

                .map(item => ({

                    id: item.id,

                    ...item.data()

                }))

                .sort(

                    (a, b) =>

                        (
                            b.endedAt?.toMillis() || 0
                        )

                        -

                        (
                            a.endedAt?.toMillis() || 0
                        )

                );

            recordsReady = true;
            renderRecords();

            console.log(

                "[GymFlow Records] 訓練紀錄：",

                records.length

            );

        },

        error => {

            console.error(error);

            $("record-list").textContent =

                "訓練紀錄讀取失敗：" +

                error.message;

        }

    );

}

window.addEventListener(

    "gymflow-auth-ready",

    startRecords

);

startRecords();
