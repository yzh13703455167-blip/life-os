import { useEffect, useRef, useState } from "react";
import {
  Plus,
  Copy,
  Trash2,
  ChevronRight,
  X,
  GripVertical,
  ArrowUp,
  ArrowDown,
  Check,
  CalendarPlus,
  BookOpen,
} from "lucide-react";
import type { Block, Plan } from "./plan";
import { fmt, night, validate, presets } from "./plan";
import { Time } from "./Onboard";
import { bedtime, uid, planIndex } from "./life";
import type { Store } from "./life";
export function Sheet({
  name,
  close,
  children,
}: {
  name: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="line">
        <h2>{name}</h2>
        <button aria-label="关闭" onClick={close}>
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
const weekOrder = [1, 2, 3, 4, 5, 6, 0];
const dayName = (day: number) => "周" + "日一二三四五六"[day];
const palette = [
  "#bbadff",
  "#92e5c8",
  "#ffca91",
  "#ffaac8",
  "#95d5ff",
  "#f6df82",
  "#b4de96",
  "#edb0f0",
  "#9ddbe2",
];
const icons = new Map([
  ...presets.map(
    (p, i) =>
      [
        p.name,
        ["💼", "☕", "🌱", "🌅", "🎒", "🌙", "🥾", "🏡", "🎉"][i],
      ] as const,
  ),
  ["我的日常", "☀️"],
  ["我的休息日", "🌿"],
]);
function badge(p: Plan) {
  return icons.get(p.name) || p.items[0]?.icon || "✨";
}
const tint = (i: number) =>
  ({ "--tint": palette[i % palette.length] }) as React.CSSProperties;
export function PlanPreview({
  plan,
  children,
}: {
  plan: Plan;
  children: React.ReactNode;
}) {
  return (
    <div className="plan-preview">
      <div className="preview-head">
        <strong>
          {badge(plan)} {plan.name}
        </strong>
        <small>{plan.items.length} 项活动</small>
      </div>
      <div className="preview-list" tabIndex={0} aria-label="全天安排">
        <div>
          <time>{fmt(plan.wake)}</time>
          <span>☀️ 起床</span>
        </div>
        {plan.items.map((x) => (
          <div key={x.id}>
            <time>
              {bedtime(x.start)}
              <small>{bedtime(x.start + x.len)}</small>
            </time>
            <span>
              {x.icon} {x.name}
              <small>
                {x.kind} · {x.len} 分钟
              </small>
            </span>
          </div>
        ))}
        <div>
          <time>{bedtime(plan.bed)}</time>
          <span>🌙 就寝</span>
        </div>
      </div>
      <div className="preview-actions">{children}</div>
    </div>
  );
}
function Weekly({
  db,
  save,
  schedule,
  visible,
}: {
  db: Store;
  save: (d: Store) => void;
  schedule: number[];
  visible: { p: Plan; i: number }[];
}) {
  const [days, pick] = useState<number[]>([]);
  const [preview, view] = useState<number | null>(null);
  const same = days.every((d) => schedule[d] === preview);
  function inspect(selected: number[]) {
    pick(selected);
    view(schedule[selected[0]]);
  }
  const selectedDays = weekOrder
    .filter((d) => days.includes(d))
    .map(dayName)
    .join("、");

  const groups = [...new Set(weekOrder.map((d) => schedule[d]))];
  const sorted = [...visible].sort(
    (a, b) => Number(groups.includes(b.i)) - Number(groups.includes(a.i)),
  );
  return (
    <>
      <div className="line">
        <h2>每周节奏</h2>
        <small>点星期查看全天安排</small>
      </div>
      <div className="week-orbs">
        {weekOrder.map((d) => {
          const i = schedule[d],
            p = db.plans[i];
          return (
            <button
              key={d}
              style={tint(i)}
              aria-label={dayName(d) + " · " + p.name}
              onClick={() => inspect([d])}
            >
              <span>{dayName(d)}</span>
              <b key={i} className="pearl">
                {badge(p)}
              </b>
            </button>
          );
        })}
      </div>
      <div className="week-groups">
        {groups.map((i) => {
          const p = db.plans[i],
            list = weekOrder.filter((d) => schedule[d] === i);
          const range =
            list.length > 2 &&
            list.every(
              (d, k) => weekOrder.indexOf(d) === weekOrder.indexOf(list[0]) + k,
            )
              ? dayName(list[0]) + "至" + dayName(list[list.length - 1])
              : list.map(dayName).join("、");
          return (
            <button key={i} style={tint(i)} onClick={() => inspect(list)}>
              <i />
              <span>
                <strong>{p.name}</strong>
                <small>{range}</small>
              </span>
              <small>
                {fmt(p.wake)} – {bedtime(p.bed)}
              </small>
              <ChevronRight size={16} />
            </button>
          );
        })}
      </div>
      {days.length > 0 && (
        <Sheet
          key={preview ?? "list"}
          name={
            preview === null
              ? "选择生活模板"
              : same
                ? "当前每周安排"
                : "预览新安排"
          }
          close={() => pick([])}
        >
          <div className="week-picker">
            <small>
              {preview === null
                ? "点模板先看详情，确认后才会更改。"
                : "可多选星期，已开始的日期保持原样。"}
            </small>
            <div className="pick-days">
              {weekOrder.map((d) => (
                <button
                  key={d}
                  aria-pressed={days.includes(d)}
                  onClick={() =>
                    pick(
                      days.includes(d)
                        ? days.length > 1
                          ? days.filter((x) => x !== d)
                          : days
                        : [...days, d],
                    )
                  }
                >
                  {dayName(d)}
                </button>
              ))}
            </div>
            {preview !== null ? (
              <PlanPreview plan={db.plans[preview]}>
                <button
                  className={same ? "primary" : "link"}
                  onClick={() => view(null)}
                >
                  {same ? "更换模板" : "返回列表"}
                </button>
                {!same && (
                  <button
                    className="primary"
                    onClick={() => {
                      save({
                        ...db,
                        week: schedule.map((v, d) =>
                          days.includes(d) ? preview : v,
                        ),
                      });
                      pick([]);
                    }}
                  >
                    确认应用到
                    {days.length > 2 ? days.length + "天" : selectedDays}
                  </button>
                )}
              </PlanPreview>
            ) : (
              sorted.map(({ p, i }) => (
                <button
                  key={i}
                  style={tint(i)}
                  aria-pressed={days.every((d) => schedule[d] === i)}
                  className="pick-plan"
                  onClick={() => view(i)}
                >
                  <b className="pearl">{badge(p)}</b>
                  <span>
                    {p.name}
                    <small>
                      {fmt(p.wake)} – {bedtime(p.bed)} · {p.items.length} 项
                    </small>
                  </span>
                  {days.every((d) => schedule[d] === i) ? (
                    <Check size={19} />
                  ) : (
                    <ChevronRight size={16} />
                  )}
                </button>
              ))
            )}
          </div>
        </Sheet>
      )}
    </>
  );
}
export function Planner({
  coursePage,
  db,
  save,
  apply,
  today,
  notify,
  dirty,
}: {
  db: Store;
  save: (v: Store) => void;
  apply: (v: Plan, d: Store) => void;
  today: string;
  coursePage?: () => void;
  notify: (s: string) => void;
  dirty: React.MutableRefObject<boolean>;
}) {
  const [index, select] = useState(-1),
    [draft, edit] = useState(db.plans[0]),
    [library, show] = useState(false),
    [date, when] = useState(today),
    [b, block] = useState<Block>(),
    [error, warn] = useState("");
  const [drag, hold] = useState(-1);
  const schedule = db.week || [
    db.weekend,
    ...Array(5).fill(db.work),
    db.weekend,
  ];
  const visible = db.plans
    .map((p, i) => ({ p, i }))
    .filter(({ i }) => !db.hidden?.includes(i));
  const mine = visible.filter(
    ({ i }) =>
      i >= presets.length || schedule.includes(i) || db.favorites?.includes(i),
  );
  dirty.current =
    !!b ||
    (index !== -1 && JSON.stringify(draft) !== JSON.stringify(db.plans[index]));
  useEffect(() => {
    function check(e: BeforeUnloadEvent) {
      if (dirty.current) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    window.addEventListener("beforeunload", check);
    return () => {
      dirty.current = false;
      window.removeEventListener("beforeunload", check);
    };
  }, [dirty]);
  function start(i: number, copy?: Plan) {
    select(i);
    edit(
      copy ||
        db.plans[i] || { name: "新模板", wake: 480, bed: 1380, items: [] },
    );
    window.scrollTo(0, 0);
  }
  function add(src?: Block) {
    let t = draft.wake;
    for (const v of draft.items) {
      if (v.start - t >= (src?.len || 30)) break;
      t = Math.max(t, v.start + v.len);
    }
    warn("");
    block({
      name: "",
      icon: "🌿",
      kind: "弹性",
      len: 30,
      ...src,
      id: uid(),
      start: Math.min(t, draft.bed - 1),
    });
  }
  function swap(i: number, j: number) {
    if (i === j || j < 0 || i < 0 || j >= draft.items.length) return;
    const list = [...draft.items],
      gaps = list.map((x, k) =>
        k
          ? x.start - list[k - 1].start - list[k - 1].len
          : x.start - draft.wake,
      );
    list.splice(j, 0, ...list.splice(i, 1));
    let t = draft.wake;
    const items = list.map((x, k) => {
      const start = t + gaps[k];
      t = start + x.len;
      return { ...x, start };
    });
    edit({ ...draft, items });
  }
  function store(use: boolean) {
    const p = { ...draft, name: draft.name.trim() };
    if (!p.name || visible.some((v) => v.i !== index && v.p.name === p.name))
      return notify("请给模板起一个不重复的名字");
    const err = validate(p);
    if (err) return notify(err);
    const plans = [...db.plans];
    plans[index] = p;
    const data = {
      ...db,
      plans,
      favorites: [...new Set([...(db.favorites || []), index])],
    };
    dirty.current = false;
    select(-1);
    if (use) apply(p, data);
    else {
      save(data);
      notify("模板已保存");
      window.scrollTo(0, 0);
    }
  }
  if (index === -1)
    return (
      <div className="editor">
        <div className="line">
          <h1>我的计划</h1>
          <button className="primary" onClick={() => start(db.plans.length)}>
            <Plus size={16} />
            新模板
          </button>
        </div>
        {coursePage && (
          <button className="campus-entry" onClick={coursePage}>
            <i>
              <BookOpen size={22} />
            </i>
            <span>
              我的课表
              <small>
                {db.term
                  ? db.term.name +
                    " · " +
                    new Set(db.term.courses.map((c) => c.group || c.id)).size +
                    " 门课"
                  : "设置学期和节次，课程自动出现在今日"}
              </small>
            </span>
            <ChevronRight size={18} />
          </button>
        )}
        <section className="panel week-sky">
          <Weekly db={db} save={save} schedule={schedule} visible={visible} />
          <details>
            <summary>
              <CalendarPlus size={17} />
              单独安排某一天
              <ChevronRight size={16} />
            </summary>
            <div className="fields">
              <input
                type="date"
                aria-label="指定日期"
                min={today}
                value={date}
                onChange={(e) => when(e.target.value)}
              />
              <select
                aria-label="当日模板"
                value={db.dates?.[date] ?? -1}
                onChange={(e) => {
                  const dates = { ...db.dates };
                  if (+e.target.value < 0) delete dates[date];
                  else dates[date] = +e.target.value;
                  save({ ...db, dates });
                }}
              >
                <option value={-1}>跟随每周安排</option>
                {visible.map(({ p, i }) => (
                  <option key={i} value={i}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            {date >= today && (
              <button
                className="link"
                onClick={() =>
                  date === today
                    ? apply(db.plans[planIndex(db, date)], db)
                    : notify("已设置 " + date + " 的模板")
                }
              >
                {date === today ? "应用到今天" : "确认安排"}
              </button>
            )}
          </details>
          <small>每周模板确认后保存，指定日期优先。</small>
        </section>
        <div className="line">
          <h2>常用模板</h2>
          <button className="link" onClick={() => show(!library)}>
            {library ? "收起模板库" : "浏览模板库"}
            <ChevronRight size={15} />
          </button>
        </div>
        <div className="cards">
          {(library ? visible : mine).map(({ p, i }) => (
            <section className="panel plan-tile" key={i}>
              <button className="line widecard" onClick={() => start(i)}>
                <b className="pearl" style={tint(i)}>
                  {badge(p)}
                </b>
                <strong>{p.name}</strong>
                <ChevronRight size={17} />
              </button>
              <p>
                {fmt(p.wake)} – {bedtime(p.bed)} · {p.items.length} 项
              </p>
              <div className="toolbar">
                <button className="link" onClick={() => start(i)}>
                  编辑
                </button>
                <button
                  onClick={() =>
                    start(db.plans.length, {
                      ...p,
                      name: p.name.slice(0, 9) + "副本",
                    })
                  }
                >
                  <Copy size={14} />
                  复制
                </button>
                <button onClick={() => apply(p, db)}>用在今天</button>
              </div>
            </section>
          ))}
        </div>
      </div>
    );
  return (
    <div className="editor">
      <div className="line">
        <h1>编辑模板</h1>
        <button
          onClick={() => {
            if (!dirty.current || confirm("放弃未保存的修改？")) select(-1);
          }}
        >
          返回模板库
        </button>
      </div>
      <section className="panel">
        <div className="fields">
          <label>
            模板名称
            <input
              value={draft.name}
              maxLength={12}
              onChange={(e) => edit({ ...draft, name: e.target.value })}
            />
          </label>
          <Time
            label="起床"
            value={draft.wake}
            set={(wake) => edit({ ...draft, wake })}
          />
          <Time
            label="就寝"
            value={draft.bed}
            set={(v) => edit({ ...draft, bed: night(v) })}
          />
        </div>
        <h2>生活模块</h2>
        <p>点活动编辑。用箭头或拖动换序，开始时间随顺序调整。</p>
        {draft.items.map((x, i) => (
          <div
            key={x.id}
            className="module"
            draggable
            onDragStart={() => hold(i)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              swap(drag, i);
              hold(-1);
            }}
          >
            <GripVertical size={15} />
            <button
              onClick={() => {
                block(x);
                warn("");
              }}
            >
              <span>{fmt(x.start)}</span>
              {x.icon}
              <div>
                {x.name}
                <small>
                  {x.len} 分钟 · {x.kind}
                </small>
              </div>
            </button>
            <button
              disabled={!i}
              aria-label="上移"
              onClick={() => swap(i, i - 1)}
            >
              <ArrowUp size={16} />
            </button>
            <button
              disabled={i === draft.items.length - 1}
              aria-label="下移"
              onClick={() => swap(i, i + 1)}
            >
              <ArrowDown size={16} />
            </button>
          </div>
        ))}
        <button className="wide" onClick={() => add()}>
          <Plus size={16} />
          添加模块
        </button>
        <div className="line bottom">
          <button onClick={() => store(false)}>仅保存模板</button>
          <button className="primary" onClick={() => store(true)}>
            保存并应用到今天
          </button>
        </div>
        {index >= presets.length &&
          db.plans[index] &&
          index !== db.personal &&
          index !== db.rest && (
            <button
              className="wide"
              onClick={() => {
                if (
                  schedule.includes(index) ||
                  Object.values(db.dates || {}).includes(index) ||
                  [db.work, db.weekend].includes(index)
                )
                  return notify("请先解除这个模板的每周或日期安排");
                if (confirm("删除这套模板？历史记录会保留。")) {
                  const plans = [...db.plans];
                  plans[index] = {
                    name: "已移除",
                    wake: 480,
                    bed: 1380,
                    items: [],
                  };
                  save({ ...db, plans, hidden: [...(db.hidden || []), index] });
                  select(-1);
                }
              }}
            >
              删除模板
            </button>
          )}
      </section>
      {b && (
        <Sheet
          name="编辑活动"
          close={() => {
            if (
              JSON.stringify(draft.items.find((v) => v.id === b.id)) ===
                JSON.stringify(b) ||
              confirm("放弃本次编辑？")
            )
              block(undefined);
          }}
        >
          <form
            className="stack sheetform"
            onSubmit={(e) => {
              e.preventDefault();
              const items = [
                ...draft.items.filter((x) => x.id !== b.id),
                b,
              ].sort((a, b) => a.start - b.start);
              const problem = validate({ ...draft, items });
              if (problem) return warn(problem);
              edit({ ...draft, items });
              block(undefined);
            }}
          >
            <div className="toolbar">
              <input
                required
                aria-label="图标"
                style={{ width: 54 }}
                maxLength={6}
                value={b.icon}
                onChange={(e) => block({ ...b, icon: e.target.value })}
              />
              <input
                required
                aria-label="活动名称"
                placeholder="活动名称"
                maxLength={28}
                value={b.name}
                onChange={(e) => block({ ...b, name: e.target.value })}
              />
            </div>
            <Time
              label="开始时间"
              value={b.start}
              set={(v) => block({ ...b, start: night(v) })}
            />
            <div className="fields">
              <label>
                分钟
                <input
                  required
                  type="number"
                  min="1"
                  max="1440"
                  value={b.len || ""}
                  onChange={(e) => block({ ...b, len: +e.target.value })}
                />
              </label>
              <label>
                类型
                <select
                  value={b.kind}
                  onChange={(e) =>
                    block({ ...b, kind: e.target.value as Block["kind"] })
                  }
                >
                  {["必要", "固定", "弹性"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
            </div>
            {b.kind === "弹性" && (
              <>
                <label>
                  最低版本 · 5 分钟以内
                  <input
                    placeholder="例如，只读一页"
                    value={b.easy || ""}
                    onChange={(e) => block({ ...b, easy: e.target.value })}
                  />
                </label>
                <label>
                  挑战版本 · 多 10 分钟
                  <input
                    placeholder="例如，多练一段口语"
                    value={b.stretch || ""}
                    onChange={(e) => block({ ...b, stretch: e.target.value })}
                  />
                </label>
              </>
            )}
            {error && <small role="alert">{error}</small>}
            <div className="line">
              {draft.items.some((x) => x.id === b.id) && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      edit({
                        ...draft,
                        items: draft.items.filter((x) => x.id !== b.id),
                      });
                      block(undefined);
                    }}
                  >
                    <Trash2 size={16} />
                    删除
                  </button>
                  <button type="button" onClick={() => add(b)}>
                    复制活动
                  </button>
                </>
              )}
              <button className="primary">确定</button>
            </div>
          </form>
        </Sheet>
      )}
    </div>
  );
}
