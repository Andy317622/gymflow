// GymFlow 2.0 — reporting calculations, using Taiwan calendar dates.
const dateFormat = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit"
});
const hourFormat = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Taipei", hour: "2-digit", hourCycle: "h23"
});
export const categories = ["胸部", "背部", "腿部", "肩部", "自由重量", "有氧"];

export function dateKey(date) {
    const parts = dateFormat.formatToParts(date);
    const get = type => parts.find(p => p.type === type)?.value;
    return `${get("year")}-${get("month")}-${get("day")}`;
}

function dateMs(key) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return NaN;
    const ms = Date.parse(key + "T00:00:00Z");
    if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== key) return NaN;
    return ms;
}
export function shiftDate(key, days) {
    return new Date(dateMs(key) + days * 86400000).toISOString().slice(0,10);
}
export function rangeDays(start,end, today = dateKey(new Date())) {
    const from = dateMs(start), to = dateMs(end), limit = dateMs(today);
    if (!Number.isFinite(from) || !Number.isFinite(to) || from > to || to > limit) return [];
    const length = Math.round((to - from) / 86400000) + 1;
    if (length > 90) return [];
    return Array.from({length}, (_,i) => shiftDate(start,i));
}
function toDate(stamp) {
    try {
        const d = stamp?.toDate?.();
        return d instanceof Date && Number.isFinite(d.getTime()) ? d : null;
    } catch { return null; }
}
export function normalizeRecords(raw) {
    return raw.flatMap(record => {
        if (record.status !== "completed") return [];
        const start = toDate(record.startedAt), end = toDate(record.endedAt);
        if (!start || !end || start > end) return [];
        const startHour = Number(hourFormat.format(start));
        return [{...record, completionDay: dateKey(end), startHour,
            seconds: Math.floor((end.getTime() - start.getTime()) / 1000)}];
    });
}
export function reportModel(equipment, users, records, days) {
    const allowed = new Set(days);
    const selected = records.filter(r=>allowed.has(r.completionDay));
    const equipmentMap = new Map();
    const members = users.filter(user=>user.role==="member");
    const memberMap = new Map(members.map(u=>[u.id,{...u,count:0,seconds:0}]));
    const daily = days.map(day=>({day,count:0,seconds:0}));
    const dayMap = new Map(daily.map(v=>[v.day,v]));
    const hours = Array(24).fill(0);
    const byCategory = new Map(categories.map(c=>[c,0]));
    let seconds=0;
    for (const machine of equipment) {
        equipmentMap.set(machine.code,{code:machine.code,name:machine.name,category:machine.category,count:0,seconds:0});
    }
    for (const record of selected) {
        seconds+=record.seconds;
        const day=dayMap.get(record.completionDay);
        day.count++; day.seconds+=record.seconds;
        if (Number.isInteger(record.startHour) && record.startHour>=0 && record.startHour<24) hours[record.startHour]++;
        // Historical records are retained even if their equipment was removed.
        if (!equipmentMap.has(record.equipmentCode)) equipmentMap.set(record.equipmentCode,{
            code:record.equipmentCode,name:record.equipmentName,category:record.category,count:0,seconds:0
        });
        const row=equipmentMap.get(record.equipmentCode);
        row.count++; row.seconds+=record.seconds;
        byCategory.set(record.category,(byCategory.get(record.category)||0)+record.seconds);
        const member=memberMap.get(record.uid);
        if(member){member.count++;member.seconds+=record.seconds;}
    }
    const ranked=[...equipmentMap.values()].sort((a,b)=>b.count-a.count||b.seconds-a.seconds||String(a.code).localeCompare(String(b.code)));
    const busy=equipment.filter(e=>e.status==="busy").length;
    const operational=equipment.filter(e=>e.status!=="maintenance").length;
    const waiting=equipment.reduce((sum,e)=>sum+(Array.isArray(e.queue)?e.queue.length:0),0);
    return {
        selected, seconds, daily, hours, ranked,
        byCategory:[...byCategory].map(([category,seconds])=>({category,seconds})),
        members:[...memberMap.values()].sort((a,b)=>b.count-a.count||b.seconds-a.seconds),
        registered:members.length, activeMembers:new Set(selected.map(r=>r.uid)).size,
        busy,operational,waiting,checking:equipment.filter(e=>e.status==="checking_in").length
    };
}
export function csvCell(value) {
    let text=String(value??"");
    // Guard against spreadsheet formula injection from user-controlled text.
    if (/^[\s\u0000-\u001f]*[=+\-@]/.test(text)) text="'"+text;
    return '"' + text.replaceAll('"','""') + '"';
}
export function toCsv(rows) {
    return "\ufeff"+rows.map(row=>row.map(csvCell).join(",")).join("\r\n");
}
