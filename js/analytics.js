// GymFlow 2.0 — Administrator reporting dashboard
import { db } from "./firebase-config.js";
import { collection, onSnapshot } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";
import { dateKey, shiftDate, rangeDays, normalizeRecords, reportModel, toCsv } from "./admin-report-model.js";

const $ = id=>document.getElementById(id);
const categoriesColor=["#ffb020","#f97316","#60a5fa","#a78bfa","#4ade80","#64748b","#94a3b8"];
const data={equipment:[],users:[],records:[]};
const ready={equipment:false,users:false,records:false};
const cached={equipment:true,users:true,records:true};
const errors={};
let initialized=false, latest=null, preset="7";
let start="",end="";

function escape(value) {
    return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}

function setPreset() {
    if(preset==="custom") return;
    end=dateKey(new Date());
    start=shiftDate(end,1-Number(preset));
    $("gf-report-start").value=start;
    $("gf-report-end").value=end;
}

function buildUI() {
    const panel=$("analytics");
    panel.classList.add("gf-admin-report");
    const titles=panel.querySelectorAll(".analytics-panel > h3");
    const headings=["期間每日完成訓練","期間熱門器材排行","期間訓練區域使用時間分布","期間器材使用統計","期間會員使用情況"];
    titles.forEach((h,i)=>{if(headings[i])h.textContent=headings[i];});
    const captions=panel.querySelectorAll(".analytics-panel > p");
    if(captions[0])captions[0].textContent="依台灣日期統計完成的器材訓練紀錄，不等同於進場人次。";
    if(captions[1])captions[1].textContent="依所選期間完成訓練次數排序。";

    const controls=document.createElement("div");
    controls.className="gf-report-controls";
    controls.innerHTML=`
        <div class="gf-period-options">
            <label>統計期間
                <select id="gf-report-preset">
                    <option value="7">近 7 日</option><option value="30">近 30 日</option>
                    <option value="90">近 90 日</option><option value="custom">自訂日期</option>
                </select>
            </label>
            <label>開始日期<input id="gf-report-start" type="date" aria-label="開始日期"></label>
            <label>結束日期<input id="gf-report-end" type="date" aria-label="結束日期"></label>
        </div>
        <div class="gf-export-options">
            <button type="button" id="gf-export-equipment" class="primary" disabled>匯出器材 CSV</button>
            <button type="button" id="gf-export-daily" disabled>匯出每日 CSV</button>
        </div>
        <p id="gf-period-info" role="status">依台灣日期（含首尾日）</p>`;
    panel.insertBefore(controls,$("analytics-kpi"));

    // Daily chart remains legible for 30/90 days using horizontal scrolling.
    const daily=$("daily-chart");
    const wrap=document.createElement("div");
    wrap.className="gf-daily-scroll";
    wrap.tabIndex=0;
    wrap.setAttribute("aria-label","每日訓練次數圖表，可左右捲動");
    daily.parentNode.insertBefore(wrap,daily);
    wrap.append(daily);

    const peak=document.createElement("div");
    peak.className="analytics-panel gf-peak-panel";
    peak.innerHTML=`<h3>訓練開始時段分布</h3>
        <p class="muted">所選完成日期內的紀錄，依開始時間（台灣時間）分組；此為訓練次數，並非場館同時人數。</p>
        <p id="gf-peak-label" class="gf-peak-label">尚未讀取資料</p>
        <div id="gf-hour-chart" class="gf-hour-chart" aria-label="每小時開始訓練次數"></div>`;
    const dailyPanel=wrap.closest(".analytics-panel");
    if(dailyPanel)dailyPanel.after(peak);

    const css=document.createElement("link");
    css.rel="stylesheet";css.href="css/admin-dashboard.css";document.head.append(css);

    const max=dateKey(new Date());
    $("gf-report-start").max=max;
    $("gf-report-end").max=max;
    setPreset();
    $("gf-report-preset").addEventListener("change",event=>{
        preset=event.target.value;setPreset();renderAnalytics();
    });
    for(const id of ["gf-report-start","gf-report-end"]) {
        $(id).addEventListener("change",()=>{
            preset="custom";$("gf-report-preset").value="custom";
            start=$("gf-report-start").value;end=$("gf-report-end").value;
            renderAnalytics();
        });
    }
    $("gf-export-equipment").addEventListener("click",()=>exportCsv("equipment"));
    $("gf-export-daily").addEventListener("click",()=>exportCsv("daily"));
}

