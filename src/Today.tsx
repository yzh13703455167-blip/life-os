import { useEffect, useState } from "react";
import { fmt, arrange } from "./plan";
import type { Day, Block } from "./plan";
import { first, stage, bedtime, answers } from "./life";
import type { Profile } from "./life";
import { Time } from "./Onboard";
import { Sheet } from "./Planner";
export type Patch = (v: Partial<Day>, message?: string) => void;
export const reasons: Record<string, string> = {
  刷短视频: "给自己留最后几分钟，然后把手机放远一点。",
  打游戏: "这局结束后先退出，明天再接着玩。",
  追剧: "先暂停自动连播，记下看到哪儿了。",
  聊天: "和对方说声晚安，明天再聊。",
  学习工作: "写下明天的第一步，今天先收尾。",
  想太多: "把挂心的事写进明天的安排，先不用解决。",
  想独处: "明天给自己留一点安静的时间。",
  自由太少: "给明天留一段属于自己的自由时间。",
  没有困意: "可以先放下屏幕，做一件安静的小事。",
};
export function Ritual({
  d,
  p,
  now,
  patch,
  open,
  next,
}: {
  d: Day;
  p: Profile;
  now: number;
  patch: Patch;
  open: (s: string) => void;
  next: () => void;
}) {
  const [why, ask] = useState(false);
  const evening = now >= d.plan.bed - 60 || d.winding;
  const cause = d.cause || first(p, "why");
  const goal = stage(p);
  return (
    <section className="panel rhythm">
      {evening ? (
        <>
          <div className="line">
            <h2>🌙 {d.ready != null ? "准备休息了" : "今晚慢慢收尾"}</h2>
            <small>
              {d.ready != null
                ? fmt(d.ready)
                : now >= d.plan.bed
                  ? "已到目标时间"
                  : "还有 " + (d.plan.bed - now) + " 分钟"}
            </small>
          </div>
          {d.ready == null && (
            <>
              <div className="chips compact">
                {["结束娱乐", "洗漱", "准备明天的物品", "设好闹钟"].map((x) => (
                  <button
                    key={x}
                    aria-pressed={d.checks?.includes(x) || false}
                    onClick={() =>
                      patch({
                        checks: d.checks?.includes(x)
                          ? d.checks.filter((y) => y !== x)
                          : [...(d.checks || []), x],
                      })
                    }
                  >
                    {d.checks?.includes(x) ? "✓ " : ""}
                    {x}
                  </button>
                ))}
              </div>
              <div className="toolbar">
                <button
                  className="primary"
                  onClick={() =>
                    patch({ ready: now, winding: true }, "已记录准备休息的时间")
                  }
                >
                  我准备睡觉了
                </button>
                <button className="link" onClick={() => ask(!why)}>
                  还不想睡
                </button>
              </div>
              {why && (
                <div className="chips compact">
                  {Object.keys(reasons).map((r) => (
                    <button
                      key={r}
                      aria-pressed={d.cause === r}
                      onClick={() => patch({ cause: r })}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              )}
              {cause && <p>{reasons[cause]}</p>}
            </>
          )}
          {d.ready != null && (
            <p>
              今晚先到这里，睡醒再记录大约几点入睡。{" "}
              <button
                className="link"
                onClick={() => patch({ ready: undefined, winding: false })}
              >
                撤销
              </button>
            </p>
          )}
          {d.winding && now < d.plan.bed - 60 && d.ready == null && (
            <button className="link" onClick={() => patch({ winding: false })}>
              退出提前睡前模式
            </button>
          )}
          <button className="wide" onClick={() => open("明天重新开始")}>
            {d.tomorrow ? "明天 · " + d.tomorrow : "安排我的明天"}
          </button>
        </>
      ) : (
        <>
          <div className="line">
            <h2>{d.up == null ? "☀️ 开始今天" : "🌱 今天的节奏"}</h2>
            <button className="link" onClick={() => open("昨晚睡眠")}>
              {d.up != null ? "起床 " + fmt(d.up) + " · 修改" : "补录睡眠"}
            </button>
          </div>
          {d.intention && <p>今天最想做 · {d.intention}</p>}
          {d.up == null && (
            <button
              className="wide"
              onClick={() =>
                patch(
                  { up: now % 1440 },
                  "已记录起床时间，可以继续补充昨晚睡眠",
                )
              }
            >
              我起床了 · {fmt(now)}
            </button>
          )}
          {d.up != null && d.sleep == null && (
            <button className="wide" onClick={() => open("昨晚睡眠")}>
              还记得昨晚几点睡着吗？
            </button>
          )}
          {(goal.bed !== p.bed || goal.wake !== p.wake) && (
            <details>
              <summary>作息调整 · 理想就寝 {bedtime(p.targetBed)}</summary>
              <p>
                当前阶段 {bedtime(p.bed)} 就寝、{fmt(p.wake)}{" "}
                起床。适应后再调整，今天可以保持原样。
              </p>
              <button className="link" onClick={next}>
                下一阶段 · {bedtime(goal.bed)} 睡 / {fmt(goal.wake)} 起
              </button>
            </details>
          )}
          {now >= 1080 && (
            <button className="wide" onClick={() => patch({ winding: true })}>
              提前进入睡前模式
            </button>
          )}
        </>
      )}
    </section>
  );
}
export function Quick({
  now,
  patch,
  d,
}: {
  now: number;
  patch: Patch;
  d: Day;
}) {
  const [name, set] = useState(""),
    [at, time] = useState(now),
    [len, duration] = useState("");
  return (
    <div className="sheetform stack">
      <div className="chips">
        {[
          "🍚 吃饭",
          "🚶 出门",
          "🏃 运动",
          "📖 学习",
          "🎮 娱乐",
          "💬 社交",
          "📱 刷手机",
          "🛏️ 躺床",
          "💤 午睡",
          "🛁 洗澡",
          "🧹 家务",
        ].map((v) => (
          <button key={v} aria-pressed={name === v} onClick={() => set(v)}>
            {v}
          </button>
        ))}
      </div>
      <input
        placeholder="还做了什么？"
        value={name}
        maxLength={38}
        onChange={(e) => set(e.target.value)}
      />
      <Time label="发生时间" value={at} set={time} />
      <input
        type="number"
        placeholder="时长（分钟，可选）"
        value={len}
        onChange={(e) => duration(e.target.value)}
      />
      <button
        className="primary"
        disabled={
          !name.trim() ||
          (!!len && (!Number.isInteger(+len) || +len < 1 || +len > 1440))
        }
        onClick={() =>
          patch(
            {
              events: [
                ...(d.events || []),
                { name, at, kind: "活动", minutes: +len || undefined },
              ],
            },
            "已记到今天的回顾",
          )
        }
      >
        保存活动
      </button>
      {!d.timer && !d.active && (
        <button
          className="wide"
          disabled={
            !name.trim() ||
            (!!len && (!Number.isInteger(+len) || +len < 1 || +len > 1440))
          }
          onClick={() =>
            patch(
              {
                timer: {
                  custom: name.trim(),
                  startAt: now,
                  id: "adhoc",
                  limit: (+len || 25) * 60,
                  paused: false,
                  since: Date.now(),
                  elapsed: 0,
                },
              },
              "计时已开始",
            )
          }
        >
          从现在开始计时 · {+len || 25} 分钟
        </button>
      )}
    </div>
  );
}
export function Replan({
  d,
  now,
  patch,
  p,
}: {
  d: Day;
  now: number;
  patch: Patch;
  p: Profile;
}) {
  const [mode, set] = useState(""),
    [delay, time] = useState(30);
  const from = now + (["临时有事", "休息"].includes(mode) ? delay : 0);
  const result = arrange({ ...d, mode, from, delay: undefined });
  const options = [
    ["调整", "⏰ 我起晚了"],
    ["轻松", "🌱 今天有点累"],
    ["重启", "🌙 今天已经乱了"],
    ["临时有事", "📅 临时有事"],
    ["休息", "☕ 休息一下"],
    ["结束", "🛋️ 今天提前结束"],
  ];
  if (["明天再说", "有点烦躁"].includes(first(p, "react")))
    options.unshift(...options.splice(2, 1));
  return (
    <div className="sheetform stack">
      <small>固定、进行中和已完成的安排会保留。确认后可以恢复原计划。</small>
      <div className="chips">
        {options.map(([v, t]) => (
          <button key={v} aria-pressed={mode === v} onClick={() => set(v)}>
            {t}
          </button>
        ))}
      </div>
      {["临时有事", "休息"].includes(mode) && (
        <select value={delay} onChange={(e) => time(+e.target.value)}>
          {[15, 30, 60, 90, 120, 180].map((m) => (
            <option key={m} value={m}>
              {m} 分钟后继续
            </option>
          ))}
        </select>
      )}
      {mode && (
        <>
          <strong>调整预览 · {bedtime(d.plan.bed)} 就寝</strong>
          {result.placed
            .filter(
              (b) =>
                !d.done.includes(b.id) &&
                !d.skip.includes(b.id) &&
                b.start + b.len > now,
            )
            .map((b) => (
              <div className="line" key={b.id}>
                {fmt(b.start)} {b.icon} {b.name}
                <small>{b.len} 分钟</small>
              </div>
            ))}
          <small>
            暂不安排 · {result.removed.map((b) => b.name).join("、") || "无"}
          </small>
          <button
            className="primary"
            onClick={() =>
              patch({ mode, from, delay: undefined }, "已按剩余时间调整")
            }
          >
            确认调整
          </button>
        </>
      )}
    </div>
  );
}
export function startTimer(b: Block) {
  return {
    id: b.id,
    elapsed: 0,
    since: Date.now(),
    limit: b.len * 60,
    paused: false,
  };
}
export function Countdown({
  d,
  patch,
  finish,
  enabled,
}: {
  d: Day;
  patch: Patch;
  finish: () => void;
  enabled: boolean;
}) {
  const t = d.timer!,
    [at, tick] = useState(Date.now());
  const used =
    t.elapsed + (t.paused ? 0 : Math.max(0, Math.floor((at - t.since) / 1000)));
  const left = Math.max(0, t.limit - used);
  useEffect(() => {
    if (t.paused || !left) return;
    const id = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [t.paused, left === 0]);
  useEffect(() => {
    if (
      !left &&
      enabled &&
      "Notification" in window &&
      Notification.permission === "granted"
    ) {
      try {
        new Notification("Life OS", {
          body: "计时结束，休息一下吧。",
          tag: "life-timer",
        });
      } catch {
        /* Page displays completion in all browsers. */
      }
    }
  }, [left === 0, enabled]);
  return (
    <section className="panel rhythm">
      <div className="line">
        <strong>
          {t.custom || d.plan.items.find((b) => b.id === t.id)?.name}
        </strong>
        <b className="digits">
          {left
            ? Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0")
            : "时间到了"}
        </b>
      </div>
      <div className="chips compact">
        {left > 0 && (
          <button
            onClick={() => {
              tick(Date.now());
              patch({
                timer: {
                  ...t,
                  elapsed: used,
                  since: Date.now(),
                  paused: !t.paused,
                },
              });
            }}
          >
            {t.paused ? "继续计时" : "暂停"}
          </button>
        )}
        <button
          onClick={() => {
            tick(Date.now());
            patch({
              timer: {
                ...t,
                elapsed: used,
                limit: Math.max(used, t.limit) + 600,
                since: Date.now(),
                paused: false,
              },
            });
          }}
        >
          再给我 10 分钟
        </button>
        <button onClick={finish}>结束并完成</button>
      </div>
    </section>
  );
}
export function Tomorrow({
  d,
  p,
  up,
  commit,
}: {
  d: Day;
  p: Profile;
  up: number;
  commit: (v: string, t: number) => void;
}) {
  const [wish, set] = useState(d.tomorrow || ""),
    [wake, time] = useState(up);
  return (
    <div className="sheetform stack">
      <p>今天就到这里。明天，你最想做好什么？</p>
      <div className="chips">
        {[
          ...new Set([
            "按时起床",
            "正常吃饭",
            "出门走走",
            "给自己 30 分钟",
            ...answers(p, "wish"),
          ]),
        ].map((w) => (
          <button key={w} aria-pressed={w === wish} onClick={() => set(w)}>
            {w}
          </button>
        ))}
      </div>
      <input
        value={wish}
        maxLength={40}
        placeholder="写一件小事"
        onChange={(e) => set(e.target.value)}
      />
      <Time label="明早起床目标" value={wake} set={time} />
      <small>会保留已有固定安排，冲突时提示调整。</small>
      <button
        className="primary"
        disabled={!wish.trim() || wake < 240}
        onClick={() => commit(wish, wake)}
      >
        安排我的明天
      </button>
    </div>
  );
}
export function More({
  d,
  b,
  patch,
  close,
  move,
}: {
  d: Day;
  b: Block;
  patch: Patch;
  close: () => void;
  move: () => void;
}) {
  const [error, warn] = useState("");
  function replace(len: number, name: string) {
    const items = d.plan.items.map((v) =>
      v.id === b.id ? { ...v, name, len } : v,
    );
    const next = d.plan.items.find((x) => x.start > b.start);
    if (b.start + len > (next?.start ?? d.plan.bed))
      return warn("后面已有安排，剩余时间不够。");
    patch({ plan: { ...d.plan, items } }, "已调整今天的活动");
  }
  return (
    <Sheet name={b.name} close={close}>
      <div className="options sheetform">
        {b.kind === "弹性" && (
          <>
            <button
              onClick={() => replace(Math.min(b.len, 5), b.easy || b.name)}
            >
              轻量 · {b.easy || "只做 5 分钟"}
            </button>
            <button onClick={() => replace(b.len + 10, b.stretch || b.name)}>
              挑战 · {b.stretch || "增加 10 分钟"}
            </button>
          </>
        )}
        <button onClick={move}>移到明天</button>
        <button
          onClick={() => patch({ skip: [...d.skip, b.id] }, "今天已跳过")}
        >
          今天跳过
        </button>
        {error && <p>{error}</p>}
      </div>
    </Sheet>
  );
}
