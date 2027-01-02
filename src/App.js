
import { Fragment, useEffect, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import {
  LayoutDashboard,
  CalendarDays,
  Search,
  Plus,
  Clock,
  MapPin,
  GraduationCap,
  Users,
  X,
  Printer,
  Moon,
  Sun,
  FileSpreadsheet,
  Trash2,
  Menu,
  CircleAlert,
  CheckCircle2,
  Pencil,
  Monitor,
  Palette,
  ChefHat,
  Music,
  Building2,
  Download,
  UserRound,
  TriangleAlert,
  LogOut,
} from "lucide-react";
import HallsPanel, { HALL_NAMES, hallsForDepartment } from "./halls";
import "./index.css";
import "./v3.css";
import "./preview-home.css";
import { pushSupported, subscribeStudent, syncStudentSubscription, notifyScheduleChange } from "./push";

const supabaseUrl = process.env.REACT_APP_SUPABASE_URL;
const supabaseKey = process.env.REACT_APP_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error("Supabase environment variables are missing.");
}

const supabase = createClient(supabaseUrl, supabaseKey);

/* Signature credit: "by Omar Mohamed" with a heart, linking to the portfolio.
   Rendered at the foot of the welcome screen and the student portal. */
function Credit({ className = "" }) {
  return (
    <p className={`app-credit${className ? ` ${className}` : ""}`}>
      <a
        className="app-credit-link"
        href="https://omar-tech1.github.io/my-portfolio/"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="by Omar Mohamed — Omar Mohamed's portfolio"
      >
        <span className="app-credit-by">by</span>
        <span className="app-credit-name">Omar Mohamed</span>
        <span className="app-credit-heart" aria-hidden="true">
          <svg viewBox="0 0 24 24" focusable="false">
            <defs>
              <linearGradient id="appCreditHeart" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#3fdc86" />
                <stop offset=".55" stopColor="#a9d97a" />
                <stop offset="1" stopColor="#e8c46a" />
              </linearGradient>
            </defs>
            <path
              fill="url(#appCreditHeart)"
              d="M12 20.6c-.35 0-.7-.13-.96-.38C6.9 16.2 4 13.4 4 9.95 4 7.24 6.06 5.2 8.72 5.2c1.5 0 2.9.68 3.78 1.8.88-1.12 2.28-1.8 3.78-1.8 2.66 0 4.72 2.04 4.72 4.75 0 3.45-2.9 6.25-7.04 10.27-.26.25-.61.38-.96.38z"
            />
          </svg>
        </span>
      </a>
      <span className="app-credit-copy">© جميع الحقوق محفوظة لكلية التربية النوعية</span>
    </p>
  );
}

function PageCredit({ darkMode }) {
  return (
    <div className={`page-credit${darkMode ? " dark-mode" : ""}`} dir="rtl">
      <Credit />
    </div>
  );
}

const DAYS = [
  "الأحد",
  "الاثنين",
  "الثلاثاء",
  "الأربعاء",
  "الخميس",
  "السبت",
];

const DEPARTMENTS = [
  "تكنولوجيا التعليم",
  "فنية",
  "اقتصاد منزلي",
  "موسيقى",
];

// One icon + colour per department (department picker). Unknown names fall back to GraduationCap.
const DEPARTMENT_STYLE = {
  "تكنولوجيا التعليم": { Icon: Monitor, tone: "tone-blue" },
  "فنية": { Icon: Palette, tone: "tone-orange" },
  "اقتصاد منزلي": { Icon: ChefHat, tone: "tone-rose" },
  "موسيقى": { Icon: Music, tone: "tone-violet" },
};

const STUDY_YEARS = ["الأولى", "الثانية", "الثالثة", "الرابعة"];
const SCHEDULE_DAYS = DAYS.filter((day) => day !== "الجمعة");
const SCHEDULE_SLOTS = ["08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00"];

const EMPTY_FORM = {
  name: "",
  doctor: "",
  assistant: "",
  department: "تكنولوجيا التعليم",
  studyYear: "الأولى",
  hall: HALL_NAMES[0],
  day: "الأحد",
  startTime: "08:00",
  endTime: "10:00",
};

/* A lecture row keeps every name in one string, for example
   "ا.م.د/ سعد حسن – م/ محمد عماد". These helpers read that string apart so the schedule can
   show who is the professor and who is the معيد, and so the same person written two ways
   counts once. Nothing here changes what is stored. */
const INSTRUCTOR_SEPARATOR = " – ";
const INSTRUCTOR_SPLIT = /\s*[–—]\s*|\s+-\s+/;
const ASSISTANT_MARK = /^\s*(?:م\s*[\/\.]|معيد)\s*/;
const PROFESSOR_MARK = /^\s*(?:(?:أ|ا|إ)\s*[\/\.]?\s*م\s*[\/\.]?\s*د|(?:أ|ا|إ)\s*[\/\.]\s*د|د\s*[\/\.])\s*[\/\.]?\s*/;

function instructorName(part) {
  const mark = part.match(ASSISTANT_MARK) || part.match(PROFESSOR_MARK);
  return (mark ? part.slice(mark[0].length) : part).trim() || part.trim();
}

