// Stages 10–14: private daily plans + read-only analysis of completed records.
import {db} from "./firebase-config.js";
import {collection, doc, onSnapshot, setDoc, deleteDoc, serverTimestamp}
    from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";
import {dateKey, shiftDay, monday} from "./weekly-workout-model.js";
import {CATEGORIES,validPlan,compareWeek,equipmentProgress,periodReport} from "./training-insights-model.js";
const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const fmt=n=>n.toLocaleString("zh-TW",{maximumFractionDigits:2});
const now=()=>dateKey(new Date());
let uid,records=[],week=monday(now()),recordsReady=false,details=new Map(),detailsReady=false,detailState="";
let plans=new Map(),planReady=false,planState="課表讀取中…",planConfirmed=false,editing=null,dirty=false,saving=false;
let tab="plan",periodMode="month",period=now().slice(0,7),selectedCode="";
const short=d=>d.slice(5).replace("-","/");
const minutes=s=>fmt(s/60);
function status(t){$("gf-plan-message").textContent=t;}
function build(){
    const root=document.createElement("section");
    root.id="gf-training-insights";
    root.innerHTML=`
      <div class="gf-insights-heading"><h3>訓練管理</h3><span>課表與成果</span></div>
      <div class="gf-insight-tabs" role="group" aria-label="訓練管理功能">
        <button type="button" data-insight-tab="plan" aria-pressed="true">每週課表</button>
        <button type="button" data-insight-tab="progress" aria-pressed="false">成長紀錄</button>
        <button type="button" data-insight-tab="reports" aria-pressed="false">月／年報表</button>
      </div>
      <div id="gf-insight-plan">
        <p class="gf-insight-state" id="gf-plan-state" role="status"></p>
        <div id="gf-plan-summary" class="gf-insight-kpis"></div>
        <div id="gf-plan-days"></div>
        <form id="gf-plan-editor" hidden>
          <h4 id="gf-plan-editor-title"></h4>
          <fieldset id="gf-plan-fields"><legend>訓練部位（可複選）</legend>
            <div class="gf-plan-cats">${CATEGORIES.map(c=>`<label><input type="checkbox" value="${c}" name="category"> ${c}</label>`).join("")}</div>
            <label class="gf-plan-length">預計器材使用分鐘數（0 代表不設定）<input id="gf-plan-minutes" type="number" min="0" max="600" step="1" required inputmode="numeric" value="0"></label>
          </fieldset>
          <div class="gf-plan-actions"><button class="primary" type="submit" id="gf-plan-save">儲存課表</button><button type="button" id="gf-plan-cancel">取消</button><button type="button" id="gf-plan-delete">移除當日課表</button></div>
        </form>
        <p id="gf-plan-message" role="status"></p>
        <div id="gf-plan-advice" class="gf-insight-advice"></div>
      </div>
      <div id="gf-insight-progress" hidden>
        <p id="gf-progress-state" class="gf-insight-state" role="status"></p>
        <label class="gf-insight-label">器材 <select id="gf-progress-equipment" aria-label="選擇器材"></select></label>
        <div id="gf-progress-kpis" class="gf-insight-kpis"></div>
        <div id="gf-progress-chart"></div>
        <p class="gf-insight-note">僅比較同一器材、自行填寫的最大單組重量；不代表估計最大肌力。不同器材不直接比較。</p>
      </div>
      <div id="gf-insight-reports" hidden>
        <p id="gf-report-state" class="gf-insight-state" role="status"></p>
        <div class="gf-report-controls">
          <label>期間 <select id="gf-report-mode"><option value="month">月報表</option><option value="year">年報表</option></select></label>
          <label id="gf-report-month-label">月份 <input id="gf-report-month" type="month"></label>
          <label id="gf-report-year-label" hidden>年度 <input id="gf-report-year" type="number" min="1900" max="${now().slice(0,4)}" step="1"></label>
        </div>
        <div id="gf-report-kpis" class="gf-insight-kpis"></div>
        <div id="gf-report-chart"></div>
        <p class="gf-insight-note">報表依台灣完成日期分類；有氧距離與重訓量只統計已填寫的詳細資料。</p>
      </div>`;
    const chartTitle=document.querySelector("#records .gf-week-category-title");
    chartTitle.before(root);
    const link=document.createElement("link");link.rel="stylesheet";link.href="css/training-insights.css";document.head.append(link);
    $("gf-report-month").value=period;$("gf-report-month").max=now().slice(0,7);$("gf-report-year").value=now().slice(0,4);
    root.querySelector(".gf-insight-tabs").addEventListener("click",e=>{
        const target=e.target.closest("[data-insight-tab]");if(!target)return;
        if(target.dataset.insightTab!==tab&&!canLeaveEditor())return;
        tab=target.dataset.insightTab;
        root.querySelectorAll("[data-insight-tab]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.insightTab===tab)));
        ["plan","progress","reports"].forEach(name=>$("gf-insight-"+name).hidden=name!==tab);
        render();
    });
    $("gf-plan-days").addEventListener("click",e=>{const b=e.target.closest("[data-plan-date]");if(b)openEditor(b.dataset.planDate);});
    $("gf-plan-editor").addEventListener("input",()=>{dirty=true;});
    $("gf-plan-editor").addEventListener("submit",savePlan);
    $("gf-plan-cancel").onclick=()=>{canLeaveEditor();};
    $("gf-plan-delete").onclick=removePlan;
    $("gf-progress-equipment").onchange=e=>{selectedCode=e.target.value;renderProgress();};
    $("gf-report-mode").onchange=e=>{
        periodMode=e.target.value;period=periodMode==="year"?$("gf-report-year").value:$("gf-report-month").value;
        $("gf-report-month-label").hidden=periodMode==="year";$("gf-report-year-label").hidden=periodMode==="month";renderReport();
    };
    $("gf-report-month").onchange=e=>{period=e.target.value;renderReport();};
    $("gf-report-year").onchange=e=>{period=e.target.value;renderReport();};
}
const kpis=items=>items.map(([n,l])=>`<div><strong>${esc(n)}</strong><small>${esc(l)}</small></div>`).join("");
function closeEditor(){editing=null;dirty=false;$("gf-plan-editor").hidden=true;}
export function canLeaveEditor(prompt=true){
    if(saving) return false;
    if(editing&&dirty&&(!prompt||!window.confirm("尚未儲存課表，確定離開？")))return false;
    if(editing)closeEditor();
    return true;
}
function openEditor(date){
    if(!planReady||!planConfirmed||saving||compareWeek(records,plans,week).days.every(d=>d.date!==date)) return;
    if(!canLeaveEditor())return;
    editing=date;dirty=false;
    const p=plans.get(date);
    $("gf-plan-editor-title").textContent=date+" 課表";
    $("gf-plan-fields").querySelectorAll("input[name=category]").forEach(i=>i.checked=!!p?.categories?.includes(i.value));
    $("gf-plan-minutes").value=p?.minutes??0;
    $("gf-plan-delete").disabled=!p;
    $("gf-plan-editor").hidden=false;status("");
    $("gf-plan-editor").scrollIntoView({behavior:"smooth",block:"nearest"});
}
function lock(active){
    saving=active;
    $("gf-plan-fields").disabled=active;
    for(const id of ["gf-plan-save","gf-plan-cancel","gf-plan-delete"])$(id).disabled=active||(id==="gf-plan-delete"&&!plans.has(editing));
}
async function savePlan(e){
    e.preventDefault();if(!editing||saving||!planReady||!planConfirmed||!navigator.onLine){status("目前無法儲存，請確認已同步並連線。");return;}
    const categories=[...$("gf-plan-fields").querySelectorAll("input[name=category]:checked")].map(x=>x.value);
    const raw=$("gf-plan-minutes").value;
    const payload={categories,minutes:Number(raw)};
    if(raw===""||!validPlan(payload)){status("請選至少一個部位，分鐘數須為 0–600 的整數。");return;}
    const date=editing;lock(true);status("正在儲存…");
    try{await setDoc(doc(db,"users",uid,"workout_plans",date),{...payload,updatedAt:serverTimestamp()});closeEditor();status("課表已儲存。");}
    catch(e){status(e.code==="permission-denied"?"課表權限尚未啟用。請更新 Firebase Rules。":"課表儲存失敗，請重試。");}
    finally{lock(false);renderPlan();}
}
async function removePlan(){
    if(!editing||saving||!planConfirmed||!navigator.onLine||!plans.has(editing))return;
    if(!window.confirm("移除這一天的課表？實際訓練紀錄不會刪除。"))return;
    const date=editing;lock(true);
    try{await deleteDoc(doc(db,"users",uid,"workout_plans",date));closeEditor();status("已移除當日課表。");}
    catch(e){status("課表移除失敗，請確認權限與網路。");}
    finally{lock(false);renderPlan();}
}
function renderPlan(){
    if(!uid)return;
    $("gf-plan-state").textContent=planState;
    const summary=compareWeek(records,plans,week);
    const both=recordsReady&&planReady;
    const display=planReady;
    $("gf-plan-summary").innerHTML=kpis([[display?summary.plannedDays:"—","計畫天數"],[both?`${summary.completedDays}/${summary.plannedDays}`:"—","符合課表天數"],[both&&summary.total?Math.round(summary.matched/summary.total*100)+"%":"—","部位達成率"]]);
    $("gf-plan-days").innerHTML=summary.days.map((d,i)=>{
        const future=d.date>now();const matched=both&&d.planned.length>0&&d.remaining.length===0;
        const parts=d.planned.map(c=>`<span class="gf-plan-chip ${both&&d.matched.includes(c)?"is-met":""}">${both&&d.matched.includes(c)?"✓ ":""}${esc(c)}</span>`).join("");
        return `<article class="gf-plan-day"><div><strong>週${"一二三四五六日"[i]} · ${short(d.date)}</strong>
          <div class="gf-plan-parts">${!display?"—":parts||"未安排"}</div><small>${recordsReady?"實際 "+d.count+" 次 · "+minutes(d.seconds)+" 分":"實際 —"}${display&&d.targetMinutes?" / 計畫 "+d.targetMinutes+" 分"+(recordsReady?"（"+Math.round(d.seconds/60-d.targetMinutes)+" 分差）":""):""}</small></div>
          <div class="gf-plan-day-actions"><span class="${matched?"is-met":""}">${!both?"—":matched?"部位已符合":future?"尚未到日期":d.planned.length?"尚有未符合部位":"自由安排"}</span><button type="button" data-plan-date="${d.date}" ${!planConfirmed||saving?"disabled":""}>${d.planned.length?"編輯":"安排"}</button></div></article>`;
    }).join("");
    const today=summary.days.find(d=>d.date===now());
    let advice;
    if(!both)advice="待課表與完成紀錄同步後，顯示個人化提示。";
    else if(!today)advice="正在瀏覽其他週次，返回本週可查看今日安排。";
    else if(today.remaining.length)advice="今日課表尚未符合："+today.remaining.join("、")+"。可前往器材中心查看空閒狀態，是否繼續由你決定。";
    else if(today.planned.length)advice="今日預定部位已有對應完成紀錄，可查看成果或按照個人情況休息。";
    else advice="今天沒有設定課表。可安排想記錄的訓練部位，或保持彈性。";
    const actualAdvice=recordsReady&&summary.days.some(d=>d.count>0)?`所選週已有 ${summary.days.filter(d=>d.count>0).length} 天器材完成紀錄。`:"";
    const lastWeek=monday(shiftDay(now(),-7)), lastEnd=shiftDay(lastWeek,6);
    const previous=records.filter(r=>r.completionDay>=lastWeek&&r.completionDay<=lastEnd);
    const previousCats=new Set(previous.map(r=>r.category));
    const historical=recordsReady&&today?.planned.length&&previous.length
        ? today.planned.filter(c=>!previousCats.has(c)) : [];
    const historyText=historical.length
        ? "今日安排中，上週未有完成紀錄的部位："+historical.join("、")+"。這只代表系統紀錄差異，不代表必須增加訓練。":"";

    $("gf-plan-advice").innerHTML=`<h4>智慧訓練提示</h4><p>${esc(advice)} ${esc(actualAdvice)} ${esc(historyText)}</p><div><a href="#equipment">查看器材</a><a href="#assistant">前往訓練助理</a></div><small>依既有課表及完成紀錄自動比對；非醫療或訓練強度建議。</small>`;
    if(editing&&!planConfirmed&&!saving){closeEditor();status("連線狀態已變更，重新同步後再編輯。");}
}
function rows(data,metric,label,suffix){
    const max=Math.max(1,...data.map(metric));
    return data.map((p,i)=>`<div class="gf-insight-bar"><span>${esc(label(p,i))}</span><div><i style="width:${metric(p)/max*100}%"></i></div><strong>${fmt(metric(p))} ${suffix}</strong></div>`).join("");
}
function renderProgress(){
    $("gf-progress-state").textContent=!recordsReady?"等待完成紀錄":detailsReady?detailState:"等待詳細紀錄： "+detailState;
    const list=recordsReady&&detailsReady?equipmentProgress(records,details):[];
    if(!list.some(e=>e.code===selectedCode))selectedCode=list[0]?.code||"";
    const select=$("gf-progress-equipment");
    select.innerHTML=list.map(e=>`<option value="${esc(e.code)}">${esc(e.name)} (${esc(e.code)})</option>`).join("");
    select.value=selectedCode;select.disabled=!list.length;
    const item=list.find(e=>e.code===selectedCode);
    $("gf-progress-kpis").innerHTML=item?kpis([[fmt(item.best.maxWeight)+" kg","歷史最高單組重量"],[fmt(item.latest.maxWeight)+" kg","最近單組最高重量"],[item.points.length,"已填寫紀錄次數"]]):"";
    $("gf-progress-chart").innerHTML=item?`<h4>最近 8 筆 · 單組最高重量</h4>${rows(item.points.slice(-8),p=>p.maxWeight,p=>short(p.date),"kg")}<h4>最近 8 筆 · 總外加訓練量</h4>${rows(item.points.slice(-8),p=>p.volume,p=>short(p.date),"kg")}<p class="gf-insight-note">歷史最高紀錄日期：${item.best.date}</p>`:"<p class=gf-insight-empty>補充重訓重量與次數後，即可看見同一器材的歷史紀錄。</p>";
}
function renderReport(){
    $("gf-report-state").textContent=recordsReady?(detailsReady?detailState:"完成紀錄可用；詳細資料尚未載入。"):"等待完成紀錄…";
    const report=recordsReady?periodReport(records,detailsReady?details:new Map(),period,now()):null;
    if(!report){$("gf-report-kpis").replaceChildren();$("gf-report-chart").textContent=recordsReady?"請選擇有效且非未來的月份／年度。":"";return;}
    const v=report.totals;
    $("gf-report-kpis").innerHTML=kpis([[v.days,"訓練天數"],[v.count,"器材完成次數"],[minutes(v.seconds),"總分鐘"],[detailsReady?fmt(v.sets):"—","重訓組數"],[detailsReady?fmt(v.volume)+" kg":"—","外加訓練量"],[detailsReady&&v.distanceEntries?fmt(v.distance)+" km":"—","有氧距離"]]);
    $("gf-report-chart").innerHTML=`<h4>${esc(period)} · 訓練時間分布</h4>${rows(report.buckets,p=>+(p.seconds/60).toFixed(1),p=>p.label,"分")}<p class="gf-insight-note">${detailsReady?"已補充詳細紀錄："+v.logged+"/"+v.count:"詳細紀錄尚未可用"}</p>`;
}
function render(){if(!uid)return;renderPlan();if(tab==="progress")renderProgress();if(tab==="reports")renderReport();}
export function updateRecords(input,selectedWeek,ready){records=input;week=selectedWeek;recordsReady=ready;render();}
export function updateDetails(snapshot){details=snapshot.details;detailsReady=snapshot.ready;detailState=snapshot.state||"";render();}
export function startInsights(memberUid){
    if(uid||!memberUid)return;
    uid=memberUid;build();render();
    onSnapshot(collection(db,"users",uid,"workout_plans"),{includeMetadataChanges:true},s=>{
        plans=new Map(s.docs.map(x=>[x.id,x.data()]).filter(([key,p])=>/^\d{4}-\d{2}-\d{2}$/.test(key)&&validPlan(p)));
        planReady=true;planConfirmed=!s.metadata.fromCache&&!s.metadata.hasPendingWrites;
        planState=s.metadata.fromCache?"目前為快取資料，待同步後可編輯。":s.metadata.hasPendingWrites?"正在同步課表…":"課表已同步";
        renderPlan();
    },e=>{plans.clear();planReady=false;planConfirmed=false;planState=e.code==="permission-denied"?"課表尚未啟用：請發布新版 Firebase Rules。":"課表讀取失敗，請重新整理。";renderPlan();});
}
