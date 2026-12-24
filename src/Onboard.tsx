import { useLayoutEffect, useState, useRef, useEffect } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Sunrise,
  Sparkles,
  Pause,
  Play,
} from "lucide-react";
import {
  answers,
  first,
  initial,
  makePlan,
  rolePlan,
  title,
  bedtime,
  stage,
} from "./life";
import type { Profile } from "./life";
import { fmt, mins, night, presets } from "./plan";
import type { Plan } from "./plan";
export function Time({
  value,
  set,
  label,
}: {
  value: number;
  set: (v: number) => void;
  label: string;
}) {
  return (
    <label>
      {label}
      <span className="time-field">
        <span aria-hidden="true">{fmt(value)}</span>
        <input
          required
          type="time"
          aria-label={label}
          value={fmt(value)}
          onChange={(e) => e.target.value && set(mins(e.target.value))}
        />
      </span>
    </label>
  );
}
type Q = [string, string, string, number, string?];
const core: Q[] = [
  [
    "goal",
    "你想先改变什么？",
    "🌙 改善熬夜|🌤️ 早睡早起|🔋 恢复精力|📵 少刷手机|🌱 减少拖延|📚 专注学习|🏃 运动习惯|🧭 安排生活",
    3,
  ],
  [
    "role",
    "你的日常更接近哪种？",
    "🎓 大学生|💼 上班族|📝 备考中|💻 自由职业|🏡 居家生活|🎒 中学生|🔄 轮班工作|🌿 休息调整|✨ 其他",
    1,
  ],
  [
    "state",
    "最近两周，过得怎么样？",
    "🌧️ 很混乱|🥱 有点累|🌤️ 还可以|🌱 渐入佳境|☀️ 状态很好",
    1,
  ],
  ["sleep", "你想几点睡，几点起？", "", 1],
  [
    "style",
    "一天安排得多满才舒服？",
    "🍃 自由随性|☕ 轻度规划|⚖️ 平衡安排|🗓️ 详细规划",
    1,
    "从只看几件小事，到按时间安排一整天",
  ],
];
const extra: Q[] = [
  [
    "why",
    "什么让你舍不得睡？",
    "📱 刷短视频|🎮 打游戏|🍿 追剧|💬 聊天|📚 学习工作|💭 想太多|🌃 想独处|🕰️ 自由太少|😶 没有困意",
    3,
  ],
  [
    "interest",
    "空闲时，你喜欢做什么？",
    "🎮 游戏|🎧 音乐|📸 摄影|🌿 散步|🍿 追剧|🚲 骑行|🥂 聚会|📚 阅读|🎨 画画",
    5,
  ],
  [
    "wish",
    "想培养什么新爱好？",
    "📖 阅读|🌎 英语|🏋️ 健身|🎸 乐器|🥗 做饭|🏃 跑步|💻 编程|🧑‍🤝‍🧑 交朋友",
    3,
  ],
  [
    "effort",
    "以往的计划执行得怎样？",
    "✅ 基本完成|🐢 偶尔拖延|🍂 容易放弃|🫠 很难开始|🪁 不爱限制",
    1,
  ],
  [
    "react",
    "计划被打乱时，你会？",
    "🔄 重新安排|🧩 做剩下的|🌧️ 有点烦躁|🌅 明天再说|🍃 顺其自然",
    1,
  ],
  [
    "peak",
    "什么时候最有精神？",
    "🌅 清晨|☀️ 上午|🌤️ 下午|🌇 傍晚|🌙 晚上|✨ 深夜|🎲 每天不同|🪫 经常没劲",
    1,
  ],
  [
    "tone",
    "喜欢怎样的陪伴？",
    "🌷 温柔陪伴|🤝 朋友聊天|🎯 简洁直接|🔥 积极鼓励|🧭 理性分析",
    1,
  ],
];
const colors = [
  "#b5acff",
  "#ffd093",
  "#92e5cb",
  "#a5d6ff",
  "#ffb3c8",
  "#cdb2fa",
  "#ffe68e",
  "#9bdada",
  "#f0baec",
];
function Orbs({
  options,
  chosen,
  toggle,
  pause,
}: {
  options: string[];
  chosen: string[];
  toggle: (x: string) => void;
  pause: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const kick = useRef(-1);
  useLayoutEffect(() => {
    const box = ref.current!;
    let frame = 0;
    function init() {
      cancelAnimationFrame(frame);
      const w = box.clientWidth,
        h = box.clientHeight,
        n = box.children.length;
      const rows =
        n <= 4
          ? [2, 2]
          : n === 5
            ? [2, 1, 2]
            : n === 6
              ? [2, 2, 2]
              : n === 7
                ? [2, 3, 2]
                : n === 8
                  ? [3, 2, 3]
                  : [3, 3, 3];
      const scale = Math.min(w / Math.max(...rows), h / rows.length);
      let i = 0;
      const balls = rows.flatMap((count, j) =>
        Array.from({ length: count }, (_, k) => {
          const id = i++,
            el = box.children[id] as HTMLElement;
          const r =
            scale *
            [0.49, 0.422, 0.46, 0.47, 0.52, 0.418, 0.49, 0.437, 0.45][id] *
            (count === 1 ? 1.16 : 1);
          const x = w / 2 + (k - (count - 1) / 2) * scale * 0.98,
            y = h / 2 + (j - (rows.length - 1) / 2) * scale * 0.98;
          el.style.width = el.style.height = 2 * r + "px";
          el.style.fontSize = Math.max(12, Math.min(17, r * 0.265)) + "px";
          return { x, y, r, el, id, ax: x, ay: y, vx: 0, vy: 0 };
        }),
      );
      let start = performance.now(),
        last = start;
      function draw(t: number) {
        const dt = Math.min(2, (t - last) / 16.67),
          sec = (t - start) / 1000;
        last = t;
        for (const b of balls) {
          const a = sec * 1.12 + b.id * 2.36;
          if (kick.current === b.id) {
            b.vy = -2.7;
            b.vx = b.x > w / 2 ? -2 : 2;
          }
          b.vx =
            (b.vx + ((b.ax - b.x) * 0.008 + Math.cos(a) * 0.135) * dt) *
            Math.pow(0.935, dt);
          b.vy =
            (b.vy + ((b.ay - b.y) * 0.008 + Math.sin(a * 1.35) * 0.13) * dt) *
            Math.pow(0.935, dt);
          b.x += b.vx * dt;
          b.y += b.vy * dt;
        }
        kick.current = -1;
        for (let pass = 0; pass < 8; pass++)
          for (const b of balls) {
            for (const o of balls.slice(b.id + 1)) {
              const dx = o.x - b.x,
                dy = o.y - b.y,
                d = Math.hypot(dx, dy) || 1,
                over = b.r + o.r + 4 - d;
              if (over <= 0) continue;
              const x = dx / d,
                y = dy / d,
                speed =
                  Math.max(0, (b.vx - o.vx) * x + (b.vy - o.vy) * y) * 0.84;
              b.x -= (over * x) / 2;
              b.y -= (over * y) / 2;
              o.x += (over * x) / 2;
              o.y += (over * y) / 2;
              b.vx -= speed * x;
              b.vy -= speed * y;
              o.vx += speed * x;
              o.vy += speed * y;
            }
            if (b.x < b.r || b.x > w - b.r) b.vx *= -0.7;
            if (b.y < b.r || b.y > h - b.r) b.vy *= -0.7;
            b.x = Math.max(b.r, Math.min(w - b.r, b.x));
            b.y = Math.max(b.r, Math.min(h - b.r, b.y));
          }
        for (const b of balls)
          b.el.style.transform =
            "translate3d(" + (b.x - b.r) + "px," + (b.y - b.r) + "px,0)";
        if (!pause) frame = requestAnimationFrame(draw);
      }
      draw(start);
    }
    init();
    const ro = new ResizeObserver(init);
    ro.observe(box);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [pause, options.length]);
  return (
    <div className="orbfield" ref={ref}>
      {options.map((op, i) => {
        const [emoji, name] = op.split(" ");
        return (
          <button
            key={name}
            aria-pressed={chosen.includes(name)}
            aria-label={name}
            style={{ "--orb": colors[i] } as React.CSSProperties}
            onClick={() => {
              kick.current = i;
              toggle(name);
            }}
          >
            <span style={{ animationDelay: i * 0.045 + "s" }}>
              <b>{emoji}</b>
              {name}
              {chosen.includes(name) && (
                <>
                  <i>
                    <Check size={14} />
                  </i>
                  {!pause && <em className="pulse" />}
                </>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
export function Onboard({
  nickname,
  profile,
  plan,
  finish,
  cancel,
}: {
  nickname: string;
  profile?: Profile;
  plan: Plan;
  finish: (p: Profile, apply: boolean, name: string) => void;
  cancel?: () => void;
}) {
  const [name, rename] = useState(nickname),
    [p, set] = useState(profile || initial(plan)),
    [page, move] = useState(0),
    [detail, more] = useState(false),
    [custom, text] = useState(""),
    [pause, stop] = useState(
      () => matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
  const goals = answers(p, "goal"),
    deep = extra.filter(
      ([k]) =>
        k !== "why" ||
        goals.some((x) => ["改善熬夜", "早睡早起", "少刷手机"].includes(x)),
    );
  const list = detail ? deep : core,
    q = list[page],
    result = page === 99,
    gate = !result && !q;
  const [k, ask, opts, max, hint] = q || ["", "", "", 0];
  const selected = answers(p, k);
  function toggle(v: string) {
    const arr = selected.includes(v)
      ? selected.filter((x) => x !== v)
      : max === 1
        ? [v]
        : selected.length < max
          ? [...selected, v]
          : selected;
    const preset = presets[rolePlan[v] ?? 0];
    set({
      ...p,
      ...(k === "role" && !profile && !p.answers.schedule
        ? initial(preset)
        : {}),
      answers: { ...p.answers, [k]: arr },
    });
  }
  const valid =
    k === "sleep"
      ? p.wake >= 240 &&
        p.targetWake >= 240 &&
        Math.min(p.bed, p.targetBed) - Math.max(p.wake, p.targetWake) >= 180
      : selected.length > 0;
  useEffect(() => {
    window.scrollTo(0, 0);
    text("");
  }, [page, detail]);
  function back() {
    if (result) {
      move(detail ? deep.length - 1 : core.length);
    } else if (page) move(page - 1);
    else if (detail) {
      more(false);
      move(core.length);
    } else cancel?.();
  }
  const [rest, previewRest] = useState(false);
  const firstPlan = makePlan(p, rest);
  return (
    <div className="welcome">
      <div className="wtop">
        <div className="brand">
          <i>
            <Sunrise />
          </i>
          Life OS
        </div>
        {cancel && <button onClick={cancel}>取消修改</button>}
        <button
          className="motion"
          aria-label={pause ? "开启动画" : "暂停动画"}
          onClick={() => stop(!pause)}
        >
          {pause ? <Play size={16} /> : <Pause size={16} />}
        </button>
      </div>
      <div className={"wizard " + (!q || k === "sleep" ? "single" : "")}>
        <div className="question">
          <div className="kicker">
            <Sparkles size={16} />
            {result
              ? "你的生活画像"
              : gate
                ? "基础资料已完成"
                : (detail ? "更多偏好 · 可选" : "基础资料 · 必选") +
                  "　" +
                  (page + 1) +
                  " / " +
                  list.length}
          </div>
          {q && (
            <div className="meter">
              {list.map(([id], i) => (
                <i key={id} className={page >= i ? "lit" : ""} />
              ))}
            </div>
          )}
          <h1>{result ? title(p) : gate ? "还想让计划更贴合你吗？" : ask}</h1>
          <p>
            {result
              ? first(p, "role") +
                " · " +
                first(p, "style") +
                " · " +
                first(p, "state")
              : gate
                ? "再选几个喜欢的活动和陪伴方式，或直接看看你的第一份计划。"
                : k === "sleep"
                  ? "轻点月亮和太阳调时间，凌晨算次日。"
                  : hint ||
                    (max === 1
                      ? "点一个最像你的气泡。"
                      : "点选气泡，最多选 " +
                        max +
                        " 个。" +
                        (selected.length === max ? " 再点一次可以取消。" : ""))}
          </p>
          {q && k !== "sleep" && (
            <div className="chosen" aria-live="polite">
              {selected.map((x) => (
                <button
                  className={
                    opts.split("|").some((v) => v.endsWith(" " + x))
                      ? "builtin"
                      : "userchoice"
                  }
                  key={x}
                  onClick={() => toggle(x)}
                >
                  {x} ×
                </button>
              ))}
            </div>
          )}
        </div>
        {q && k !== "sleep" && (
          <Orbs
            key={k}
            options={opts.split("|")}
            chosen={selected}
            toggle={toggle}
            pause={pause}
          />
        )}
        {["interest", "wish"].includes(k) && (
          <form
            className="custom"
            onSubmit={(e) => {
              e.preventDefault();
              if (
                custom.trim() &&
                !selected.includes(custom.trim()) &&
                selected.length < max
              ) {
                toggle(custom.trim());
                text("");
              }
            }}
          >
            <input
              maxLength={12}
              placeholder="也可以写一个自己的选项"
              value={custom}
              onChange={(e) => text(e.target.value)}
            />
            <button disabled={selected.length >= max}>添加</button>
          </form>
        )}
        {k === "sleep" && (
          <div className="orbit-settings" data-motion={!pause}>
            {(["bed", "targetBed"] as const).map((x) => {
              const y = x === "bed" ? "wake" : "targetWake";
              const duration = (p[y] - p[x] + 1440) % 1440;
              return (
                <div key={x} className="orbit-pair">
                  <Time
                    label="就寝"
                    value={p[x]}
                    set={(v) =>
                      set({
                        ...p,
                        [x]: night(v),
                        answers: { ...p.answers, schedule: ["有"] },
                      })
                    }
                  />
                  <div className="orbit-span">
                    <h2>{x === "bed" ? "现在的作息" : "理想作息"}</h2>
                    <div className="orbit-link" aria-hidden="true">
                      <i />✦<i />
                    </div>
                    <small aria-live="polite">
                      {Math.floor(duration / 60)} 小时
                      {duration % 60 ? " " + (duration % 60) + " 分" : ""}
                    </small>
                  </div>
                  <Time
                    label="起床"
                    value={p[y]}
                    set={(v) =>
                      set({
                        ...p,
                        [y]: v,
                        answers: { ...p.answers, schedule: ["有"] },
                      })
                    }
                  />
                </div>
              );
            })}
            <div
              className="step-choices"
              role="group"
              aria-label="每次调整分钟数"
            >
              <h2>每次想调整多久？</h2>
              <div>
                {[10, 15, 20, 30].map((n) => (
                  <button
                    key={n}
                    aria-pressed={p.step === n}
                    onClick={() => set({ ...p, step: n })}
                  >
                    {n} 分钟
                  </button>
                ))}
              </div>
            </div>
            {!valid && (
              <small>
                当前版本按 04:00 换日，请检查起床与就寝的先后，白天至少留 3
                小时。
              </small>
            )}
          </div>
        )}
        {gate && (
          <div className="gateart">
            🌙<i>✧</i>
            <b>✦</b>
          </div>
        )}
        {result && (
          <section className="panel summary">
            <strong>{goals.join(" · ")}</strong>
            <label className="nickname">
              怎么称呼你？
              <input
                placeholder="昵称（可选）"
                value={name}
                maxLength={10}
                onChange={(e) => rename(e.target.value)}
              />
            </label>
            <p>
              先从 {fmt(p.wake)} 起床、{bedtime(p.bed)} 就寝开始。
              {p.bed !== p.targetBed || p.wake !== p.targetWake
                ? "下一阶段建议 " +
                  fmt(stage(p).wake) +
                  " 起床、" +
                  bedtime(stage(p).bed) +
                  " 就寝，由你决定何时调整。"
                : ""}
            </p>
            <div className="chips compact">
              <button aria-pressed={!rest} onClick={() => previewRest(false)}>
                日常计划
              </button>
              <button aria-pressed={rest} onClick={() => previewRest(true)}>
                休息日计划
              </button>
            </div>
            <p>
              {first(p, "wish") ? "先从「" + first(p, "wish") + "」开始。" : ""}
              {first(p, "interest")
                ? "为「" + first(p, "interest") + "」留一点时间。"
                : ""}
              {first(p, "tone") ? "提示风格 · " + first(p, "tone") : ""}
            </p>
            {firstPlan.items.map((b) => (
              <div key={b.id} className="line">
                <span>
                  {b.icon} {b.name}
                </span>
                <small>
                  {fmt(b.start)} · {b.len} 分钟
                </small>
              </div>
            ))}
            <small>
              依据你的选择生成。应用会更新两套推荐模板，已有记录和自建模板保留。固定时段请按你的实际情况修改。
            </small>
          </section>
        )}
        <div className="wizardactions">
          <div className="line">
            {(page > 0 || detail || cancel) && (
              <button aria-label="上一步" className="motion" onClick={back}>
                <ArrowLeft size={19} />
              </button>
            )}
            <button
              className="primary"
              disabled={!!q && !valid}
              onClick={() => {
                if (result) finish(p, true, name);
                else if (gate) {
                  more(true);
                  move(0);
                } else move(page + 1 === list.length && detail ? 99 : page + 1);
              }}
            >
              {result
                ? "应用计划，进入今日"
                : gate
                  ? "继续了解我"
                  : page + 1 === list.length && detail
                    ? "查看生活画像"
                    : "继续"}
              <ArrowRight size={17} />
            </button>
          </div>
          {(gate || (detail && q)) && (
            <button className="skip" onClick={() => move(99)}>
              暂时跳过，查看结果
            </button>
          )}
          {detail && q && (
            <button
              className="skip"
              onClick={() => move(page === list.length - 1 ? 99 : page + 1)}
            >
              跳过本题
            </button>
          )}
          {result && (
            <button className="skip" onClick={() => finish(p, false, name)}>
              只保存偏好，沿用原计划
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
