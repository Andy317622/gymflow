// GymFlow 2.0 — Member dashboard
// Reuses the existing clouds' rendered stats, without new Firestore reads.
(() => {
    "use strict";

    const home = document.getElementById("home");
    const stats = document.getElementById("stats");

    if (document.body.dataset.role !== "member" || !home || !stats) return;
    if (home.classList.contains("gf-dashboard")) return;

    home.classList.add("gf-dashboard");

    // Only the home hero is changed; the existing stats and reservation
    // panels are preserved, together with their event handlers.
    home.innerHTML = `
        <div class="gf-welcome">
            <p class="gf-date" id="gf-date"></p>
            <h1 id="gf-greeting">歡迎回來</h1>
            <p class="gf-description">查看空閒器材，安排今天的訓練。</p>
            <div class="gf-quick-actions">
                <a class="gf-action gf-action-primary" href="#equipment">探索器材 <span aria-hidden="true">→</span></a>
                <a class="gf-action" href="#scan">掃碼報到</a>
                <a class="gf-action" href="#assistant">訓練助理</a>
            </div>
        </div>
        <div class="gf-occupancy">
            <div class="gf-occupancy-heading">
                <h2>器材即時概況</h2>
                <span id="gf-data-state">等待資料</span>
            </div>
            <div class="gf-metric">
                <strong id="gf-available">—</strong>
                <span>台空閒 / <span id="gf-total">—</span> 台器材</span>
            </div>
            <div class="gf-meter" id="gf-meter" role="img" aria-label="目前無器材資料">
                <span class="gf-segment gf-available" data-status="空閒"></span>
                <span class="gf-segment gf-busy" data-status="使用中"></span>
                <span class="gf-segment gf-checking" data-status="等待到場"></span>
                <span class="gf-segment gf-maintenance" data-status="維修中"></span>
            </div>
            <div class="gf-meter-caption">
                <span id="gf-occupancy-rate">目前使用中比例 —</span>
                <span id="gf-updated">尚未載入</span>
            </div>
        </div>`;

    const get = id => document.getElementById(id);
    const statuses = ["空閒", "使用中", "等待到場", "維修中"];
    const stateClasses = ["gf-available", "gf-busy", "gf-checking", "gf-maintenance"];

    function setGreeting() {
        const now = new Date();
        const name = window.currentGymUser?.name?.trim();
        get("gf-greeting").textContent = name ? `嗨，${name}！` : "歡迎回來";
        get("gf-date").textContent = now.toLocaleDateString("zh-TW", {
            month: "long", day: "numeric", weekday: "long"
        });
    }

    // The original cloud portal renders one .stat per status with
    // the Chinese label in <small> and integer count in <strong>.
    function readCounts() {
        const counts = Object.create(null);
        const cards = Array.from(stats.querySelectorAll(".stat"));

        for (const card of cards) {
            const label = card.querySelector("small")?.textContent.trim();
            const value = card.querySelector("strong")?.textContent.trim();
            const index = statuses.indexOf(label);
            if (index < 0 || !/^\d+$/.test(value || "")) continue;
            const count = Number(value);
            if (!Number.isSafeInteger(count)) continue;

            counts[label] = count;
            card.classList.remove(...stateClasses);
            card.classList.add(stateClasses[index]);
        }

        return statuses.every(label => Object.hasOwn(counts, label)) ? counts : null;
    }

    let previousCounts = null;
    let updatedAt = null;

    function updateDashboard() {
        const counts = readCounts();

        if (!counts) {
            previousCounts = null;
            updatedAt = null;
            get("gf-available").textContent = "—";
            get("gf-total").textContent = "—";
            get("gf-occupancy-rate").textContent = "目前使用中比例 —";
            get("gf-updated").textContent = "尚無資料";
            get("gf-meter").setAttribute("aria-label", "目前無器材資料");
            home.querySelectorAll(".gf-segment").forEach(segment => {
                segment.style.flexBasis = "0%";
            });
            updateConnectionLabel();
            return;
        }

        previousCounts = counts;
        updatedAt = new Date();

        const total = statuses.reduce((sum, label) => sum + counts[label], 0);
        get("gf-available").textContent = counts["空閒"];
        get("gf-total").textContent = total;

        const busyRate = total > 0 ? Math.round(counts["使用中"] / total * 100) : null;
        get("gf-occupancy-rate").textContent =
            total > 0 ? `目前使用中比例 ${busyRate}%` : "尚無器材";

        home.querySelectorAll(".gf-segment").forEach(segment => {
            const count = counts[segment.dataset.status];
            segment.style.flexBasis = total > 0 ? `${count / total * 100}%` : "0%";
        });

        get("gf-meter").setAttribute("aria-label",
            statuses.map(label => `${label} ${counts[label]} 台`).join("，")
        );
        get("gf-updated").textContent = "畫面更新 " + updatedAt.toLocaleTimeString("zh-TW", {
            hour: "2-digit", minute: "2-digit"
        });

        updateConnectionLabel();
    }

    // Online is browser connectivity, not a claim of Firebase server freshness.
    function updateConnectionLabel() {
        const state = get("gf-data-state");
        if (!navigator.onLine) {
            state.textContent = "離線 · 資料可能過時";
            state.dataset.mode = "offline";
        } else if (previousCounts) {
            state.textContent = "器材資料已載入";
            state.dataset.mode = "loaded";
        } else {
            state.textContent = "等待資料";
            state.dataset.mode = "waiting";
        }
    }

    const observer = new MutationObserver(updateDashboard);
    observer.observe(stats, {childList: true, subtree: true, characterData: true});

    window.addEventListener("gymflow-auth-ready", setGreeting);
    window.addEventListener("online", updateConnectionLabel);
    window.addEventListener("offline", updateConnectionLabel);
    setGreeting();
    updateDashboard();
})();
