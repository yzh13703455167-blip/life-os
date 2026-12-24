export type Period = { start: number; end: number };
export type Course = {
  id: string;
  group?: string;
  name: string;
  room: string;
  teacher: string;
  days: number[];
  first: number;
  last: number;
  weeks: number[];
  color: number;
};
export type Term = {
  name: string;
  start: string;
  count: number;
  sunday: boolean;
  ghost: boolean;
  theme: number;
  periods: Period[];
  courses: Course[];
};
const dayMs = 86400000;
export const shift = (key: string, n: number) =>
  new Date(Date.parse(key) + n * dayMs).toISOString().slice(0, 10);
export const weekday = (key: string) => new Date(key).getUTCDay();
export const firstDay = (day: string, sunday = false) =>
  shift(day, -((weekday(day) + (sunday ? 0 : 6)) % 7));
export const weekOf = (t: Term, k: string) =>
  1 +
  Math.floor(
    (Date.parse(k) - Date.parse(firstDay(t.start, t.sunday))) / (7 * dayMs),
  );
export const weekDays = (t: Term, n: number) =>
  Array.from({ length: 7 }, (_, i) =>
    shift(firstDay(t.start, t.sunday), 7 * (n - 1) + i),
  );
export const num = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
export const dayText = (n: number) => "周" + "日一二三四五六"[n];
export const periodText = (c: Course) =>
  "第 " + c.first + (c.first === c.last ? "" : "–" + c.last) + " 节";
export const periodsDefault = [
  [500, 545],
  [550, 595],
  [610, 655],
  [660, 705],
  [710, 750],
  [800, 845],
  [850, 895],
  [910, 955],
  [960, 1005],
].map(([start, end]) => ({ start, end }));
export function createTerm(today: string): Term {
  const start =
    today >= "2026-09-14" && today <= "2027-03-07"
      ? "2026-09-14"
      : firstDay(today);
  const month = +start.slice(5, 7),
    year = +start.slice(0, 4) - (month < 8 ? 1 : 0);
  return {
    name:
      year +
      "–" +
      (year + 1) +
      " 第" +
      (month >= 8 || month === 1 ? "一" : "二") +
      "学期",
    start,
    count: 25,
    sunday: false,
    ghost: false,
    theme: 0,
    periods: periodsDefault,
    courses: [],
  };
}
export function happens(t: Term, c: Course, k: string) {
  const n = weekOf(t, k);
  return (
    k >= t.start &&
    n > 0 &&
    n <= t.count &&
    c.days.includes(weekday(k)) &&
    c.weeks.includes(n)
  );
}
export function lessons(t: Term | undefined, k: string) {
  if (!t) return [];
  return t.courses
    .filter((c) => happens(t, c, k))
    .map((c) => ({
      ...c,
      start: t.periods[c.first - 1].start,
      end: t.periods[c.last - 1].end,
    }))
    .sort((a, b) => a.start - b.start);
}
export function checkTerm(t: Term) {
  if (
    !t.name.trim() ||
    !t.start ||
    !Number.isFinite(Date.parse(t.start)) ||
    t.count < 1 ||
    t.count > 52 ||
    !Number.isInteger(t.count)
  )
    return "请填写学期、开学日期以及 1 到 52 之间的周数。";
  if (!t.periods.length) return "至少需要一节课。";
  for (const [i, p] of t.periods.entries())
    if (
      p.start < 240 ||
      p.start >= p.end ||
      p.end >= 1440 ||
      p.start < (t.periods[i - 1]?.end ?? 0)
    )
      return (
        "请检查第 " +
        (i + 1) +
        " 节，时间需在 04:00 到当天午夜之间，并与上一节错开。"
      );
  for (const c of t.courses) {
    if (!c.name.trim() || !c.days.length || !c.weeks.length)
      return "请填写课程名、星期和上课周次。";
    if (
      c.first > c.last ||
      c.first < 1 ||
      c.last > t.periods.length ||
      c.weeks.some((w) => w < 1 || w > t.count)
    )
      return "「" + c.name + "」的节次或周次超出学期设置，请先调整课程。";
    if (!c.weeks.some((w) => weekDays(t, w).some((k) => happens(t, c, k))))
      return "「" + c.name + "」没有开学日之后的上课日期。";
    const clash = t.courses.find(
      (o) =>
        o.id !== c.id &&
        o.first <= c.last &&
        o.last >= c.first &&
        o.days.some((d) => c.days.includes(d)) &&
        o.weeks.some(
          (w) =>
            c.weeks.includes(w) &&
            weekDays(t, w).some((k) => happens(t, c, k) && happens(t, o, k)),
        ),
    );
    if (clash)
      return (
        "「" +
        c.name +
        "」与「" +
        clash.name +
        "」时间重叠，请检查星期、节次和周次。"
      );
  }
  return "";
}
export function example(today: string): Term {
  const t = createTerm(today);
  t.name = "示例学期";
  t.courses = num(7).map((n) => ({
    id: "demo" + n,
    name: [
      "高等数学",
      "大学英语",
      "电路原理",
      "大学物理",
      "工科基础",
      "羽毛球",
      "专业实训",
    ][n - 1],
    days: [n % 7],
    first: [1, 3, 6, 1, 8, 3, 6][n - 1],
    last: [2, 4, 7, 2, 9, 4, 7][n - 1],
    weeks: num(t.count),
    room: [
      "理科楼 302",
      "文科楼 201",
      "实验楼 405",
      "理科楼 103",
      "主楼 215",
      "体育馆",
      "实验楼 206",
    ][n - 1],
    teacher: "",
    color: (n - 1) % 6,
  }));
  t.courses.push({
    ...t.courses[1],
    id: "other",
    days: [1, 3],
    name: "线性代数",
    weeks: num(t.count).filter((v) => v % 2),
    color: 4,
  });
  return t;
}

import type { Day, Block } from "./plan";
// A derived view only. Never save generated classes into the underlying day template.
export function withClasses(day: Day, t: Term | undefined, k: string): Day {
  if (!t || !t.courses.length) return day;
  const courses: Block[] = lessons(t, k).map((c) => ({
    id: "lesson-" + c.id,
    name: c.name,
    icon: "📚",
    kind: "固定",
    start: c.start,
    len: c.end - c.start,
    room: c.room,
    course: true,
  }));
  const original = day.plan.items.filter(
    (x) =>
      day.active === x.id ||
      day.done.includes(x.id) ||
      !(
        (x.kind === "固定" && x.icon === "📚" && x.name === "上午课程") ||
        (x.kind === "固定" && x.icon === "📝" && x.name === "下午课程")
      ),
  );
  const items = [...original, ...courses].sort((a, b) => a.start - b.start);
  return { ...day, plan: { ...day.plan, items } };
}
