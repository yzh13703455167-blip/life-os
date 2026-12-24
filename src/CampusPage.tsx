import { useState, useEffect } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Plus,
  Settings2,
  Trash2,
  Check,
} from "lucide-react";
import {
  num,
  shift,
  weekday,
  dayText,
  weekDays,
  periodText,
  weekOf,
  lessons,
  createTerm,
  example,
  checkTerm,
  happens,
} from "./campus";
import type { Term, Course } from "./campus";
import { uid } from "./life";
import type { Store } from "./life";
import { fmt } from "./plan";
import { Time } from "./Onboard";
import { Sheet } from "./Planner";
import { CourseStrip } from "./CourseStrip";
const clamp = (t: Term, key: string) =>
  Math.max(1, Math.min(t.count, weekOf(t, key)));
const toggle = (a: number[], n: number) =>
  a.includes(n) ? a.filter((v) => v !== n) : [...a, n].sort((x, y) => x - y);
function weekLabel(c: Course) {
  const a = c.weeks;
  if (!a.length) return "请选择周次";
  if (a.length === 1) return "第 " + a[0] + " 周";
  const gap = a[1] - a[0];
  if (gap <= 2 && a.every((v, i) => v === a[0] + i * gap))
    return (
      "第 " +
      a[0] +
      "–" +
      a[a.length - 1] +
      " 周" +
      (gap === 2 ? (a[0] % 2 ? " · 单周" : " · 双周") : "")
    );
  return "自选 " + a.length + " 周";
}
function newCourse(t: Term, d: number, slot: number): Course {
  const id = uid();
  return {
    id,
    group: id,
    name: "",
    room: "",
    teacher: "",
    days: [d],
    first: slot,
    last: slot,
    weeks: num(t.count),
    color: t.courses.length % 6,
  };
}
function Setup({
  term,
  cancel,
  save,
  fresh,
}: {
  term: Term;
  cancel: () => void;
  save: (t: Term) => void;
  fresh: boolean;
}) {
  const [t, set] = useState(term),
    [error, warn] = useState("");
  const patch = (v: Partial<Term>) => {
    set({ ...t, ...v });
    warn("");
  };
  const last = t.periods[t.periods.length - 1].end;
  return (
    <div className="editor academics">
      <div className="line">
        <button onClick={cancel}>
          <ArrowLeft size={18} />
          返回
        </button>
        <h2>{fresh ? "设置学期" : "课表设置"}</h2>
        <button
          className="link"
          onClick={() => {
            const e = checkTerm(t);
            if (e) {
              warn(e);
              requestAnimationFrame(() =>
                document
                  .querySelector(".camp-save")
                  ?.scrollIntoView({ block: "center" }),
              );
              return;
            }
            save({ ...t, name: t.name.trim() });
          }}
        >
          保存学期
        </button>
      </div>
      <section className="panel stack">
        <label>
          学期名称
          <input
            maxLength={30}
            value={t.name}
            onChange={(e) => patch({ name: e.target.value })}
          />
        </label>
        <div className="term-grid">
          <label>
            开学日期
            <input
              type="date"
              value={t.start}
              min="2000-01-01"
              max="2099-12-31"
              onChange={(e) => patch({ start: e.target.value })}
            />
          </label>
          <label>
            学期周数
            <input
              type="number"
              min="1"
              max="52"
              value={t.count || ""}
              onChange={(e) => patch({ count: +e.target.value })}
            />
          </label>
        </div>
        <small>
          {fresh ? "预填日期和节次供参考，请按学校课表确认。" : ""}
          开学日所在周为第 1 周，开学日前不排课。
        </small>
        <div className="line">
          每周开始日
          <div className="chips compact">
            {[false, true].map((v) => (
              <button
                key={String(v)}
                aria-pressed={v === t.sunday}
                onClick={() => patch({ sunday: v })}
              >
                {v ? "周日" : "周一"}
              </button>
            ))}
          </div>
        </div>
        <label className="toolbar">
          <input
            type="checkbox"
            checked={t.ghost}
            onChange={(e) => patch({ ghost: e.target.checked })}
          />
          淡显其他周的课程
        </label>
        <div className="line">
          课表配色
          <div className="chips compact">
            {["晨雾", "海盐", "晚霞"].map((v, i) => (
              <button
                key={v}
                aria-pressed={t.theme === i}
                onClick={() => patch({ theme: i })}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
      </section>
      <section className="panel stack">
        <div className="line">
          <h2>上课时间</h2>
          <small>每天 {t.periods.length} 节</small>
        </div>
        {fresh && <small>第 9 节结束暂按 16:45，可按实际时间修改。</small>}
        {t.periods.map((v, i) => (
          <div className="period-edit" key={i}>
            <b>{i + 1}</b>
            {(["start", "end"] as const).map((k) => (
              <Time
                key={k}
                label={k === "start" ? "开始" : "结束"}
                value={v[k]}
                set={(m) =>
                  patch({
                    periods: t.periods.map((p, j) =>
                      j === i ? { ...p, [k]: m } : p,
                    ),
                  })
                }
              />
            ))}
          </div>
        ))}
        <div className="line">
          <button
            disabled={t.periods.length <= 1}
            onClick={() => patch({ periods: t.periods.slice(0, -1) })}
          >
            减少一节
          </button>
          <button
            className="link"
            disabled={last >= 1437 || t.periods.length >= 24}
            onClick={() =>
              patch({
                periods: [
                  ...t.periods,
                  {
                    start: Math.min(last + 5, 1438),
                    end: Math.min(last + 50, 1439),
                  },
                ],
              })
            }
          >
            <Plus size={16} />
            增加一节
          </button>
        </div>
      </section>
      <div className="camp-save">
        {error && <p role="alert">{error}</p>}
        <button
          className="primary"
          onClick={() => {
            const e = checkTerm(t);
            if (e) {
              warn(e);
              requestAnimationFrame(() =>
                document
                  .querySelector(".camp-save")
                  ?.scrollIntoView({ block: "center" }),
              );
              return;
            }
            save({ ...t, name: t.name.trim() });
          }}
        >
          保存设置
        </button>
      </div>
    </div>
  );
}
function CourseForm({
  term,
  seed,
  cancel,
  save,
}: {
  term: Term;
  seed: Course;
  cancel: () => void;
  save: (t: Term) => void;
}) {
  const group = seed.group || seed.id;
  const existing = term.courses.filter((c) => (c.group || c.id) === group);
  const [name, rename] = useState(seed.name),
    [color, shade] = useState(seed.color),
    [slots, set] = useState(existing.length ? existing : [seed]),
    [error, warn] = useState("");
  const others = term.courses.filter((c) => (c.group || c.id) !== group);
  function patch(i: number, v: Partial<Course>) {
    warn("");
    set(slots.map((c, j) => (i === j ? { ...c, ...v } : c)));
  }
  function submit() {
    const candidate = {
      ...term,
      courses: [
        ...others,
        ...slots.map((s) => ({ ...s, name: name.trim(), group, color })),
      ],
    };
    const e = checkTerm(candidate);
    if (e) {
      warn(e);
      requestAnimationFrame(() =>
        document
          .querySelector(".camp-save")
          ?.scrollIntoView({ block: "center" }),
      );
      return;
    }
    save(candidate);
  }
  const order = term.sunday ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 0];
  return (
    <div className="editor academics">
      <div className="line">
        <button onClick={cancel}>
          <ArrowLeft size={18} />
          返回
        </button>
        <h2>{existing.length ? "编辑课程" : "添加课程"}</h2>
        <button className="link" onClick={submit}>
          保存
        </button>
      </div>
      <section className="panel stack">
        <small>
          {term.name} · 共 {term.count} 周
        </small>
        <label>
          课程名称
          <input
            value={name}
            placeholder="例如，高等数学"
            maxLength={40}
            onChange={(e) => rename(e.target.value)}
          />
        </label>
        <div className="lesson-colors">
          {num(6).map((v) => (
            <button
              key={v}
              data-hue={v - 1}
              aria-label={"课程颜色 " + v}
              aria-pressed={color === v - 1}
              onClick={() => shade(v - 1)}
            >
              {color === v - 1 && <Check size={16} />}
            </button>
          ))}
        </div>
      </section>
      {slots.map((c, i) => (
        <section key={c.id} className="panel stack">
          <div className="line">
            <strong>上课时间 {i + 1}</strong>
            {slots.length > 1 && (
              <button onClick={() => set(slots.filter((v) => v.id !== c.id))}>
                移除时段
              </button>
            )}
          </div>
          <div className="pick-days">
            {order.map((d) => (
              <button
                key={d}
                aria-pressed={c.days.includes(d)}
                onClick={() => patch(i, { days: toggle(c.days, d) })}
              >
                {dayText(d)}
              </button>
            ))}
          </div>
          <div className="term-grid">
            {(["first", "last"] as const).map((k) => (
              <label key={k}>
                {k === "first" ? "开始节次" : "结束节次"}
                <select
                  value={c[k]}
                  onChange={(e) => {
                    const v = +e.target.value;
                    patch(
                      i,
                      k === "first"
                        ? { first: v, last: Math.max(v, c.last) }
                        : { last: v, first: Math.min(v, c.first) },
                    );
                  }}
                >
                  {term.periods.map((period, j) => (
                    <option key={j} value={j + 1}>
                      第 {j + 1} 节 ·{" "}
                      {fmt(k === "first" ? period.start : period.end)}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <details className="term-weeks">
            <summary>
              课程周期　{weekLabel(c)} <ChevronRight size={14} />
            </summary>
            <div className="chips compact">
              {["全部", "单周", "双周", "清空"].map((v, j) => (
                <button
                  key={v}
                  onClick={() =>
                    patch(i, {
                      weeks: num(term.count).filter(
                        (n) =>
                          j === 0 ||
                          (j === 1 && n % 2 === 1) ||
                          (j === 2 && n % 2 === 0),
                      ),
                    })
                  }
                >
                  {v}
                </button>
              ))}
            </div>
            <div className="week-numbers">
              {num(term.count).map((n) => (
                <button
                  aria-label={"第 " + n + " 周"}
                  key={n}
                  aria-pressed={c.weeks.includes(n)}
                  onClick={() => patch(i, { weeks: toggle(c.weeks, n) })}
                >
                  {n}
                </button>
              ))}
            </div>
          </details>
          <div className="term-grid">
            <label>
              教室地点
              <input
                placeholder="选填"
                value={c.room}
                maxLength={48}
                onChange={(e) => patch(i, { room: e.target.value })}
              />
            </label>
            <label>
              任课老师
              <input
                placeholder="选填"
                value={c.teacher}
                maxLength={26}
                onChange={(e) => patch(i, { teacher: e.target.value })}
              />
            </label>
          </div>
        </section>
      ))}
      <button
        className="wide"
        onClick={() => {
          const last = slots[slots.length - 1];
          set([...slots, { ...last, id: uid(), days: [], room: "" }]);
          warn("");
        }}
      >
        <Plus size={16} />
        增加上课时间
      </button>
      {existing.length > 0 && (
        <button
          onClick={() => {
            if (confirm("删除这门课的所有上课时间？"))
              save({ ...term, courses: others });
          }}
        >
          <Trash2 size={15} />
          删除这门课
        </button>
      )}
      <div className="camp-save">
        {error && <p role="alert">{error}</p>}
        <button className="primary" onClick={submit}>
          保存课程
        </button>
      </div>
    </div>
  );
}
export default function CampusPage({
  db,
  save,
  today,
  now,
  initial,
  back,
  dirty,
}: {
  db: Store;
  save: (v: Store) => void;
  today: string;
  now: number;
  initial: string;
  back: () => void;
  dirty: React.MutableRefObject<boolean>;
}) {
  const [demo, show] = useState(false),
    [setup, configure] = useState<Term>(),
    [creating, create] = useState(false),
    [edit, change] = useState<Course>(),
    [all, list] = useState(false),
    [terms, choose] = useState(false);
  const t = demo ? example(today) : db.term;
  const [date, pick] = useState(initial);
  const n = t ? clamp(t, date) : 1;
  dirty.current = !!setup || !!edit;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [!!setup, edit?.id, demo]);
  useEffect(() => {
    const guard = (e: BeforeUnloadEvent) => {
      if (dirty.current) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", guard);
    return () => {
      dirty.current = false;
      window.removeEventListener("beforeunload", guard);
    };
  }, [dirty]);
  function begin(fresh: boolean) {
    create(fresh);
    configure(fresh ? createTerm(today) : t);
    choose(false);
  }
  if (setup)
    return (
      <Setup
        term={setup}
        fresh={creating}
        cancel={() => {
          if (confirm("退出课表设置？未保存的修改将丢失。"))
            configure(undefined);
        }}
        save={(v) => {
          if (
            [creating ? db.term : undefined, ...(db.otherTerms || [])].some(
              (old) => old?.name === v.name,
            )
          )
            return alert("请使用不同的学期名称");
          save({
            ...db,
            term: v,
            otherTerms:
              creating && db.term
                ? [db.term, ...(db.otherTerms || [])]
                : db.otherTerms,
          });
          configure(undefined);
          show(false);
          pick(today);
        }}
      />
    );
  if (edit && t)
    return (
      <CourseForm
        term={t}
        seed={edit}
        cancel={() => {
          if (confirm("放弃未保存的课程修改？")) change(undefined);
        }}
        save={(v) => {
          save({ ...db, term: v });
          change(undefined);
        }}
      />
    );
  if (!t)
    return (
      <div className="editor academics">
        <button className="link back-course" onClick={back}>
          <ArrowLeft size={16} />
          返回
        </button>
        <section className="panel intro-term">
          <div className="big-book">📚</div>
          <h1>我的课表</h1>
          <p>先确认学期和上课时间，之后选星期和节次就能排课。</p>
          <button className="primary" onClick={() => begin(true)}>
            设置我的学期
          </button>
          <button className="link" onClick={() => show(true)}>
            先体验示例课表
          </button>
        </section>
      </div>
    );
  const dates = weekDays(t, n),
    rows = lessons(t, date);
  const current = clamp(t, today);
  function start(c: Course) {
    if (demo) return;
    list(false);
    change(c);
  }
  return (
    <div className="editor academics" data-sky={t.theme}>
      <div className="line">
        <button className="link" onClick={back}>
          <ArrowLeft size={17} />
          返回
        </button>
        <button
          className="term-switch"
          disabled={demo}
          onClick={() => choose(true)}
        >
          {t.name}
          {!demo && <ChevronRight size={16} />}
        </button>
        {!demo && (
          <button aria-label="课表设置" onClick={() => begin(false)}>
            <Settings2 size={22} />
          </button>
        )}
      </div>
      {demo && (
        <>
          <div className="line">
            <small>示例数据，不会写入你的计划</small>
            <button className="link" onClick={() => begin(true)}>
              设置我的学期
            </button>
          </div>
          <CourseStrip term={t} today={today} now={now} open={pick} />
        </>
      )}
      <section className="panel school-board">
        <div className="line">
          <button
            disabled={n === 1}
            aria-label="上一周"
            onClick={() => pick(shift(dates[0], -7))}
          >
            <ChevronLeft />
          </button>
          <select
            aria-label="查看周次"
            value={n}
            onChange={(e) => pick(weekDays(t, +e.target.value)[0])}
          >
            {num(t.count).map((w) => (
              <option value={w} key={w}>
                第 {w} 周
              </option>
            ))}
          </select>
          <button
            className="link"
            onClick={() => pick(today)}
            disabled={n === current && date === today}
          >
            回到本周
          </button>
          <button
            disabled={n === t.count}
            aria-label="下一周"
            onClick={() => pick(shift(dates[0], 7))}
          >
            <ChevronRight />
          </button>
        </div>
        <div className="board-scroll">
          <div
            className="board"
            style={{
              gridTemplateRows: "47px repeat(" + t.periods.length + ",62px)",
            }}
          >
            <small>{+dates[0].slice(5, 7)} 月</small>
            {dates.map((k) => (
              <button
                key={k}
                className="school-date"
                aria-pressed={date === k}
                onClick={() => pick(k)}
              >
                {"日一二三四五六"[weekday(k)]}
                <b>{k.slice(-2)}</b>
              </button>
            ))}
            {t.periods.map((period, i) => (
              <div
                className="period-label"
                key={i}
                style={{ gridRow: i + 2, gridColumn: 1 }}
              >
                <strong>{i + 1}</strong>
                <small>
                  {fmt(period.start)}
                  <br />
                  {fmt(period.end)}
                </small>
              </div>
            ))}
            {dates.map((k, j) => {
              const actual = t.courses.filter((c) => happens(t, c, k));
              const past = t.ghost
                ? t.courses.filter(
                    (c) => c.days.includes(weekday(k)) && !actual.includes(c),
                  )
                : [];
              const occupied = new Set<number>();
              return [...actual, ...past]
                .map((c) => {
                  const periods = num(c.last - c.first + 1).map(
                    (v) => v + c.first - 1,
                  );
                  if (periods.some((v) => occupied.has(v))) return null;
                  periods.forEach((v) => occupied.add(v));
                  const faded = !actual.includes(c);
                  return (
                    <button
                      key={k + c.id}
                      data-hue={c.color}
                      className={"class-block " + (faded ? "faded" : "")}
                      style={{
                        gridColumn: j + 2,
                        gridRow: c.first + 1 + " / " + (c.last + 2),
                      }}
                      onClick={() => {
                        pick(k);
                        if (!demo) start(c);
                      }}
                    >
                      {faded ? "非本周 · " : ""}
                      {c.name}
                      {c.room && <small>{c.room}</small>}
                    </button>
                  );
                })
                .concat(
                  t.periods.map((_, i) =>
                    occupied.has(i + 1) ? null : (
                      <button
                        key={k + i}
                        className="vacant"
                        disabled={demo || k < t.start}
                        aria-label={
                          dayText(weekday(k)) + "第 " + (i + 1) + " 节添加课程"
                        }
                        style={{ gridColumn: j + 2, gridRow: i + 2 }}
                        onClick={() => {
                          pick(k);
                          start(newCourse(t, weekday(k), i + 1));
                        }}
                      />
                    ),
                  ),
                );
            })}
          </div>
        </div>
        {!demo && <small>点空格添加，点课程编辑。滑动查看其他节次。</small>}
      </section>
      {!demo && (
        <div className="line">
          <button className="link" onClick={() => list(true)}>
            全部课程 · {new Set(t.courses.map((c) => c.group || c.id)).size} 门
          </button>
          <button
            className="primary"
            onClick={() => start(newCourse(t, weekday(date), 1))}
          >
            <Plus size={17} />
            添加课程
          </button>
        </div>
      )}
      <section className="panel">
        <h2>
          {date.slice(5)} · {dayText(weekday(date))}
        </h2>
        {rows.length ? (
          rows.map((c) => (
            <button
              key={c.id}
              className="lesson-row"
              data-hue={c.color}
              onClick={() => start(c)}
            >
              <span>
                {fmt(c.start)}
                <small>{fmt(c.end)}</small>
              </span>
              <span>
                {c.name}
                <small>
                  {periodText(c)}　{c.room} {c.teacher}
                </small>
              </span>
            </button>
          ))
        ) : (
          <p>这一天没有排课。</p>
        )}
      </section>
      {all && (
        <Sheet name="全部课程" close={() => list(false)}>
          <div className="options sheetform">
            {!t.courses.length && <p>暂未添加课程。</p>}
            {t.courses.map((c) => (
              <button key={c.id} onClick={() => start(c)}>
                <span>
                  {c.name}
                  <small>
                    {c.days.map(dayText).join("、")} · {periodText(c)} ·{" "}
                    {weekLabel(c)}
                    <br />
                    {c.room} {c.teacher}
                  </small>
                </span>
                <ChevronRight size={17} />
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {terms && (
        <Sheet name="切换学期" close={() => choose(false)}>
          <div className="options sheetform">
            <strong>{t.name} · 使用中</strong>
            {db.otherTerms?.map((term, i) => (
              <button
                key={i}
                onClick={() => {
                  save({
                    ...db,
                    term,
                    otherTerms: [
                      t,
                      ...db.otherTerms!.filter((_, j) => i !== j),
                    ],
                  });
                  pick(today);
                  choose(false);
                }}
              >
                {term.name}
              </button>
            ))}
            <button onClick={() => begin(true)}>
              <Plus size={16} />
              新建学期
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