function personKey(name) {
  return String(name || "")
    .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/[^\u0621-\u064A\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseInstructor(raw) {
  const text = String(raw || "").replace(/\u00a0/g, " ").trim();
  const parts = text.split(INSTRUCTOR_SPLIT)
    .map((part) => part.trim())
    .filter((part) => part && !/^[-–—]+$/.test(part));
  const people = parts.map((part) => ({
    label: part,
    name: instructorName(part),
    role: ASSISTANT_MARK.test(part) ? "assistant" : "professor",
  }));
  const professors = people.filter((person) => person.role === "professor");
  const assistants = people.filter((person) => person.role === "assistant");
  const main = professors.length
    ? professors.map((person) => person.label).join(" و ")
    : assistants.length
      ? assistants.map((person) => person.name).join(" و ")
      : "عضو هيئة التدريس";
  const assistantLine = professors.length && assistants.length
    ? `معيد: ${assistants.map((person) => person.name).join(" و ")}`
    : "";
  return {
    people,
    professors,
    assistants,
    main,
    assistantLine,
    onlyAssistant: !professors.length && assistants.length > 0,
  };
}

function buildInstructor(professor, assistant) {
  const lead = String(professor || "").trim();
  const helper = String(assistant || "").trim().replace(ASSISTANT_MARK, "").trim();
  if (!helper) return lead;
  return lead ? `${lead}${INSTRUCTOR_SEPARATOR}م/ ${helper}` : `م/ ${helper}`;
}

function sharedPersonBetween(first, second) {
  const keys = new Set(parseInstructor(first).people.map((person) => personKey(person.name)));
  return parseInstructor(second).people.find((person) => keys.has(personKey(person.name))) || null;
}

function personOptions(list) {
  const seen = new Map();
  list.forEach((lecture) => parseInstructor(lecture.doctor).people.forEach((person) => {
    const key = personKey(person.name);
    if (key && !seen.has(key)) seen.set(key, person.name);
  }));
  return [...seen.entries()].map(([key, name]) => ({ key, name })).sort((a, b) => a.name.localeCompare(b.name, "ar"));
}

function lectureHasPerson(lecture, key) {
  return parseInstructor(lecture.doctor).people.some((person) => personKey(person.name) === key);
}

/* The schedule shows the professor as the course name and the معيد on a smaller line under it.
   A course that only has a معيد keeps his name with a small tag. */
function InstructorLines({ raw }) {
  const view = parseInstructor(raw);
  return (
    <>
      <span>{view.main}</span>
      {view.assistantLine && <span className="lecture-assistant">{view.assistantLine}</span>}
      {view.onlyAssistant && <em className="lecture-role-tag">معيد</em>}
    </>
  );
}

function InstructorInline({ raw }) {
  const view = parseInstructor(raw);
  const extra = view.assistantLine ? ` · ${view.assistantLine}` : (view.onlyAssistant ? " · معيد" : "");
  return <>{view.main}{extra}</>;
}

function mapDbLecture(row) {
  return {
    id: row.id,
    name: row.title,
    doctor: row.instructor || "",
    department: row.departments?.name || "تكنولوجيا التعليم",
    studyYear: row.study_year || "",
    hall: row.halls?.name || "",
    day: row.day_of_week || "الأحد",
    startTime: String(row.start_time || "09:00").slice(0, 5),
    endTime: String(row.end_time || "11:00").slice(0, 5),
  };
}

async function getNamedRowId(table, name) {
  const { data, error } = await supabase
    .from(table).select("id,name").eq("name", name).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("REFERENCE_NOT_FOUND");
  return data.id;
}

async function toDbLecture(lecture) {
  const [department_id, hall_id] = await Promise.all([
    getNamedRowId("departments", lecture.department),
    getNamedRowId("halls", lecture.hall),
  ]);
  return {
    title: lecture.name.trim(),
    instructor: buildInstructor(lecture.doctor, lecture.assistant),
    department_id,
    study_year: lecture.studyYear,
    hall_id,
    day_of_week: lecture.day,
    start_time: lecture.startTime,
    end_time: lecture.endTime,
  };
}

function formatTime(time) {
  const [hour, minute] = time.split(":").map(Number);
  const period = hour >= 12 ? "م" : "ص";
  const displayHour = hour % 12 || 12;
  return `${displayHour}:${String(minute).padStart(2, "0")} ${period}`;
}

function timeToMinutes(time) {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
}

function timesOverlap(first, second) {
  return timeToMinutes(first.startTime) < timeToMinutes(second.endTime)
    && timeToMinutes(first.endTime) > timeToMinutes(second.startTime);
}

function getSchedulePlacement(lecture) {
  const startOffset = timeToMinutes(lecture.startTime) - (8 * 60);
  const duration = timeToMinutes(lecture.endTime) - timeToMinutes(lecture.startTime);
  const column = Math.max(0, Math.floor(startOffset / 60));
  const span = Math.max(1, Math.ceil(((startOffset % 60) + duration) / 60));
  return {
    gridColumn: `${column + 1} / span ${span}`,
    marginInlineStart: `${(startOffset % 60) / 60 * 100}%`,
  };
}


const JS_DAY_TO_ARABIC = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const STUDENT_CHOICE_KEY = "eduschedule-student-choice";

function loadStudentChoice() {
  try {
    const saved = JSON.parse(localStorage.getItem(STUDENT_CHOICE_KEY) || "null");
    if (saved && DEPARTMENTS.includes(saved.department) && STUDY_YEARS.includes(saved.year)) return saved;
  } catch (error) { /* ignore broken saved value */ }
  return null;
}

function getNowInfo(date = new Date()) {
  return { day: JS_DAY_TO_ARABIC[date.getDay()], minutes: date.getHours() * 60 + date.getMinutes() };
}

function getLectureStatus(lecture, now) {
  if (lecture.day !== now.day) return "";
  const start = timeToMinutes(lecture.startTime);
  const end = timeToMinutes(lecture.endTime);
  if (now.minutes >= start && now.minutes < end) return "now";
  return "";
}

function findNextLecture(lectures, now) {
  const dayIndex = JS_DAY_TO_ARABIC.indexOf(now.day);
  let best = null;
  lectures.forEach((lecture) => {
    const index = JS_DAY_TO_ARABIC.indexOf(lecture.day);
    const distance = ((index - dayIndex + 7) % 7) * 1440 + timeToMinutes(lecture.startTime) - now.minutes;
    if (distance > 0 && (!best || distance < best.distance)) best = { lecture, distance };
  });
  return best?.lecture || null;
}

function matchesStudentQuery(lecture, query) {
  const q = query.trim().toLowerCase();
  return !q || [lecture.name, lecture.doctor, lecture.hall].some((v) => (v || "").toLowerCase().includes(q));
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildIcs(lectures, title) {
  const codes = { "الأحد": "SU", "الاثنين": "MO", "الثلاثاء": "TU", "الأربعاء": "WE", "الخميس": "TH", "السبت": "SA" };
  const offsets = { "الأحد": 0, "الاثنين": 1, "الثلاثاء": 2, "الأربعاء": 3, "الخميس": 4, "السبت": 6 };
  const now = new Date();
  const sunday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
  const pad = (n) => String(n).padStart(2, "0");
  const stamp = (date, time) => `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}T${time.replace(":", "")}00`;
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//EduSchedule//AR", "CALSCALE:GREGORIAN", `X-WR-CALNAME:${title}`];
  lectures.forEach((lecture) => {
    const date = new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + (offsets[lecture.day] ?? 0));
    lines.push("BEGIN:VEVENT", `UID:${lecture.id}@eduschedule`, `DTSTAMP:${stamp(now, "00:00")}`,
      `DTSTART;TZID=Africa/Cairo:${stamp(date, lecture.startTime)}`, `DTEND;TZID=Africa/Cairo:${stamp(date, lecture.endTime)}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${codes[lecture.day] || "SU"}`, `SUMMARY:${lecture.name}`,
      `LOCATION:${lecture.hall}`, `DESCRIPTION:${lecture.doctor || ""}`, "END:VEVENT");
  });
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

async function exportScheduleImage(lectures, title) {
  // Draws the same timetable grid the student sees on screen (days as rows, hours across).
  try { if (document.fonts?.load) { await document.fonts.load("bold 16px Cairo"); await document.fonts.load("12px Cairo"); await document.fonts.ready; } } catch (fontError) { /* ignore */ }
  const font = (size, weight = "") => `${weight} ${size}px Cairo, Tahoma, sans-serif`.trim();
  const slots = SCHEDULE_SLOTS.length;
  const startHour = 8;
  const width = 1500;
  const labelW = 110;
  const gridLeft = 20;
  const gridRight = width - 20;
  const colW = (gridRight - gridLeft - labelW) / slots;
  const headerH = 40;
  const laneH = 84;
  const titleH = 84;
  const layoutDay = (items) => {
    const sorted = [...items].sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
    const laneEnds = [];
    const placed = sorted.map((lecture) => {
      const start = timeToMinutes(lecture.startTime);
      let lane = laneEnds.findIndex((end) => end <= start);
      if (lane === -1) { lane = laneEnds.length; laneEnds.push(0); }
      laneEnds[lane] = timeToMinutes(lecture.endTime);
      return { lecture, lane };
    });
    return { placed, lanes: Math.max(1, laneEnds.length) };
  };
  const days = SCHEDULE_DAYS.map((day) => ({ day, ...layoutDay(lectures.filter((item) => item.day === day)) }));
  const height = titleH + headerH + days.reduce((sum, d) => sum + d.lanes * laneH + 8, 0) + 24;
  const canvas = document.createElement("canvas");
  canvas.width = width * 2; canvas.height = height * 2;
  const ctx = canvas.getContext("2d");
  ctx.scale(2, 2);
  ctx.direction = "rtl"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, width, height);
  ctx.textAlign = "right";
  ctx.fillStyle = "#214738"; ctx.font = font(28, "bold"); ctx.fillText(title, gridRight, titleH / 2);
  ctx.textAlign = "center";
  const top = titleH;
  const roundRect = (x, y, w, h, r, fill, stroke) => {
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
  };
  const fit = (text, maxWidth) => {
    let value = text;
    if (ctx.measureText(value).width <= maxWidth) return value;
    while (value.length > 1 && ctx.measureText(`${value}…`).width > maxWidth) value = value.slice(0, -1);
    return `${value}…`;
  };
  const wrap = (text, maxWidth, maxLines) => {
    const words = String(text).split(/\s+/);
    const lines = [];
    let line = "";
    words.forEach((word) => {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width <= maxWidth || !line) line = test; else { lines.push(line); line = word; }
    });
    if (line) lines.push(line);
    if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = fit(`${lines[maxLines - 1]}…`, maxWidth); }
    return lines.map((l) => fit(l, maxWidth));
  };
  // Header row
  ctx.fillStyle = "#214738"; ctx.fillRect(gridLeft, top, gridRight - gridLeft, headerH);
  ctx.fillStyle = "#ffffff"; ctx.font = font(15, "bold");
  ctx.fillText("اليوم / الوقت", gridRight - labelW / 2, top + headerH / 2);
  SCHEDULE_SLOTS.slice(0, slots).forEach((slot, index) => {
    ctx.fillText(formatTime(slot), gridRight - labelW - colW * index - colW / 2, top + headerH / 2);
  });
  // Day rows
  let y = top + headerH;
  days.forEach((d, dayIndex) => {
    const rowH = d.lanes * laneH + 8;
    ctx.fillStyle = "#ffffff"; ctx.fillRect(gridLeft, y, gridRight - gridLeft - labelW, rowH);
    ctx.fillStyle = "#315c49"; ctx.fillRect(gridRight - labelW, y, labelW, rowH);
    ctx.fillStyle = "#ffffff"; ctx.font = font(18, "bold");
    ctx.fillText(d.day, gridRight - labelW / 2, y + rowH / 2);
    ctx.strokeStyle = "#e1e8e0"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(gridLeft, y + rowH); ctx.lineTo(gridRight, y + rowH); ctx.stroke();
    d.placed.forEach(({ lecture, lane }, cardIndex) => {
      const startOffset = Math.max(0, timeToMinutes(lecture.startTime) - startHour * 60);
      const duration = Math.max(30, timeToMinutes(lecture.endTime) - timeToMinutes(lecture.startTime));
      const right = gridRight - labelW - (startOffset / 60) * colW - 2;
      const w = Math.min((duration / 60) * colW - 4, right - gridLeft);
      const x = right - w;
      const cy = y + 4 + lane * laneH;
      const alt = (cardIndex + 1) % 3 === 0;
      roundRect(x, cy, w, laneH - 8, 9, alt ? "#fdf0df" : "#e6f0e3", alt ? "#f2d8b4" : "#c8ddc4");
      const cx = x + w / 2;
      const textW = w - 12;
      ctx.fillStyle = "#2d5544"; ctx.font = font(14, "bold");
      const nameLines = wrap(lecture.name, textW, 2);
      const lineH = 17;
      const total = nameLines.length + 2;
      let ty = cy + (laneH - 8) / 2 - ((total - 1) * lineH) / 2 + (nameLines.length > 1 ? -1 : 0);
      nameLines.forEach((line) => { ctx.fillText(line, cx, ty); ty += lineH; });
      ctx.fillStyle = "#6f8277"; ctx.font = font(12);
      ctx.fillText(fit(parseInstructor(lecture.doctor).main, textW), cx, ty); ty += lineH - 1;
      ctx.fillText(fit(lecture.hall || "", textW), cx, ty);
    });
    y += rowH;
  });
  canvas.toBlob((blob) => blob && downloadBlob(blob, "schedule.png"), "image/png");
}

function getSafeErrorMessage(error, action) {
  const code = error?.code;
  const details = `${error?.message || ""} ${error?.details || ""}`;
  if (code === "23P01" || details.includes("HALL_TIME_CONFLICT")) return "المدرج محجوز بالفعل في هذا اليوم والوقت. اختر وقتًا أو مدرجًا آخر.";
  if (details.includes("DOCTOR_TIME_CONFLICT")) return "الدكتور مرتبط بمحاضرة أخرى في هذا اليوم والوقت.";
  if (details.includes("COHORT_TIME_CONFLICT")) return "هذه الفرقة لديها محاضرة أخرى في هذا اليوم والوقت.";
  if (code === "42501") return "ليس لديك صلاحية لتنفيذ هذا الإجراء.";
  if (details.includes("REFERENCE_NOT_FOUND")) return "القسم أو المدرج المختار غير متاح. حدّث الصفحة وحاول مرة أخرى.";
  return `تعذر ${action}. حاول مرة أخرى.`;
}

/* ---------- Loading states ---------- */
/* Placeholder blocks are sized to the elements they stand in for, so the
   layout does not move when the real content lands. Colours come from the
   theme, so light and dark mode both work without extra rules. */

function Spinner({ size = 18 }) {
  return <span className="btn-spinner" style={{ width: size, height: size }} aria-hidden="true" />;
}

function Sk({ w, h, style, className = "" }) {
  const box = { ...style };
  if (w !== undefined) box.width = typeof w === "number" ? `${w}px` : w;
  if (h !== undefined) box.height = typeof h === "number" ? `${h}px` : h;
  return <span className={`sk ${className}`} style={box} aria-hidden="true" />;
}

