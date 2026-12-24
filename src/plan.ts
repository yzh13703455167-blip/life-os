export type Block = {
  course?: boolean;
  room?: string;
  id: string;
  name: string;
  icon: string;
  start: number;
  len: number;
  easy?: string;
  stretch?: string;
  kind: "固定" | "弹性" | "必要";
};
export type Plan = { name: string; wake: number; bed: number; items: Block[] };
export type Day = {
  plan: Plan;
  done: string[];
  skip: string[];
  energy?: number;
  mood?: number;
  sleep?: number;
  up?: number;
  note?: string;
  mode?: string;
  from?: number;
  delay?: string;
  until?: number;
  active?: string;
  started?: number;
  timer?: {
    id: string;
    custom?: string;
    startAt?: number;
    elapsed: number;
    since: number;
    limit: number;
    paused: boolean;
  };
  events?: { name: string; at: number; minutes?: number; kind: string }[];
  ready?: number;
  winding?: boolean;
  checks?: string[];
  cause?: string;
  tomorrow?: string;
  intention?: string;
  reason?: string;
};
export const fmt = (n: number) =>
  [Math.floor(n / 60) % 24, n % 60]
    .map((x) => String(x).padStart(2, "0"))
    .join(":");
export function mins(t: string) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}
export const night = (m: number) => (m < 240 ? m + 1440 : m);
export function clock() {
  const d = new Date(Date.now() + 8 * 3600000);
  const now = night(d.getUTCHours() * 60 + d.getUTCMinutes());
  if (now >= 1440) d.setUTCDate(d.getUTCDate() - 1);
  return { key: d.toISOString().slice(0, 10), now, week: d.getUTCDay() };
}
export function preset(
  name: string,
  wake: number,
  bed: number,
  rows: [string, string, number, number, Block["kind"]][],
): Plan {
  return {
    name,
    wake,
    bed,
    items: rows.map(([name, icon, start, len, kind], i) => ({
      id: String(i),
      name,
      icon,
      start,
      len,
      kind,
    })),
  };
}
const evening: [string, string, number, number, Block["kind"]][] = [
  ["晚餐", "🍜", 1080, 45, "必要"],
  ["散步放松", "🌿", 1140, 30, "弹性"],
  ["自由时间", "🎧", 1200, 60, "弹性"],
  ["睡前阅读", "📖", 1260, 45, "弹性"],
  ["洗漱放松", "🛁", 1320, 30, "必要"],
  ["睡前准备", "🌙", 1350, 30, "必要"],
];
export const presets = [
  preset("工作日", 450, 1380, [
    ["晨间洗漱", "🌤️", 450, 30, "必要"],
    ["吃早餐", "🥪", 480, 30, "必要"],
    ["专注工作", "💻", 540, 180, "固定"],
    ["午餐与午休", "🍱", 720, 90, "必要"],
    ["下午工作", "💻", 810, 240, "固定"],
    ...evening,
  ]),
  preset("周末", 540, 1410, [
    ["早餐与咖啡", "☕", 540, 60, "必要"],
    ["户外走走", "🌳", 630, 60, "弹性"],
    ["午餐", "🍱", 720, 60, "必要"],
    ["兴趣时光", "🎨", 840, 90, "弹性"],
    ["和朋友见面", "🧋", 960, 90, "弹性"],
    ...evening,
  ]),
  preset("恢复日", 540, 1350, [
    ["慢慢起床", "☀️", 540, 30, "必要"],
    ["早午餐", "🥗", 630, 60, "必要"],
    ["出去透透气", "🌿", 900, 15, "弹性"],
    evening[0],
    ["听听音乐", "🎧", 1200, 30, "弹性"],
    ["睡前准备", "🌙", 1320, 30, "必要"],
  ]),
  preset("工作日·早班", 360, 1320, [
    ["洗漱和早餐", "🥣", 360, 35, "必要"],
    ["通勤", "🚇", 400, 45, "固定"],
    ["上午班", "🌤️", 450, 240, "固定"],
    ["午饭和小憩", "🍚", 690, 60, "必要"],
    ["下午班", "💼", 750, 210, "固定"],
    ["买菜回家", "🥬", 975, 50, "弹性"],
    ["做饭和晚餐", "🍳", 1035, 60, "必要"],
    ["骑车兜风", "🚲", 1125, 45, "弹性"],
    ["准备明天的物品", "🎒", 1230, 20, "弹性"],
    ["洗漱休息", "🌙", 1280, 40, "必要"],
  ]),
  preset("工作日·上课", 420, 1395, [
    ["洗漱和早餐", "🥪", 420, 45, "必要"],
    ["上午课程", "📚", 480, 220, "固定"],
    ["食堂午餐", "🍜", 705, 40, "必要"],
    ["午睡", "💤", 765, 30, "弹性"],
    ["下午课程", "📝", 840, 145, "固定"],
    ["操场运动", "🏀", 1000, 45, "弹性"],
    ["晚饭", "🍱", 1060, 45, "必要"],
    ["图书馆自习", "📖", 1140, 90, "弹性"],
    ["和朋友聊天", "💬", 1250, 40, "弹性"],
    ["洗漱收拾书包", "🎒", 1350, 45, "必要"],
  ]),
  preset("工作日·晚班", 600, 1530, [
    ["起床吃早餐", "☕", 600, 45, "必要"],
    ["个人学习", "🎧", 660, 60, "弹性"],
    ["午餐", "🍲", 735, 45, "必要"],
    ["出发上班", "🚌", 790, 40, "固定"],
    ["下午工作", "💻", 840, 210, "固定"],
    ["晚饭休息", "🍛", 1050, 60, "必要"],
    ["晚间工作", "🌃", 1110, 210, "固定"],
    ["下班回家", "🚇", 1320, 50, "固定"],
    ["听音乐放松", "🎶", 1390, 50, "弹性"],
    ["洗漱关灯", "🛁", 1485, 45, "必要"],
  ]),
  preset("周末·户外", 405, 1335, [
    ["早餐和装水", "🥛", 405, 40, "必要"],
    ["集合出发", "🚐", 465, 45, "固定"],
    ["登山徒步", "🥾", 510, 180, "弹性"],
    ["野餐", "🍙", 705, 60, "必要"],
    ["拍照和返程", "📷", 780, 120, "弹性"],
    ["洗澡休息", "🛁", 930, 60, "必要"],
    ["在家吃晚餐", "🥘", 1050, 60, "必要"],
    ["看一部电影", "🎬", 1140, 120, "弹性"],
    ["舒展和洗漱", "🌙", 1305, 30, "必要"],
  ]),
  preset("周末·宅家", 570, 1440, [
    ["睡醒做早午餐", "🥞", 570, 75, "必要"],
    ["洗衣和打扫", "🧺", 675, 60, "弹性"],
    ["看剧或游戏", "🎮", 750, 120, "弹性"],
    ["下午茶", "🫖", 915, 30, "弹性"],
    ["手作或画画", "🎨", 965, 85, "弹性"],
    ["试一道新菜", "🥗", 1100, 75, "必要"],
    ["和家人通话", "📞", 1205, 30, "弹性"],
    ["泡澡听播客", "🎧", 1320, 45, "弹性"],
    ["整理床铺和洗漱", "🌙", 1410, 30, "必要"],
  ]),
  preset("周末·聚会", 510, 1470, [
    ["起床吃早饭", "🥯", 510, 50, "必要"],
    ["逛市集", "🛍️", 600, 90, "弹性"],
    ["朋友聚餐", "🍝", 720, 90, "固定"],
    ["看展", "🖼️", 870, 120, "弹性"],
    ["咖啡馆聊天", "☕", 1010, 70, "弹性"],
    ["一起吃晚饭", "🍲", 1125, 75, "必要"],
    ["桌游时间", "🎲", 1215, 120, "弹性"],
    ["回家", "🚕", 1350, 45, "必要"],
    ["睡前洗漱", "🌙", 1430, 40, "必要"],
  ]),
];
export function validate(p: Plan) {
  if (p.wake < 240 || p.wake >= p.bed)
    return "起床时间应在 04:00 之后，且早于就寝时间";
  let end = p.wake;
  for (const b of [...p.items].sort((a, b) => a.start - b.start)) {
    if (
      !b.name.trim() ||
      !(b.len > 0) ||
      b.start < end ||
      b.start + b.len > p.bed
    )
      return "请检查「" + (b.name || "未命名") + "」的时间、时长或重叠情况";
    end = b.start + b.len;
  }
  return "";
}
export function arrange(day: Day) {
  const { from, plan, done, skip, mode } = day;
  const items = [...plan.items].sort((a, b) => a.start - b.start);
  const placed: Block[] = [],
    removed: Block[] = [];
  const classes = items.filter((x) => x.course);
  if (from === undefined && !classes.length) return { placed: items, removed };
  const queue: Block[] = [];
  for (const b of items) {
    if (
      done.includes(b.id) ||
      skip.includes(b.id) ||
      b.kind === "固定" ||
      b.id === day.active
    )
      placed.push(b);
    else if (
      mode === "结束" ||
      (mode === "重启" && b.kind === "弹性") ||
      (b.start + b.len <= (from ?? 0) && b.id !== day.delay)
    )
      removed.push(b);
    else queue.push(b);
  }
  // Reserve fixed blocks first. Fit flexible activities into the remaining gaps.
  let cursor = from ?? 0;
  for (const b of queue) {
    let start = Math.max(
      cursor,
      b.start,
      b.id === day.delay ? (day.until ?? (from ?? 0) + 15) : 0,
    );
    for (const c of classes)
      if (start >= c.start && start < c.start + c.len) start = c.start + c.len;
    const next = items.find(
      (x) =>
        (x.course ? x.start > start : x.start > b.start) &&
        (x.kind !== "弹性" || x.id === day.active) &&
        !done.includes(x.id) &&
        !skip.includes(x.id),
    );
    const end = Math.min(next?.start ?? plan.bed, plan.bed);
    const available = end - start;
    const len =
      b.kind === "弹性"
        ? Math.min(available, mode === "轻松" ? Math.ceil(b.len / 2) : b.len)
        : b.len;
    if (
      len <= 0 ||
      len > available ||
      (b.kind === "弹性" && len < Math.min(5, b.len))
    )
      removed.push(b);
    else {
      placed.push({ ...b, start, len });
      cursor = start + len;
    }
  }
  return { placed: placed.sort((a, b) => a.start - b.start), removed };
}
