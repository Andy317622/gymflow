
// ========================================
// GymFlow 智慧動態預約排程系統
// ========================================

// 三分鐘到場緩衝時間（毫秒）
const CHECK_IN_LIMIT = 3 * 60 * 1000;

// 讀取已儲存的預約排程
let schedules = GymStorage.load("schedules_v3", {}) || {};

// Demo 會員身分
const demoUsers = [
    "會員 A",
    "會員 B",
    "會員 C",
    "會員 D"
];

// ========================================
// 基礎資料管理
// ========================================

// 儲存排程
function saveSchedules() {
    GymStorage.save("schedules_v3", schedules);
}

// 取得指定器材的排程
function getSchedule(id) {

    if (!schedules[id]) {

        const machine = getEquipmentById(id);

        schedules[id] = {
            queue: [],
            activeUser:
                machine.status === "busy"
                ? "會員 A"
                : null,
            calledUser: null,
            deadline: null,
            startedAt:
                machine.status === "busy"
                ? Date.now()
                : null,
            history: []
        };

        // 尚無報到者的器材不能保留等待到場狀態
        if (machine.status === "checking_in") {
            machine.status = "available";
        }

    }

    return schedules[id];
}

// 取得目前操作的會員
function getCurrentUser() {
    return document.getElementById("demo-user").value;
}

// 取得目前選擇的器材
function getSelectedEquipment() {

    const id = Number(
        document.getElementById("reserve-equipment").value
    );

    return getEquipmentById(id);
}

// 顯示系統訊息
function showReservationMessage(text, success = true) {

    const message = document.getElementById(
        "reservation-message"
    );

    message.textContent = text;

    message.style.color = success
        ? "#4ade80"
        : "#f87171";
}

// 更新器材狀態
function setMachineStatus(machine, status) {

    machine.status = status;
    machine.updatedAt = new Date().toISOString();

}

// 同步所有相關介面
function syncSchedule() {

    saveSchedules();
    saveEquipment();

    updateDashboard();
    renderEquipment();
    renderReservations();

}

// ========================================
// 初始化預約系統
// ========================================

function initReservation() {

    const equipmentSelect = document.getElementById(
        "reserve-equipment"
    );

    const userSelect = document.getElementById(
        "demo-user"
    );

    equipmentSelect.innerHTML = equipment.map(machine => `
        <option value="${machine.id}">
            ${machine.name}（${machine.code}）
        </option>
    `).join("");

    userSelect.innerHTML = demoUsers.map(user => `
        <option value="${user}">
            ${user}
        </option>
    `).join("");

    equipment.forEach(machine => {

        const schedule = getSchedule(machine.id);

        // 排程資料與器材狀態同步
        if (machine.status !== "maintenance") {

            machine.status = schedule.activeUser
                ? "busy"
                : schedule.calledUser
                    ? "checking_in"
                    : "available";

            if (!schedule.activeUser &&
                !schedule.calledUser &&
                schedule.queue.length > 0) {

                callNextUser(machine.id);

            }
        }

    });

    equipmentSelect.addEventListener("change", () => {
        renderReservations();
        showReservationMessage("");
    });

    userSelect.addEventListener("change", () => {
        renderReservations();
        showReservationMessage("");
    });

    document.getElementById("join-queue")
        .addEventListener("click", joinQueue);

    checkExpiredReservations();

    syncSchedule();

    // 每秒更新倒數及檢查逾時
    setInterval(() => {

        checkExpiredReservations();
        updateCountdownDisplay();

    }, 1000);

    console.log("智慧預約排程系統已初始化");

}

// ========================================
// 從器材卡片進入預約區
// ========================================

function selectReservation(id) {

    document.getElementById(
        "reserve-equipment"
    ).value = id;

    renderReservations();
    showReservationMessage("");

    document.getElementById("reservation")
        .scrollIntoView({
            behavior: "smooth"
        });

    document.querySelectorAll(".nav-link")
        .forEach(link => {

            link.classList.toggle(
                "active",
                link.getAttribute("href") === "#reservation"
            );

        });

}

// ========================================
// 加入預約排程
// ========================================

