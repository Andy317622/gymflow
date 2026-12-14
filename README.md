# 🏋️ GymFlow
## 智慧健身房器材與訓練管理雲端平台

![Project](https://img.shields.io/badge/Project-GymFlow-FFB020)
![HTML](https://img.shields.io/badge/HTML-5-E34F26)
![CSS](https://img.shields.io/badge/CSS-3-1572B6)
![JavaScript](https://img.shields.io/badge/JavaScript-ES6-F7DF1E)
![Firebase](https://img.shields.io/badge/Firebase-Cloud-FFCA28)
![PWA](https://img.shields.io/badge/PWA-Supported-5A0FC8)
![AI](https://img.shields.io/badge/Development-AI%20Assisted-10A37F)

---

## 🌐 專案連結

- 正式網站：https://andy317622.github.io/gymflow/
- GitHub：https://github.com/Andy317622/gymflow
- 專案類型：AI Assisted Term Project
- 開發年份：2026

---

## 📖 專案介紹

GymFlow 是一套整合智慧器材管理、動態預約排程、
個人訓練推薦及營運數據分析的健身房雲端管理平台。

本系統旨在改善傳統健身房中器材使用資訊不透明、
會員等待時間難以掌握，以及管理者缺乏即時營運資訊等問題。

透過 Firebase 雲端服務與 PWA 行動網頁技術，
會員可以使用手機查詢器材狀態、進行預約、
模擬 QR Code 報到及管理個人訓練紀錄；
管理者則可以即時監控器材使用情況與營運數據。

本專案採用虛擬健身器材模擬 IoT 應用情境，
建立具備雲端同步能力的智慧健身房系統原型。

---

## 🎯 開發目的

1. 提升健身房器材使用效率。
2. 改善會員等待與排隊體驗。
3. 提供即時器材使用資訊。
4. 建立公平的動態預約排程機制。
5. 提供個人化訓練推薦及歷史紀錄。
6. 協助管理者掌握器材使用與營運數據。
7. 探索 AI 輔助軟體開發的實際應用。

---

## ✨ 系統主要特色

### 1. 即時器材管理

系統提供 24 台虛擬健身器材，
並透過 Cloud Firestore 同步器材使用狀態。

器材狀態包含：

- 空閒（Available）
- 使用中（Busy）
- 等待到場（Checking In）
- 維修中（Maintenance）

### 2. 動態預約排程

採用 FIFO（First In, First Out）先進先出機制。

不同於傳統固定時段預約，
GymFlow 不限制固定的器材使用時間，
而是依照目前使用者的實際完成時間進行遞補。

當使用者完成訓練後，
系統會將器材使用資格提供給下一位排隊會員。

下一位會員須於三分鐘內完成報到，
否則由運作中的客戶端程式觸發逾時遞補。

### 3. QR Code 報到

每台器材具有專屬識別編號，
管理者可產生及下載對應的 QR Code。

會員端提供模擬掃碼功能，
並驗證目前會員是否具有器材使用資格。

### 4. 智慧健身房地圖

透過互動式平面配置呈現六大訓練區域，
會員可查看不同器材的位置及即時狀態，
並進行預約操作。

### 5. 智慧訓練推薦助理

依據會員的訓練目標、訓練程度、
預計訓練時間及即時器材狀態，
透過規則式評分演算法提供訓練器材建議。

系統優先推薦空閒器材，
並考量等待人數及替代器材，
降低不必要的等待時間。

### 6. 個人訓練紀錄

會員完成訓練後，
系統可將相關資料儲存至雲端資料庫。

紀錄包含：

- 器材名稱
- 訓練部位
- 開始時間
- 結束時間
- 訓練時間
- 歷史訓練統計

### 7. 管理者營運分析

管理者可透過儀表板掌握：

- 註冊會員數量
- 累計訓練次數
- 累計器材使用時間
- 即時器材使用率
- 今日訓練次數
- 近七日訓練趨勢
- 熱門器材排行榜
- 訓練區域使用比例
- 會員使用統計

### 8. PWA 行動應用程式

系統採用 Progressive Web App 技術，
提供行動裝置安裝及響應式網頁介面。

包含：

- Web App Manifest
- Service Worker
- 行動裝置應用程式圖示
- 主畫面安裝支援
- 離線提示頁面

---

## 👥 使用者角色

| 功能 | 會員 | 管理者 |
|---|---|---|
| 帳號登入 | ✅ | ✅ |
| 查看器材狀態 | ✅ | ✅ |
| 器材預約 | ✅ | — |
| 模擬 QR Code 報到 | ✅ | — |
| 智慧訓練推薦 | ✅ | — |
| 個人訓練紀錄 | ✅ | — |
| 初始化器材 | — | ✅ |
| 設定器材維修 | — | ✅ |
| 強制釋出器材 | — | ✅ |
| QR Code 產生 | — | ✅ |
| 營運數據分析 | — | ✅ |
| 會員使用統計 | — | ✅ |

---

## 🏋️ 健身房器材配置

| 訓練區域 | 器材數量 |
|---|---:|
| 胸部訓練區 | 4 |
| 背部訓練區 | 4 |
| 腿部訓練區 | 5 |
| 肩部訓練區 | 2 |
| 自由重量區 | 4 |
| 有氧訓練區 | 5 |
| **合計** | **24** |

---

## 🧠 智慧推薦演算法

系統依照器材狀態建立推薦優先順序。

| 器材狀態 | 基礎評分 |
|---|---:|
| 會員正在使用的器材 | 130 |
| 會員具有報到資格的器材 | 120 |
| 空閒器材 | 100 |
| 使用中的器材 | 40 |
| 等待其他會員報到的器材 | 25 |
| 維修中的器材 | 排除 |

使用中及等待報到的器材，
每增加一位排隊會員，推薦評分降低 8 分。

系統再依照訓練目標、訓練程度、
預計訓練時間及器材類型產生推薦結果。

本功能採用規則式推薦演算法，
並非大型語言模型或機器學習模型。

---

## 🔄 系統操作流程

```mermaid
flowchart TD
    A[會員登入] --> B[查看器材狀態]
    B --> C[選擇器材]
    C --> D{器材是否空閒}
    D -->|是| E[取得報到資格]
    D -->|否| F[加入 FIFO 排程]
    F --> G[等待前一位會員完成訓練]
    G --> E
    E --> H{三分鐘內報到}
    H -->|是| I[模擬 QR Code 掃碼]
    H -->|否| J[取消資格並遞補]
    J --> K[下一位會員或恢復空閒]
    I --> L[開始訓練]
    L --> M[完成訓練]
    M --> N[儲存個人訓練紀錄]
    N --> O[更新管理者營運數據]
    M --> K
```

---

## 🏗️ 系統架構

```mermaid
flowchart TB
    A[會員端 Mobile PWA]
    B[管理者 Web Dashboard]
    C[GitHub Pages 靜態網站]
    D[HTML CSS JavaScript]
    E[Firebase Authentication]
    F[Cloud Firestore]
    G[users]
    H[equipment]
    I[workout_records]

    A --> C
    B --> C
    C --> D
    D --> E
    D --> F
    F --> G
    F --> H
    F --> I
```

---

## 🛠️ 開發技術

| 技術 | 用途 |
|---|---|
| HTML5 | 網頁結構 |
| CSS3 | 介面設計及響應式版面 |
| JavaScript ES6 | 系統功能與互動邏輯 |
| Firebase Authentication | 帳號及身分驗證 |
| Cloud Firestore | 雲端資料儲存與即時同步 |
| Firestore Security Rules | 資料庫存取權限 |
| QRCode.js | QR Code 生成 |
| PWA | 行動應用程式支援 |
| Service Worker | 離線提示機制 |
| Git | 版本控制 |
| GitHub Pages | 網站部署 |
| Visual Studio Code | 程式開發 |
| ChatGPT | AI 輔助開發 |

---

## 📂 專案目錄結構

以下列出目前主要功能相關檔案。

```text
gymflow/
│
├── assets/
│   └── icons/
│
├── css/
│   ├── auth.css
│   ├── portal.css
│   ├── assistant.css
│   ├── records.css
│   ├── analytics.css
│   └── premium.css
│
├── js/
│   ├── firebase-config.js
│   ├── auth.js
│   ├── auth-guard.js
│   ├── cloud-portal.js
│   ├── gym-map.js
│   ├── training-assistant.js
│   ├── workout-records.js
│   ├── analytics.js
│   └── pwa.js
│
├── docs/
│   └── AI-Prompting.md
│
├── index.html
├── register.html
├── member.html
├── admin.html
├── offline.html
├── manifest.json
├── service-worker.js
├── firestore.rules
├── .nojekyll
└── README.md
```

---

## 🗄️ 雲端資料庫設計

### users

儲存使用者帳號及角色資料。

- name
- email
- role
- createdAt

### equipment

儲存器材狀態及預約排程。

- code
- name
- category
- status
- queue
- active
- called
- calledAt
- startedAt

### workout_records

儲存會員完成訓練後的紀錄。

- uid
- equipmentCode
- equipmentName
- category
- startedAt
- endedAt
- status

---

## 🚀 本機執行方式

### 1. 複製專案

```bash
git clone https://github.com/Andy317622/gymflow.git
```

### 2. 進入專案資料夾

```bash
cd gymflow
```

### 3. 使用 Visual Studio Code 開啟

```bash
code .
```

### 4. 啟動網站

安裝 VS Code Live Server 擴充功能，
開啟 index.html 後使用 Open with Live Server。

### 5. Firebase 設定

若使用自己的 Firebase 專案，
須完成以下設定：

- 建立 Firebase 專案。
- 啟用 Email/Password Authentication。
- 建立 Cloud Firestore Database。
- 設定 firebase-config.js。
- 發布 firestore.rules。
- 設定管理者帳號角色。
- 初始化 24 台健身器材。

---

## 🤖 AI 輔助開發

本專案透過 ChatGPT 協助進行軟體開發，
涵蓋需求分析、系統架構設計、
程式碼生成、功能實作、錯誤排除、
介面優化及技術文件撰寫。

開發者負責確認系統需求、
整合 AI 產生的程式碼、
設定 Firebase 雲端服務、
執行功能測試及進行網站部署。

AI 協作紀錄：

[AI Prompting Documentation](docs/AI-Prompting.md)

---

## ⚠️ 系統限制

本專案為智慧健身房系統原型，
目前具有以下限制：

- 尚未串接實體健身器材與 IoT 感測器。
- QR Code 掃描採用模擬方式。
- 智慧推薦採用規則式演算法。
- 逾時遞補依賴客戶端程式運作。
- 雲端即時功能需要網路連線。
- 尚未完成正式商業環境的壓力測試。
- 部分安全性及裝置相容性仍須進一步驗證。

---

## 🔮 未來發展方向

- 串接實體 IoT 健身器材。
- 支援手機相機即時 QR Code 掃描。
- 導入後端自動排程服務。
- 增加會員推播通知。
- 整合穿戴式裝置與運動數據。
- 建立更完整的個人化訓練推薦模型。
- 支援多分店健身房管理。
- 強化營運報表與資料分析。

---

## 📌 專案資訊

- Project Name：GymFlow
- Project Type：AI Assisted Term Project
- Development Year：2026
- Development Tool：Visual Studio Code
- Cloud Platform：Firebase
- Deployment Platform：GitHub Pages

---

<p align="center">
    <strong>GYMFLOW — TRAIN SMARTER.</strong>
</p>