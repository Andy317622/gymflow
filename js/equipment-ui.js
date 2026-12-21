// GymFlow 2.0 — Equipment discovery & map navigation
// Uses the existing rendered cards and map; no new Firestore queries.
(() => {
    "use strict";
    if (document.body.dataset.role !== "member") return;

    const equipment = document.getElementById("equipment");
    const machines = document.getElementById("machines");
    const search = document.getElementById("search");
    const statusFilter = document.getElementById("filter");
    const map = document.getElementById("gym-map");
    const mapContent = document.getElementById("gym-map-content");
    if (!equipment || !machines || !search || !statusFilter || !map || !mapContent) return;
    if (document.getElementById("gf-equipment-controls")) return;

    const categories = ["胸部", "背部", "腿部", "肩部", "自由重量", "有氧"];
    const zoneNames = {
        "胸部訓練區": "胸部", "背部訓練區": "背部",
        "腿部訓練區": "腿部", "肩部訓練區": "肩部",
        "自由重量區": "自由重量", "有氧訓練區": "有氧"
    };
    const states = ["available", "busy", "checking_in", "maintenance"];
    let selectedCategory = "all";

    equipment.classList.add("gf-equipment-page");
    map.classList.add("gf-map-page");

    const title = equipment.querySelector("h2");
    if (title) title.textContent = "器材中心";
    search.setAttribute("aria-label", "搜尋器材名稱、編號或訓練部位");
    search.placeholder = "搜尋器材名稱、編號或部位";
    statusFilter.setAttribute("aria-label", "篩選器材使用狀態");

    const toolbar = document.createElement("div");
    toolbar.id = "gf-equipment-controls";
    toolbar.innerHTML = `
        <div class="gf-equipment-heading">
            <p>依訓練部位與器材狀態選擇適合的器材。</p>
            <a class="gf-view-link" href="#gym-map">查看場館地圖 →</a>
        </div>
        <div class="gf-categories" role="group" aria-label="訓練部位">
            ${["all", ...categories].map(category => `
                <button type="button" class="gf-category"
                    data-gf-category="${category}"
                    aria-pressed="${category === "all"}">
                    ${category === "all" ? "全部" : category}
                </button>
            `).join("")}
        </div>`;
    equipment.insertBefore(toolbar, search.parentElement);

    const summary = document.createElement("div");
    summary.className = "gf-results";
    summary.innerHTML = `
        <p id="gf-result-count" role="status" aria-live="polite">正在讀取器材資料…</p>
        <button type="button" id="gf-reset-filters">清除篩選</button>`;
    equipment.insertBefore(summary, machines);

    const empty = document.createElement("p");
    empty.className = "gf-list-empty";
    empty.textContent = "目前篩選條件沒有相符的器材，請試試其他部位或狀態。";
    empty.hidden = true;
    equipment.insertBefore(empty, machines);

    const mapLink = document.createElement("a");
    mapLink.className = "gf-view-link gf-map-to-list";
    mapLink.href = "#equipment";
    mapLink.textContent = "返回器材清單 →";
    map.insertBefore(mapLink, mapContent);

    // Parse only the first metadata line of each original machine card.
    // Example: M01 · 胸部. The original action buttons are not replaced.
    function cardCategory(card) {
        const meta = card.querySelector("small")?.textContent || "";
        return meta.split("·").pop().trim();
    }

    function updateCards() {
        const cards = Array.from(machines.querySelectorAll("article.machine"));
        let visible = 0;

        for (const card of cards) {
            const category = cardCategory(card);
            const state = states.find(s => card.querySelector(".status")?.classList.contains(s));
            card.dataset.gfState = state || "unknown";
            card.dataset.gfCategory = category;
            const matches = selectedCategory === "all" || category === selectedCategory;
            card.hidden = !matches;
            if (matches) visible++;
        }

        // Existing portal handles search + status; the new category layer
        // counts matches among the cards currently rendered by the portal.
        const loaded = cards.length > 0 || Boolean(machines.querySelector("p"));
        const count = summary.querySelector("#gf-result-count");
        const text = loaded ? `符合條件：${visible} 台器材` : "正在讀取器材資料…";
        if (count.textContent !== text) count.textContent = text;
        // If the original engine renders its own empty-state message,
        // avoid showing a duplicate message.
        empty.hidden = !(cards.length > 0 && visible === 0);
    }

    function selectCategory(category) {
        if (category !== "all" && !categories.includes(category)) return;
        selectedCategory = category;
        toolbar.querySelectorAll("[data-gf-category]").forEach(button => {
            button.setAttribute("aria-pressed", String(button.dataset.gfCategory === category));
        });
        updateCards();
    }

    function resetNativeFilters() {
        search.value = "";
        statusFilter.value = "all";
        // The existing portal reads both fields on the search input event.
        search.dispatchEvent(new Event("input", { bubbles: true }));
    }

    toolbar.addEventListener("click", event => {
        const button = event.target.closest("button[data-gf-category]");
        if (button) selectCategory(button.dataset.gfCategory);
    });

    summary.querySelector("#gf-reset-filters").addEventListener("click", () => {
        selectCategory("all");
        resetNativeFilters();
    });

    function decorateMap() {
        // The original map is recreated on real-time updates. Re-add only
        // the cross-navigation link in each zone, without changing actions.
        mapContent.querySelectorAll(".map-zone").forEach(zone => {
            const header = zone.querySelector(".map-zone-header");
            if (!header || header.querySelector("[data-gf-map-zone]")) return;

            const title = header.querySelector("h3")?.textContent.trim();
            const category = zoneNames[title];
            if (!category) return;

            const button = document.createElement("button");
            button.type = "button";
            button.className = "gf-zone-link";
            button.dataset.gfMapZone = category;
            button.textContent = "查看清單";
            button.setAttribute("aria-label", "查看" + category + "器材清單");
            header.append(button);
        });
    }

    mapContent.addEventListener("click", event => {
        const button = event.target.closest("button[data-gf-map-zone]");
        if (!button) return;

        selectCategory(button.dataset.gfMapZone);
        resetNativeFilters();
        window.location.hash = "#equipment";
    });

    // Observe direct child replacements, not countdown updates.
    new MutationObserver(updateCards).observe(machines, { childList: true });
    new MutationObserver(decorateMap).observe(mapContent, { childList: true });

    updateCards();
    decorateMap();
})();
