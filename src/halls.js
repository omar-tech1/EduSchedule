import { useState } from "react";
import { Building2, Users, Search, CheckCircle2, CircleAlert, CalendarDays } from "lucide-react";

/* ------------------------------------------------------------------
   HALL DATA (real, from the college)
   Not stored in the database. Names are exactly as the college uses
   them and MUST match the `halls.name` rows (see halls-insert.sql).
   Lecture halls: capacity = benches x 10 students.
   Labs and section halls: 40 students per section.
   The big courtyard has no capacity (shows no number).
   Floor and equipment are not known yet, so nothing is shown for them.
   ------------------------------------------------------------------ */
const BENCH = 10;
const SECTION = 40;
// `departments`: which departments may use the group. null = shared by every department.
// The group -> department link lives here (the halls table has no department column).
// "المعامل" (211, 201) is assigned to تكنولوجيا التعليم: assumption, change it here if wrong.
export const HALL_GROUPS = [
  { title: "المدرجات", departments: null, halls: [["902", 6 * BENCH], ["903", 10 * BENCH], ["905", 6 * BENCH], ["906", 10 * BENCH], ["909", 16 * BENCH]] },
  { title: "المعامل", departments: ["تكنولوجيا التعليم"], halls: [["211", SECTION], ["201", SECTION]] },
  { title: "القاعات الفنية", departments: ["فنية"], halls: [["1س", SECTION], ["2س", SECTION], ["3س", SECTION], ["4س", SECTION], ["خ1", SECTION], ["خ2", SECTION], ["خ3", SECTION], ["خ4", SECTION], ["خ5", SECTION], ["خ6", SECTION], ["ساحة كبيرة بمظلات", null]] },
  { title: "قاعات الموسيقى", departments: ["موسيقى"], halls: [["406", SECTION], ["309", SECTION], ["438", SECTION]] },
  { title: "معامل الاقتصاد المنزلي", departments: ["اقتصاد منزلي"], halls: [["208", SECTION], ["216", SECTION], ["316", SECTION]] },
];
/* Halls a department can use: shared lecture halls + that department's own halls.
   No department (empty string) = every hall. */
export function hallsForDepartment(department) {
  return HALL_GROUPS
    .filter((g) => !department || !g.departments || g.departments.includes(department))
    .flatMap((g) => g.halls.map(([name]) => name));
}
export const HALL_NAMES = HALL_GROUPS.flatMap((g) => g.halls.map(([name]) => name));
export const HALL_INFO = Object.fromEntries(HALL_GROUPS.flatMap((g) => g.halls.map(([name, capacity]) => [name, capacity ? { capacity, group: g.title } : { group: g.title }])));

const DAY_ORDER = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "السبت"];

function toMin(time) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

