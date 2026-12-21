// Taiwan calendar, Monday through Sunday. Record attribution follows completion time.
const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit"
});
export function dateKey(date) {
    const parts = Object.fromEntries(fmt.formatToParts(date).map(p => [p.type,p.value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
}
export function shiftDay(key, n) {
    const d = new Date(key + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0,10);
}
export function monday(key) {
    const day = new Date(key + "T00:00:00Z").getUTCDay();
    return shiftDay(key, -(day + 6) % 7);
}
export function normalize(raw) {
    return raw.flatMap(r => {
        if (r.status !== "completed") return [];
        const start = r.startedAt?.toMillis?.(), end = r.endedAt?.toMillis?.();
        if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return [];
        return [{...r, completionDay: dateKey(new Date(end)), seconds: Math.floor((end-start)/1000)}];
    });
}
export function summarize(records, start) {
    const days = Array.from({length:7}, (_,i)=>({date:shiftDay(start,i),count:0,seconds:0}));
    const map = new Map(days.map(day=>[day.date,day]));
    const selected = records.filter(r=>map.has(r.completionDay));
    const categories = new Map();
    for (const r of selected) {
        const d=map.get(r.completionDay); d.count++; d.seconds+=r.seconds;
        const cat=r.category || "其他";
        categories.set(cat,(categories.get(cat)||0)+r.seconds);
    }
    return {days, records:selected, count:selected.length,
        activeDays:days.filter(d=>d.count>0).length,
        seconds:days.reduce((sum,d)=>sum+d.seconds,0), categories};
}
