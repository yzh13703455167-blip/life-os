import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Time } from "./Onboard";
import { Sheet } from "./Planner";
import { fmt, night, validate } from "./plan";
import { plus, dayAt, sleepMinutes, uid } from "./life";
import type { Store } from "./life";
import type { Day, Plan } from "./plan";
export const faces = {
  energy: ["🪫", "😴", "😐", "🙂", "⚡"],
  mood: ["😢", "😞", "😐", "😊", "😁"],
};
export function SleepForm({
  d,
  done,
}: {
  d: Day;
  done: (v: Partial<Day>) => void;
}) {
  const [sleep, set] = useState(d.sleep ?? d.plan.bed % 1440),
    [up, wake] = useState(d.up ?? d.plan.wake),
    [unknown, skip] = useState(false);
  const n = (up - sleep + 1440) % 1440;
  return (
    <div className="sheetform stack">
      <small>按醒来日期保存。默认时间来自计划，请按实际情况修改。</small>
      {!unknown && <Time label="入睡时间" value={sleep} set={set} />}
      <Time label="醒来时间" value={up} set={wake} />
      <label className="toolbar">
        <input
          type="checkbox"
          checked={unknown}
          onChange={(e) => skip(e.target.checked)}
        />
        想不起来几点入睡
      </label>
      <strong>
        {unknown
          ? "仅记录醒来时间"
          : "估计睡眠 " + Math.floor(n / 60) + " 小时 " + (n % 60) + " 分"}
      </strong>
      <button
        disabled={!unknown && !n}
        className="primary"
        onClick={() => done({ sleep: unknown ? undefined : sleep, up })}
      >
        保存睡眠
      </button>
    </div>
  );
}
function avg(a: number[]) {
  return a.length ? a.reduce((s, v) => s + v, 0) / a.length : undefined;
}
function report(db: Store, key: string, n: number) {
  const days = Array.from(
    { length: n },
    (_, i) => db.days[plus(key, -i)],
  ).filter(Boolean);
  const entries = Array.from({ length: n }, (_, i) => plus(key, -i))
    .filter((k) => sleepMinutes(db.days[k]) != null)
    .map((k) => ({ ...db.days[k], date: k }));
  const m = avg(entries.map((d) => sleepMinutes(d)!));
  const asleep = entries.map((d) => night(d.sleep!)),
    bed = avg(asleep),
    up = avg(entries.map((d) => d.up!));
  const scores = (k: "energy" | "mood") => {
    const all = days.flatMap((d) => (d[k] ? [d[k]!] : []));
    return all.length
      ? avg(all)!.toFixed(1) + "/5（" + all.length + " 天）"
      : "暂无";
  };
  const reasons = days.flatMap((d) =>
    d.cause
      ? [d.cause]
      : d.reason &&
          [
            "刷手机",
            "起晚了",
            "临时有事",
            "太累了",
            "计划太多",
            "一切顺利",
          ].includes(d.reason)
        ? [d.reason]
        : [],
  );
  const reason = reasons.sort(
    (a, b) =>
      reasons.filter((x) => x === b).length -
      reasons.filter((x) => x === a).length,
  )[0];
  const delta = avg(
    entries.map(
      (d) =>
        night(d.sleep!) -
        (db.days[plus(d.date, -1)]?.plan.bed ??
          dayAt(db, plus(d.date, -1)).plan.bed),
    ),
  );
  const previous = avg(
    Array.from({ length: n }, (_, i) => db.days[plus(key, -n - i)]).flatMap(
      (d) => (d?.sleep != null ? [night(d.sleep)] : []),
    ),
  );
  const lines = [
    "最近 " + n + " 天 · 睡眠记录 " + entries.length + " 天",
    m != null
      ? "平均睡眠 " +
        (m / 60).toFixed(1) +
        " 小时 · 入睡 " +
        fmt(Math.round(bed!)) +
        " · 起床 " +
        fmt(Math.round(up!))
      : "睡眠信息不足",
    "精力 " + scores("energy") + "，心情 " + scores("mood"),
    "运动记录 " +
      days.flatMap((d) => d.events || []).filter((e) => e.name.includes("运动"))
        .length +
      " 次 · 有出门记录 " +
      days.filter((d) => d.events?.some((e) => e.name.includes("出门")))
        .length +
      " 天",
  ];
  if (delta != null)
    lines.push(
      "较当日目标平均" +
        (delta >= 0 ? "晚" : "早") +
        Math.abs(Math.round(delta)) +
        " 分钟入睡",
    );
  const work = entries.filter(
    (d) => ![0, 6].includes(new Date(d.date).getUTCDay()),
  );
  const weekend = entries.filter((d) => !work.includes(d));
  if (work.length >= 2 && weekend.length >= 2)
    lines.push(
      "周一至周五平均入睡 " +
        fmt(Math.round(avg(work.map((d) => night(d.sleep!)))!)) +
        "（" +
        work.length +
        " 天），周末 " +
        fmt(Math.round(avg(weekend.map((d) => night(d.sleep!)))!)) +
        "（" +
        weekend.length +
        " 天）",
    );
  if (entries.length >= 3) {
    lines.push(
      "入睡时间跨度 " + (Math.max(...asleep) - Math.min(...asleep)) + " 分钟",
    );
    if (previous != null)
      lines.push(
        "与前 " +
          n +
          " 天有记录的日期相比，平均入睡" +
          (bed! > previous ? "推迟" : "提前") +
          Math.round(Math.abs(bed! - previous)) +
          " 分钟",
      );
  }
  if (reason)
    lines.push(
      "常见反馈：" +
        reason +
        "（" +
        reasons.filter((v) => v === reason).length +
        " 次）",
    );
  const pair = days.filter((d) => d.mood && d.events?.length);
  const outdoor = pair.filter((d) =>
    d.events?.some((e) => e.name.includes("出门")),
  );
  const other = pair.filter((d) => !outdoor.includes(d));
  if (outdoor.length >= 3 && other.length >= 3)
    lines.push(
      "有出门记录的 " +
        outdoor.length +
        " 天心情均分 " +
        avg(outdoor.map((d) => d.mood!))!.toFixed(1) +
        "，其他有活动记录的 " +
        other.length +
        " 天为 " +
        avg(other.map((d) => d.mood!))!.toFixed(1) +
        "。仅反映关联。",
    );
  if (entries.length >= 3 && delta! > 20)
    lines.push("下周可以试试提前留一段放松时间，看看入睡时间的变化。");
  const skipped = days.filter((d) =>
    d.plan.items.some((b) => d.skip.includes(b.id) && b.start < 720),
  );
  if (skipped.length >= 3)
    lines.push(
      "有 " + skipped.length + " 天跳过了上午的活动。要把其中一项换到下午吗？",
    );
  return lines;
}
export function Review({
  db,
  today,
  save,
  notify,
  plans,
}: {
  db: Store;
  today: string;
  save: (v: Store) => void;
  notify: (s: string) => void;
  plans: () => void;
}) {
  const [date, pick] = useState(today),
    [month, change] = useState(today.slice(0, 7)),
    [metric, metricSet] = useState("心情"),
    [period, periodSet] = useState(7),
    [graph, plot] = useState("睡眠时长"),
    [modal, open] = useState(""),
    [json, input] = useState(""),
    [err, error] = useState(""),
    [imported, preview] = useState<Plan>();
  const d = dayAt(db, date),
    lines = report(db, today, period);
  function patch(v: Partial<Day>) {
    save({ ...db, days: { ...db.days, [date]: { ...d, ...v } } });
    open("");
    notify("已保存 " + date);
  }
  const start = month + "-01",
    offset = (new Date(start).getUTCDay() + 6) % 7;
  const chart = Array.from({ length: period }, (_, i) => {
    const k = plus(today, i - period + 1);
    const day = db.days[k];
    const n =
      graph === "睡眠时长"
        ? sleepMinutes(day)
        : graph === "入睡"
          ? day?.sleep != null
            ? night(day.sleep)
            : undefined
          : day?.up;
    return { key: k, n };
  });
  const prompt =
    lines.join("\n") +
    '\n请根据以上汇总给出调整建议。仅返回一行 JSON，使用 24 小时制。格式示例 {"name":"新日常","wake":"08:00","bed":"23:30","items":[{"name":"散步","start":"17:00","len":20}]}。避免时间重叠。';
  function parse() {
    try {
      const raw = JSON.parse(json.trim().replace(/^```(?:json)?|```$/g, ""));
      function read(t: string) {
        if (typeof t !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(t))
          throw Error();
        return night(+t.slice(0, 2) * 60 + +t.slice(3));
      }
      if (
        !Array.isArray(raw.items) ||
        !raw.items.length ||
        raw.items.length > 40 ||
        typeof raw.name !== "string"
      )
        throw Error();
      const p: Plan = {
        name: raw.name.trim().slice(0, 12),
        wake: read(raw.wake),
        bed: read(raw.bed),
        items: raw.items.map(
          (b: { name: string; start: string; len: number }) => {
            if (typeof b.name !== "string" || !Number.isInteger(b.len))
              throw Error();
            return {
              id: uid(),
              name: b.name.slice(0, 28),
              icon: "🌱",
              kind: "弹性",
              start: read(b.start),
              len: b.len,
            };
          },
        ),
      };
      if (p.wake >= 1440 || !p.name || validate(p)) throw Error();
      if (db.plans.some((v) => v.name === p.name))
        return error("模板名称重复，请修改名称");
      preview(p);
      error("");
    } catch {
      error("格式或时间有误，请核对示例、活动时长及重叠情况。");
    }
  }
  return (
    <div className="editor">
      <h1>生活回顾</h1>
      <section className="panel">
        <div className="line">
          <button
            aria-label="上个月"
            onClick={() => {
              const k = plus(start, -1);
              change(k.slice(0, 7));
              pick(k);
            }}
          >
            <ChevronLeft />
          </button>
          <h2>{month}</h2>
          <button
            aria-label="下个月"
            disabled={month === today.slice(0, 7)}
            onClick={() => {
              const m = plus(start, 32).slice(0, 7);
              change(m);
              pick(m === today.slice(0, 7) ? today : m + "-01");
            }}
          >
            <ChevronRight />
          </button>
        </div>
        <div className="chips compact">
          {["心情", "精力", "睡眠", "作息", "活动"].map((k) => (
            <button
              key={k}
              aria-pressed={metric === k}
              onClick={() => metricSet(k)}
            >
              {k}
            </button>
          ))}
        </div>
        <div className="calendar">
          {Array.from("一二三四五六日").map((w) => (
            <small key={w}>{w}</small>
          ))}
          {Array.from({ length: offset }, (_, i) => (
            <i key={i} />
          ))}
          {Array.from({ length: 31 }, (_, i) => plus(start, i))
            .filter((k) => k.startsWith(month))
            .map((k) => {
              const v = db.days[k],
                n = sleepMinutes(v);
              return (
                <button
                  key={k}
                  disabled={k > today}
                  aria-pressed={date === k}
                  onClick={() => pick(k)}
                >
                  {+k.slice(-2)}
                  <small>
                    {!v
                      ? "·"
                      : metric === "心情"
                        ? faces.mood[(v.mood || 0) - 1]
                        : metric === "精力"
                          ? faces.energy[(v.energy || 0) - 1]
                          : metric === "睡眠"
                            ? n
                              ? (n / 60).toFixed(1) + "h"
                              : "·"
                            : metric === "作息"
                              ? v.sleep != null
                                ? fmt(v.sleep)
                                : "·"
                              : v.done.length + (v.events?.length || 0) || "·"}
                  </small>
                </button>
              );
            })}
        </div>
      </section>
      <section className="panel stack">
        <div className="line">
          <h2>
            {date.slice(5)} · {d.plan.name}
          </h2>
          <button className="link" onClick={() => open("记录睡眠")}>
            补录 / 修改
          </button>
        </div>
        <small>
          入睡 {d.sleep != null ? fmt(d.sleep) : "—"}　起床{" "}
          {d.up != null ? fmt(d.up) : "—"}　精力{" "}
          {faces.energy[(d.energy || 0) - 1] || "—"}　心情{" "}
          {faces.mood[(d.mood || 0) - 1] || "—"}
        </small>
        {d.plan.items
          .filter((x) => d.done.includes(x.id))
          .map((x) => (
            <span key={x.id}>
              ✓ {x.icon} {x.name}
            </span>
          ))}
        {d.events?.map((e, i) => (
          <div key={i} className="line">
            <span>
              {fmt(e.at)}　{e.name} {e.minutes ? e.minutes + " 分钟" : ""}
            </span>
            <button
              onClick={() =>
                patch({ events: d.events?.filter((_, j) => j !== i) })
              }
            >
              移除
            </button>
          </div>
        ))}
        {d.ready != null && (
          <small>
            准备休息 {fmt(d.ready)} {d.cause && "· " + d.cause}
          </small>
        )}
        {d.note && <p>{d.note}</p>}
        <button className="link" onClick={() => open("编辑记录")}>
          编辑心情、精力和回顾
        </button>
      </section>
      <section className="panel stack">
        <div className="line">
          <h2>生活报告</h2>
          <div className="chips compact">
            {[7, 30].map((v) => (
              <button
                key={v}
                aria-pressed={period === v}
                onClick={() => periodSet(v)}
              >
                {v} 天
              </button>
            ))}
          </div>
        </div>
        <div className="chips compact">
          {["睡眠时长", "入睡", "起床"].map((name) => (
            <button
              key={name}
              aria-pressed={graph === name}
              onClick={() => plot(name)}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="chart">
          {chart.map(({ key, n }) => (
            <div key={key} title={key}>
              {period === 7 && n != null
                ? graph === "睡眠时长"
                  ? (n / 60).toFixed(1)
                  : fmt(n)
                : ""}
              <i
                style={{
                  height:
                    n != null
                      ? graph === "入睡"
                        ? Math.max(5, (n - 1080) / 5)
                        : n / 8
                      : 2,
                  width: period === 7 ? 20 : 5,
                }}
              />
              {period === 7 ? key.slice(-2) : ""}
            </div>
          ))}
        </div>
        {lines.map((l) => (
          <div key={l}>{l}</div>
        ))}
        <small>
          {graph === "睡眠时长"
            ? "单位为小时。"
            : graph === "入睡"
              ? "入睡时间以 18:00 为起点。"
              : "起床时间以午夜为起点。"}
          空缺表示未知。
        </small>
        <button className="link" onClick={plans}>
          调整下周计划
        </button>
        <button className="wide" onClick={() => open("交给自己的 AI 分析")}>
          复制报告 / 导入 AI 计划
        </button>
      </section>
      {modal && (
        <Sheet name={modal} close={() => open("")}>
          {modal === "记录睡眠" ? (
            <SleepForm d={d} done={patch} />
          ) : modal === "编辑记录" ? (
            <form
              className="sheetform stack"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                patch({
                  energy: Number(f.get("energy")) || undefined,
                  mood: Number(f.get("mood")) || undefined,
                  note: String(f.get("note")),
                });
              }}
            >
              {(["energy", "mood"] as const).map((k) => (
                <label key={k}>
                  {k === "energy" ? "精力" : "心情"}
                  <select name={k} defaultValue={d[k] || 0}>
                    <option value={0}>未记录</option>
                    {faces[k].map((f, i) => (
                      <option value={i + 1} key={i}>
                        {f}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
              <textarea name="note" defaultValue={d.note} />
              <button className="primary">保存记录</button>
            </form>
          ) : (
            <div className="sheetform stack">
              <small>
                仅包含下方汇总。请确认后自行复制给 AI，网站不会自动发送。
              </small>
              <textarea
                readOnly
                value={prompt}
                onFocus={(e) => e.target.select()}
              />
              <button
                className="link"
                onClick={(e) => {
                  const t = e.currentTarget
                    .previousElementSibling as HTMLTextAreaElement;
                  t.focus();
                  t.select();
                  if (!document.execCommand("copy")) error("请长按文字复制");
                  else error("已复制");
                }}
              >
                复制汇总与提示词
              </button>
              <textarea
                placeholder="粘贴 AI 返回的 JSON 计划"
                value={json}
                onChange={(e) => {
                  input(e.target.value);
                  preview(undefined);
                  error("");
                }}
              />
              <button className="link" onClick={parse}>
                检查计划
              </button>
              {err && <small>{err}</small>}
              {imported && (
                <>
                  <strong>
                    {imported.name} · {fmt(imported.wake)} – {fmt(imported.bed)}
                  </strong>
                  {imported.items.map((b) => (
                    <small key={b.id}>
                      {fmt(b.start)} {b.name} {b.len} 分钟
                    </small>
                  ))}
                  <button
                    className="primary"
                    onClick={() => {
                      save({ ...db, plans: [...db.plans, imported] });
                      open("");
                      preview(undefined);
                      input("");
                      notify("已添加到常用模板");
                    }}
                  >
                    确认导入为模板
                  </button>
                </>
              )}
            </div>
          )}
        </Sheet>
      )}
    </div>
  );
}