/* Welcome screen shape, shown while the session is checked. */
function BootSkeleton({ darkMode }) {
  return (
    <div className={`welcome-screen welcome-v3 is-booting ${darkMode ? "dark-mode" : ""}`} dir="rtl"
      style={{ "--cover": `url(${process.env.PUBLIC_URL}/college-cover.webp)` }}>
      <main className="welcome-panel" aria-busy="true">
        <header className="welcome-brand">
          <img src={`${process.env.PUBLIC_URL}/college-logo.jpg`} alt="" />
          <div>
            <strong>EduSchedule</strong>
            <span>كلية التربية النوعية</span>
          </div>
        </header>
        <div className="welcome-intro">
          <Sk w={172} h={33} style={{ borderRadius: 999 }} />
          <Sk w="88%" h={100} style={{ marginTop: 20, borderRadius: 12 }} />
          <Sk w="94%" h={30} style={{ marginTop: 14 }} />
          <Sk w="72%" h={30} style={{ marginTop: 1 }} />
        </div>
        <div className="entry-cards">
          {[0, 1].map((i) => (
            <div className="entry-card" key={i}>
              <Sk w={48} h={48} style={{ borderRadius: 14 }} />
              <Sk w="46%" h={20} style={{ marginTop: 10 }} />
              <Sk w="76%" h={14} style={{ marginTop: 10 }} />
              <Sk w="34%" h={15} style={{ marginTop: 30 }} />
            </div>
          ))}
        </div>
        <div className="welcome-stats">
          {[0, 1, 2].map((i) => (
            <div key={i}>
              <Sk w={46} h={29} style={{ marginInline: "auto" }} />
              <Sk w={64} h={13} style={{ marginTop: 8, marginInline: "auto" }} />
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

/* Student portal: the timetable card the visitor is waiting for. */
function StudentResultsSkeleton() {
  return (
    <section className="student-results" aria-busy="true">
      <div className="student-results-heading">
        <div>
          <Sk w={240} h={15} />
          <Sk w={66} h={11} style={{ marginTop: 9 }} />
        </div>
      </div>
      <div className="student-tools">
        <div className="student-search"><Sk w="100%" h={15} /></div>
        <div className="student-now-next">
          <div className="now-card"><Sk w={40} h={10} /><Sk w="70%" h={15} style={{ marginTop: 8 }} /><Sk w="48%" h={10} style={{ marginTop: 7 }} /></div>
          <div className="next-card"><Sk w={40} h={10} /><Sk w="58%" h={15} style={{ marginTop: 8 }} /><Sk w="44%" h={10} style={{ marginTop: 7 }} /></div>
        </div>
      </div>
      <div className="student-schedule-wrap">
        <div className="student-schedule-desktop">
          <div className="student-schedule-grid">
            <div className="student-schedule-corner">اليوم / الوقت</div>
            {SCHEDULE_SLOTS.map((slot) => <div className="student-schedule-day" key={slot}>{formatTime(slot)}</div>)}
            {SCHEDULE_DAYS.map((day) => (
              <Fragment key={day}>
                <div className="student-schedule-day student-schedule-row-label">{day}</div>
                <div className="student-schedule-track">
                  <Sk className="sk-lecture" style={{ gridColumn: "2 / span 2" }} />
                  <Sk className="sk-lecture" style={{ gridColumn: "8 / span 2" }} />
                </div>
              </Fragment>
            ))}
          </div>
        </div>
        <div className="student-schedule-mobile">
          {SCHEDULE_DAYS.map((day) => (
            <article className="student-day-card" key={day}>
              <header>{day}</header>
              <div className="student-day-list">
                {[0, 1].map((i) => (
                  <div className="student-day-lecture" key={i}>
                    <Sk w={94} h={12} />
                    <div><Sk w="56%" h={12} /><Sk w="38%" h={10} style={{ marginTop: 7 }} /></div>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
        <section className="student-extras">
          <div className="free-rooms">
            <h4>القاعات الفاضية دلوقتي</h4>
            <ul>{[0, 1, 2].map((i) => <li key={i}><Sk w={62} h={11} /><Sk w={38} h={11} /></li>)}</ul>
          </div>
          <div className="doctor-schedule">
            <h4>جدول دكتور</h4>
            <Sk w="100%" h={40} style={{ marginTop: 4 }} />
          </div>
        </section>
      </div>
    </section>
  );
}

/* Admin dashboard: the four stat cards. */
function StatsSkeleton() {
  const tiles = [
    { tone: "purple", Icon: CalendarDays },
    { tone: "blue", Icon: GraduationCap },
    { tone: "green", Icon: MapPin },
    { tone: "orange", Icon: Users },
  ];
  return (
    <section className="stats-grid" aria-busy="true">
      {tiles.map(({ tone, Icon }, index) => (
        <article className="stat-card" key={index}>
          <div className={`stat-icon ${tone}`}><Icon size={23} /></div>
          <div className="stat-text" style={{ flex: 1 }}>
            <Sk w="72%" h={20} />
            <Sk w="45%" h={40} style={{ margin: "3px 0" }} />
            <Sk w="80%" h={15} />
          </div>
        </article>
      ))}
    </section>
  );
}

/* Admin dashboard: today's lectures and the hall board. */
function DashColumnsSkeleton({ nowDay, halls }) {
  return (
    <div className="dash-columns" aria-busy="true">
      <section className="dash-card">
        <h3><Clock size={18} /> محاضرات النهارده ({nowDay})</h3>
        <ul className="dash-list">
          {[0, 1, 2].map((i) => (
            <li key={i}>
              <Sk w={78} h={12} />
              <div><Sk w="55%" h={13} /><Sk w="74%" h={11} style={{ marginTop: 7 }} /></div>
            </li>
          ))}
        </ul>
      </section>
      <section className="dash-card">
        <h3><Building2 size={18} /> حالة المدرجات الآن</h3>
        <ul className="dash-halls">
          {halls.map((hall) => (
            <li key={hall}>{hall}<Sk w={52} h={18} style={{ borderRadius: 999 }} /></li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/* Admin timetable: the grid itself, with its real day and hour labels. */
function ScheduleSkeleton({ halls }) {
  return (
    <>
      <div className="student-tools admin-now-next" aria-busy="true">
        <div className="student-now-next">
          <div className="now-card"><Sk w={40} h={10} /><Sk w="70%" h={15} style={{ marginTop: 8 }} /><Sk w="48%" h={10} style={{ marginTop: 7 }} /></div>
          <div className="next-card"><Sk w={40} h={10} /><Sk w="58%" h={15} style={{ marginTop: 8 }} /><Sk w="44%" h={10} style={{ marginTop: 7 }} /></div>
        </div>
      </div>
      <div className="admin-schedule-view">
        <div className="admin-schedule-desktop">
          <div className="admin-schedule-grid">
            <div className="admin-schedule-corner">اليوم / الوقت</div>
            {SCHEDULE_SLOTS.map((slot) => <div className="admin-schedule-header" key={slot}>{formatTime(slot)}</div>)}
            {SCHEDULE_DAYS.map((day) => (
              <Fragment key={day}>
                <div className="admin-schedule-day-label">{day}</div>
                {SCHEDULE_SLOTS.map((slot) => (
                  <div className="admin-schedule-cell" key={day + slot}>
                    {(slot === "09:00" || slot === "13:00") && <Sk className="sk-lecture-admin" />}
                  </div>
                ))}
              </Fragment>
            ))}
          </div>
        </div>
        <div className="admin-schedule-mobile">
          {SCHEDULE_DAYS.map((day) => (
            <article className="admin-day-card" key={day}>
              <header>{day}</header>
              <div className="admin-day-list">
                {[0, 1].map((i) => (
                  <div className="admin-day-lecture" key={i}>
                    <Sk w={94} h={12} />
                    <div><Sk w="56%" h={12} /><Sk w="38%" h={10} style={{ marginTop: 7 }} /></div>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      </div>
      <section className="student-extras admin-extras" aria-busy="true">
        <div className="free-rooms">
          <h4>القاعات الفاضية دلوقتي</h4>
          <ul>{halls.map((hall) => <li key={hall}>{hall}<Sk w={52} h={11} /></li>)}</ul>
        </div>
        <div className="doctor-schedule">
          <h4>جدول دكتور</h4>
          <Sk w="100%" h={40} style={{ marginTop: 4 }} />
        </div>
      </section>
      <footer className="table-footer">
        <Sk w={140} h={12} />
        <Sk w={170} h={12} />
      </footer>
    </>
  );
}

/* Halls page: counters and the hall cards. */
function HallsSkeleton({ halls }) {
  return (
    <div className="halls-panel" aria-busy="true">
      <div className="halls-counters">
        {[0, 1, 2, 3].map((i) => (
          <div key={i}>
            <Sk w={44} h={26} style={{ marginInline: "auto" }} />
            <Sk w={76} h={11} style={{ marginTop: 7, marginInline: "auto" }} />
          </div>
        ))}
      </div>
      <div className="halls-tools">
        <div className="halls-search"><Sk w="100%" h={15} /></div>
      </div>
      <section className="halls-group">
        <h4 className="halls-group-title"><Sk w={90} h={14} /></h4>
        <div className="halls-grid">
          {halls.map((hall) => (
            <article className="hall-card" key={hall}>
              <header>
                <span className="hall-icon"><Building2 size={22} /></span>
                <div style={{ flex: 1 }}><Sk w={56} h={17} /></div>
                <Sk w={72} h={20} style={{ borderRadius: 999 }} />
              </header>
              <Sk w="52%" h={13} />
              <Sk w="82%" h={13} />
              <div style={{ display: "flex", gap: 8 }}>
                <Sk w={152} h={34} style={{ borderRadius: 10 }} />
                <Sk w={96} h={34} style={{ borderRadius: 10 }} />
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

/* Doctors page: one card per member of staff. */
function DoctorsSkeleton() {
  return (
    <div className="doctors-grid" aria-busy="true">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <article className="doctor-card" key={i}>
          <header>
            <span className="hall-icon"><UserRound size={20} /></span>
            <div style={{ flex: 1 }}><Sk w="52%" h={17} /></div>
            <Sk w={74} h={20} style={{ borderRadius: 999 }} />
          </header>
          <Sk w="46%" h={13} style={{ margin: "10px 0 0" }} />
          {[0, 1, 2, 3, 4].map((j) => <Sk key={j} w={`${72 - j * 9}%`} h={12} style={{ marginTop: 8 }} />)}
        </article>
      ))}
    </div>
  );
}

function App() {
  const [lectures, setLectures] = useState([]);
  const [session, setSession] = useState(null);
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [dataLoading, setDataLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("الكل");
  const [dayFilter, setDayFilter] = useState("الكل");
  const [activePage, setActivePage] = useState("نظرة عامة");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notice, setNotice] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [lectureToDelete, setLectureToDelete] = useState(null);
  const [showStudentPortal, setShowStudentPortal] = useState(false);
  const [pushState, setPushState] = useState("idle");
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem("eduschedule-theme") !== "light");
  const [studentDepartment, setStudentDepartment] = useState(() => loadStudentChoice()?.department || DEPARTMENTS[0]);
  const [studentYear, setStudentYear] = useState(() => loadStudentChoice()?.year || STUDY_YEARS[0]);
  const [allLectures, setAllLectures] = useState([]);
  const [studentQuery, setStudentQuery] = useState("");
  const [doctorChoice, setDoctorChoice] = useState("");
  const [nowInfo, setNowInfo] = useState(() => getNowInfo());
  /* The intro hands off to this page inside a frame; make sure it always starts at its
     very top instead of inheriting a restored scroll position. */
  useEffect(() => {
    if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";
    window.scrollTo(0, 0);
  }, []);
  useEffect(() => {
    const timer = setInterval(() => setNowInfo(getNowInfo()), 60000);
    return () => clearInterval(timer);
  }, []);
  const [studentLectures, setStudentLectures] = useState([]);
  const [studentLoading, setStudentLoading] = useState(false);
  const [studentSearched, setStudentSearched] = useState(false);
  const [studentError, setStudentError] = useState("");
  const [adminDepartmentChoice, setAdminDepartmentChoice] = useState("");
  const [adminYearChoice, setAdminYearChoice] = useState("");
  const [showHallPicker, setShowHallPicker] = useState(false);
  const [formBusy, setFormBusy] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  // Two admin types: department head (app_metadata.department, role not admin) = locked to one department;
  // dean / vice dean (app_metadata.role === "admin") = all four departments.
  const accountRole = session?.user?.app_metadata?.role;
  const accountDept = session?.user?.app_metadata?.department || "";
  const headDepartment = accountRole !== "admin" && DEPARTMENTS.includes(accountDept) ? accountDept : "";
  const HALLS = hallsForDepartment(headDepartment || adminDepartmentChoice);
  const modalRef = useRef(null);
  const sidebarRef = useRef(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setDataLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  /* Coming back to a schedule you already opted into should never need a second click:
     Chrome can drop a push subscription on its own, and a send that found the old
     endpoint dead prunes its row. Re-check quietly and put both back. It never asks
     for permission again, and it does nothing at all for a student who never opted in. */
  useEffect(() => {
    if (!pushSupported() || !studentSearched || !studentLectures.length) return undefined;
    let cancelled = false;
    syncStudentSubscription(supabase, studentDepartment, studentYear).then((result) => {
      if (cancelled) return;
      if (result.ok) setPushState("on");
      else if (result.reason === "denied") setPushState("denied");
      else if (result.reason === "unsupported") setPushState("unsupported");
      else if (result.reason === "error" || result.reason === "store") setPushState("error");
    });
    return () => { cancelled = true; };
  }, [studentSearched, studentDepartment, studentYear, studentLectures.length]);

  useEffect(() => {
    const scopedDepartment = headDepartment;
    if (scopedDepartment) {
      setAdminDepartmentChoice(scopedDepartment);
      setDepartmentFilter(scopedDepartment);
    }
  }, [session]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key !== "Escape") return;
      if (showHallPicker) setShowHallPicker(false);
      else if (showForm) closeForm();
      else if (lectureToDelete) setLectureToDelete(null);
      else if (mobileMenuOpen) setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    if (showForm) requestAnimationFrame(() => modalRef.current?.focus());
    if (mobileMenuOpen) requestAnimationFrame(() => sidebarRef.current?.querySelector("button")?.focus());
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showForm, showHallPicker, lectureToDelete, mobileMenuOpen]); // closeForm is recreated with current form state

  function trapFocus(event) {
    if (event.key !== "Tab") return;
    const focusable = [...event.currentTarget.querySelectorAll("button:not([disabled]), input:not([disabled]), select:not([disabled]), [href]")];
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  useEffect(() => {
    if (!session) {
      setLectures([]);
      return;
    }
    let active = true;
    setDataLoading(true);
    supabase.from("lectures")
      .select("id,title,instructor,day_of_week,start_time,end_time,study_year,departments(name),halls(name)")
      .order("day_of_week").order("start_time")
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setNotice({ type: "error", message: getSafeErrorMessage(error, "تحميل المحاضرات") });
        else setLectures((data || []).map(mapDbLecture));
        setDataLoading(false);
      });
    return () => { active = false; };
  }, [session]);

  async function signIn(event) {
    event.preventDefault();
    setAuthBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: authEmail, password: authPassword });
    if (error) setNotice({ type: "error", message: "تعذر تسجيل الدخول. راجع البريد الإلكتروني وكلمة المرور." });
    setAuthBusy(false);
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) setNotice({ type: "error", message: "تعذر تسجيل الخروج. حاول مرة أخرى." });
  }

  async function handleLogout() {
    await signOut();
    setAdminDepartmentChoice("");
    setAdminYearChoice("");
    setActivePage("نظرة عامة");
    setMobileMenuOpen(false);
  }

  async function loadStudentSchedule(event) {
    event.preventDefault();
    setStudentLoading(true);
    setStudentError("");
    setStudentSearched(true);
    setStudentQuery("");
    try { localStorage.setItem(STUDENT_CHOICE_KEY, JSON.stringify({ department: studentDepartment, year: studentYear })); } catch (storageError) { /* ignore */ }
    supabase.from("lectures")
      .select("id,title,instructor,day_of_week,start_time,end_time,study_year,departments(name),halls(name)")
      .then(({ data: everything, error: everythingError }) => {
        if (!everythingError) setAllLectures((everything || []).map(mapDbLecture));
      });
    const { data, error } = await supabase
      .from("lectures")
      .select("id,title,instructor,day_of_week,start_time,end_time,study_year,departments!inner(name),halls(name)")
      .eq("study_year", studentYear)
      .eq("departments.name", studentDepartment)
      .order("day_of_week")
      .order("start_time");
    if (error) {
      setStudentError("تعذر تحميل الجدول الآن. حاول مرة أخرى.");
      setStudentLectures([]);
    } else {
      setStudentLectures((data || []).map(mapDbLecture).sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || a.startTime.localeCompare(b.startTime)));
    }
    setStudentLoading(false);
  }

  function validateLecture(candidate, excludedId = null) {
    if (!String(candidate.doctor || "").trim() && !String(candidate.assistant || "").trim()) {
      return "اكتب اسم الدكتور أو اسم المعيد.";
    }
    const start = timeToMinutes(candidate.startTime);
    const end = timeToMinutes(candidate.endTime);
    if (start < 8 * 60 || end > 18 * 60 || end <= start) {
      return "يجب أن يكون وقت المحاضرة بين 08:00 و18:00 وأن تكون النهاية بعد البداية.";
    }

    const overlaps = lectures.filter((lecture) => lecture.id !== excludedId && lecture.day === candidate.day && timesOverlap(lecture, candidate));
    const hallConflict = overlaps.find((lecture) => lecture.hall === candidate.hall);
    if (hallConflict) return `${candidate.hall} محجوز بالفعل من ${formatTime(hallConflict.startTime)} إلى ${formatTime(hallConflict.endTime)}.`;
    const candidateNames = buildInstructor(candidate.doctor, candidate.assistant);
    const personConflict = overlaps.find((lecture) => lecture.doctor.trim() && sharedPersonBetween(candidateNames, lecture.doctor));
    if (personConflict) return "عضو هيئة التدريس مرتبط بمحاضرة أخرى في نفس الوقت.";
    const cohortConflict = overlaps.find((lecture) => lecture.department === candidate.department && lecture.studyYear === candidate.studyYear);
    if (cohortConflict) return "هذه الفرقة لديها محاضرة أخرى في نفس الوقت.";
    return "";
  }

  function getSuggestedForm(overrides = {}) {
    const candidate = {
      ...EMPTY_FORM,
      department: adminDepartmentChoice || session?.user?.app_metadata?.department || EMPTY_FORM.department,
      studyYear: adminYearChoice || EMPTY_FORM.studyYear,
      ...overrides,
    };
    const availableHall = HALLS.find((hall) => !lectures.some((lecture) => lecture.id !== editingId && lecture.day === candidate.day && lecture.hall === hall && timesOverlap(lecture, candidate)));
    return { ...candidate, hall: availableHall || candidate.hall };
  }

  function updateForm(event) {
    const { name, value } = event.target;
    setForm((previous) => {
      const next = { ...previous, [name]: value };
      if (["day", "startTime", "endTime"].includes(name)) {
        const availableHall = HALLS.find((hall) => !lectures.some((lecture) => lecture.id !== editingId && lecture.day === next.day && lecture.hall === hall && timesOverlap(lecture, next)));
        if (availableHall) next.hall = availableHall;
      }
      return next;
    });
  }

  function closeForm() {
    setShowForm(false);
    setForm(getSuggestedForm());
    setEditingId(null);
  }

  async function addLecture(event) {
    event.preventDefault();
    setNotice(null);
    const validationError = validateLecture(form);
    if (validationError) {
      setNotice({ type: "error", message: validationError });
      return;
    }

    setFormBusy(true);
    try {
      const scoped = session?.user?.app_metadata?.department;
      const payload = await toDbLecture(scoped && session.user.app_metadata.role !== "admin" ? { ...form, department: scoped } : form);
      const { data, error } = await supabase.from("lectures").insert(payload)
        .select("id,title,instructor,day_of_week,start_time,end_time,study_year,departments(name),halls(name)").single();
      if (error) throw error;
      setLectures((previous) => [...previous, mapDbLecture(data)]);
      notifyScheduleChange(supabase, form.department, form.studyYear);
      setNotice({ type: "success", message: "تمت إضافة المحاضرة وحفظها في قاعدة البيانات." });
      closeForm();
    } catch (error) {
      setNotice({ type: "error", message: getSafeErrorMessage(error, "حفظ المحاضرة") });
    } finally {
      setFormBusy(false);
    }
  }

  async function deleteLecture(id) {
    const lecture = lectures.find((item) => item.id === id);
    if (!lecture) return;
    setLectureToDelete(lecture);
  }

  async function confirmDeleteLecture() {
    const lecture = lectureToDelete;
    if (!lecture) return;
    setDeleteBusy(true);
    try {
      const { error } = await supabase.from("lectures").delete().eq("id", lecture.id);
      if (error) throw error;

      setLectures((previous) => previous.filter((item) => item.id !== lecture.id));
      notifyScheduleChange(supabase, lecture.department, lecture.studyYear);
      setLectureToDelete(null);
      setNotice({
        type: "success",
        message: `تم حذف محاضرة "${lecture.name}" بنجاح.`,
      });
    } catch {
      setNotice({
        type: "error",
        message: "تعذر حذف المحاضرة. تأكد من صلاحيات الحساب ثم حاول مرة أخرى.",
      });
    } finally {
      setDeleteBusy(false);
    }
  }

  const departmentScope = headDepartment;

  const scheduleTitle = `جدول ${adminDepartmentChoice || headDepartment || "كل الأقسام"}${adminYearChoice ? ` - الفرقة ${adminYearChoice}` : ""}`;
  const filteredLectures = lectures
    .filter((lecture) => !departmentScope || lecture.department === departmentScope)
    .filter((lecture) => !adminDepartmentChoice || lecture.department === adminDepartmentChoice)
    .filter((lecture) => !adminYearChoice || lecture.studyYear === adminYearChoice)
    .filter((lecture) => {
      const searchValue = search.trim().toLowerCase();

      const matchesSearch =
        lecture.name.toLowerCase().includes(searchValue) ||
        lecture.doctor.toLowerCase().includes(searchValue) ||
        lecture.hall.toLowerCase().includes(searchValue);

      const matchesDepartment =
        departmentFilter === "الكل" ||
        lecture.department === departmentFilter;

      const matchesDay =
        dayFilter === "الكل" || lecture.day === dayFilter;

      return matchesSearch && matchesDepartment && matchesDay;
    })
    .sort(
      (a, b) =>
        DAYS.indexOf(a.day) - DAYS.indexOf(b.day) ||
        a.startTime.localeCompare(b.startTime)
    );

  function exportLectures() {
    const headers = [
      "اسم المحاضرة",
      "اسم الدكتور",
      "القسم",
      "المدرج",
      "اليوم",
      "وقت البداية",
      "وقت النهاية",
    ];

    const rows = filteredLectures.map((lecture) => [
      lecture.name,
      lecture.doctor,
      lecture.department,
      lecture.hall,
      lecture.day,
      lecture.startTime,
      lecture.endTime,
    ]);

    const csvContent = [headers, ...rows]
      .map((row) =>
        row
          .map((value) =>
            `"${String(value ?? "").replace(/"/g, '""')}"`
          )
          .join(",")
      )
      .join("\r\n");

    const blob = new Blob(["\uFEFF" + csvContent], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "university-lectures.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  const scopedLectures = lectures.filter(
    (lecture) => !adminDepartmentChoice || lecture.department === adminDepartmentChoice
  );
  const scopedEmpty = Boolean(adminDepartmentChoice) && scopedLectures.length === 0;

  const departmentsCount = new Set(
    lectures.map((lecture) => lecture.department)
  ).size;

  const hallsCount = new Set(
    lectures.map((lecture) => lecture.hall)
  ).size;

  function editLecture(lecture) {
    const parsedNames = parseInstructor(lecture.doctor);
    setForm({
      name: lecture.name,
      doctor: parsedNames.professors.map((person) => person.label).join(INSTRUCTOR_SEPARATOR),
      assistant: parsedNames.assistants.map((person) => person.name).join(" و "),
      department: lecture.department,
      studyYear: lecture.studyYear || "الأولى",
      hall: lecture.hall,
      day: lecture.day,
      startTime: lecture.startTime,
      endTime: lecture.endTime,
    });

    setEditingId(lecture.id);
    setNotice(null);
    setShowForm(true);
  }

  async function saveLecture(event) {
    event.preventDefault();
    setNotice(null);
    const validationError = validateLecture(form, editingId);
    if (validationError) {
      setNotice({ type: "error", message: validationError });
      return;
    }

    setFormBusy(true);
    try {
      const scoped = session?.user?.app_metadata?.department;
      const payload = await toDbLecture(scoped && session.user.app_metadata.role !== "admin" ? { ...form, department: scoped } : form);
      const { data, error } = await supabase.from("lectures").update(payload).eq("id", editingId)
        .select("id,title,instructor,day_of_week,start_time,end_time,study_year,departments(name),halls(name)").single();
      if (error) throw error;
      setLectures((previous) => previous.map((lecture) => lecture.id === editingId ? mapDbLecture(data) : lecture));
      notifyScheduleChange(supabase, form.department, form.studyYear);
      setNotice({ type: "success", message: "تم تعديل المحاضرة وحفظ التغييرات." });
      closeForm();
    } catch (error) {
      setNotice({ type: "error", message: getSafeErrorMessage(error, "تعديل المحاضرة") });
    } finally {
      setFormBusy(false);
    }
  }

  const todayLectures = lectures
    .filter((l) => l.day === nowInfo.day && (!adminDepartmentChoice || l.department === adminDepartmentChoice))
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  // Conflicts are only detected from existing lectures (read only, nothing is written).
  const conflicts = [];
  lectures.forEach((a, i) => lectures.slice(i + 1).forEach((b) => {
    if (a.day !== b.day || !timesOverlap(a, b)) return;
    if (a.hall === b.hall) conflicts.push({ key: `h${a.id}-${b.id}`, text: `${a.hall} محجوز لمحاضرتين يوم ${a.day}: ${a.name} و${b.name}` });
    else {
      const shared = a.doctor && b.doctor ? sharedPersonBetween(a.doctor, b.doctor) : null;
      if (shared) conflicts.push({ key: `d${a.id}-${b.id}`, text: `${shared.name} لديه محاضرتان في نفس الوقت يوم ${a.day}: ${a.name} و${b.name}` });
    }
  }));

  /* One card per person: rows that write the same professor differently used to split his
     schedule across several cards. */
  const doctorRows = (() => {
    const byPerson = new Map();
    lectures.forEach((lecture) => parseInstructor(lecture.doctor).people.forEach((person) => {
      const key = personKey(person.name);
      if (!key) return;
      if (!byPerson.has(key)) byPerson.set(key, { key, name: person.name, role: person.role, items: [] });
      const entry = byPerson.get(key);
      if (person.role === "professor") entry.role = "professor";
      if (!entry.items.some((item) => item.id === lecture.id)) entry.items.push(lecture);
    }));
    return [...byPerson.values()].map((entry) => ({
      ...entry,
      items: entry.items.sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || a.startTime.localeCompare(b.startTime)),
      busyNow: entry.items.some((lecture) => getLectureStatus(lecture, nowInfo) === "now"),
    })).sort((a, b) => a.name.localeCompare(b.name, "ar"));
  })();

  const formValidationMessage = showForm ? validateLecture(form, editingId) : "";
  const hallAvailability = new Map(HALLS.map((hall) => [
    hall,
    !lectures.some((lecture) => lecture.id !== editingId && lecture.day === form.day && lecture.hall === hall && timesOverlap(lecture, form)),
  ]));
  
  const themeButton = (
    <button
      className="v3-theme"
      type="button"
      onClick={() => {
        const nextMode = !darkMode;
        setDarkMode(nextMode);
        localStorage.setItem("eduschedule-theme", nextMode ? "dark" : "light");
      }}
      aria-label={darkMode ? "تفعيل الوضع الفاتح" : "تفعيل الوضع الداكن"}
      title={darkMode ? "الوضع الفاتح" : "الوضع الداكن"}
    >
      {darkMode ? <Sun size={19} /> : <Moon size={19} />}
    </button>
  );

  if (dataLoading && !session) {
    return <BootSkeleton darkMode={darkMode} />;
  }

  if (!session && showStudentPortal) {
    return (
      <>
      <div className={`app-shell student-portal v3-screen ${darkMode ? "dark-mode" : ""}`} dir="rtl">
        <main className="student-main">
          <header className="student-header"><div className="student-brand-icon"><img src={`${process.env.PUBLIC_URL}/college-logo.jpg`} alt="" /></div><div><h1>EduSchedule</h1><p>بوابة الطالب — جدول محاضراتك</p></div>{themeButton}</header>
          <section className="student-card"><p className="eyebrow">بوابة الطلاب</p><h2>اعرف جدولك الدراسي</h2><p className="student-description">اختار القسم والفرقة علشان تعرض المحاضرات الخاصة بيك.</p>
            <form className="student-select-form" onSubmit={loadStudentSchedule}>
              <label className="form-field"><span>القسم</span><select value={studentDepartment} onChange={(e) => { setStudentDepartment(e.target.value); setStudentSearched(false); }}>{DEPARTMENTS.map((department) => <option key={department} value={department}>{department}</option>)}</select></label>
              <label className="form-field"><span>الفرقة الدراسية</span><select value={studentYear} onChange={(e) => { setStudentYear(e.target.value); setStudentSearched(false); }}>{STUDY_YEARS.map((year) => <option key={year} value={year}>الفرقة {year}</option>)}</select></label>
              <button className="primary-button student-submit" type="submit" disabled={studentLoading} aria-busy={studentLoading || undefined}>{studentLoading ? <Spinner size={18} /> : <CalendarDays size={18} />}{studentLoading ? "جارٍ تحميل الجدول..." : "عرض الجدول"}</button>
            </form>
            {studentError && <div className="notice error" role="alert">{studentError}</div>}
            {studentSearched && studentLoading && <StudentResultsSkeleton />}
            {studentSearched && !studentLoading && !studentError && <section className="student-results"><div className="student-results-heading"><div><h3>جدول {studentDepartment} — الفرقة {studentYear}</h3><span>{studentLectures.length} محاضرة</span></div>
                {pushSupported() && <div className="push-optin">
                  <button type="button" className="secondary-button" disabled={pushState === "busy" || pushState === "on"}
                    onClick={async () => {
                      setPushState("busy");
                      const result = await subscribeStudent(supabase, studentDepartment, studentYear);
                      setPushState(result.ok ? "on" : (result.reason === "denied" || result.reason === "default" ? "denied" : result.reason === "unsupported" ? "unsupported" : "error"));
                    }}>
                    {pushState === "on" ? "الإشعارات مفعّلة ✓" : pushState === "busy" ? "جارٍ التفعيل..." : "فعّل إشعارات الجدول"}
                  </button>
                  {pushState === "on" && <p className="push-note">هنبعتلك إشعار لما جدول {studentDepartment} — الفرقة {studentYear} يتعدل.</p>}
                  {pushState === "denied" && <p className="push-note">الإشعارات مقفولة من إعدادات المتصفح. فعّلها من إعدادات الموقع وجرّب تاني.</p>}
                </div>}{studentLectures.length > 0 && <div className="student-export-buttons">
                <button className="primary-button student-print-button" type="button" onClick={() => window.print()}><Printer size={17} /> PDF / طباعة</button>
                <button className="primary-button student-print-button" type="button" onClick={() => exportScheduleImage(studentLectures, `جدول ${studentDepartment} - الفرقة ${studentYear}`)}>حفظ كصورة</button>
                <button className="primary-button student-print-button" type="button" onClick={() => downloadBlob(new Blob([buildIcs(studentLectures, `جدول ${studentDepartment} - الفرقة ${studentYear}`)], { type: "text/calendar;charset=utf-8" }), "schedule.ics")}>إضافة للتقويم</button>
              </div>}</div>
              {studentLectures.length > 0 && <div className="student-tools">
                <div className="student-search"><Search size={16} /><input type="search" dir="rtl" inputMode="search" autoComplete="off" spellCheck={false} value={studentQuery} onChange={(e) => setStudentQuery(e.target.value)} onInput={(e) => setStudentQuery(e.currentTarget.value)} placeholder="ابحث باسم المادة أو الدكتور أو القاعة" aria-label="بحث في الجدول" /></div>
                {(() => {
                  const current = studentLectures.find((l) => getLectureStatus(l, nowInfo) === "now");
                  const next = findNextLecture(studentLectures, nowInfo);
                  return <div className="student-now-next">
                    <div className="now-card"><small>دلوقتي</small><strong>{current ? current.name : "مفيش محاضرة دلوقتي"}</strong>{current && <span>{current.hall} · حتى {formatTime(current.endTime)}</span>}</div>
                    <div className="next-card"><small>الجاية</small><strong>{next ? next.name : "—"}</strong>{next && <span>{next.day} {formatTime(next.startTime)} · {next.hall}</span>}</div>
                  </div>;
                })()}
              </div>}
              {studentLectures.length ? (
                <div className="student-schedule-wrap">
                  <div className="student-schedule-desktop">
                    <div className="student-schedule-grid">
                      <div className="student-schedule-corner">اليوم / الوقت</div>
                      {SCHEDULE_SLOTS.map((slot) => <div className="student-schedule-day" key={slot}>{formatTime(slot)}</div>)}
                      {SCHEDULE_DAYS.map((day) => (
                        <Fragment key={day}>
                          <div className={`student-schedule-day student-schedule-row-label ${day === nowInfo.day ? "is-today" : ""}`}>{day}{day === nowInfo.day && <em className="today-tag">اليوم</em>}</div>
                          <div className="student-schedule-track">
                            {studentLectures.filter((item) => item.day === day && matchesStudentQuery(item, studentQuery)).map((lecture) => (
                                <article className={`student-lecture-card ${getLectureStatus(lecture, nowInfo) === "now" ? "is-now" : ""}`} key={lecture.id} style={getSchedulePlacement(lecture)}>
                                  <strong>{lecture.name}</strong>
                                  <InstructorLines raw={lecture.doctor} />
                                  <small>{lecture.hall}</small>
                                </article>
                            ))}
                          </div>
                        </Fragment>
                      ))}
                    </div>
                  </div>
                  <div className="student-schedule-mobile">
                    {SCHEDULE_DAYS.map((day) => {
                      const dayLectures = studentLectures.filter((item) => item.day === day && matchesStudentQuery(item, studentQuery));
                      return (
                        <article className={`student-day-card ${day === nowInfo.day ? "is-today" : ""}`} key={day}>
                          <header>{day}{day === nowInfo.day && <em className="today-tag">اليوم</em>}</header>
                          {dayLectures.length ? <div className="student-day-list">
                            {dayLectures.map((lecture) => <div className={`student-day-lecture ${getLectureStatus(lecture, nowInfo) === "now" ? "is-now" : ""}`} key={lecture.id}>
                              <time>{formatTime(lecture.startTime)} – {formatTime(lecture.endTime)}</time>
                              <div><strong>{lecture.name}</strong><span><InstructorInline raw={lecture.doctor} /> · {lecture.hall}</span></div>
                            </div>)}
                          </div> : <p className="student-day-empty">لا توجد محاضرات</p>}
                        </article>
                      );
                    })}
                  </div>
                  <section className="student-extras">
                    <div className="free-rooms"><h4>القاعات الفاضية دلوقتي</h4>
                      {nowInfo.day === "الجمعة" ? <p>النهارده إجازة.</p> : <ul>{HALLS.map((hall) => {
                        const busy = allLectures.some((l) => l.hall === hall && getLectureStatus(l, nowInfo) === "now");
                        return <li key={hall} className={busy ? "busy" : "free"}>{hall} <span>{busy ? "مشغولة" : "فاضية"}</span></li>;
                      })}</ul>}
                    </div>
                    <div className="doctor-schedule"><h4>جدول دكتور</h4>
                      <select value={doctorChoice} onChange={(e) => setDoctorChoice(e.target.value)} aria-label="اختر الدكتور">
                        <option value="">اختر الدكتور</option>
                        {personOptions(allLectures).map((person) => <option key={person.key} value={person.key}>{person.name}</option>)}
                      </select>
                      {doctorChoice && <ul>{allLectures.filter((l) => lectureHasPerson(l, doctorChoice)).sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || a.startTime.localeCompare(b.startTime)).map((l) => <li key={l.id}>{l.day} · {formatTime(l.startTime)} – {formatTime(l.endTime)} · {l.name} · {l.hall}</li>)}</ul>}
                    </div>
                  </section>
                </div>              ) : <div className="empty-state"><CalendarDays size={30} /><p className="empty-note">سيتم إضافة الجدول قريبًا</p><button className="secondary-button" type="button" onClick={() => setStudentSearched(false)}>اختر قسم أو فرقة تانية</button></div>}
            </section>}
            <button className="student-back-button" type="button" onClick={() => { setShowStudentPortal(false); setStudentSearched(false); setStudentError(""); }}>العودة لتسجيل دخول المسؤول</button>
          </section><p className="student-footnote">EduSchedule · نظام الجدولة الجامعية</p>
        </main>
      </div>
      <PageCredit darkMode={darkMode} />
      </>
    );
  }

  if (!session) {
    return (
      <>
      <div className={`welcome-screen welcome-v3 ${darkMode ? "dark-mode" : ""}`} dir="rtl" style={{ "--cover": `url(${process.env.PUBLIC_URL}/college-cover.webp)` }}>
        <button
          className="theme-toggle"
          type="button"
          onClick={() => {
            const nextMode = !darkMode;
            setDarkMode(nextMode);
            localStorage.setItem("eduschedule-theme", nextMode ? "dark" : "light");
          }}
          aria-label={darkMode ? "تفعيل الوضع الفاتح" : "تفعيل الوضع الداكن"}
          title={darkMode ? "الوضع الفاتح" : "الوضع الداكن"}
        >
          {darkMode ? <Sun size={21} /> : <Moon size={21} />}
        </button>
        <div className="welcome-photo" style={{ backgroundImage: `linear-gradient(155deg, rgba(26, 67, 49, 0.08), rgba(18, 48, 39, 0.7)), url(${process.env.PUBLIC_URL}/college-cover.webp)` }} aria-hidden="true">
          <div className="welcome-photo-shape" />
          <div className="welcome-photo-copy">
            <span>كلية التربية النوعية</span>
            <small>FACULTY OF SPECIFIC EDUCATION</small>
          </div>
        </div>
        <main className="welcome-panel">
          <header className="welcome-brand">
            <img src={`${process.env.PUBLIC_URL}/college-logo.jpg`} alt="" />
            <div>
              <strong>EduSchedule</strong>
              <span>كلية التربية النوعية</span>
            </div>
          </header>
          <div className="welcome-intro">
            <span className="welcome-semester"><i /> الفصل الدراسي الأول 2026</span>
            <h1>جدول محاضراتك، <em>في مكان واحد</em></h1>
            <p>شوف مواعيد محاضراتك وقاعاتك في ثواني، أو سجّل دخولك كمسؤول لإدارة الجداول من غير تعارضات.</p>
          </div>
          <div className="entry-cards">
            <button className="entry-card entry-card-student" type="button" onClick={() => setShowStudentPortal(true)}>
              <span className="entry-card-icon"><img className="entry-badge" src={`${process.env.PUBLIC_URL}/badge-student-2.png`} alt="" /></span>
              <strong>طالب</strong>
              <small>تصفح الجداول بدون تسجيل</small>
              <span className="entry-arrow">ابدأ الآن ←</span>
            </button>
            <button className="entry-card entry-card-admin" type="button" onClick={() => setShowAdminLogin(true)}>
              <span className="entry-card-icon"><img className="entry-badge" src={`${process.env.PUBLIC_URL}/badge-admin-2.png`} alt="" /></span>
              <strong>مسؤول</strong>
              <small>إدارة المحاضرات والقاعات</small>
              <span className="entry-arrow">تسجيل الدخول ←</span>
            </button>
          </div>
          <div className="welcome-stats">
            <div><strong>4</strong><span>أقسام</span></div>
            <div><strong>16</strong><span>فرقة دراسية</span></div>
            <div><strong dir="ltr">+120</strong><span>محاضرة أسبوعيًا</span></div>
          </div>
          {showAdminLogin && <form className="welcome-login" onSubmit={signIn}>
            <div className="welcome-login-heading">
              <strong>دخول المسؤول</strong>
              <span>لإدارة الجداول والمحاضرات</span>
            </div>
            {notice && <p className="welcome-error" role="alert">{notice.message}</p>}
            <label className="welcome-field"><span>البريد الإلكتروني</span><input type="email" required autoComplete="username" value={authEmail} onChange={(e) => setAuthEmail(e.target.value)} placeholder="admin@university.edu" /></label>
            <label className="welcome-field"><span>كلمة المرور</span><input type="password" required autoComplete="current-password" value={authPassword} onChange={(e) => setAuthPassword(e.target.value)} placeholder="••••••••" /></label>
            <button type="submit" disabled={authBusy} aria-busy={authBusy || undefined} className="welcome-submit">{authBusy && <Spinner size={16} />}{authBusy ? "جارٍ تسجيل الدخول..." : "تسجيل الدخول"}</button>
            <button type="button" className="welcome-login-close" onClick={() => setShowAdminLogin(false)}>العودة لاختيار الدخول</button>
          </form>}
        </main>
      </div>
      <PageCredit darkMode={darkMode} />
      </>
    );
  }

  if (session && (!adminDepartmentChoice || !adminYearChoice)) {
    return (
      <div className={`admin-entry-screen v3-screen ${darkMode ? "dark-mode" : ""}`} dir="rtl">
        <section className="admin-entry-card">
          {themeButton}
          <img className="admin-entry-logo" src={`${process.env.PUBLIC_URL}/college-logo.jpg`} alt="" />
          <p className="eyebrow">لوحة المسؤول</p>
          <h1>{adminDepartmentChoice ? "اختار الفرقة الدراسية" : "اختار القسم"}</h1>
          <p>اختار القسم والفرقة علشان تبدأ إدارة جدولك.</p>
          {!adminDepartmentChoice ? (
            <div className="admin-entry-departments">
              {DEPARTMENTS.map((department) => {
                const { Icon: DepartmentIcon, tone } = DEPARTMENT_STYLE[department] || { Icon: GraduationCap, tone: "tone-blue" };
                return (
                  <button className={`admin-entry-department ${tone}`} type="button" key={department} onClick={() => setAdminDepartmentChoice(department)}>
                    <span><DepartmentIcon size={28} /></span>
                    <strong>{department}</strong>
                    <small>إدارة جدول القسم</small>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="admin-entry-year">
              <div className="selected-department"><CalendarDays size={19} /> {adminDepartmentChoice}</div>
              <label className="form-field">
                <span>الفرقة الدراسية</span>
                <select value={adminYearChoice} onChange={(event) => { const year = event.target.value; setAdminYearChoice(year); setForm((previous) => ({ ...previous, department: adminDepartmentChoice, studyYear: year })); }}>
                  <option value="">اختار الفرقة</option>
                  {STUDY_YEARS.map((year) => <option key={year} value={year}>الفرقة {year}</option>)}
                </select>
              </label>
              <button className="primary-button" type="button" disabled={!adminYearChoice} onClick={() => { setDepartmentFilter(adminDepartmentChoice); setActivePage("نظرة عامة"); }}>
                <CalendarDays size={18} /> دخول جدول القسم
              </button>
            </div>
          )}
            <button className="logout-button admin-entry-logout" type="button" onClick={handleLogout}><LogOut size={17} /> تسجيل الخروج</button>
        </section>
      </div>
    );
  }

  return (
    <div className={`app-shell v3-screen ${darkMode ? "dark-mode" : ""}`} dir="rtl">
      <aside ref={sidebarRef} className={`sidebar ${mobileMenuOpen ? "open" : ""}`} onKeyDown={mobileMenuOpen ? trapFocus : undefined}>
        <div className="brand">
          <div className="brand-icon">
            <GraduationCap size={26} />
          </div>
          <div>
            <h2>EduSchedule</h2>
            <span>نظام إدارة المحاضرات</span>
          </div>
          <button
            className="icon-button close-sidebar"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="إغلاق القائمة"
          >
            <X size={20} />
          </button>
        </div>

        <div className="role-badge">
          {headDepartment ? <><strong>رئيس قسم {headDepartment}</strong><span>بتدير جدول القسم وقاعاته بس</span></> : <><strong>العميد / الوكيل</strong><span>صلاحية على الأقسام الأربعة{adminDepartmentChoice ? ` · الآن: ${adminDepartmentChoice}` : ""}</span></>}
        </div>

        <div className="sidebar-label">القائمة الرئيسية</div>

        <nav className="sidebar-nav">
          <button
            className={`nav-item ${activePage === "نظرة عامة" ? "active" : ""}`}
            onClick={() => { setActivePage("نظرة عامة"); setMobileMenuOpen(false); }}
          >
            <LayoutDashboard size={19} />
            <span>نظرة عامة</span>
          </button>
          <button
            className={`nav-item ${activePage === "المحاضرات" ? "active" : ""}`}
            onClick={() => {
              setActivePage("المحاضرات");
              setMobileMenuOpen(false);
            }}
          >
            <CalendarDays size={19} />
            <span>جدول المحاضرات</span>
          </button>
          <button
            className={`nav-item ${activePage === "القاعات والمدرجات" ? "active" : ""}`}
            onClick={() => { setActivePage("القاعات والمدرجات"); setMobileMenuOpen(false); }}
          >
            <Building2 size={19} />
            <span>القاعات والمدرجات</span>
          </button>
          <button
            className={`nav-item ${activePage === "الدكاترة" ? "active" : ""}`}
            onClick={() => { setActivePage("الدكاترة"); setMobileMenuOpen(false); }}
          >
            <UserRound size={19} />
            <span>الدكاترة</span>
          </button>
          {!headDepartment && (
          <button
            className="nav-item"
            onClick={() => {
              setAdminDepartmentChoice("");
              setAdminYearChoice("");
              setMobileMenuOpen(false);
            }}
          >
            <Users size={19} />
            <span>تغيير القسم</span>
          </button>
          )}
          {headDepartment && (
          <button className="nav-item" onClick={() => { setAdminYearChoice(""); setMobileMenuOpen(false); }}>
            <Users size={19} />
            <span>تغيير الفرقة</span>
          </button>
          )}
          <button className="nav-item nav-logout" type="button" onClick={handleLogout}>
            <LogOut size={19} />
            <span>تسجيل الخروج</span>
          </button>
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-help-icon">
            <GraduationCap size={22} />
          </div>
          <strong>إدارة أسهل لوقتك</strong>
          <p>نظّم المحاضرات وتابع حجز المدرجات من مكان واحد.</p>
        </div>
      </aside>

      {mobileMenuOpen && (
        <button
          className="sidebar-overlay"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="إغلاق القائمة"
        />
      )}

      <main className="main-content">
        <header className="topbar">
          <div className="topbar-right">
            <button
              className="icon-button menu-toggle"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="فتح القائمة"
            >
              <Menu size={22} />
            </button>

            <div>
              <div className="breadcrumb">الرئيسية / {activePage}</div>
              <h1>{activePage}</h1>
            </div>
          </div>

          <div className="topbar-left">
            {themeButton}
            <button className="logout-button topbar-logout" type="button" onClick={handleLogout} title="تسجيل الخروج"><LogOut size={17} /><span>تسجيل الخروج</span></button>
            <div className="user-avatar">م</div>
            <div className="user-info">
              <strong>مسؤول النظام</strong>
              <span>إدارة الكلية</span>
            </div>
          </div>
        </header>

        <section className="page-content">
          {notice && (
            <div
              className={`notice ${notice.type}`}
              role="status"
              aria-live="polite"
            >
              {notice.type === "error" ? (
                <CircleAlert size={20} />
              ) : (
                <CheckCircle2 size={20} />
              )}
              <span>{notice.message}</span>
              <button
                className="icon-button"
                onClick={() => setNotice(null)}
                aria-label="إغلاق التنبيه"
              >
                <X size={18} />
              </button>
            </div>
          )}

          <section className="welcome-section">
            <div>
              <p className="eyebrow">نظام الجدولة الجامعية</p>
              <h2>
                أهلاً بيك في <span>EduSchedule</span>
              </h2>
              <p className="welcome-description">
                تابع المحاضرات ونظّم مواعيد القاعات بسهولة.
              </p>
            </div>

            <button
              className="primary-button"
              onClick={() => {
                setForm(getSuggestedForm());
                setEditingId(null);
                setNotice(null);
                setShowForm(true);
              }}
            >
              <Plus size={19} />
              إضافة محاضرة
            </button>
          </section>

          {dataLoading && (activePage === "نظرة عامة" || activePage === "المحاضرات") && <StatsSkeleton />}
          {!dataLoading && (activePage === "نظرة عامة" || activePage === "المحاضرات") && (scopedEmpty ? <section className="stats-grid"><article className="stat-card stat-card-empty"><div className="stat-text"><span>{adminDepartmentChoice}{adminYearChoice ? ` · الفرقة ${adminYearChoice}` : ""}</span><strong>سيتم إضافة الجدول قريبًا</strong><small>لسه مفيش محاضرات متسجلة للقسم ده</small></div></article></section> : <section className="stats-grid">
            <article className="stat-card">
              <div className="stat-icon purple">
                <CalendarDays size={23} />
              </div>
              <div className="stat-text">
                <span>إجمالي المحاضرات</span>
                <strong>{scopedLectures.length}</strong>
                <small>محاضرة مسجلة</small>
              </div>
            </article>

            <article className="stat-card">
              <div className="stat-icon blue">
                <GraduationCap size={23} />
              </div>
              <div className="stat-text">
                <span>الأقسام النشطة</span>
                <strong>{departmentsCount}</strong>
                <small>أقسام نشطة في الكلية</small>
              </div>
            </article>

            <article className="stat-card">
              <div className="stat-icon green">
                <MapPin size={23} />
              </div>
              <div className="stat-text">
                <span>المدرجات المستخدمة</span>
                <strong>{hallsCount}</strong>
                <small>مدرجات مستخدمة في الكلية</small>
              </div>
            </article>

            <article className="stat-card">
              <div className="stat-icon orange">
                <Users size={23} />
              </div>
              <div className="stat-text">
                <span>أعضاء هيئة التدريس</span>
                <strong>
                  {doctorRows.length}
                </strong>
                <small>أعضاء هيئة التدريس في الكلية</small>
              </div>
            </article>
          </section>)}

          {activePage === "نظرة عامة" && (
            <section className="dash-extra">
              {!dataLoading && conflicts.length > 0 && (
                <div className="dash-conflicts" role="alert">
                  <TriangleAlert size={20} />
                  <div>
                    <strong>تنبيه تعارض: {conflicts.length} {conflicts.length === 1 ? "حالة" : "حالات"}</strong>
                    <ul>{conflicts.slice(0, 4).map((c) => <li key={c.key}>{c.text}</li>)}</ul>
                  </div>
                </div>
              )}
              <div className="dash-quick">
                <button type="button" onClick={() => { setForm(getSuggestedForm()); setEditingId(null); setNotice(null); setShowForm(true); }}><Plus size={20} /><strong>إضافة محاضرة</strong></button>
                <button type="button" onClick={() => setActivePage("المحاضرات")}><CalendarDays size={20} /><strong>عرض جدول الفرقة</strong></button>
                <button type="button" onClick={exportLectures}><Download size={20} /><strong>تصدير CSV</strong></button>
                <button type="button" onClick={() => setActivePage("القاعات والمدرجات")}><Building2 size={20} /><strong>القاعات والمدرجات</strong></button>
              </div>
              {dataLoading ? <DashColumnsSkeleton nowDay={nowInfo.day} halls={HALLS} /> : <div className="dash-columns">
                <section className="dash-card">
                  <h3><Clock size={18} /> محاضرات النهارده ({nowInfo.day})</h3>
                  {todayLectures.length ? <ul className="dash-list">
                    {todayLectures.slice(0, 5).map((l) => <li key={l.id} className={getLectureStatus(l, nowInfo) === "now" ? "is-now" : ""}>
                      <time>{formatTime(l.startTime)} – {formatTime(l.endTime)}</time>
                      <div><strong>{l.name}</strong><span>{l.doctor || "عضو هيئة التدريس"} · {l.hall} · الفرقة {l.studyYear}</span></div>
                    </li>)}
                  </ul> : <p className="dash-empty">{nowInfo.day === "الجمعة" ? "النهارده إجازة." : "مفيش محاضرات النهارده."}</p>}
                  {todayLectures.length > 5 && <button type="button" className="dash-link" onClick={() => setActivePage("المحاضرات")}>عرض الكل ({todayLectures.length})</button>}
                </section>
                <section className="dash-card">
                  <h3><Building2 size={18} /> حالة المدرجات الآن</h3>
                  <ul className="dash-halls">
                    {HALLS.map((hall) => {
                      const busy = lectures.some((l) => l.hall === hall && getLectureStatus(l, nowInfo) === "now");
                      return <li key={hall} className={busy ? "busy" : "free"}>{hall}<span>{busy ? "مشغول" : "متاح"}</span></li>;
                    })}
                  </ul>
                  <button type="button" className="dash-link" onClick={() => setActivePage("القاعات والمدرجات")}>كل التفاصيل</button>
                </section>
              </div>}
            </section>
          )}

          {activePage === "القاعات والمدرجات" && (
            <section className="schedule-section halls-page">
              <div className="section-heading"><div><h2><Building2 size={21} /> القاعات والمدرجات</h2><p>الحالة الحالية لكل قاعة، محسوبة من المحاضرات المسجلة.</p></div></div>
              {dataLoading ? <HallsSkeleton halls={HALLS} /> : <HallsPanel halls={HALLS} lectures={lectures} now={nowInfo} />}
            </section>
          )}

          {activePage === "الدكاترة" && (
            <section className="schedule-section doctors-page">
              <div className="section-heading"><div><h2><UserRound size={21} /> الدكاترة</h2><p>أعضاء هيئة التدريس ومحاضراتهم، محسوبة من المحاضرات المسجلة.</p></div></div>
              {dataLoading ? <DoctorsSkeleton /> : doctorRows.length ? <div className="doctors-grid">
                {doctorRows.map((d) => <article key={d.name} className="doctor-card">
                  <header><span className="hall-icon"><UserRound size={20} /></span><h3>{d.name}</h3><em className={`hall-pill ${d.busyNow ? "busy" : "free"}`}>{d.busyNow ? "في محاضرة الآن" : "متاح الآن"}</em></header>
                  <p>{d.items.length} محاضرة في الأسبوع{d.role === "assistant" ? " · معيد" : ""}</p>
                  <ul>{d.items.map((l) => <li key={l.id}>{l.day} · {formatTime(l.startTime)} – {formatTime(l.endTime)} · {l.name} · {l.hall}</li>)}</ul>
                </article>)}
              </div> : <div className="empty-state"><UserRound size={30} /><strong>مفيش دكاترة مسجلين</strong></div>}
            </section>
          )}

          {activePage === "المحاضرات" && (
          <section className="schedule-section print-area">
            <h2 className="print-title">{scheduleTitle}</h2>
            <div className="section-heading">
              <div>
                <h2>
                  <CalendarDays size={21} />
                  جدول المحاضرات
                </h2>
                <p>عرض وإدارة المحاضرات المسجلة في النظام</p>
              </div>

              <div className="heading-actions">
                <button
                  className="secondary-button"
                  disabled={dataLoading}
                  onClick={() => window.print()}
                >
                  <Printer size={17} />
                  طباعة
                </button>

                <button
                  className="secondary-button"
                  disabled={dataLoading}
                  onClick={exportLectures}
                >
                  <FileSpreadsheet size={17} />
                  تصدير CSV
                </button>

                {(dataLoading || filteredLectures.length > 0) && <>
                  <button className="secondary-button" disabled={dataLoading} onClick={() => exportScheduleImage(filteredLectures, scheduleTitle)}>
                    <Download size={17} />
                    حفظ كصورة
                  </button>
                  <button className="secondary-button" disabled={dataLoading} onClick={() => downloadBlob(new Blob([buildIcs(filteredLectures, scheduleTitle)], { type: "text/calendar;charset=utf-8" }), "schedule.ics")}>
                    <CalendarDays size={17} />
                    إضافة للتقويم
                  </button>
                </>}
              </div>
            </div>

            <div className="filters-row">
              <label className="search-box">
                <Search size={19} />
                <input
                  type="search"
                  placeholder="ابحث باسم المحاضرة أو الدكتور أو المدرج..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
                {search && (
                  <button
                    type="button"
                    className="clear-search"
                    onClick={() => setSearch("")}
                    aria-label="مسح البحث"
                  >
                    <X size={16} />
                  </button>
                )}
              </label>

              <select
                value={departmentFilter}
                onChange={(event) => setDepartmentFilter(event.target.value)}
                aria-label="فلترة حسب القسم"
              >
                <option value="الكل">كل الأقسام</option>
                {DEPARTMENTS.map((department) => (
                  <option key={department} value={department}>
                    {department}
                  </option>
                ))}
              </select>

              <select
                value={dayFilter}
                onChange={(event) => setDayFilter(event.target.value)}
                aria-label="فلترة حسب اليوم"
              >
                <option value="الكل">كل الأيام</option>
                {DAYS.map((day) => (
                  <option key={day} value={day}>
                    {day}
                  </option>
                ))}
              </select>
            </div>

            {dataLoading ? (
              <ScheduleSkeleton halls={HALLS} />
            ) : (
              <>
{filteredLectures.length > 0 && (() => {
              const current = filteredLectures.find((l) => getLectureStatus(l, nowInfo) === "now");
              const next = findNextLecture(filteredLectures, nowInfo);
              return <div className="student-tools admin-now-next"><div className="student-now-next">
                <div className="now-card"><small>دلوقتي</small><strong>{current ? current.name : "مفيش محاضرة دلوقتي"}</strong>{current && <span>{current.hall} · حتى {formatTime(current.endTime)}</span>}</div>
                <div className="next-card"><small>الجاية</small><strong>{next ? next.name : "—"}</strong>{next && <span>{next.day} {formatTime(next.startTime)} · {next.hall}</span>}</div>
              </div></div>;
            })()}

            {filteredLectures.length ? (
              <div className="admin-schedule-view">
                <div className="admin-schedule-desktop">
                  <div className="admin-schedule-grid">
                    <div className="admin-schedule-corner">اليوم / الوقت</div>
                    {SCHEDULE_SLOTS.map((slot) => <div className="admin-schedule-header" key={slot}>{formatTime(slot)}</div>)}
                    {SCHEDULE_DAYS.map((day) => (
                      <Fragment key={day}>
                        <div className={`admin-schedule-day-label ${day === nowInfo.day ? "is-today" : ""}`}>{day}{day === nowInfo.day && <em className="today-tag">اليوم</em>}</div>
                        {SCHEDULE_SLOTS.map((slot) => {
                          const dayLectures = filteredLectures.filter((item) => item.day === day && item.startTime === slot);
                          return (
                            <div className="admin-schedule-cell" key={day + slot}>
                              {dayLectures.map((lecture) => (
                                <article className={`admin-lecture-card ${getLectureStatus(lecture, nowInfo) === "now" ? "is-now" : ""}`} key={lecture.id}>
                                  <strong>{lecture.name}</strong>
                                  <InstructorLines raw={lecture.doctor} />
                                  <small>{lecture.hall}</small>
                                  <div className="admin-lecture-actions">
                                    <button className="icon-button edit-action" onClick={() => editLecture(lecture)} title="تعديل المحاضرة" aria-label={`تعديل ${lecture.name}`}><Pencil size={14} /></button>
                                    <button className="icon-button delete-action" onClick={() => deleteLecture(lecture.id)} title="حذف المحاضرة" aria-label={`حذف ${lecture.name}`}><Trash2 size={14} /></button>
                                  </div>
                                </article>
                              ))}
                            </div>
                          );
                        })}
                      </Fragment>
                    ))}
                  </div>
                </div>
                <div className="admin-schedule-mobile">
                  {SCHEDULE_DAYS.map((day) => {
                    const dayLectures = filteredLectures.filter((item) => item.day === day);
                    return (
                      <article className="admin-day-card" key={day}>
                        <header>{day}</header>
                        <div className="admin-day-list">
                          {dayLectures.map((lecture) => (
                            <div className={`admin-day-lecture ${getLectureStatus(lecture, nowInfo) === "now" ? "is-now" : ""}`} key={lecture.id}>
                              <time>{formatTime(lecture.startTime)} – {formatTime(lecture.endTime)}</time>
                              <div><strong>{lecture.name}</strong><span><InstructorInline raw={lecture.doctor} /> · {lecture.hall}</span></div>
                              <div className="admin-lecture-actions">
                                <button className="icon-button edit-action" onClick={() => editLecture(lecture)} title="تعديل المحاضرة" aria-label={`تعديل ${lecture.name}`}><Pencil size={14} /></button>
                                <button className="icon-button delete-action" onClick={() => deleteLecture(lecture.id)} title="حذف المحاضرة" aria-label={`حذف ${lecture.name}`}><Trash2 size={14} /></button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            ) : (!search.trim() && dayFilter === "الكل") ? <div className="empty-state"><CalendarDays size={30} /><p className="empty-note">الفرقة دي لسه من غير محاضرات</p><button className="secondary-button" type="button" onClick={() => { setForm(getSuggestedForm()); setEditingId(null); setNotice(null); setShowForm(true); }}>أضف أول محاضرة</button></div> : <div className="empty-state"><Search size={30} /><strong>مفيش محاضرات مطابقة</strong><p>جرّب تغيّر كلمات البحث أو الفلاتر.</p><button className="secondary-button" onClick={() => { setSearch(""); setDepartmentFilter("الكل"); setDayFilter("الكل"); }}>مسح الفلاتر</button></div>}

            <section className="student-extras admin-extras">
              <div className="free-rooms"><h4>القاعات الفاضية دلوقتي</h4>
                {nowInfo.day === "الجمعة" ? <p>النهارده إجازة.</p> : <ul>{HALLS.map((hall) => {
                  const busy = lectures.some((l) => l.hall === hall && getLectureStatus(l, nowInfo) === "now");
                  return <li key={hall} className={busy ? "busy" : "free"}>{hall} <span>{busy ? "مشغولة" : "فاضية"}</span></li>;
                })}</ul>}
              </div>
              <div className="doctor-schedule"><h4>جدول دكتور</h4>
                <select value={doctorChoice} onChange={(e) => setDoctorChoice(e.target.value)} aria-label="اختر الدكتور">
                  <option value="">اختر الدكتور</option>
                  {personOptions(lectures).map((person) => <option key={person.key} value={person.key}>{person.name}</option>)}
                </select>
                {doctorChoice && <ul>{lectures.filter((l) => lectureHasPerson(l, doctorChoice)).sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || a.startTime.localeCompare(b.startTime)).map((l) => <li key={l.id}>{l.day} · {formatTime(l.startTime)} – {formatTime(l.endTime)} · {l.name} · {l.hall}</li>)}</ul>}
              </div>
            </section>

            <footer className="table-footer">
              <span>
                عرض <strong>{filteredLectures.length}</strong> من{" "}
                <strong>{lectures.length}</strong> محاضرة
              </span>
              <span className="footer-status">
                <span className="status-dot" />
                البيانات محفوظة على هذا الجهاز
              </span>
            </footer>
              </>
            )}
          </section>)}
        </section>
      </main>

      {lectureToDelete && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setLectureToDelete(null); }}>
          <section className="lecture-modal confirmation-modal" role="dialog" aria-modal="true" aria-labelledby="delete-title" tabIndex="-1" onKeyDown={trapFocus} ref={modalRef}>
            <header className="modal-header"><div><h2 id="delete-title">تأكيد حذف المحاضرة</h2><p>هل تريد حذف «{lectureToDelete.name}» نهائيًا؟</p></div><button className="icon-button" type="button" onClick={() => setLectureToDelete(null)} aria-label="إغلاق نافذة التأكيد"><X size={21} /></button></header>
            <footer className="modal-actions"><button type="button" className="secondary-button" onClick={() => setLectureToDelete(null)}>إلغاء</button><button type="button" className="primary-button delete-action" onClick={confirmDeleteLecture} disabled={deleteBusy} aria-busy={deleteBusy || undefined}>{deleteBusy ? <Spinner size={18} /> : <Trash2 size={18} />}حذف المحاضرة</button></footer>
          </section>
        </div>
      )}

      {showForm && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeForm();
          }}
        >
          <section
            ref={modalRef}
            className="lecture-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
            tabIndex="-1"
            onKeyDown={trapFocus}
          >
            <header className="modal-header">
              <div>
                <h2 id="modal-title">
                  {editingId ? "تعديل المحاضرة" : "إضافة محاضرة جديدة"}
                </h2>
                <p>أضف تفاصيل المحاضرة وحدد المدرج واليوم والوقت.</p>
                <p className="form-scope">القسم: {adminDepartmentChoice || headDepartment || "كل الأقسام"} · الفرقة {adminYearChoice || "—"}</p>
              </div>

              <button
                className="icon-button"
                onClick={closeForm}
                aria-label="إغلاق النافذة"
              >
                <X size={21} />
              </button>
            </header>

            <form
              className="lecture-form"
              onSubmit={editingId ? saveLecture : addLecture}
            >
              <label className="form-field">
                <span>اسم المحاضرة *</span>
                <input
                  name="name"
                  value={form.name}
                  onChange={updateForm}
                  placeholder="مثال: برمجة الويب"
                  required
                />
              </label>

              <div className="form-grid">
                <label className="form-field">
                  <span>اسم الدكتور</span>
                  <input
                    name="doctor"
                    value={form.doctor}
                    onChange={updateForm}
                    placeholder="مثال: أ.د/ سعد حسن"
                  />
                </label>
                <label className="form-field">
                  <span>اسم المعيد (اختياري)</span>
                  <input
                    name="assistant"
                    value={form.assistant}
                    onChange={updateForm}
                    placeholder="مثال: محمد عماد"
                  />
                </label>
              </div>

              <div className="form-grid">
                <label className="form-field">
                  <span>المدرج *</span>
                  <div className="hall-select-row">
                    <select
                      name="hall"
                      value={form.hall}
                      onChange={updateForm}
                      required
                    >
                      {HALLS.map((hall) => (
                        <option key={hall} value={hall}>
                          {hall} — {hallAvailability.get(hall) ? "متاح" : "محجوز"}
                        </option>
                      ))}
                    </select>
                    <button type="button" className="hall-picker-button" onClick={() => setShowHallPicker(true)} title="كل القاعات والمدرجات" aria-label="عرض كل القاعات والمدرجات">
                      <Building2 size={19} />
                    </button>
                  </div>
                </label>

                <label className="form-field">
                  <span>اليوم *</span>
                  <select
                    name="day"
                    value={form.day}
                    onChange={updateForm}
                    required
                  >
                    {DAYS.map((day) => (
                      <option key={day} value={day}>
                        {day}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="form-field">
                  <span>وقت البداية *</span>
                  <input
                    type="time"
                    name="startTime"
                    min="08:00"
                    max="18:00"
                    value={form.startTime}
                    onChange={updateForm}
                    required
                  />
                </label>

                <label className="form-field">
                  <span>وقت النهاية *</span>
                  <input
                    type="time"
                    name="endTime"
                    min="08:00"
                    max="18:00"
                    value={form.endTime}
                    onChange={updateForm}
                    required
                  />
                </label>
              </div>

              {(formValidationMessage || notice?.type === "error") && (
  <div
    className="notice error form-conflict"
    role="status"
    aria-live="polite"
  >
    <CircleAlert size={20} />
    <span>{formValidationMessage || notice.message}</span>
  </div>
)}

<div className="form-note">
  <CircleAlert size={17} />
  النظام هيتأكد إن المدرج مش محجوز في نفس التوقيت.
</div>

              <footer className="modal-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={closeForm}
                >
                  إلغاء
                </button>

                <button type="submit" className="primary-button" disabled={formBusy} aria-busy={formBusy || undefined}>
                  {formBusy ? <Spinner size={18} /> : <CheckCircle2 size={18} />}
                  {editingId ? "حفظ التعديلات" : "إضافة المحاضرة"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {showHallPicker && (
        <div className="modal-backdrop hall-picker-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowHallPicker(false); }}>
          <section className="lecture-modal hall-picker-modal" role="dialog" aria-modal="true" aria-labelledby="hall-picker-title" tabIndex="-1" onKeyDown={trapFocus}>
            <header className="modal-header"><div><h2 id="hall-picker-title">القاعات والمدرجات</h2><p>اختار المدرج المناسب لوقت المحاضرة.</p></div><button className="icon-button" type="button" onClick={() => setShowHallPicker(false)} aria-label="إغلاق"><X size={21} /></button></header>
            <HallsPanel mode="picker" halls={HALLS} lectures={lectures} now={nowInfo} slot={{ day: form.day, startTime: form.startTime, endTime: form.endTime, excludeId: editingId }} selected={form.hall} onPick={(hall) => { setForm((previous) => ({ ...previous, hall })); setShowHallPicker(false); }} />
          </section>
        </div>
      )}
    </div>
  );
}

export default App;