function joinQueue() {

    checkExpiredReservations();

    const machine = getSelectedEquipment();
    const user = getCurrentUser();

    if (!machine) return;

    const schedule = getSchedule(machine.id);

    // 維修中的器材不可預約
    if (machine.status === "maintenance") {

        showReservationMessage(
            "此器材目前維修中，暫停接受預約。",
            false
        );

        return;
    }

    // 防止重複預約
    if (
        schedule.queue.includes(user) ||
        schedule.activeUser === user ||
        schedule.calledUser === user
    ) {

        showReservationMessage(
            "你已經在此器材的使用排程中。",
            false
        );

        return;
    }

    // 加入隊列尾端（FIFO）
    schedule.queue.push(user);

    // 器材空閒時，立即通知第一位
    if (
        !schedule.activeUser &&
        !schedule.calledUser
    ) {
        callNextUser(machine.id);
    }

    syncSchedule();

    if (schedule.calledUser === user) {

        showReservationMessage(
            "器材目前可使用，請在三分鐘內完成報到。"
        );

    } else {

        showReservationMessage(
            "成功加入預約排程！"
        );

    }

}

// ========================================
// FIFO：通知下一順位使用者
// ========================================

function callNextUser(id) {

    const machine = getEquipmentById(id);
    const schedule = getSchedule(id);

    if (
        machine.status === "maintenance" ||
        schedule.activeUser ||
        schedule.calledUser
    ) {
        return;
    }

    // 沒有其他預約者
    if (schedule.queue.length === 0) {

        schedule.calledUser = null;
        schedule.deadline = null;

        setMachineStatus(machine, "available");

        return;
    }

    // 取出排程中的第一位
    schedule.calledUser = schedule.queue.shift();

    // 建立三分鐘到場期限
    schedule.deadline =
        Date.now() + CHECK_IN_LIMIT;

    setMachineStatus(machine, "checking_in");

}

// ========================================
// 到場驗證
// 後續可直接串接 QR Code 掃描結果
// ========================================

function verifyArrival(scannedCode) {

    checkExpiredReservations();

    const machine = getSelectedEquipment();
    const user = getCurrentUser();

    if (!machine) return;

    const schedule = getSchedule(machine.id);

    // 驗證器材編號
    if (scannedCode !== machine.code) {

        showReservationMessage(
            "器材識別碼不符，請掃描正確的 QR Code。",
            false
        );

        return;
    }

    if (machine.status === "maintenance") {

        showReservationMessage(
            "器材目前維修中。",
            false
        );

        return;
    }

    // 驗證是否輪到目前會員
    if (schedule.calledUser !== user) {

        showReservationMessage(
            "目前尚未輪到你的預約，無法報到。",
            false
        );

        return;
    }

    // 驗證是否超過到場期限
    if (
        !schedule.deadline ||
        Date.now() >= schedule.deadline
    ) {

        checkExpiredReservations();

        showReservationMessage(
            "報到時間已逾時。",
            false
        );

        return;
    }

    // 開始訓練
    schedule.activeUser = user;
    schedule.startedAt = Date.now();

    schedule.calledUser = null;
    schedule.deadline = null;

    setMachineStatus(machine, "busy");

    syncSchedule();

    showReservationMessage(
        "報到驗證成功，可以開始訓練！"
    );

}

// ========================================
// 模擬 QR Code 掃描
// 下一階段將替換成真正的相機掃描
// ========================================

function simulateCheckIn() {

    const machine = getSelectedEquipment();

    if (!machine) return;

    verifyArrival(machine.code);

}

// ========================================
// 完成訓練
// ========================================

function finishWorkout() {

    const machine = getSelectedEquipment();
    const user = getCurrentUser();

    if (!machine) return;

    const schedule = getSchedule(machine.id);

    if (
        machine.status === "maintenance" ||
        schedule.activeUser !== user
    ) {

        showReservationMessage(
            "目前無法結束此筆訓練。",
            false
        );

        return;
    }

    const finishedAt = Date.now();

    // 儲存歷史使用紀錄
    schedule.history.push({

        user: user,
        equipmentId: machine.id,

        equipmentName: machine.name,

        startedAt: schedule.startedAt,
        finishedAt: finishedAt,

        duration: Math.max(
            0,
            finishedAt -
                (schedule.startedAt || finishedAt)
        ),

        status: "completed"

    });

    // 清除目前使用者
    schedule.activeUser = null;
    schedule.startedAt = null;

    // 自動通知下一順位
    callNextUser(machine.id);

    syncSchedule();

    if (schedule.calledUser) {

        showReservationMessage(
            `訓練已完成，已通知${schedule.calledUser}到場。`
        );

    } else {

        showReservationMessage(
            "訓練已完成，器材目前空閒。"
        );

    }

}

