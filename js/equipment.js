
// ========================================
// GymFlow 健身器材管理系統
// ========================================

// 24 台虛擬健身器材
const defaultEquipment = [

    // 胸部訓練區
    { id: 1, name: "胸推機 A", category: "胸部", status: "busy" },
    { id: 2, name: "胸推機 B", category: "胸部", status: "available" },
    { id: 3, name: "蝴蝶機", category: "胸部", status: "available" },
    { id: 4, name: "上斜胸推機", category: "胸部", status: "busy" },

    // 背部訓練區
    { id: 5, name: "滑輪下拉機 A", category: "背部", status: "available" },
    { id: 6, name: "滑輪下拉機 B", category: "背部", status: "busy" },
    { id: 7, name: "坐姿划船機", category: "背部", status: "available" },
    { id: 8, name: "輔助引體向上機", category: "背部", status: "available" },

    // 腿部訓練區
    { id: 9, name: "腿推機 A", category: "腿部", status: "busy" },
    { id: 10, name: "腿推機 B", category: "腿部", status: "available" },
    { id: 11, name: "腿部伸展機", category: "腿部", status: "available" },
    { id: 12, name: "腿部彎舉機", category: "腿部", status: "busy" },
    { id: 13, name: "臀部外展機", category: "腿部", status: "available" },

    // 肩部訓練區
    { id: 14, name: "肩推機", category: "肩部", status: "available" },
    { id: 15, name: "側平舉機", category: "肩部", status: "available" },

    // 自由重量區
    { id: 16, name: "史密斯機 A", category: "自由重量", status: "busy" },
    { id: 17, name: "史密斯機 B", category: "自由重量", status: "available" },
    { id: 18, name: "深蹲架", category: "自由重量", status: "busy" },
    { id: 19, name: "臥推架", category: "自由重量", status: "available" },

    // 有氧訓練區
    { id: 20, name: "跑步機 A", category: "有氧", status: "available" },
    { id: 21, name: "跑步機 B", category: "有氧", status: "busy" },
    { id: 22, name: "跑步機 C", category: "有氧", status: "available" },
    { id: 23, name: "飛輪", category: "有氧", status: "available" },
    { id: 24, name: "橢圓機", category: "有氧", status: "available" }

];

// 建立器材專屬識別碼
defaultEquipment.forEach(machine => {
    machine.code = "GYM-" +
        String(machine.id).padStart(3, "0");

    machine.updatedAt = null;
});

// 器材狀態對照
const statusLabels = {
    available: "空閒",
    busy: "使用中",
    checking_in: "等待到場",
    maintenance: "維修中"
};

// 載入本機資料
const savedEquipment = GymStorage.load("equipment_v2");

let equipment = Array.isArray(savedEquipment)
    ? savedEquipment
    : defaultEquipment.map(machine => ({ ...machine }));

// ========================================
// 儲存器材資料
// ========================================

function saveEquipment() {
    GymStorage.save("equipment_v2", equipment);
}

// ========================================
// 根據 ID 取得器材
// ========================================

function getEquipmentById(id) {
    return equipment.find(
        machine => machine.id === Number(id)
    );
}

// ========================================
// 根據識別碼取得器材
// 後續 QR Code 驗證使用
// ========================================

function getEquipmentByCode(code) {
    return equipment.find(
        machine => machine.code === code
    );
}

// ========================================
// 更新器材狀態
// ========================================

function updateEquipmentStatus(id, status) {

    const machine = getEquipmentById(id);

    if (!machine ||
        !Object.hasOwn(statusLabels, status)) {
        return false;
    }

    machine.status = status;
    machine.updatedAt = new Date().toISOString();

    saveEquipment();
    updateDashboard();
    renderEquipment();

    return true;
}

// ========================================
// 更新首頁儀表板
// ========================================

function updateDashboard() {

    const total = equipment.length;

    const available = equipment.filter(
        machine => machine.status === "available"
    ).length;

    const busy = equipment.filter(
        machine => machine.status === "busy"
    ).length;

    const checkingIn = equipment.filter(
        machine => machine.status === "checking_in"
    ).length;

    const maintenance = equipment.filter(
        machine => machine.status === "maintenance"
    ).length;

    // 占用率包含使用中及等待到場
    // 排除維修中的器材
    const usable = total - maintenance;

    const usageRate = usable > 0
        ? Math.round(
            (busy + checkingIn) / usable * 100
        )
        : 0;

    document.getElementById("total-count")
        .textContent = total;

    document.getElementById("available-count")
        .textContent = available;

    document.getElementById("busy-count")
        .textContent = busy;

    document.getElementById("checking-in-count")
        .textContent = checkingIn;

    document.getElementById("maintenance-count")
        .textContent = maintenance;

    document.getElementById("usage-rate")
        .textContent = usageRate + "%";
}

// ========================================
// 搜尋及篩選器材
// ========================================

function getFilteredEquipment() {

    const keyword = document
        .getElementById("equipment-search")
        .value.trim().toLowerCase();

    const category = document
        .getElementById("category-filter").value;

    const status = document
        .getElementById("status-filter").value;

    return equipment.filter(machine => {

        const matchKeyword =
            machine.name.toLowerCase().includes(keyword) ||
            machine.code.toLowerCase().includes(keyword) ||
            machine.category.includes(keyword);

        const matchCategory =
            category === "all" ||
            machine.category === category;

        const matchStatus =
            status === "all" ||
            machine.status === status;

        return matchKeyword &&
               matchCategory &&
               matchStatus;

    });
}

// ========================================
// 顯示器材清單
// ========================================

function renderEquipment() {

    const container = document.getElementById(
        "equipment-list"
    );

    const filtered = getFilteredEquipment();

    document.getElementById("equipment-result-count")
        .textContent =
        `顯示 ${filtered.length} / ${equipment.length} 台器材`;

    if (filtered.length === 0) {

        container.innerHTML = `
            <p class="empty-state">
                找不到符合條件的健身器材。
            </p>
        `;

        return;
    }

    container.innerHTML = filtered.map(machine => `

        <div class="equipment-card">

            <div class="equipment-card-header">

                <span class="equipment-code">
                    ${machine.code}
                </span>

                <span class="status ${machine.status}">
                    ${statusLabels[machine.status]}
                </span>

            </div>

            <div class="equipment-card-body">

                <h3>${machine.name}</h3>

                <p>${machine.category}訓練區</p>

            </div>

            <div class="equipment-card-footer">

                <button
                    class="reserve-button"
                    onclick="openEquipmentReservation(${machine.id})"
                    ${machine.status === "maintenance"
                        ? "disabled"
                        : ""}>

                    ${machine.status === "maintenance"
                        ? "暫停使用"
                        : "加入預約"}

                </button>

            </div>

        </div>

    `).join("");
}

// ========================================
// 預約功能入口
// 下一階段正式串接 FIFO 排程
// ========================================

// 從器材清單進入智慧預約系統
function openEquipmentReservation(id) {

    const machine = getEquipmentById(id);

    if (!machine ||
        machine.status === "maintenance") {

        return;

    }

    selectReservation(id);

}

// ========================================
// 初始化器材管理系統
// ========================================

function initEquipment() {

    document.getElementById("equipment-search")
        .addEventListener("input", renderEquipment);

    document.getElementById("category-filter")
        .addEventListener("change", renderEquipment);

    document.getElementById("status-filter")
        .addEventListener("change", renderEquipment);

    saveEquipment();
    updateDashboard();
    renderEquipment();

    console.log("GymFlow 器材管理系統已初始化");
}

