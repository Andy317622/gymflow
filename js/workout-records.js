// GymFlow — weekly member workout journal. Original transaction unchanged.
import { db } from "./firebase-config.js";
import { collection, doc, query, where, onSnapshot, serverTimestamp }
    from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";
import { dateKey, shiftDay, monday, normalize, summarize } from "./weekly-workout-model.js";

const $ = id => document.getElementById(id);
const esc = v => String(v ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const today = () => dateKey(new Date());
const currentWeek = () => monday(today());
const min = seconds => (seconds/60).toLocaleString("zh-TW",{maximumFractionDigits:1});
const short = key => key.slice(5).replace("-","/");
const clock = stamp => stamp.toDate().toLocaleTimeString("zh-TW",{timeZone:"Asia/Taipei",hour:"2-digit",minute:"2-digit",hour12:false});
let insights=null;
let records=[], week=currentWeek(), day=null, ready=false, initialized=false, detailUI=null, sourceState="正在讀取雲端紀錄…";

export function saveWorkoutRecord(
    transaction,
    machine,
    uid
) {

    if (
        machine.active !== uid ||
        machine.status !== "busy" ||
        !machine.startedAt
    ) {
        throw new Error("無效的訓練紀錄");
    }

    const recordId =
        machine.code + "-" +
        Math.floor(machine.startedAt.toMillis());

    const reference = doc(
        db,
        "workout_records",
        recordId
    );

    transaction.set(reference, {

        uid: uid,

        equipmentCode: machine.code,

        equipmentName: machine.name,

        category: machine.category,

        startedAt: machine.startedAt,

        endedAt: serverTimestamp(),

        status: "completed"

    });

}


function buildUI() {
    if ($("records")) return;
    const section=document.createElement("section");
    section.id="records";
    section.className="panel";
    section.innerHTML=`
      <div class="gf-week-head"><div><h2>我的訓練紀錄</h2><p>每週訓練進度與運動歷程</p></div><a href="#assistant">安排訓練 →</a></div>
      <div class="gf-week-period">
        <button id="gf-week-prev" aria-label="上一週" type="button">‹</button>
        <div><strong id="gf-week-range"></strong><small id="gf-week-label"></small></div>
        <button id="gf-week-next" aria-label="下一週" type="button">›</button>
      </div>
      <div class="gf-week-toolbar"><button type="button" id="gf-week-today">回到本週</button><span id="gf-week-status" role="status"></span></div>
      <div id="record-stats" class="record-stats"></div>
      <div class="gf-week-calendar">
        <div class="gf-week-subhead"><h3>每日訓練</h3><button type="button" id="gf-week-all">整週紀錄</button></div>
        <div id="gf-week-days" class="gf-week-days"></div>
        <p id="gf-week-compare" class="muted"></p>
      </div>
      <h3 class="gf-week-category-title">所選週次 · 部位分布</h3>
      <div id="record-chart" class="record-chart"></div>
      <div class="record-list-heading">
        <h3 id="gf-week-history-title">訓練明細</h3>
        <select id="record-filter" aria-label="訓練部位">
            <option value="all">全部部位</option>
            <option>胸部</option><option>背部</option><option>腿部</option><option>肩部</option><option>自由重量</option><option>有氧</option><option>其他</option>
        </select>
      </div>
      <div id="record-list"></div>`;
    document.querySelector("main").append(section);
    const nav=document.querySelector("nav");
    if(nav && !nav.querySelector('a[href="#records"]')){
        const a=document.createElement("a"); a.href="#records"; a.textContent="紀錄"; nav.append(a);
    }
    for(const href of ["css/records.css","css/weekly-workout.css"]){
        const link=document.createElement("link"); link.rel="stylesheet"; link.href=href; document.head.append(link);
    }
    $("gf-week-prev").onclick=()=>changeWeek(shiftDay(week,-7));
    $("gf-week-next").onclick=()=>changeWeek(shiftDay(week,7));
    $("gf-week-today").onclick=()=>changeWeek(currentWeek());
    $("gf-week-all").onclick=()=>{day=null; render();};
    $("record-filter").onchange=render;
    $("gf-week-days").addEventListener("click",e=>{
        const b=e.target.closest("button[data-day]");
        if(!b) return;
        day=day===b.dataset.day?null:b.dataset.day;
        render();
        // Restore keyboard focus after days are rebuilt.
        $("gf-week-days").querySelector(`[data-day="${b.dataset.day}"]`)?.focus({preventScroll:true});
    });
    const quick=document.querySelector("#home .gf-quick-actions");
    if(quick && !quick.querySelector('a[href="#records"]')){
        const a=document.createElement("a"); a.className="gf-action"; a.href="#records"; a.id="gf-home-workout-week"; a.textContent="我的訓練紀錄"; quick.append(a);
    }
}
function changeWeek(next){
    if(next>currentWeek() || next===week) return;
    if(insights && !insights.canLeaveEditor()) return;
    if(detailUI && !detailUI.requestWeekChange()) return;
    week=next; day=null; $("record-filter").value="all"; render();
}
function render(){
    const report=summarize(records,week), prev=summarize(records,shiftDay(week,-7));
    const isCurrent=week===currentWeek();
    const homeLink=$("gf-home-workout-week");
    if(homeLink){
        const current=summarize(records,currentWeek());
        homeLink.textContent=ready?`本週紀錄 · ${current.activeDays} 天 · ${min(current.seconds)} 分`:"我的訓練紀錄";
    }
    $("gf-week-range").textContent=`${week.replaceAll("-","/")} – ${shiftDay(week,6).replaceAll("-","/")}`;
    $("gf-week-label").textContent=isCurrent?"本週 · 週一至週日":"歷史週次 · 週一至週日";
    $("gf-week-next").disabled=week>=currentWeek();
    $("gf-week-today").disabled=isCurrent;
    $("gf-week-status").textContent=sourceState;
    $("record-stats").innerHTML=[
        [report.activeDays,"訓練天數 / 7"],[report.count,"器材完成次數"],[min(report.seconds),"總分鐘"]
    ].map(([value,label])=>`<div class="record-stat"><strong>${ready?value:"—"}</strong><small>${label}</small></div>`).join("");
    const max=Math.max(1,...report.days.map(d=>d.seconds));
    $("gf-week-days").innerHTML=report.days.map((d,i)=>{
        const label="一二三四五六日"[i];
        return `<button type="button" data-day="${d.date}" aria-pressed="${day===d.date}" class="${d.date===today()?"is-today":""}" aria-label="${d.date} 週${label}，${ready?d.count+" 次": "尚未載入"}">
            <span>週${label}</span><strong>${short(d.date)}</strong>
            <span class="gf-day-plot"><i style="height:${ready&&d.count?Math.max(5,d.seconds/max*100):0}%"></i></span>
            <small>${ready?d.count+" 次":"—"}</small>
        </button>`;
    }).join("");
    $("gf-week-all").setAttribute("aria-pressed",String(day===null));
    const delta=report.seconds-prev.seconds;
    $("gf-week-compare").textContent=!ready?"正在讀取每週統計":isCurrent?"本週尚未結束；下方僅顯示目前完成紀錄。":`較前一週：${delta===0?"訓練時間相同":(delta>0?"增加 ":"減少 ")+min(Math.abs(delta))+" 分鐘"}`;
    $("record-chart").innerHTML=!ready?"—":report.categories.size===0?"所選週次尚未有完成紀錄。":[...report.categories].sort((a,b)=>b[1]-a[1]).map(([cat,seconds])=>`<div class="record-chart-row"><span>${esc(cat)}</span><div class="record-bar-track"><div class="record-bar" style="width:${report.seconds?seconds/report.seconds*100:0}%"></div></div><small>${min(seconds)} min</small></div>`).join("");
    const filter=$("record-filter").value;
    $("gf-week-history-title").textContent=day?`${short(day)} 訓練明細`:"整週訓練明細";
    const selected=report.records.filter(r=>(!day||r.completionDay===day)&&(filter==="all"||(r.category||"其他")===filter));
    let last=null;
    $("record-list").innerHTML=!ready?`<div class="records-empty">${esc(sourceState)}</div>`:selected.length?selected.map(r=>{
        const heading=last===r.completionDay?"":`<h4 class="gf-workout-day">${r.completionDay.replaceAll("-","/")}</h4>`;
        last=r.completionDay;
        const seconds=r.seconds;
        return heading+`<article class="workout-card" data-gf-record-id="${esc(r.id)}">
            <div class="workout-card-header"><div class="workout-name"><h3>${esc(r.equipmentName)}</h3><small>${esc(r.equipmentCode)} · ${esc(r.category)}</small></div><strong class="workout-duration">${Math.floor(seconds/60)} 分 ${seconds%60} 秒</strong></div>
            <p class="muted">開始 ${dateKey(r.startedAt.toDate())} ${clock(r.startedAt)} · 完成 ${clock(r.endedAt)}</p>
            <span class="available">✓ 已完成訓練</span></article>`;
    }).join(""):'<div class="records-empty">此期間沒有符合條件的訓練。<br><a href="#equipment">探索器材</a></div>';
    detailUI?.renderDetails(report.records);
    insights?.updateRecords(records,week,ready);
}
function startRecords(){
    if(initialized || !window.currentGymUser || document.body.dataset.role!=="member") return;
    initialized=true;
    const uid=window.currentGymUser.uid;
    buildUI(); render();
    window.addEventListener("gymflow-details-updated",()=>{
        if(detailUI && insights) insights.updateDetails(detailUI.getDetailSnapshot());
    });
    import("./training-insights.js").then(module=>{
        module.startInsights(uid); insights=module;
        if(detailUI) insights.updateDetails(detailUI.getDetailSnapshot());
        render();
    }).catch(error=>console.warn("[GymFlow] 課表及進階分析未啟用",error));
    import("./workout-details.js").then(module=>{
        module.startWorkoutDetails(uid); detailUI=module;
        insights?.updateDetails(module.getDetailSnapshot()); render();
    }).catch(error=>console.warn("[GymFlow] 詳細紀錄未啟用",error));
    onSnapshot(query(collection(db,"workout_records"),where("uid","==",uid)),{includeMetadataChanges:true},snapshot=>{
        records=normalize(snapshot.docs.map(item=>({...item.data(),id:item.id}))).sort((a,b)=>b.endedAt.toMillis()-a.endedAt.toMillis());
        ready=true;
        sourceState=snapshot.metadata.fromCache?"快取資料，尚未確認同步":snapshot.metadata.hasPendingWrites?"正在同步…":"已同步 · 台灣時間";
        render();
    },error=>{
        console.error(error); ready=false; records=[]; sourceState="訓練紀錄讀取失敗，請重新整理"; render();
    });
    // Follow the current week when the app is resumed after a date change.
    let lastCurrent=currentWeek();
    document.addEventListener("visibilitychange",()=>{
        if(document.hidden) return;
        const next=currentWeek();
        if(week===lastCurrent && next!==lastCurrent && (!insights||insights.canLeaveEditor(false)) && (!detailUI||detailUI.requestWeekChange(false))){
            week=next; day=null;
        }
        lastCurrent=next; render();
    });
}
window.addEventListener("gymflow-auth-ready",startRecords);
startRecords();
