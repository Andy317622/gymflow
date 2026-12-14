
// ========================================
// GymFlow QR Code 器材識別系統
// ========================================

// 初始化 QR Code 管理功能
function initQRCode() {

    const select = document.getElementById(
        "qr-equipment-select"
    );

    select.innerHTML = equipment.map(machine => `
        <option value="${machine.id}">
            ${machine.name}（${machine.code}）
        </option>
    `).join("");

    select.addEventListener(
        "change",
        generateEquipmentQRCode
    );

    generateEquipmentQRCode();

    console.log("QR Code 管理系統已初始化");

}

// ========================================
// 生成器材專屬 QR Code
// ========================================

function generateEquipmentQRCode() {

    const id = Number(
        document.getElementById(
            "qr-equipment-select"
        ).value
    );

    const machine = getEquipmentById(id);

    if (!machine) return;

    const container = document.getElementById(
        "equipment-qrcode"
    );

    container.innerHTML = "";

    document.getElementById(
        "qr-equipment-name"
    ).textContent = machine.name;

    document.getElementById(
        "qr-equipment-code"
    ).textContent = machine.code;

    if (typeof QRCode === "undefined") {

        container.textContent =
            "QR Code 套件載入失敗，請確認網路連線。";

        return;
    }

    new QRCode(container, {

        text: machine.code,

        width: 240,
        height: 240,

        colorDark: "#000000",
        colorLight: "#ffffff",

        correctLevel: QRCode.CorrectLevel.H

    });

}

// ========================================
// 下載器材 QR Code
// ========================================

function downloadEquipmentQRCode() {

    const id = Number(
        document.getElementById(
            "qr-equipment-select"
        ).value
    );

    const machine = getEquipmentById(id);

    const source = document.querySelector(
        "#equipment-qrcode canvas"
    );

    if (!source || !machine) {

        alert("目前無法下載 QR Code。");

        return;
    }

    // 增加白色留白，方便相機辨識
    const canvas = document.createElement("canvas");

    canvas.width = source.width + 48;
    canvas.height = source.height + 48;

    const context = canvas.getContext("2d");

    context.fillStyle = "#ffffff";

    context.fillRect(
        0,
        0,
        canvas.width,
        canvas.height
    );

    context.drawImage(source, 24, 24);

    const link = document.createElement("a");

    link.download = `GymFlow-${machine.code}.png`;

    link.href = canvas.toDataURL("image/png");

    link.click();

}