// ========================================
// 取消預約
// ========================================

function cancelMyQueue() {

    const machine = getSelectedEquipment();
    const user = getCurrentUser();

    if (!machine) return;

    const schedule = getSchedule(machine.id);

    // 已收到通知，但尚未報到
    if (schedule.calledUser === user) {

        schedule.calledUser = null;
        schedule.deadline = null;

        callNextUser(machine.id);

    } else if (schedule.queue.includes(user)) {

        // 從等待隊列移除
        schedule.queue = schedule.queue.filter(
            person => person !== user
        );

    } else {

        showReservationMessage(
            "目前沒有可取消的預約。",
            false
        );

        return;

    }

    syncSchedule();

    showReservationMessage("已取消預約。");

}

// ========================================
// 自動檢查到場逾時
// ========================================

function checkExpiredReservations() {

    let changed = false;

    equipment.forEach(machine => {

        const schedule = getSchedule(machine.id);

        if (
            machine.status !== "maintenance" &&
            schedule.calledUser &&
            schedule.deadline &&
            Date.now() >= schedule.deadline
        ) {

            const expiredUser = schedule.calledUser;

            // 儲存逾時紀錄
            schedule.history.push({

                user: expiredUser,
                equipmentId: machine.id,
                equipmentName: machine.name,
                finishedAt: Date.now(),
                status: "expired"

            });

            schedule.calledUser = null;
            schedule.deadline = null;

            // 自動遞補下一位
            callNextUser(machine.id);

            changed = true;

            const selected = getSelectedEquipment();

            if (selected && selected.id === machine.id) {

                showReservationMessage(
                    `${expiredUser}逾時未報到，已更新排程。`,
                    false
                );

            }

        }

    });

    if (changed) {
        syncSchedule();
    }

}

// ========================================
// 快速模擬逾時（Demo 專用）
// ========================================

function simulateTimeout() {

    const machine = getSelectedEquipment();

    if (!machine) return;

    const schedule = getSchedule(machine.id);

    if (!schedule.calledUser) return;

    schedule.deadline = Date.now() - 1;

    checkExpiredReservations();

}

// ========================================
// 倒數計時
// ========================================

function formatCountdown(deadline) {

    const seconds = Math.max(
        0,
        Math.ceil(
            (deadline - Date.now()) / 1000
        )
    );

    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;

    return (
        String(minutes).padStart(2, "0") +
        ":" +
        String(remainder).padStart(2, "0")
    );

}

// 訓練使用時間
function formatWorkoutTime(startedAt) {

    if (!startedAt) return "00:00";

    const seconds = Math.max(
        0,
        Math.floor(
            (Date.now() - startedAt) / 1000
        )
    );

    return (
        String(
            Math.floor(seconds / 60)
        ).padStart(2, "0") +

        ":" +

        String(
            seconds % 60
        ).padStart(2, "0")
    );

}

// 每秒更新時間，不重新建立整個畫面
function updateCountdownDisplay() {

    const machine = getSelectedEquipment();

    if (!machine) return;

    const schedule = getSchedule(machine.id);

    const countdown = document.getElementById(
        "check-in-countdown"
    );

    const progress = document.getElementById(
        "check-in-progress"
    );

    const workoutTimer = document.getElementById(
        "workout-timer"
    );

    if (countdown && schedule.deadline) {

        countdown.textContent = formatCountdown(
            schedule.deadline
        );

    }

    if (progress && schedule.deadline) {

        const remaining = Math.max(
            0,
            schedule.deadline - Date.now()
        );

        progress.style.width = Math.min(
            100,
            remaining / CHECK_IN_LIMIT * 100
        ) + "%";

    }

    if (workoutTimer && schedule.startedAt) {

        workoutTimer.textContent = formatWorkoutTime(
            schedule.startedAt
        );

    }

}

// ========================================
// 顯示預約排程介面
// ========================================

