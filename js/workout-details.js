// GymFlow 2.0 — self-reported supplemental workout records.
// Original completed sessions remain immutable and unchanged.
import { db } from "./firebase-config.js";
import {
    collection, doc, query, where, onSnapshot, setDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";

const MAX_SETS = 10;
const MAX_WEIGHT = 1000;
const MAX_REPS = 1000;
const MAX_DISTANCE = 1000;
const $ = id => document.getElementById(id);

let uid = null;
let recordsById = new Map();
let details = new Map();
let ready = false;
let syncState = "正在讀取詳細紀錄…";
let currentRecord = null;
let saving = false;
let draftSets = [];

export function calculateVolume(sets) {
    return sets.reduce((sum, set) => sum + set.weightKg * set.reps, 0);
}

export function validateSets(sets) {
    return Array.isArray(sets) && sets.length >= 1 && sets.length <= MAX_SETS
        && sets.every(set => Number.isFinite(set.weightKg) && set.weightKg >= 0
            && set.weightKg <= MAX_WEIGHT && Number.isInteger(set.reps)
            && set.reps >= 1 && set.reps <= MAX_REPS);
}

const formatNumber = number => number.toLocaleString("zh-TW", {maximumFractionDigits: 2});

function status(text) {
    syncState = text;
    const element = $("gf-detail-status");
    if (element) element.textContent = text;
}

function formMessage(text) {
    $("gf-detail-form-message").textContent = text;
}

function buildUI() {
    const section = $("records");
    const list = $("record-list");
    if (!section || !list || $("gf-workout-details")) return;

    const root = document.createElement("div");
    root.id = "gf-workout-details";
    root.innerHTML = `
        <div class="gf-detail-summary">
            <div class="gf-detail-summary-title">
                <h3>所選週次 · 詳細訓練成果</h3>
                <p id="gf-detail-status" role="status">正在讀取詳細紀錄…</p>
            </div>
            <div class="gf-detail-kpis">
                <div><small>已記錄重訓組數</small><strong id="gf-detail-total-sets">—</strong></div>
                <div><small>已記錄訓練量（kg）</small><strong id="gf-detail-total-volume">—</strong></div>
                <div><small>已記錄有氧距離（km）</small><strong id="gf-detail-total-distance">—</strong></div>
            </div>
            <p class="gf-detail-note">訓練量為外加重量 × 次數的加總；統計涵蓋所選週次，未填寫的紀錄不計入。不同器材的重量不直接比較。</p>
        </div>
        <form id="gf-detail-editor" class="gf-detail-editor" hidden>
            <div class="gf-detail-editor-heading">
                <div><small>補充訓練紀錄</small><h3 id="gf-detail-title"></h3></div>
                <button type="button" id="gf-detail-cancel">關閉</button>
            </div>
            <fieldset id="gf-detail-fields">
                <div id="gf-strength-fields">
                    <p>每組可分別輸入重量與次數；徒手訓練可將外加重量填 0。</p>
                    <div id="gf-set-rows"></div>
                    <button type="button" id="gf-add-set">＋ 新增一組</button>
                    <p class="gf-live-volume">本次訓練量：<strong id="gf-live-volume">—</strong> kg</p>
                </div>
                <div id="gf-cardio-fields" hidden>
                    <label for="gf-distance">距離（km，選填）</label>
                    <input id="gf-distance" type="number" inputmode="decimal" min="0" max="1000" step="any" placeholder="例如 3.2">
                    <p>訓練時間沿用原本的完成紀錄。</p>
                </div>
            </fieldset>
            <button type="submit" id="gf-detail-save" class="primary">儲存詳細紀錄</button>
            <p id="gf-detail-form-message" role="status" aria-live="polite"></p>
        </form>`;
    const heading = section.querySelector(".record-list-heading");
    section.insertBefore(root, heading || list);

    const stylesheet = document.createElement("link");
    stylesheet.rel = "stylesheet";
    stylesheet.href = "css/workout-details.css";
    document.head.append(stylesheet);

    $("gf-detail-cancel").addEventListener("click", closeEditor);
    $("gf-detail-editor").addEventListener("submit", saveEditor);
    $("gf-add-set").addEventListener("click", () => {
        if (draftSets.length >= MAX_SETS) return;
        captureDraft();
        draftSets.push({weightKg: "", reps: ""});
        renderRows();
    });
    $("gf-set-rows").addEventListener("input", () => {
        captureDraft();
        updateVolume();
    });
    $("gf-set-rows").addEventListener("click", event => {
        const remove = event.target.closest("[data-remove-set]");
        if (!remove || draftSets.length <= 1) return;
        captureDraft();
        draftSets.splice(Number(remove.dataset.removeSet), 1);
        renderRows();
    });
}

function captureDraft() {
    draftSets = Array.from($("gf-set-rows").querySelectorAll(".gf-set-row")).map(row => ({
        weightKg: row.querySelector("[data-weight]").value,
        reps: row.querySelector("[data-reps]").value
    }));
}

function normalizedSets() {
    if (draftSets.some(set => String(set.weightKg).trim() === "" || String(set.reps).trim() === "")) return null;
    return draftSets.map(set => ({weightKg: Number(set.weightKg), reps: Number(set.reps)}));
}

function updateVolume() {
    const sets = normalizedSets();
    $("gf-live-volume").textContent = sets && validateSets(sets) ? formatNumber(calculateVolume(sets)) : "—";
}

function renderRows() {
    const container = $("gf-set-rows");
    container.replaceChildren();
    draftSets.forEach((set, index) => {
        const row = document.createElement("div");
        row.className = "gf-set-row";
        row.innerHTML = `
            <span class="gf-set-number">第 ${index + 1} 組</span>
            <label>重量（kg）<input type="number" data-weight inputmode="decimal" min="0" max="1000" step="any" required></label>
            <label>次數<input type="number" data-reps inputmode="numeric" min="1" max="1000" step="1" required></label>
            <button type="button" data-remove-set="${index}" aria-label="移除第 ${index + 1} 組">移除</button>`;
        row.querySelector("[data-weight]").value = set.weightKg;
        row.querySelector("[data-reps]").value = set.reps;
        row.querySelector("button").disabled = draftSets.length <= 1;
        container.append(row);
    });
    $("gf-add-set").disabled = draftSets.length >= MAX_SETS;
    updateVolume();
}

function openEditor(recordId) {
    if (!ready || saving) return;
    const record = recordsById.get(recordId);
    if (!record || record.uid !== uid || record.status !== "completed") return;

    currentRecord = record;
    const detail = details.get(recordId);
    const cardio = record.category === "有氧";
    $("gf-detail-title").textContent = record.equipmentName || "器材訓練";
    $("gf-strength-fields").hidden = cardio;
    $("gf-cardio-fields").hidden = !cardio;

    // Hidden required controls must not block cardio form submission.
    document.querySelectorAll("#gf-strength-fields input").forEach(input => input.disabled = cardio);
    $("gf-distance").disabled = !cardio;
    $("gf-distance").value = cardio && detail?.distanceKm != null ? detail.distanceKm : "";
    draftSets = !cardio && detail?.kind === "strength" && validateSets(detail.sets)
        ? detail.sets.map(set => ({...set})) : [{weightKg: "", reps: ""}];

    if (cardio) $("gf-set-rows").replaceChildren();
    else renderRows();
    formMessage("");
    $("gf-detail-editor").hidden = false;
    $("gf-detail-editor").scrollIntoView({behavior: "smooth", block: "nearest"});
}

function closeEditor() {
    if (saving) return;
    currentRecord = null;
    $("gf-detail-editor").hidden = true;
    formMessage("");
}

async function saveEditor(event) {
    event.preventDefault();
    if (!currentRecord || !ready || saving) return;
    if (!navigator.onLine) {
        formMessage("目前離線，請恢復網路後儲存。");
        return;
    }
    const record = currentRecord;
    if (!recordsById.has(record.id) || record.uid !== uid) {
        formMessage("訓練紀錄已變更，請重新開啟。");
        return;
    }
    const cardio = record.category === "有氧";
    let sets = [];
    let distanceKm = null;

    if (cardio) {
        const raw = $("gf-distance").value.trim();
        distanceKm = raw === "" ? null : Number(raw);
        if (distanceKm !== null && (!Number.isFinite(distanceKm) || distanceKm < 0 || distanceKm > MAX_DISTANCE)) {
            formMessage("請輸入 0–1000 km 範圍內的數值。");
            return;
        }
    } else {
        captureDraft();
        sets = normalizedSets();
        if (!sets || !validateSets(sets)) {
            formMessage("請確認每組重量及整數次數均已正確填寫。");
            return;
        }
    }

    saving = true;
    $("gf-detail-fields").disabled = true;
    $("gf-detail-save").disabled = true;
    $("gf-detail-cancel").disabled = true;
    formMessage("正在儲存至雲端…");

    try {
        const payload = { uid, kind: cardio ? "cardio" : "strength", sets, distanceKm, updatedAt: serverTimestamp() };
        await setDoc(doc(db, "workout_details", record.id), payload);
        status("詳細紀錄已儲存。");
        $("gf-detail-editor").hidden = true;
        currentRecord = null;
    } catch (error) {
        console.warn("[GymFlow] Detail save failed", error);
        formMessage(error.code === "permission-denied"
            ? "無法儲存：請確認新版訓練詳情權限已在測試專案啟用。"
            : "儲存失敗，請稍後再試。");
    } finally {
        saving = false;
        $("gf-detail-fields").disabled = false;
        $("gf-detail-save").disabled = false;
        $("gf-detail-cancel").disabled = false;
    }
}

function updateSummary() {
    if (!$("gf-detail-total-sets")) return;
    let totalSets = 0, totalVolume = 0, totalDistance = 0;
    let distanceEntries = 0;
    for (const [id, detail] of details) {
        if (!recordsById.has(id)) continue;
        if (detail.kind === "strength" && validateSets(detail.sets)) {
            totalSets += detail.sets.length;
            totalVolume += calculateVolume(detail.sets);
        } else if (detail.kind === "cardio" && Number.isFinite(detail.distanceKm)) {
            totalDistance += detail.distanceKm;
            distanceEntries++;
        }
    }
    $("gf-detail-total-sets").textContent = ready ? formatNumber(totalSets) : "—";
    $("gf-detail-total-volume").textContent = ready ? formatNumber(totalVolume) : "—";
    $("gf-detail-total-distance").textContent = ready && distanceEntries > 0 ? formatNumber(totalDistance) : "—";
}

function updateCards() {
    if (!$("record-list")) return;
    $("record-list").querySelectorAll("[data-gf-record-id]").forEach(card => {
        const id = card.dataset.gfRecordId;
        const record = recordsById.get(id);
        if (!record || record.uid !== uid) return;
        card.querySelector(".gf-detail-card")?.remove();
        const wrapper = document.createElement("div");
        wrapper.className = "gf-detail-card";
        const detail = details.get(id);
        const info = document.createElement("p");
        const button = document.createElement("button");
        button.type = "button";
        if (!ready) info.textContent = "詳細紀錄尚未可用";
        else if (detail?.kind === "strength" && validateSets(detail.sets)) {
            info.textContent = `${detail.sets.length} 組 · ${detail.sets.reduce((sum, set) => sum + set.reps, 0)} 次 · ${formatNumber(calculateVolume(detail.sets))} kg`;
        } else if (detail?.kind === "cardio") {
            info.textContent = Number.isFinite(detail.distanceKm) ? `距離 ${formatNumber(detail.distanceKm)} km` : "有氧詳情：未填距離";
        } else info.textContent = "尚未填寫重量、次數或距離";

        button.textContent = detail ? "編輯詳情" : "補充紀錄";
        button.disabled = !ready;
        button.addEventListener("click", () => openEditor(id));
        wrapper.append(info, button);
        card.append(wrapper);
    });
}

export function requestWeekChange(promptUser = true) {
    if (saving) return false;
    if (currentRecord) {
        if (!promptUser || !window.confirm("切換週次將關閉未儲存的詳細紀錄，確定繼續？")) return false;
        closeEditor();
    }
    return true;
}

export function renderDetails(records) {
    recordsById = new Map(records.map(record => [record.id, record]));
    updateSummary();
    updateCards();
}

export function getDetailSnapshot() {
    return {details: new Map(details), ready, state: syncState};
}
function notifyDetails() {
    window.dispatchEvent(new Event("gymflow-details-updated"));
}

export function startWorkoutDetails(memberUid) {
    if (uid || !memberUid || document.body.dataset.role !== "member") return;
    uid = memberUid;
    buildUI();
    onSnapshot(query(collection(db, "workout_details"), where("uid", "==", uid)),
        { includeMetadataChanges: true },
        snapshot => {
            details = new Map(snapshot.docs.map(item => [item.id, item.data()]));
            ready = true;
            status(snapshot.metadata.fromCache ? "目前顯示快取資料，可能尚未同步。" : "個人詳細紀錄已載入");
            updateSummary();
            updateCards();
            notifyDetails();
        },
        error => {
            ready = false;
            details.clear();
            status(error.code === "permission-denied"
                ? "詳細紀錄尚未啟用：需要新版資料庫權限。原有訓練紀錄仍可使用。"
                : "詳細紀錄讀取失敗，請重新整理。");
            closeEditor();
            updateSummary();
            updateCards();
            notifyDetails();
        }
    );
}
