import { presets, fmt } from "./plan";
import type { Plan, Day, Block } from "./plan";
export type Profile = {
  answers: Record<string, string[]>;
  bed: number;
  wake: number;
  targetBed: number;
  targetWake: number;
  step: number;
};
export type Store = {
  term?: import("./campus").Term;
  otherTerms?: import("./campus").Term[];
  plans: Plan[];
  days: Record<string, Day>;
  name: string;
  work: number;
  weekend: number;
  presetVersion?: number;
  week?: number[];
  dates?: Record<string, number>;
  profile?: Profile;
  personal?: number;
  rest?: number;
  hidden?: number[];
  favorites?: number[];
  remind?: boolean;
};
export const storage = "life-rhythm-v1";
export function fresh(): Store {
  return {
    plans: presets,
    days: {},
    name: "",
    work: 0,
    weekend: 1,
    presetVersion: 2,
  };
}
export function loadStore(): Store {
  const saved: Store | null = JSON.parse(
    localStorage.getItem(storage) || "null",
  );
  if (!saved) return fresh();
  if (!saved.presetVersion) {
    saved.plans.push(
      ...presets
        .slice(3)
        .filter((p) => !saved.plans.some((v) => v.name === p.name)),
    );
    saved.presetVersion = 2;
  }
  return saved;
}
export const uid = () => crypto.getRandomValues(new Uint32Array(3)).join("-");
export const plus = (key: string, n: number) =>
  new Date(Date.parse(key) + 86400000 * n).toISOString().slice(0, 10);
export function planIndex(db: Store, key: string) {
  const w = new Date(key).getUTCDay();
  return (
    db.dates?.[key] ??
    db.week?.[w] ??
    (w === 0 || w === 6 ? db.weekend : db.work)
  );
}
export function dayAt(db: Store, key: string): Day {
  return (
    db.days[key] ?? { plan: db.plans[planIndex(db, key)], done: [], skip: [] }
  );
}
export const answers = (p: Profile, k: string) => p.answers[k] || [];
export const first = (p: Profile, k: string) => answers(p, k)[0] || "";
export const bedtime = (n: number) => (n >= 1440 ? "次日 " : "") + fmt(n);
export const sleepMinutes = (d?: Day) =>
  d?.sleep != null && d.up != null ? (d.up - d.sleep + 1440) % 1440 : undefined;