function fmt(time) {
  const [hour, minute] = time.split(":").map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour >= 12 ? "م" : "ص"}`;
}

/* Free/busy is computed only from the existing lectures. */
function getHallState(hall, lectures, now, slot) {
  const mine = lectures.filter((l) => l.hall === hall);
  if (slot) {
    const clash = mine.find((l) => l.id !== slot.excludeId && l.day === slot.day
      && toMin(l.startTime) < toMin(slot.endTime) && toMin(l.endTime) > toMin(slot.startTime));
    return { busy: Boolean(clash), current: clash || null, next: null };
  }
  const today = mine.filter((l) => l.day === now.day);
  const current = today.find((l) => toMin(l.startTime) <= now.minutes && now.minutes < toMin(l.endTime)) || null;
  const next = today.filter((l) => toMin(l.startTime) > now.minutes).sort((a, b) => toMin(a.startTime) - toMin(b.startTime))[0] || null;
  return { busy: Boolean(current), current, next };
}

export default function HallsPanel({ halls, lectures, now, mode = "page", slot = null, selected = "", onPick }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [openHall, setOpenHall] = useState("");

  const rows = halls.map((name) => ({ name, info: HALL_INFO[name] || {}, state: getHallState(name, lectures, now, slot) }));
  const freeCount = rows.filter((r) => !r.state.busy).length;
  const totalCapacity = rows.reduce((sum, r) => sum + (r.info.capacity || 0), 0);
  const visible = rows
    .filter((r) => r.name.includes(query.trim()))
    .filter((r) => filter === "all" || (filter === "free" ? !r.state.busy : r.state.busy));
  const isPicker = mode === "picker";
  const freeWord = isPicker ? "متاح في وقت المحاضرة" : "متاح الآن";
  const busyWord = isPicker ? "محجوز في الوقت ده" : "مشغول الآن";

  return (
    <div className="halls-panel">
      {isPicker && slot && (
        <p className="halls-slot-note"><CalendarDays size={15} /> الحالة محسوبة ليوم {slot.day} من {fmt(slot.startTime)} إلى {fmt(slot.endTime)}</p>
      )}
      {now.day === "الجمعة" && !isPicker && <p className="halls-slot-note">النهارده إجازة، كل القاعات فاضية.</p>}
      <div className="halls-counters">
        <div><strong>{rows.length}</strong><span>إجمالي القاعات</span></div>
        <div className="is-free"><strong>{freeCount}</strong><span>{freeWord}</span></div>
        <div className="is-busy"><strong>{rows.length - freeCount}</strong><span>{busyWord}</span></div>
        <div><strong>{totalCapacity || "—"}</strong><span>إجمالي السعة</span></div>
      </div>
      <div className="halls-tools">
        <label className="halls-search"><Search size={16} /><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث عن قاعة" aria-label="بحث عن قاعة" /></label>
        <div className="halls-chips" role="group" aria-label="فلتر الحالة">
          {[["all", "الكل"], ["free", isPicker ? "المتاحة" : "الفاضية الآن"], ["busy", "المشغولة"]].map(([key, label]) => (
            <button type="button" key={key} className={filter === key ? "active" : ""} onClick={() => setFilter(key)}>{label}</button>
          ))}
        </div>
      </div>
      {[...HALL_GROUPS.map((g) => g.title), "أخرى"].map((title) => {
        const groupRows = visible.filter((r) => (r.info.group || "أخرى") === title);
        if (!groupRows.length) return null;
        return (
      <section key={title} className="halls-group">
      <h4 className="halls-group-title">{title}</h4>
      <div className="halls-grid">
        {groupRows.map(({ name, info, state }) => {
          const weekly = lectures.filter((l) => l.hall === name)
            .sort((a, b) => DAY_ORDER.indexOf(a.day) - DAY_ORDER.indexOf(b.day) || toMin(a.startTime) - toMin(b.startTime));
          return (
            <article key={name} className={`hall-card ${state.busy ? "busy" : "free"} ${selected === name ? "selected" : ""}`}>
              <header>
                <span className="hall-icon"><Building2 size={22} /></span>
                <h3>{name}</h3>
                <em className={`hall-pill ${state.busy ? "busy" : "free"}`}>{state.busy ? busyWord : freeWord}</em>
              </header>
              <ul className="hall-meta">
                {info.capacity && <li><Users size={15} /> السعة: <strong>{info.capacity} طالب</strong></li>}
              </ul>
              <p className="hall-now">
                {state.current
                  ? <>{isPicker ? "محجوز بـ" : "شغال الآن:"} <strong>{state.current.name}</strong> ({fmt(state.current.startTime)} – {fmt(state.current.endTime)}){state.current.doctor ? ` · ${state.current.doctor}` : ""}</>
                  : state.next ? <>المحاضرة الجاية النهارده: <strong>{state.next.name}</strong> الساعة {fmt(state.next.startTime)}</>
                    : isPicker ? "مفيش محاضرات في الوقت ده." : "مفيش محاضرات تانية النهارده."}
              </p>
              <footer>
                <button type="button" className="secondary-button" onClick={() => setOpenHall(openHall === name ? "" : name)}>
                  <CalendarDays size={15} /> {openHall === name ? "إخفاء الجدول" : "عرض جدول القاعة"}
                </button>
                {isPicker && <button type="button" className="primary-button" disabled={state.busy} onClick={() => onPick(name)}>
                  <CheckCircle2 size={15} /> {selected === name ? "المختارة" : "اختيار"}
                </button>}
              </footer>
              {openHall === name && (
                <ul className="hall-weekly">
                  {weekly.length ? weekly.map((l) => <li key={l.id}>{l.day} · {fmt(l.startTime)} – {fmt(l.endTime)} · {l.name}</li>) : <li>مفيش محاضرات في القاعة دي.</li>}
                </ul>
              )}
            </article>
          );
        })}
      </div>
      </section>
        );
      })}
      {!visible.length && <p className="halls-empty">مفيش قاعات مطابقة.</p>}
    </div>
  );
}
