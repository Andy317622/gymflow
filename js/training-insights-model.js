import {shiftDay} from "./weekly-workout-model.js";
export const CATEGORIES=["胸部","背部","腿部","肩部","自由重量","有氧"];
const validSets=sets=>Array.isArray(sets)&&sets.length>0&&sets.length<=10&&sets.every(s=>Number.isFinite(s?.weightKg)&&s.weightKg>=0&&s.weightKg<=1000&&Number.isInteger(s.reps)&&s.reps>=1&&s.reps<=1000);
export function validPlan(p) {
    return p && Array.isArray(p.categories) && p.categories.length>=1 && p.categories.length<=6 &&
        new Set(p.categories).size===p.categories.length && p.categories.every(c=>CATEGORIES.includes(c)) &&
        Number.isInteger(p.minutes) && p.minutes>=0 && p.minutes<=600;
}
export function compareWeek(records, plans, monday){
    const days=Array.from({length:7},(_,i)=>{
        const date=shiftDay(monday,i);
        const plan=plans.get(date);
        const actual=records.filter(r=>r.completionDay===date);
        const actualCats=new Set(actual.map(r=>r.category));
        const seconds=actual.reduce((a,r)=>a+r.seconds,0);
        const planned=validPlan(plan)?plan.categories:[];
        const matched=planned.filter(c=>actualCats.has(c));
        return {date, planned, matched, remaining:planned.filter(c=>!actualCats.has(c)),
            targetMinutes:validPlan(plan)?plan.minutes:0, seconds, count:actual.length};
    });
    const total=days.reduce((a,d)=>a+d.planned.length,0);
    const matched=days.reduce((a,d)=>a+d.matched.length,0);
    return {days,total,matched,plannedDays:days.filter(d=>d.planned.length).length,
        completedDays:days.filter(d=>d.planned.length&&d.remaining.length===0).length};
}
export function totals(records,details){
    const v={count:records.length,days:new Set(records.map(r=>r.completionDay)).size,
        seconds:0,sets:0,volume:0,distance:0,logged:0,distanceEntries:0};
    for(const r of records){
        v.seconds+=r.seconds;
        const d=details.get(r.id);
        if(r.category!=="有氧"&&d?.kind==="strength"&&validSets(d.sets)){
            v.logged++; v.sets+=d.sets.length;
            v.volume+=d.sets.reduce((a,s)=>a+s.weightKg*s.reps,0);
        } else if(r.category==="有氧"&&d?.kind==="cardio"){
            v.logged++;
            if(Number.isFinite(d.distanceKm)&&d.distanceKm>=0&&d.distanceKm<=1000){
                v.distance+=d.distanceKm; v.distanceEntries++;
            }
        }
    }
    return v;
}
export function equipmentProgress(records,details){
    const map=new Map();
    for(const r of records){
        const d=details.get(r.id);
        if(!r.equipmentCode||r.category==="有氧"||d?.kind!=="strength"||!validSets(d.sets)) continue;
        const entry=map.get(r.equipmentCode)||{code:r.equipmentCode,name:r.equipmentName||r.equipmentCode,points:[]};
        entry.points.push({id:r.id,date:r.completionDay,time:r.endedAt.toMillis(),
            maxWeight:Math.max(...d.sets.map(s=>s.weightKg)),volume:d.sets.reduce((a,s)=>a+s.weightKg*s.reps,0)});
        map.set(r.equipmentCode,entry);
    }
    for(const e of map.values()){
        e.points.sort((a,b)=>a.time-b.time||String(a.id).localeCompare(String(b.id)));
        e.best=e.points.reduce((best,p)=>p.maxWeight>best.maxWeight?p:best,e.points[0]);
        e.latest=e.points.at(-1);
    }
    return [...map.values()].sort((a,b)=>b.latest.time-a.latest.time);
}
export function periodReport(records,details,period,today){
    if(!/^\d{4}(-(?:0[1-9]|1[0-2]))?$/.test(period)||period>today.slice(0,period.length)) return null;
    const year=period.length===4;
    const selected=records.filter(r=>r.completionDay.startsWith(period)&&r.completionDay<=today);
    const buckets=year?Array.from({length:12},(_,i)=>({key:period+"-"+String(i+1).padStart(2,"0"),label:(i+1)+"月"})):
        Array.from({length:Math.ceil(new Date(Date.UTC(+period.slice(0,4),+period.slice(5),0)).getUTCDate()/7)},(_,i)=>({key:i,label:`${i*7+1}–${Math.min(i*7+7,new Date(Date.UTC(+period.slice(0,4),+period.slice(5),0)).getUTCDate())}日`}));
    return {totals:totals(selected,details),buckets:buckets.map(b=>({...b,
        ...totals(selected.filter(r=>year?r.completionDay.startsWith(b.key):Math.floor((+r.completionDay.slice(8)-1)/7)===b.key),details)}))};
}
