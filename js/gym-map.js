
// ========================================
// GymFlow 即時健身房地圖
// ========================================

const zones = [
    { category: "胸部", name: "胸部訓練區", number: "01" },
    { category: "背部", name: "背部訓練區", number: "02" },
    { category: "腿部", name: "腿部訓練區", number: "03" },
    { category: "肩部", name: "肩部訓練區", number: "04" },
    { category: "自由重量", name: "自由重量區", number: "05" },
    { category: "有氧", name: "有氧訓練區", number: "06" }
];

const statusLabels = {
    available: "空閒",
    busy: "使用中",
    checking_in: "等待到場",
    maintenance: "維修中"
};

let selectedCode = null;
let equipmentData = [];
let memberUid = null;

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
// 器材圖示
// ========================================

function getIcon(category) {

    if (category === "有氧") {
        return "🏃";
    }

    if (category === "自由重量") {
        return "🏋️";
    }

    return "💪";
}

// ========================================
// 產生器材按鈕
// ========================================

function machineButton(machine) {

    const status = Object.prototype.hasOwnProperty.call(
        statusLabels,
        machine.status
    )
        ? machine.status
        : "maintenance";

    return `
        <button
            type="button"
            class="map-machine ${status}
            ${selectedCode === machine.code ? "selected" : ""}"
            data-map-code="${escapeText(machine.code)}">

            <span class="map-icon">
                ${getIcon(machine.category)}
            </span>

            <strong>${escapeText(machine.name)}</strong>

            <small>${escapeText(machine.code)}</small>

            <span class="map-machine-status">
                ● ${statusLabels[status]}
            </span>

        </button>
    `;
}

// ========================================
// 產生完整地圖
// ========================================

export function renderGymMap(machines, uid) {

    const container =
        document.getElementById("gym-map-content");

    if (!container) return;

    equipmentData = Array.isArray(machines)
        ? machines
        : [];

    memberUid = uid;

    if (equipmentData.length === 0) {

        container.innerHTML = `
            <p class="muted">
                尚無器材資料，請管理者初始化器材。
            </p>
        `;

        renderDetail();
        return;
    }

    container.innerHTML = `

        <div class="map-building">

            <div class="map-zone-grid">

                ${zones.map(zone => {

                    const list = equipmentData.filter(
                        machine =>
                            machine.category === zone.category
                    );

                    const available = list.filter(
                        machine =>
                            machine.status === "available"
                    ).length;

                    return `

                        <div class="map-zone">

                            <div class="map-zone-header">

                                <span class="zone-number">
                                    ${zone.number}
                                </span>

                                <div>

                                    <h3>${zone.name}</h3>

                                    <small>
                                        ${available} / ${list.length}
                                        台空閒
                                    </small>

                                </div>

                            </div>

                            <div class="map-machine-grid">

                                ${list.map(machineButton).join("")}

                            </div>

                        </div>

                    `;

                }).join("")}

            </div>

            <div class="map-corridor">
                MAIN WALKWAY · 主要通道
            </div>

            <div class="map-facilities">

                <div>
                    <span>💧</span>
                    <strong>飲水區</strong>
                </div>

                <div class="map-entrance">
                    <span>🚪</span>
                    <strong>入口</strong>
                </div>

                <div>
                    <span>🪑</span>
                    <strong>休息區</strong>
                </div>

            </div>

        </div>

    `;

    container.onclick = event => {

        const target = event.target.closest(
            "[data-map-code]"
        );

        if (!target) return;

        selectedCode = target.dataset.mapCode;

        renderGymMap(equipmentData, memberUid);

        document.getElementById(
            "map-equipment-detail"
        )?.scrollIntoView({
            behavior: "smooth",
            block: "nearest"
        });

    };

    renderDetail();

    console.log(
        "[GymFlow Map] 地圖更新成功：",
        equipmentData.length,
        "台器材"
    );
}

// ========================================
// 器材詳細資訊
// ========================================

function renderDetail() {

    const detail = document.getElementById(
        "map-equipment-detail"
    );

    if (!detail) return;

    const machine = equipmentData.find(
        item => item.code === selectedCode
    );

    if (!machine) {
        detail.hidden = true;
        return;
    }

    const queue = Array.isArray(machine.queue)
        ? machine.queue
        : [];

    const active = machine.active === memberUid;
    const called = machine.called === memberUid;
    const position = queue.indexOf(memberUid);

    const code = escapeText(machine.code);

    let controls = "";

    if (active) {

        controls += `
            <button class="primary"
                    data-code="${code}"
                    data-action="finish">
                已完成訓練
            </button>
        `;

    } else if (called || position !== -1) {

        controls += `
            <button data-code="${code}"
                    data-action="cancel">
                取消預約
            </button>
        `;

    } else if (machine.status !== "maintenance") {

        controls += `
            <button class="primary"
                    data-code="${code}"
                    data-action="join">
                加入預約
            </button>
        `;
    }

    if (machine.status === "available" || called) {

        controls += `
            <button data-code="${code}"
                    data-action="pick">
                前往模擬掃碼
            </button>
        `;
    }

    detail.hidden = false;

    detail.innerHTML = `

        <div class="map-detail-header">

            <div>

                <small>${code}</small>

                <h3>${escapeText(machine.name)}</h3>

            </div>

            <span class="status ${escapeText(machine.status)}">

                ● ${statusLabels[machine.status] || "未知"}

            </span>

        </div>

        <p>
            訓練區域：${escapeText(machine.category)}
        </p>

        <p>
            等待人數：${queue.length} 人
        </p>

        ${active
            ? '<p class="available">你正在使用此器材。</p>'
            : ""}

        ${called
            ? `<p class="checking_in">輪到你了！請於三分鐘內報到。</p>
               <div class="timer" data-timer="${code}"></div>`
            : ""}

        ${position !== -1
            ? `<p class="checking_in">你的順位：第 ${position + 1} 位</p>`
            : ""}

        <div class="row">

            ${controls}

            <button id="close-map-detail">
                關閉
            </button>

        </div>

    `;

    document.getElementById(
        "close-map-detail"
    ).onclick = () => {

        selectedCode = null;

        renderGymMap(
            equipmentData,
            memberUid
        );

    };
}

console.log("[GymFlow Map] 地圖模組載入成功");