export function initial(p: Plan): Profile {
  return {
    answers: {},
    wake: p.wake,
    bed: p.bed,
    targetBed: p.bed,
    targetWake: p.wake,
    step: 20,
  };
}
export function stage(p: Profile) {
  const move = (a: number, b: number) =>
    a + Math.sign(b - a) * Math.min(p.step, Math.abs(b - a));
  return {
    ...p,
    bed: move(p.bed, p.targetBed),
    wake: move(p.wake, p.targetWake),
  };
}
export const rolePlan: Record<string, number> = {
  大学生: 4,
  中学生: 4,
  上班族: 0,
  轮班工作: 5,
  备考中: 4,
  居家生活: 7,
  休息调整: 2,
  自由职业: 1,
};
export function title(p: Profile) {
  return first(p, "style") === "自由随性"
    ? "自在探索者"
    : first(p, "peak") === "上午" || p.wake <= 420
      ? "晨光行动派"
      : p.bed >= 1440
        ? "星夜漫游者"
        : first(p, "style") === "详细规划"
          ? "节奏规划师"
          : "平衡生活家";
}
export function tip(p: Profile) {
  const goal = first(p, "goal");
  return (
    (
      {
        温柔陪伴: "照顾好自己，今天做一点就很好。",
        朋友聊天: "要不要挑件喜欢的小事，先动起来？",
        简洁直接: "先完成眼前这一件事。",
        积极鼓励: "从五分钟开始，今天也能有进展！",
        理性分析: "按剩余时间和精力选择今天的安排。",
      } as Record<string, string>
    )[first(p, "tone")] || "今天，给「" + goal + "」留一点时间。"
  );
}
export function makePlan(p: Profile, rest = false): Plan {
  const a = (k: string) => first(p, k),
    interests = answers(p, "interest"),
    goals = answers(p, "goal");
  const free = a("style") === "自由随性",
    gentle =
      ["很混乱", "有点累"].includes(a("state")) ||
      ["很难开始", "容易放弃"].includes(a("effort"));
  const sparse =
    free || gentle || a("style") === "轻度规划" || a("effort") === "不爱限制";
  const base = rest
    ? presets[
        interests.some((i) => ["骑行", "散步", "摄影", "爬山"].includes(i))
          ? 6
          : interests.includes("聚会")
            ? 8
            : 7
      ]
    : presets[rolePlan[a("role")] ?? 0];
  const items: Block[] = [];
  const { wake, bed } = p;
  function add(
    name: string,
    icon: string,
    start: number,
    len: number,
    kind: Block["kind"],
    easy?: string,
    stretch?: string,
  ) {
    const t = Math.max(start, wake);
    if (
      t + len <= bed &&
      items.every((b) => b.start >= t + len || b.start + b.len <= t)
    )
      items.push({ name, icon, start: t, len, kind, id: uid(), easy, stretch });
  }
  add("晚间洗漱与收尾", "🌙", bed - 30, 30, "必要");
  for (const b of base.items)
    if (b.kind === "固定" && b.start >= wake)
      add(b.name, b.icon, b.start, b.len, b.kind);
  if (!sparse) {
    add("起床和早餐", "🌤️", wake, 30, "必要");
    add("午餐与休息", "🍱", Math.max(720, wake + 90), 45, "必要");
    add("晚餐", "🍜", 1080, 40, "必要");
  }
  const wish =
    answers(p, "wish")[rest ? 1 : 0] ||
    a("wish") ||
    (goals.includes("运动习惯")
      ? "散步"
      : goals.includes("专注学习")
        ? "专注学习"
        : goals.includes("恢复精力")
          ? "出去透气"
          : "舒展身体");
  function slot(
    name: string,
    icon: string,
    at: number,
    len: number,
    easy: string,
    stretch: string,
  ) {
    for (let i = 0; i < bed - wake; i += 10)
      for (const t of [at + i, at - i]) {
        if (t < wake || t + len > bed - 30) continue;
        const n = items.length;
        add(name, icon, t, len, "弹性", easy, stretch);
        if (items.length > n) return;
      }
  }
  const peak =
    (
      {
        清晨: wake + 40,
        上午: 600,
        下午: 900,
        傍晚: 1050,
        晚上: 1200,
        深夜: bed - 120,
      } as Record<string, number>
    )[a("peak")] ?? (rest ? 840 : 1110);
  slot(
    wish,
    "🌱",
    Math.min(bed - 60, Math.max(wake + 30, peak)),
    gentle ? 5 : free ? 15 : 25,
    "先试 5 分钟",
    "再挑战 10 分钟",
  );
  const fun =
    interests[rest ? 1 : 0] ||
    a("interest") ||
    (answers(p, "why").includes("想独处") ? "安静独处" : "自由时间");
  slot(
    fun,
    (
      {
        摄影: "📸",
        游戏: "🎮",
        骑行: "🚲",
        散步: "🌿",
        画画: "🎨",
        聚会: "💬",
        阅读: "📖",
        追剧: "🍿",
      } as Record<string, string>
    )[fun] || "🎧",
    bed - (goals.includes("少刷手机") ? 210 : 140),
    gentle ? 15 : 35,
    "放松 5 分钟",
    "完整享受这段时间",
  );
  if (!sparse && a("style") === "详细规划")
    slot(
      rest ? "整理房间" : "整理明日安排",
      "📝",
      bed - 65,
      15,
      "写一件事",
      "梳理本周",
    );
  return {
    name: rest ? "我的休息日" : "我的日常",
    wake,
    bed,
    items: items.sort((a, b) => a.start - b.start),
  };
}
export function setProfile(db: Store, p: Profile): Store {
  const plans = [...db.plans],
    personal = db.personal ?? plans.length,
    rest = db.rest ?? personal + 1;
  for (const i of [personal, rest]) {
    const plan = makePlan(p, i === rest);
    let n = 1,
      base = plan.name;
    while (plans.some((b, j) => i !== j && b.name === plan.name))
      plan.name = base + ++n;
    plans[i] = plan;
  }
  return {
    ...db,
    personal,
    rest,
    plans,
    profile: p,
    work: personal,
    weekend: rest,
    week: db.week?.map((i) =>
      i === db.work ? personal : i === db.weekend ? rest : i,
    ),
  };
}
export function switchPlan(day: Day, plan: Plan): Day {
  const done = day.plan.items.filter((b) => day.done.includes(b.id));
  const archived = done.filter(
    (b) => !plan.items.some((x) => x.name === b.name && x.start === b.start),
  );
  return {
    ...day,
    plan,
    done: plan.items
      .filter((x) => done.some((b) => x.name === b.name && x.start === b.start))
      .map((b) => b.id),
    skip: [],
    mode: undefined,
    from: undefined,
    active: undefined,
    delay: undefined,
    timer: undefined,
    events: [
      ...(day.events || []),
      ...archived.map((b) => ({
        kind: "完成",
        name: b.icon + b.name,
        at: b.start,
      })),
    ],
  };
}
