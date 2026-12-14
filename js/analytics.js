// ========================================
// GymFlow 管理者營運數據分析
// ========================================

import { db } from "./firebase-config.js";

import {
    collection,
    onSnapshot
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";

const $ = id => document.getElementById(id);

let equipment = [];
let users = [];
let records = [];
let initialized = false;

const ready = {
    equipment: false,
    users: false,
    records: false
};

const errors = {};

const categories = [
    "胸部",
    "背部",
    "腿部",
    "肩部",
    "自由重量",
    "有氧"
];

const colors = [
    "#ffb020",
    "#f97316",
    "#60a5fa",
    "#a78bfa",
    "#4ade80",
    "#64748b"
];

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
// 訓練時間計算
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

function totalSeconds(list) {

    return list.reduce(
        (total, record) => total + getSeconds(record),
        0
    );

}

// ========================================
// 台灣日期格式
// ========================================

function dateKey(date) {

    const parts = new Intl.DateTimeFormat(
        "en-CA",
        {
            timeZone: "Asia/Taipei",
            year: "numeric",
            month: "2-digit",
            day: "2-digit"
        }
    ).formatToParts(date);

    const get = type =>
        parts.find(p => p.type === type)?.value;

    return `${get("year")}-${get("month")}-${get("day")}`;

}

// ========================================
// KPI 營運指標
// ========================================

function renderKPI() {

    const members = users.filter(
        user => user.role === "member"
    );

    const busy = equipment.filter(
        machine => machine.status === "busy"
    ).length;

    const operational = equipment.filter(
        machine => machine.status !== "maintenance"
    ).length;

    const rate = operational
        ? busy / operational * 100
        : 0;

    const queueCount = equipment.reduce(
        (sum, machine) =>
            sum + (machine.queue?.length || 0),
        0
    );

    const checkingIn = equipment.filter(
        machine => machine.status === "checking_in"
    ).length;

    const activeMembers = new Set(
        records.map(record => record.uid)
    ).size;

    const today = dateKey(new Date());

    const todayCount = records.filter(
        record =>
            record.endedAt &&
            dateKey(record.endedAt.toDate()) === today
    ).length;

    const cards = [
        ["👥", "註冊會員", members.length, "人"],

        ["🏋️", "累計訓練次數", records.length, "次"],

        ["⏱", "累計使用時間",
            (totalSeconds(records) / 3600).toFixed(2),
            "hr"],

        ["📊", "即時器材使用率",
            rate.toFixed(1), "%"],

        ["📅", "今日完成訓練", todayCount, "次"],

        ["👤", "曾完成訓練的會員",
            activeMembers, "人"],

        ["⌛", "等待排程", queueCount, "筆"],

        ["🔔", "等待到場", checkingIn, "筆"]
    ];

    $("analytics-kpi").innerHTML = cards.map(
        ([icon, label, value, unit]) => `

            <div class="kpi-card">

                <div class="kpi-label">
                    <span>${icon}</span>
                    ${label}
                </div>

                <strong>
                    ${value}
                    <small>${unit}</small>
                </strong>

            </div>

        `
    ).join("");

}

// ========================================
// 近七日訓練趨勢
// ========================================

function renderDailyChart() {

    const days = [];
    const now = Date.now();

    for (let i = 6; i >= 0; i--) {

        const date = new Date(
            now - i * 86400000
        );

        const key = dateKey(date);

        const count = records.filter(
            record =>
                record.endedAt &&
                dateKey(record.endedAt.toDate()) === key
        ).length;

        days.push({
            label: key.slice(5).replace("-", "/"),
            count
        });

    }

    const maximum = Math.max(
        1,
        ...days.map(day => day.count)
    );

    $("daily-chart").innerHTML = days.map(
        day => `

            <div class="daily-column">

                <strong>${day.count}</strong>

                <div class="daily-track">

                    <div class="daily-bar"
                         style="height:${day.count / maximum * 100}%">
                    </div>

                </div>

                <small>${day.label}</small>

            </div>

        `
    ).join("");

}

// ========================================
// 器材使用統計
// ========================================

function equipmentStatistics() {

    return equipment.map(machine => {

        const list = records.filter(
            record =>
                record.equipmentCode === machine.code
        );

        return {
            code: machine.code,
            name: machine.name,
            category: machine.category,
            count: list.length,
            seconds: totalSeconds(list)
        };

    });

}

// ========================================
// 熱門器材排行榜
// ========================================

function renderRanking() {

    const ranking = equipmentStatistics()

        .filter(machine => machine.count > 0)

        .sort(
            (a, b) =>
                b.count - a.count ||
                b.seconds - a.seconds
        )

        .slice(0, 5);

    if (!ranking.length) {

        $("equipment-ranking").innerHTML =
            '<p class="analytics-empty">尚無訓練紀錄。</p>';

        return;

    }

    const maximum = ranking[0].count;

    $("equipment-ranking").innerHTML = ranking.map(
        (machine, index) => `

            <div class="ranking-row">

                <span class="ranking-number">
                    ${String(index + 1).padStart(2, "0")}
                </span>

                <div class="ranking-content">

                    <strong>
                        ${escapeText(machine.name)}
                    </strong>

                    <small>
                        ${escapeText(machine.code)}
                    </small>

                    <div class="ranking-track">

                        <div class="ranking-bar"
                             style="width:${machine.count / maximum * 100}%">
                        </div>

                    </div>

                </div>

                <span class="ranking-value">
                    ${machine.count} 次
                </span>

            </div>

        `
    ).join("");

}

// ========================================
// 六大訓練區圓環圖
// ========================================

function renderCategoryChart() {

    const data = categories.map(
        (category, index) => ({
            category,
            color: colors[index],
            seconds: totalSeconds(
                records.filter(
                    record => record.category === category
                )
            )
        })
    );

    const total = data.reduce(
        (sum, item) => sum + item.seconds,
        0
    );

    let position = 0;

    const segments = data.map(item => {

        item.percentage = total
            ? item.seconds / total * 100
            : 0;

        const start = position;

        position += item.percentage;

        return `${item.color} ${start}% ${position}%`;

    });

    const donut = $("category-donut");

    donut.style.background = total
        ? `conic-gradient(${segments.join(",")})`
        : "#363c46";

    donut.innerHTML = `

        <div class="donut-center">

            <strong>
                ${(total / 3600).toFixed(2)}
            </strong>

            <small>累計小時</small>

        </div>

    `;

    $("category-legend").innerHTML = data.map(
        item => `

            <div class="category-item">

                <span class="category-color"
                      style="background:${item.color}">
                </span>

                <span>${item.category}</span>

                <strong>
                    ${item.percentage.toFixed(1)}%
                </strong>

            </div>

        `
    ).join("");

}

// ========================================
// 器材使用時間表格
// ========================================

function renderEquipmentTable() {

    const data = equipmentStatistics().sort(
        (a, b) => b.seconds - a.seconds
    );

    $("equipment-table").innerHTML = data.map(
        machine => `

            <tr>

                <td>

                    <strong>
                        ${escapeText(machine.name)}
                    </strong>

                    <br>

                    <small>
                        ${escapeText(machine.code)}
                    </small>

                </td>

                <td>
                    ${escapeText(machine.category)}
                </td>

                <td>${machine.count}</td>

                <td>
                    ${(machine.seconds / 60).toFixed(1)}
                </td>

            </tr>

        `
    ).join("") ||

    '<tr><td colspan="4">尚無器材資料</td></tr>';

}

// ========================================
// 會員使用情況表格
// ========================================

function renderMemberTable() {

    const data = users

        .filter(user => user.role === "member")

        .map(user => {

            const list = records.filter(
                record => record.uid === user.id
            );

            return {
                name: user.name,
                email: user.email,
                count: list.length,
                seconds: totalSeconds(list)
            };

        })

        .sort(
            (a, b) =>
                b.count - a.count ||
                b.seconds - a.seconds
        );

    $("member-table").innerHTML = data.map(
        user => `

            <tr>

                <td>${escapeText(user.name)}</td>

                <td>${escapeText(user.email)}</td>

                <td>${user.count}</td>

                <td>
                    ${(user.seconds / 60).toFixed(1)}
                </td>

            </tr>

        `
    ).join("") ||

    '<tr><td colspan="4">尚無會員資料</td></tr>';

}

// ========================================
// 更新所有圖表
// ========================================

function renderAnalytics() {

    if (Object.keys(errors).length) {

        $("analytics-message").textContent =
            "資料讀取失敗：" +
            Object.values(errors).join("；");

        return;

    }

    if (!Object.values(ready).every(Boolean)) {

        $("analytics-message").textContent =
            "正在讀取雲端營運資料...";

        return;

    }

    try {

        renderKPI();

        renderDailyChart();

        renderRanking();

        renderCategoryChart();

        renderEquipmentTable();

        renderMemberTable();

        $("analytics-message").textContent =
            "● 雲端資料同步成功｜統計更新：" +
            new Date().toLocaleTimeString(
                "zh-TW",
                {
                    timeZone: "Asia/Taipei",
                    hour12: false
                }
            );

    } catch (error) {

        console.error(error);

        $("analytics-message").textContent =
            "圖表產生失敗：" + error.message;

    }

}

// ========================================
// Firestore 即時資料監聽
// ========================================

function subscribe(name, handler) {

    onSnapshot(

        collection(db, name),

        snapshot => {

            handler(
                snapshot.docs.map(
                    item => ({
                        ...item.data(),
                        id: item.id
                    })
                )
            );

            delete errors[name];

            renderAnalytics();

        },

        error => {

            console.error(
                "[GymFlow Analytics]",
                name,
                error
            );

            errors[name] =
                name + "：" + error.message;

            renderAnalytics();

        }

    );

}

// ========================================
// 啟動管理者營運分析
// ========================================

function startAnalytics() {

    if (
        initialized ||
        !window.currentGymUser ||
        window.currentGymUser.role !== "admin" ||
        document.body.dataset.role !== "admin" ||
        !$("analytics")
    ) {
        return;
    }

    initialized = true;

    subscribe("equipment", data => {

        equipment = data;

        ready.equipment = true;

    });

    subscribe("users", data => {

        users = data;

        ready.users = true;

    });

    subscribe("workout_records", data => {

        records = data.filter(
            record =>
                record.status === "completed" &&
                record.startedAt &&
                record.endedAt
        );

        ready.records = true;

    });

    setInterval(renderAnalytics, 60000);

    console.log(
        "[GymFlow Analytics] 營運分析啟動成功"
    );

}

window.addEventListener(
    "gymflow-auth-ready",
    startAnalytics
);

startAnalytics();