function renderReservations() {

    const machine = getSelectedEquipment();

    if (!machine) return;

    const schedule = getSchedule(machine.id);
    const user = getCurrentUser();

    const position = schedule.queue.indexOf(user);

    const isActive = schedule.activeUser === user;
    const isCalled = schedule.calledUser === user;

    const isMaintenance =
        machine.status === "maintenance";

    // 更新加入預約按鈕
    const joinButton = document.getElementById(
        "join-queue"
    );

    joinButton.disabled =
        isActive ||
        isCalled ||
        position !== -1 ||
        isMaintenance;

    joinButton.textContent = isMaintenance
        ? "器材維修中"
        : isActive
            ? "你正在使用此器材"
            : isCalled
                ? "請完成到場驗證"
                : position !== -1
                    ? "已加入預約排程"
                    : "加入預約排程";

    const container = document.getElementById(
        "reservation-list"
    );

    container.innerHTML = `

        <!-- 器材狀態摘要 -->
        <div class="queue-summary">

            <div class="queue-summary-header">

                <div>
                    <small>${machine.code}</small>
                    <h3>${machine.name}</h3>
                </div>

                <span class="status ${machine.status}">
                    ${statusLabels[machine.status]}
                </span>

            </div>

            <div class="queue-stats">

                <div>
                    <small>目前使用者</small>
                    <strong>
                        ${schedule.activeUser || "無"}
                    </strong>
                </div>

                <div>
                    <small>等待人數</small>
                    <strong>
                        ${schedule.queue.length} 人
                    </strong>
                </div>

                <div>
                    <small>下一順位</small>
                    <strong>
                        ${
                            schedule.calledUser ||
                            schedule.queue[0] ||
                            "無"
                        }
                    </strong>
                </div>

            </div>

        </div>

        ${isMaintenance ? `
            <div class="notice-panel">
                此器材目前維修中，暫停接受預約。
            </div>
        ` : ""}

        <!-- 目前訓練狀態 -->
        ${schedule.activeUser && !isMaintenance ? `

            <div class="workout-panel">

                <p>目前器材使用時間</p>

                <div id="workout-timer"
                     class="workout-timer">

                    ${formatWorkoutTime(schedule.startedAt)}

                </div>

                ${isActive ? `

                    <button class="primary-button full-width"
                            onclick="finishWorkout()">

                        已完成訓練

                    </button>

                ` : `

                    <p>目前由其他會員使用中</p>

                `}

            </div>

        ` : ""}

        <!-- 到場倒數 -->
        ${schedule.calledUser && !isMaintenance ? `

            <div class="check-in-panel">

                <p class="eyebrow">
                    CHECK-IN REQUIRED
                </p>

                <h3>
                    ${
                        isCalled
                        ? "輪到你了！"
                        : schedule.calledUser + " 正在前往器材"
                    }
                </h3>

                <div id="check-in-countdown"
                     class="countdown">

                    ${formatCountdown(schedule.deadline)}

                </div>

                <div class="countdown-track">
                    <div id="check-in-progress"
                         class="countdown-progress">
                    </div>
                </div>

                <p>
                    請於三分鐘內完成 QR Code 到場驗證
                </p>

                ${isCalled ? `

                    <button class="primary-button full-width"
                            onclick="simulateCheckIn()">

                        模擬 QR Code 掃描報到

                    </button>

                ` : ""}

                <button class="demo-button"
                        onclick="simulateTimeout()">

                    模擬報到逾時（Demo）

                </button>

            </div>

        ` : ""}

        <!-- 我的預約順位 -->
        ${position !== -1 ? `

            <div class="my-position">

                <small>你的等待順位</small>

                <strong>第 ${position + 1} 位</strong>

            </div>

        ` : ""}

        <!-- 完整排程 -->
        <h3 class="queue-title">目前預約排程</h3>

        ${schedule.queue.length === 0 ? `

            <p class="empty-state">
                目前沒有其他等待中的會員。
            </p>

        ` : schedule.queue.map((person, index) => `

            <div class="queue-item">

                <span class="queue-number">
                    ${index + 1}
                </span>

                <strong>
                    ${person}
                    ${person === user ? "（你）" : ""}
                </strong>

                <small>
                    ${index === 0 ? "下一順位" : "等待中"}
                </small>

            </div>

        `).join("")}

        <!-- 取消預約 -->
        ${position !== -1 || isCalled ? `

            <button class="cancel-button full-width"
                    onclick="cancelMyQueue()">

                取消我的預約

            </button>

        ` : ""}

    `;

    updateCountdownDisplay();

}
