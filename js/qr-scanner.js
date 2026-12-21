// GymFlow 2.0 — QR scan, review, then original reservation validation.
// No new Firebase writes; all check-in requests use the original scan button.
(() => {
    "use strict";
    const section = document.getElementById("scan");
    const select = document.getElementById("scan-code");
    const originalButton = document.getElementById("scan-button");
    if (document.body.dataset.role !== "member" || !section || !select || !originalButton) return;
    if (document.getElementById("gf-qr-scanner")) return;

    const root = document.createElement("div");
    root.id = "gf-qr-scanner";
    root.innerHTML = `
        <div class="gf-scan-description">
            <h3>使用相機掃碼</h3>
            <p>對準器材的 GymFlow QR Code，辨識後確認報到。</p>
        </div>
        <div class="gf-camera-preview">
            <video id="gf-camera-video" playsinline muted autoplay aria-label="相機預覽" hidden></video>
            <div id="gf-camera-placeholder">尚未開啟相機</div>
            <div class="gf-camera-frame" aria-hidden="true" hidden></div>
        </div>
        <div class="gf-camera-actions">
            <button type="button" class="primary" id="gf-camera-start">開啟相機</button>
            <button type="button" id="gf-camera-stop" hidden>停止掃描</button>
            <button type="button" id="gf-image-select">從圖片掃描</button>
            <input type="file" accept="image/*" id="gf-image-input" hidden aria-label="選擇 QR Code 圖片">
        </div>
        <p id="gf-camera-status" role="status" aria-live="polite">開啟相機或選擇圖片，即可辨識器材。</p>
        <div id="gf-scan-review" class="gf-scan-review" hidden>
            <span>已辨識器材</span>
            <strong id="gf-scanned-machine"></strong>
            <div class="gf-camera-actions">
                <button type="button" class="primary" id="gf-confirm-checkin">確認報到</button>
                <button type="button" id="gf-cancel-checkin">取消</button>
            </div>
        </div>
        <div class="gf-sim-heading">
            <h3>模擬掃碼</h3>
            <p>沒有實體器材或相機時，可直接選擇器材演示。此模式不驗證實際到場。</p>
        </div>`;
    const originalRow = select.parentElement;
    section.insertBefore(root, originalRow);
    const heading = section.querySelector("h2");
    if (heading) heading.textContent = "QR Code 掃碼報到";
    const originalDescription = section.querySelector(":scope > p");
    if (originalDescription) originalDescription.hidden = true;

    const $ = id => document.getElementById(id);
    const video = $("gf-camera-video");
    const placeholder = $("gf-camera-placeholder");
    const frame = root.querySelector(".gf-camera-frame");
    const startButton = $("gf-camera-start");
    const stopButton = $("gf-camera-stop");
    const imageInput = $("gf-image-input");
    const review = $("gf-scan-review");
    const confirm = $("gf-confirm-checkin");
    const status = $("gf-camera-status");
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", {willReadFrequently: true});
    let stream = null;
    let raf = 0;
    let generation = 0;
    let candidate = null;
    let lastScanTime = 0;

    function say(message) {
        if (status.textContent !== message) status.textContent = message;
    }

    function findOption(code) {
        // Admin QRCode.js encodes the raw equipment code, not a URL.
        // Only exact matches to currently loaded, known equipment IDs pass.
        if (typeof code !== "string" || !code || code.length > 128) return null;
        return Array.from(select.options).find(option => option.value === code) || null;
    }

    function clearReview() {
        candidate = null;
        review.hidden = true;
        confirm.disabled = true;
        $("gf-scanned-machine").textContent = "";
    }

    function stopCamera() {
        generation++;
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        stream?.getTracks().forEach(track => track.stop());
        stream = null;
        video.pause();
        video.srcObject = null;
        video.hidden = true;
        frame.hidden = true;
        placeholder.hidden = false;
        startButton.disabled = false;
        stopButton.hidden = true;
    }

    function acceptResult(data) {
        const option = findOption(data);
        if (!option) {
            say("找不到對應器材。請確認這是 GymFlow 管理者產生的器材 QR Code，且器材資料已載入。");
            return false;
        }

        stopCamera();
        candidate = option.value;
        $("gf-scanned-machine").textContent = option.textContent.trim();
        review.hidden = false;
        confirm.disabled = false;
        say("辨識成功，請確認器材後送出報到。");
        return true;
    }

    function decodeImage(source, width, height, limit) {
        if (!ctx || typeof window.jsQR !== "function" || !width || !height) return null;
        const scale = Math.min(1, limit / Math.max(width, height));
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
        return window.jsQR(pixels.data, canvas.width, canvas.height, {
            inversionAttempts: "dontInvert"
        })?.data || null;
    }

    function scanFrame(now, token) {
        if (token !== generation || !stream) return;
        if (now - lastScanTime >= 150 && video.readyState >= 2 && video.videoWidth) {
            lastScanTime = now;
            try {
                const data = decodeImage(video, video.videoWidth, video.videoHeight, 720);
                if (data && acceptResult(data)) return;
            } catch (error) {
                console.warn("[GymFlow] QR decoding failed", error);
                stopCamera();
                say("相機影像無法辨識，請重新開始或選擇圖片。");
                return;
            }
        }
        raf = requestAnimationFrame(next => scanFrame(next, token));
    }

    async function startCamera() {
        clearReview();
        stopCamera();

        if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
            say("此環境無法使用相機。請使用 HTTPS 網站，或改用圖片、模擬掃碼。");
            return;
        }
        if (!ctx || typeof window.jsQR !== "function") {
            say("QR Code 辨識套件尚未載入，請確認網路後重新整理。");
            return;
        }

        const token = generation;
        startButton.disabled = true;
        stopButton.hidden = false;
        say("正在等待相機權限…");

        try {
            // Permission is requested only after the user's click.
            const provided = await navigator.mediaDevices.getUserMedia({
                audio: false,
                video: {facingMode: {ideal: "environment"}}
            });
            if (token !== generation || document.hidden || section.hidden) {
                provided.getTracks().forEach(track => track.stop());
                if (token === generation) stopCamera();
                return;
            }

            stream = provided;
            video.srcObject = stream;
            video.hidden = false;
            placeholder.hidden = true;
            frame.hidden = false;
            await video.play();

            if (token !== generation) return;
            lastScanTime = 0;
            say("請將 QR Code 放入畫面範圍。");
            raf = requestAnimationFrame(now => scanFrame(now, token));
        } catch (error) {
            if (token !== generation) return;
            stopCamera();
            const denied = error.name === "NotAllowedError" || error.name === "PermissionDeniedError";
            say(denied ? "相機權限未允許，請至瀏覽器設定開啟，或改用圖片掃描。"
                : "無法開啟相機，請確認裝置及相機是否可用，或改用圖片掃描。");
        }
    }

    async function scanFile(file) {
        stopCamera();
        clearReview();
        if (!file) return;
        if (!ctx || typeof window.jsQR !== "function") {
            say("辨識套件尚未載入，請確認網路後重新整理。");
            return;
        }
        if (!file.type.startsWith("image/") || file.size > 20 * 1024 * 1024) {
            say("請選擇小於 20 MB 的圖片。");
            return;
        }

        const token = generation;
        const url = URL.createObjectURL(file);
        const image = new Image();
        try {
            say("正在辨識圖片…");
            await new Promise((resolve, reject) => {
                image.onload = resolve;
                image.onerror = reject;
                image.src = url;
            });
            if (token !== generation || section.hidden || document.hidden) return;
            const data = decodeImage(image, image.naturalWidth, image.naturalHeight, 1600);
            if (!data) say("圖片內未找到可辨識的 QR Code，請使用清楚、完整的圖片。");
            else acceptResult(data);
        } catch (error) {
            if (token === generation) say("無法讀取這張圖片，請更換圖片格式。");
        } finally {
            URL.revokeObjectURL(url);
        }
    }

    startButton.addEventListener("click", startCamera);
    stopButton.addEventListener("click", () => {
        stopCamera();
        say("已停止相機。");
    });
    $("gf-image-select").addEventListener("click", () => imageInput.click());
    imageInput.addEventListener("change", () => {
        const file = imageInput.files[0];
        imageInput.value = "";
        scanFile(file);
    });
    $("gf-cancel-checkin").addEventListener("click", () => {
        clearReview();
        say("已取消這次掃碼，尚未送出報到請求。");
    });

    confirm.addEventListener("click", () => {
        const option = findOption(candidate);
        if (!option) {
            clearReview();
            say("器材資料已變更，請重新掃描。");
            return;
        }
        if (!window.currentGymUser?.uid || typeof originalButton.onclick !== "function") {
            say("系統尚未完成身分驗證，請稍後再試。");
            return;
        }
        if (originalButton.disabled) {
            say("目前有操作正在進行，請稍後再試。");
            return;
        }

        select.value = option.value;
        clearReview();
        // Same backend validation as simulated check-in; decoding alone
        // must never mark equipment busy or start a workout.
        originalButton.click();
        say("已送出報到請求，請查看系統訊息確認結果。");
    });

    function leaveScan() {
        stopCamera();
        clearReview();
        say("開啟相機或選擇圖片，即可辨識器材。");
    }
    new MutationObserver(() => {
        if (section.hidden) leaveScan();
    }).observe(section, { attributes: true, attributeFilter: ["hidden"] });
    document.addEventListener("visibilitychange", () => {
        if (document.hidden) leaveScan();
    });
    window.addEventListener("pagehide", leaveScan);
    window.addEventListener("hashchange", () => {
        if (location.hash !== "#scan" && section.hidden) leaveScan();
    });
    clearReview();
})();
