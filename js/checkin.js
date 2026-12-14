
// ========================================
// GymFlow QR Code 到場驗證
// ========================================

let qrScanner = null;

let scannerBusy = false;

let scanHandled = false;

let scanContext = null;

// ========================================
// 顯示掃描系統訊息
// ========================================

function showScannerMessage(message) {

    document.getElementById(
        "scanner-message"
    ).textContent = message;

}

// ========================================
// 開啟掃描視窗
// ========================================

function openQRScanner() {

    checkExpiredReservations();

    const machine = getSelectedEquipment();

    if (!machine) return;

    const schedule = getSchedule(machine.id);

    if (schedule.calledUser !== getCurrentUser()) {

        showReservationMessage(
            "目前尚未輪到你的預約。",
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

    if (typeof Html5Qrcode === "undefined") {

        showReservationMessage(
            "掃描套件載入失敗，請確認網路連線。",
            false
        );

        return;
    }

    scanContext = {
        equipmentId: machine.id,
        user: getCurrentUser(),
        deadline: schedule.deadline
    };

    scanHandled = false;

    document.getElementById(
        "scanner-equipment-name"
    ).textContent = machine.name;

    document.getElementById(
        "scanner-equipment-code"
    ).textContent = machine.code;

    document.getElementById(
        "qr-scanner-modal"
    ).classList.add("show");

    document.getElementById(
        "qr-image-input"
    ).value = "";

    showScannerMessage(
        "請開啟相機，或上傳器材 QR Code 圖片。"
    );

    if (!qrScanner) {

        qrScanner = new Html5Qrcode(
            "qr-reader"
        );

    }

}

// ========================================
// 開啟相機
// ========================================

async function startQRCamera() {

    if (scannerBusy || !qrScanner) return;

    scannerBusy = true;

    scanHandled = false;

    try {

        if (qrScanner.isScanning) return;

        showScannerMessage("正在開啟相機...");

        await qrScanner.start(

            {
                facingMode: "environment"
            },

            {
                fps: 10,
                qrbox: {
                    width: 220,
                    height: 220
                }
            },

            async decodedText => {

                if (scanHandled) return;

                scanHandled = true;

                await handleScannedCode(decodedText);

            },

            () => {
                // 尚未辨識到 QR Code 時不顯示錯誤
            }

        );

        if (!scanHandled) {

            showScannerMessage(
                "請將器材 QR Code 對準掃描框。"
            );

        }

    } catch (error) {

        console.error(error);

        showScannerMessage(
            "無法開啟相機，請確認相機權限，" +
            "或改用圖片上傳功能。"
        );

    } finally {

        scannerBusy = false;

    }

}

// ========================================
// 停止相機
// ========================================

async function stopQRCamera() {

    if (qrScanner && qrScanner.isScanning) {

        await qrScanner.stop();

    }

}

// ========================================
// 處理掃描結果
// ========================================

async function handleScannedCode(decodedText) {

    const code = decodedText.trim();

    try {

        await stopQRCamera();

    } catch (error) {

        console.error(error);

        showScannerMessage(
            "相機停止失敗，請重新操作。"
        );

        return;

    }

    checkExpiredReservations();

    const machine = getSelectedEquipment();

    const schedule = machine
        ? getSchedule(machine.id)
        : null;

    // 確認掃描期間沒有更換器材、身分或預約資格
    if (
        !scanContext ||
        !machine ||
        !schedule ||
        machine.id !== scanContext.equipmentId ||
        getCurrentUser() !== scanContext.user ||
        schedule.calledUser !== scanContext.user ||
        schedule.deadline !== scanContext.deadline ||
        Date.now() >= schedule.deadline
    ) {

        await closeQRScanner();

        showReservationMessage(
            "預約資格已變更或逾時，請重新確認排程。",
            false
        );

        return;

    }

    // 驗證 QR Code 是否屬於目前器材
    if (code !== machine.code) {

        showScannerMessage(
            `辨識結果：${code}。` +
            "器材編號不符，請重新掃描。"
        );

        scanHandled = false;

        return;

    }

    await closeQRScanner();

    // 呼叫第三階段建立的報到驗證函式
    verifyArrival(code);

}

// ========================================
// 上傳 QR Code 圖片辨識
// ========================================

async function scanQRImage(event) {

    const file = event.target.files[0];

    if (!file || scannerBusy || !qrScanner) return;

    scannerBusy = true;

    scanHandled = true;

    try {

        await stopQRCamera();

        showScannerMessage("正在辨識 QR Code 圖片...");

        const decodedText = await qrScanner.scanFile(

            file,
            true

        );

        await handleScannedCode(decodedText);

    } catch (error) {

        console.error(error);

        showScannerMessage(
            "無法辨識圖片中的 QR Code，請重新上傳。"
        );

    } finally {

        scannerBusy = false;

        event.target.value = "";

    }

}

// ========================================
// 關閉掃描視窗
// ========================================

async function closeQRScanner() {

    try {

        await stopQRCamera();

        if (qrScanner) {

            qrScanner.clear();

            qrScanner = null;

        }

    } catch (error) {

        console.error(error);

        showScannerMessage("無法停止掃描器，請重試。");

        return;

    }

    scanContext = null;

    document.getElementById(
        "qr-scanner-modal"
    ).classList.remove("show");

}

// ========================================
// 使用者主動關閉掃描視窗
// ========================================

function requestCloseQRScanner() {

    if (scannerBusy) {

        showScannerMessage(
            "掃描器正在處理資料，請稍後再關閉。"
        );

        return;

    }

    closeQRScanner();

}

// ========================================
// 初始化掃描系統
// ========================================

function initCheckIn() {

    document.getElementById(
        "qr-image-input"
    ).addEventListener(

        "change",
        scanQRImage

    );

    console.log("QR Code 到場驗證系統已初始化");

}