function setExport(enabled) {
    $("gf-export-equipment").disabled=!enabled;
    $("gf-export-daily").disabled=!enabled;
}

function drawKpi(model) {
    const rate=model.operational>0?(100*model.busy/model.operational).toFixed(1):"—";
    const cards=[
        ["即時","註冊會員",model.registered,"人"],
        ["即時","器材使用率（非維修）",rate,rate==="—"?"":"%"],
        ["即時","等待排程",model.waiting,"筆"],
        ["即時","等待到場",model.checking,"台"],
        ["期間","完成訓練",model.selected.length,"次"],
        ["期間","器材訓練時間",(model.seconds/3600).toFixed(2),"小時"],
        ["期間","有完成訓練的會員",model.activeMembers,"人"],
        ["期間","每次平均分鐘",model.selected.length?(model.seconds/60/model.selected.length).toFixed(1):"—","分"]
    ];
    $("analytics-kpi").innerHTML=cards.map(([kind,label,value,unit])=>
        `<div class="kpi-card"><div class="kpi-label"><span class="gf-kpi-kind">${kind}</span>${label}</div>
        <strong>${value}<small> ${unit}</small></strong></div>`).join("");
}

function drawDaily(model) {
    const max=Math.max(1,...model.daily.map(d=>d.count));
    $("daily-chart").style.gridTemplateColumns=`repeat(${model.daily.length}, minmax(40px,1fr))`;
    $("daily-chart").style.minWidth=`${Math.max(280,model.daily.length*45)}px`;
    $("daily-chart").innerHTML=model.daily.map(d=>
        `<div class="daily-column" aria-label="${d.day}：${d.count} 次">
            <strong>${d.count}</strong><div class="daily-track">
            <div class="daily-bar" style="height:${d.count/max*100}%"></div></div>
            <small>${d.day.slice(5).replace("-","/")}</small></div>`).join("");
}

function drawHours(model) {
    const peak=Math.max(...model.hours);
    const peakHours=model.hours.map((count,h)=>count===peak?h:null).filter(h=>h!==null);
    const hourName=h=>String(h).padStart(2,"0")+":00";
    $("gf-peak-label").textContent=peak
        ? "最高開始訓練時段："+peakHours.map(hourName).join("、")+"（"+peak+" 次）"
        : "所選日期尚無訓練紀錄";
    $("gf-hour-chart").innerHTML=model.hours.map((count,h)=>
        `<div class="gf-hour" aria-label="${hourName(h)}：${count} 次">
            <span>${hourName(h)}</span><div class="gf-hour-track"><div style="width:${peak?count/peak*100:0}%" class="${peak&&count===peak?"gf-hour-peak":""}"></div></div><strong>${count}</strong>
        </div>`).join("");
}

function drawRanking(model) {
    const ranking=model.ranked.filter(r=>r.count>0).slice(0,5);
    if(!ranking.length){$("equipment-ranking").textContent="尚無訓練紀錄。";return;}
    const max=ranking[0].count;
    $("equipment-ranking").innerHTML=ranking.map((r,i)=>`
        <div class="ranking-row"><span class="ranking-number">${i+1}</span>
        <div class="ranking-content"><strong>${escape(r.name)}</strong><small>${escape(r.code)}</small>
        <div class="ranking-track"><div class="ranking-bar" style="width:${r.count/max*100}%"></div></div></div>
        <span class="ranking-value">${r.count} 次</span></div>`).join("");
}

function drawCategories(model) {
    const total=model.seconds;
    let cursor=0;
    const items=model.byCategory.map((item,i)=>{
        const percent=total?item.seconds/total*100:0;
        const color=categoriesColor[i%categoriesColor.length];
        const from=cursor;cursor+=percent;
        return {...item,percent,color,segment:`${color} ${from}% ${cursor}%`};
    });
    $("category-donut").style.background=total?`conic-gradient(${items.map(i=>i.segment).join(",")})`:"#363c46";
    $("category-donut").innerHTML=`<div class="donut-center"><strong>${(total/3600).toFixed(2)}</strong><small>期間小時</small></div>`;
    $("category-legend").innerHTML=items.map(item=>`<div class="category-item">
        <span class="category-color" style="background:${item.color}"></span>
        <span>${escape(item.category)}</span><strong>${item.percent.toFixed(1)}%</strong></div>`).join("");
}

function drawTables(model) {
    $("equipment-table").innerHTML=model.ranked.map(r=>`<tr><td><strong>${escape(r.name)}</strong><br><small>${escape(r.code)}</small></td>
        <td>${escape(r.category)}</td><td>${r.count}</td><td>${(r.seconds/60).toFixed(1)}</td></tr>`).join("")||'<tr><td colspan="4">尚無器材資料</td></tr>';
    $("member-table").innerHTML=model.members.map(r=>`<tr><td>${escape(r.name)}</td><td>${escape(r.email)}</td>
        <td>${r.count}</td><td>${(r.seconds/60).toFixed(1)}</td></tr>`).join("")||'<tr><td colspan="4">尚無會員資料</td></tr>';
}

function clearReports() {
    latest=null;setExport(false);
    for(const id of ["analytics-kpi","daily-chart","equipment-ranking","category-legend","equipment-table","member-table","gf-hour-chart"])$(id).replaceChildren();
    $("category-donut").style.background="#363c46";$("category-donut").replaceChildren();
    $("gf-peak-label").textContent="暫無可顯示報表";
}

function renderAnalytics() {
    const today=dateKey(new Date());
    $("gf-report-start").max=today;$("gf-report-end").max=today;
    setPreset();
    const days=rangeDays(start,end,today);
    if(!days.length) {
        clearReports();$("gf-period-info").textContent="請選擇有效的日期區間（最多 90 日，且不可選擇未來日期）。";return;
    }
    $("gf-period-info").textContent=`${start} 至 ${end}（台灣時間，含首尾日，共 ${days.length} 日）`;
    if(Object.keys(errors).length) {
        clearReports();$("analytics-message").textContent="資料讀取失敗："+Object.values(errors).join("；");return;
    }
    if(!Object.values(ready).every(Boolean)) {
        clearReports();$("analytics-message").textContent="正在讀取雲端營運資料…";return;
    }

    latest=reportModel(data.equipment,data.users,normalizeRecords(data.records),days);
    drawKpi(latest);drawDaily(latest);drawHours(latest);drawRanking(latest);drawCategories(latest);drawTables(latest);
    const cache=Object.values(cached).some(Boolean);
    setExport(!cache && navigator.onLine);
    $("analytics-message").textContent=!navigator.onLine
        ?"裝置目前離線，資料可能過時；暫停報表匯出。"
        :cache
        ?"目前包含本機快取資料，可能尚未與雲端同步；暫停報表匯出。"
        :"雲端資料已載入｜畫面更新："+new Date().toLocaleTimeString("zh-TW",{timeZone:"Asia/Taipei",hour12:false});
}

function exportCsv(kind) {
    if(!latest||!navigator.onLine||Object.keys(errors).length||Object.values(cached).some(Boolean))return;
    // Aggregated reports deliberately exclude user names, emails, IDs,
    // and private workout_details.
    let rows;
    if(kind==="equipment"){
        rows=[["起始日期","結束日期","器材編號","器材名稱","訓練部位","完成次數","累計分鐘"],
            ...latest.ranked.map(r=>[start,end,r.code,r.name,r.category,r.count,(r.seconds/60).toFixed(1)])];
    } else {
        rows=[["台灣完成日期","完成次數","累計分鐘"],
            ...latest.daily.map(d=>[d.day,d.count,(d.seconds/60).toFixed(1)])];
    }
    const url=URL.createObjectURL(new Blob([toCsv(rows)],{type:"text/csv;charset=utf-8"}));
    const a=document.createElement("a");
    a.href=url;a.download=`GymFlow-${kind}-${start}-${end}.csv`;
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function subscribe(key,collectionName) {
    onSnapshot(collection(db,collectionName),{includeMetadataChanges:true},snapshot=>{
        data[key]=snapshot.docs.map(item=>({...item.data(),id:item.id}));
        ready[key]=true;cached[key]=snapshot.metadata.fromCache;delete errors[key];
        renderAnalytics();
    },error=>{
        errors[key]=collectionName+"："+error.message;
        renderAnalytics();
    });
}

function startAnalytics() {
    if(initialized||window.currentGymUser?.role!=="admin"||document.body.dataset.role!=="admin"||!$("analytics"))return;
    initialized=true;
    buildUI();
    subscribe("equipment","equipment");
    subscribe("users","users");
    subscribe("records","workout_records");
    window.addEventListener("online",renderAnalytics);
    window.addEventListener("offline",renderAnalytics);
    setInterval(renderAnalytics,60000);
}

window.addEventListener("gymflow-auth-ready",startAnalytics);
startAnalytics();
