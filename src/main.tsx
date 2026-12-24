import { CourseStrip } from "./CourseStrip";
import { withClasses, lessons } from "./campus";
import { lazy, Suspense, useState, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Sunrise,
  CalendarDays,
  ChartNoAxesColumn,
  UserRound,
  ChevronDown,
  ChevronRight,
  RefreshCw,
  Check,
  Moon,
  Sun,
  Plus,
  Play,
  Smile,
  RotateCcw,
  Feather,
} from "lucide-react";
import { clock, fmt, arrange, validate } from "./plan";
import type { Day, Plan, Block } from "./plan";
import {
  fresh,
  loadStore,
  storage,
  first,
  title,
  dayAt,
  setProfile,
  switchPlan,
  plus,
  stage,
  tip,
  uid,
  sleepMinutes,
} from "./life";
import type { Profile, Store } from "./life";
import { Onboard } from "./Onboard";
import { Planner, Sheet, PlanPreview } from "./Planner";
import { Review, faces, SleepForm } from "./Review";
import {
  Ritual,
  Quick,
  Replan,
  Countdown,
  startTimer,
  Tomorrow,
  More,
} from "./Today";
import { Sky } from "./Sky";
import "./style.css";
import "./new.css";
const CampusPage = lazy(() => import("./CampusPage"));
const tabs = ["今日", "计划", "回顾", "我的"],
  icons = [Sunrise, CalendarDays, ChartNoAxesColumn, UserRound];
const tags = ["刷手机", "起晚了", "临时有事", "太累了", "计划太多", "一切顺利"];
const labels = {
  energy: ["耗尽", "很低", "一般", "不错", "充沛"],
  mood: ["难过", "低落", "平静", "开心", "超棒"],
};
function App() {
  const [db, save] = useState<Store>(loadStore);
  const [tab, go] = useState(0),
    [modal, open] = useState(""),
    [msg, say] = useState(""),
    [all, expand] = useState(false);
  const [time, tick] = useState(clock),
    { key, now, week } = time;

  const day = dayAt(db, key),
    { plan, done, skip } = day;
  const [welcome, setup] = useState(!db.profile),
    [reason, setReason] = useState(""),
    [selected, choose] = useState<Block>(),
    [undo, revert] = useState<Store>();
  const dirty = useRef(false);
  const [campus, showSchool] = useState({ date: key, from: 0 });
  const campusEnabled = !!db.profile && first(db.profile, "role") === "大学生";
  const activeTerm = campusEnabled ? db.term : undefined;
  function openSchool(date: string) {
    if (!campusEnabled) return;
    showSchool({ date, from: tab });
    navigate(4);
  }

  const [candidate, preview] = useState<Plan>();
  const choices = db.plans
    .map((p, i) => ({ p, i }))
    .filter(({ i }) => !db.hidden?.includes(i));
  function navigate(i: number) {
    if (i === tab) return;
    revert(undefined);
    say("");
    if (dirty.current && !confirm("要离开并放弃未保存的修改吗？")) return;
    if (tab !== i) go(i);
  }
  useEffect(() => {
    try {
      localStorage.setItem(storage, JSON.stringify(db));
    } catch {
      say("浏览器存储不可用，记录未保存");
    }
  }, [db]);
  useEffect(() => {
    const refresh = () => tick(clock());
    const t = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  useEffect(() => {
    if (msg) {
      const t = setTimeout(() => {
        say("");
        revert(undefined);
      }, 3500);
      return () => clearTimeout(t);
    }
  }, [msg]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab]);
  useEffect(() => {
    open("");
    choose(undefined);
    revert(undefined);
    say("");
    expand(false);
  }, [key]);

  function commit(next: Store, message = "") {
    revert(db);
    save(next);
    open("");
    choose(undefined);
    say(message || "已保存");
  }
  function update(v: Partial<Day>, m = "") {
    commit({ ...db, days: { ...db.days, [key]: { ...day, ...v } } }, m);
  }
  function apply(plan: Plan, base = db) {
    if (
      (day.active || day.timer) &&
      !confirm("切换模板将停止当前计时，继续吗？")
    )
      return;
    commit(
      { ...base, days: { ...base.days, [key]: switchPlan(day, plan) } },
      "已切换模板，已完成的活动保存在回顾中",
    );
    expand(false);
    go(0);
  }
  function finish(p: Profile, use: boolean, name: string) {
    if (
      use &&
      (day.active || day.timer) &&
      !confirm("应用新计划将停止计时，继续吗？")
    )
      return;
    const next = use ? setProfile(db, p) : { ...db, profile: p };
    revert(undefined);
    say("");
    if (use && db.days[key])
      next.days = {
        ...next.days,
        [key]: switchPlan(
          day,
          next.plans[!week || week === 6 ? next.rest! : next.personal!],
        ),
      };
    save({ ...next, name: name.trim() });
    setup(false);
    go(0);
    open("");
    window.scrollTo(0, 0);
  }
  function advance() {
    if (
      !confirm("更新两套推荐模板的作息和活动。今天与已有记录保持不变，继续吗？")
    )
      return;
    const next = setProfile(db, stage(db.profile!));
    commit({ ...next, days: { ...db.days, [key]: day } }, "下一阶段已保存");
  }
  const tomorrow = plus(key, 1),
    tom = dayAt(db, tomorrow);
  function moveTomorrow(wish: string, wake: number, b?: Block) {
    const fixed = tom.plan.items.filter((x) => x.kind === "固定");
    if (wake >= tom.plan.bed || fixed.some((x) => x.start < wake))
      return alert("起床目标和明天的固定安排冲突，请换个时间。");
    const items = tom.plan.items.filter((x) => x.start >= wake);
    const request =
      b ||
      (wish === "给自己 30 分钟"
        ? { name: "自由时间", icon: "🎧", len: 30, kind: "弹性" as const }
        : null);
    if (request) {
      let t = wake;
      for (const v of [
        ...items,
        ...lessons(activeTerm, tomorrow).map((c) => ({
          start: c.start,
          len: c.end - c.start,
        })),
      ].sort((a, b) => a.start - b.start)) {
        if (v.start - t >= request.len) break;
        t = Math.max(t, v.start + v.len);
      }
      if (t + request.len > tom.plan.bed)
        return alert("明天没有足够空档，原安排未改变。");
      items.push({ ...request, id: uid(), start: t });
      items.sort((a, b) => a.start - b.start);
    }
    const tomorrowPlan = { ...tom.plan, wake, items };
    if (validate(tomorrowPlan)) return alert("明天的时间冲突，请调整。");
    if (
      items.length < tom.plan.items.length &&
      !confirm("明早起床前的非固定活动会略过，继续吗？")
    )
      return;
    commit(
      {
        ...db,
        days: {
          ...db.days,
          [key]: {
            ...day,
            tomorrow: wish,
            skip: b ? [...day.skip, b.id] : day.skip,
          },
          [tomorrow]: { ...tom, plan: tomorrowPlan, intention: wish },
        },
      },
      "已安排到明天",
    );
  }
  function complete(id: string) {
    if (day.timer?.custom) {
      const t = day.timer,
        used =
          t.elapsed +
          (t.paused ? 0 : Math.max(0, (Date.now() - t.since) / 1000));
      return update(
        {
          timer: undefined,
          events: [
            ...(day.events || []),
            {
              name: day.timer.custom,
              at: t.startAt ?? now,
              kind: "活动",
              minutes: Math.round(used / 60),
            },
          ],
        },
        "已保存实际计时时长",
      );
    }
    const active = day.active === id;
    update(
      {
        done: [...done, id],
        active: active ? undefined : day.active,
        timer: active ? undefined : day.timer,
      },
      "已完成",
    );
  }
  function editSleep() {
    open("昨晚睡眠");
  }
  function review() {
    setReason(day.note || "");
    open("晚间回顾");
  }
  const daily = withClasses(day, activeTerm, key);
  const { placed, removed } = arrange(daily);
  const conflicts = placed.filter(
    (b) =>
      !b.course &&
      placed.some(
        (c) =>
          c.course && b.start < c.start + c.len && c.start < b.start + b.len,
      ),
  );

  const closed = (b: Block) => done.includes(b.id) || skip.includes(b.id);
  const ahead = placed.filter(
    (b) => !closed(b) && (b.start + b.len > now || b.id === day.active),
  );
  const focus = ahead.find((b) => b.id === day.active) || ahead[0];
  const rows = all ? placed : ahead.slice(0, 3);
  const greeting =
    now < 660
      ? "早上好"
      : now < 840
        ? "中午好"
        : now < 1080
          ? "下午好"
          : "晚上好";
  const logged = sleepMinutes(day) != null;
  const duration = (a: number, b: number) => {
    const n = (b - a + 1440) % 1440;
    return Math.floor(n / 60) + " 小时 " + (n % 60) + " 分";
  };
  function adjust(mode: string, delay?: string) {
    const patch = {
      mode: delay ? (day.mode ?? mode) : mode,
      from: now,
      delay,
      until: delay ? Math.max(now, focus?.start ?? now) + 15 : undefined,
    };
    if (delay) {
      const moved = arrange({ ...daily, ...patch }).placed.find(
        (b) => b.id === delay,
      );
      if (!moved) return say("没有足够空档延后 15 分钟，可选择跳过");
      return update(
        patch,
        "已延至 " + fmt(moved.start) + "，安排 " + moved.len + " 分钟",
      );
    }
    update(
      patch,
      mode === "重启"
        ? "已保留固定和必要安排"
        : mode === "轻松"
          ? "弹性活动时长已减半"
          : "已按剩余时间调整",
    );
    expand(false);
  }

  if (welcome || !db.profile)
    return (
      <Onboard
        nickname={db.name}
        profile={db.profile}
        plan={plan}
        finish={finish}
        cancel={db.profile ? () => setup(false) : undefined}
      />
    );
  const profile = db.profile;
  const lowDays = Array.from(
    { length: 7 },
    (_, i) => db.days[plus(key, -i)],
  ).filter((v) => v?.mode === "轻松" || (v?.energy ?? 5) < 3).length;
  const sleepGap =
    day.sleep != null
      ? (day.sleep < 240 ? day.sleep + 1440 : day.sleep) -
        (db.days[plus(key, -1)]?.plan.bed ?? plan.bed)
      : 0;

  const free =
    ["自由随性", "轻度规划"].includes(first(profile, "style")) && !all;
  const patch = (v: Partial<Day>, m?: string) => update(v, m);
  return (
    <>
      <header>
        <div className="bar">
          <button className="brand" onClick={() => navigate(0)}>
            <i>
              <Sunrise />
            </i>
            Life OS
          </button>
          <nav>
            {tabs.map((t, i) => {
              const Icon = icons[i];
              return (
                <button
                  key={t}
                  aria-current={tab === i ? "page" : undefined}
                  onClick={() => navigate(i)}
                >
                  <Icon size={19} />
                  {t}
                </button>
              );
            })}
          </nav>
          <button
            className="avatar"
            aria-label="个人设置"
            onClick={() => navigate(3)}
          >
            {db.name.slice(0, 1) || "🌱"}
          </button>
        </div>
      </header>
      <main>
        {tab === 0 && (
          <>
            <section className="hero" data-evening={now >= 1080}>
              <Sky />
              <div className="intro">
                <div className="date">
                  {+key.slice(5, 7)}月{+key.slice(8)}日　星期
                  {"日一二三四五六"[week]}
                  <button
                    onClick={() => {
                      preview(undefined);
                      open("切换今日模板");
                    }}
                  >
                    {plan.name}
                    <ChevronDown size={14} />
                  </button>
                </div>
                <h1>
                  {greeting}
                  {db.name ? "，" + db.name : ""}！
                </h1>
                <p>
                  {day.mode === "重启"
                    ? "从现在重新开始，今天只做必要的事。"
                    : day.mode === "轻松"
                      ? "今天慢一点，给自己留些休息时间。"
                      : now >= plan.bed
                        ? "到休息时间了，明天再继续吧。"
                        : now >= 1080
                          ? "放慢脚步，给今天好好收尾。"
                          : tip(profile)}
                </p>
                <button
                  className="primary"
                  onClick={() => open("重新安排今天")}
                >
                  <RefreshCw size={16} />
                  重新安排今天
                </button>
              </div>
            </section>
            <div className="grid">
              <div>
                {campusEnabled && (
                  <CourseStrip
                    key={key}
                    term={activeTerm}
                    today={key}
                    now={now}
                    open={openSchool}
                  />
                )}
                <Ritual
                  d={day}
                  p={profile}
                  now={now}
                  patch={patch}
                  open={open}
                  next={advance}
                />
                {now < plan.bed - 60 &&
                  !day.mode &&
                  (sleepGap > 45 || lowDays >= 3) && (
                    <section className="panel rhythm">
                      <strong>
                        {lowDays >= 3
                          ? "最近七天，有 " +
                            lowDays +
                            " 天精力偏低或选择了轻松模式。"
                          : "昨晚入睡比计划晚了 " + sleepGap + " 分钟。"}
                      </strong>
                      <button className="wide" onClick={() => adjust("轻松")}>
                        今天减少一半弹性时间
                      </button>
                    </section>
                  )}
                {day.timer && (
                  <Countdown
                    key={day.timer.id}
                    d={day}
                    patch={patch}
                    enabled={!!db.remind}
                    finish={() => complete(day.timer!.id)}
                  />
                )}
                <section className="panel schedule">
                  <div className="line">
                    <h2>今日安排</h2>
                    <button className="link" onClick={() => open("随手记")}>
                      <Plus size={14} />
                      随手记
                    </button>
                    <button className="link" onClick={() => expand(!all)}>
                      {all ? "只看接下来" : "查看全天"}
                      <ChevronDown className={all ? "flip" : ""} size={16} />
                    </button>
                  </div>
                  {conflicts.length > 0 && (
                    <p>
                      与课程时间重叠：{conflicts.map((b) => b.name).join("、")}
                      。请检查固定安排。
                    </p>
                  )}
                  {day.mode && (
                    <div className="line hint">
                      {day.mode}模式
                      <button
                        onClick={() =>
                          update({
                            mode: undefined,
                            from: undefined,
                            delay: undefined,
                          })
                        }
                      >
                        <RotateCcw size={14} />
                        恢复原计划
                      </button>
                    </div>
                  )}
                  {rows.map((b) => {
                    if (b.course)
                      return (
                        <div className="row course-activity" key={b.id}>
                          <div className="time">
                            {fmt(b.start)}
                            <small>{fmt(b.start + b.len)}</small>
                          </div>
                          <i className="dot" />
                          <button
                            className="task"
                            onClick={() => openSchool(key)}
                          >
                            <span className="symbol">📚</span>
                            <span className="grow">
                              <strong>{b.name}</strong>
                              <small>固定课程 {b.room}</small>
                            </span>
                            <ChevronRight size={15} />
                          </button>
                        </div>
                      );
                    const current = b === focus,
                      active = b.id === day.active,
                      finished = done.includes(b.id);
                    return (
                      <div
                        className={
                          "row " +
                          (current ? "current " : "") +
                          (closed(b) ? "closed" : "")
                        }
                        key={b.id}
                      >
                        <div className="time">
                          {free && b.kind === "弹性" ? (
                            "随时"
                          ) : (
                            <>
                              {fmt(b.start)}
                              <small>{fmt(b.start + b.len)}</small>
                            </>
                          )}
                        </div>
                        <i className="dot" />
                        <div className="task">
                          <div className="line">
                            <span className="symbol">{b.icon}</span>
                            <div className="grow">
                              <strong>{b.name}</strong>
                              {current && (
                                <em>
                                  {active
                                    ? "进行中"
                                    : b.start > now
                                      ? "下一项"
                                      : "现在"}
                                </em>
                              )}
                              <small>
                                {b.len} 分钟 · {b.kind}安排
                                {active && day.started !== undefined
                                  ? " · 已开始 " +
                                    Math.max(0, now - day.started) +
                                    " 分钟"
                                  : ""}
                              </small>
                            </div>
                            <button
                              className={
                                "circle " + (finished ? "checked" : "")
                              }
                              aria-label={
                                (closed(b) ? "撤销" : "完成") + b.name
                              }
                              onClick={() =>
                                update(
                                  {
                                    done: closed(b)
                                      ? done.filter((x) => x !== b.id)
                                      : [...done, b.id],
                                    skip: skip.filter((x) => x !== b.id),
                                    active: active ? undefined : day.active,
                                    timer: active ? undefined : day.timer,
                                  },
                                  closed(b) ? "已撤销" : "已完成 " + b.name,
                                )
                              }
                            >
                              {finished ? (
                                <Check size={16} />
                              ) : skip.includes(b.id) ? (
                                "–"
                              ) : (
                                ""
                              )}
                            </button>
                          </div>
                          {current && (
                            <div className="actions">
                              <button
                                className="primary"
                                disabled={!!day.timer?.custom}
                                onClick={() =>
                                  active
                                    ? update(
                                        {
                                          done: [...done, b.id],
                                          active: undefined,
                                          timer: undefined,
                                        },
                                        "已完成",
                                      )
                                    : update({
                                        active: b.id,
                                        started: now,
                                        timer: startTimer(b),
                                      })
                                }
                              >
                                {active ? (
                                  <Check size={14} />
                                ) : (
                                  <Play size={13} fill="currentColor" />
                                )}
                                {active ? "完成" : "开始"}
                              </button>
                              {!active && (
                                <button onClick={() => choose(b)}>更多</button>
                              )}
                              {b.kind !== "固定" && !active && (
                                <button onClick={() => adjust("调整", b.id)}>
                                  稍后
                                </button>
                              )}
                              <button
                                onClick={() =>
                                  update(
                                    {
                                      skip: [...skip, b.id],
                                      active: undefined,
                                      timer: undefined,
                                    },
                                    "今天已跳过，可在全天安排撤销",
                                  )
                                }
                              >
                                跳过
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {!rows.length && <p>今天没有待进行的安排了，好好休息吧。</p>}
                  <div className="row end">
                    <div className="time">{fmt(plan.bed)}</div>
                    <i className="dot" />
                    <div className="task">
                      <Moon size={19} />
                      目标就寝
                    </div>
                  </div>
                  {removed.length > 0 && (
                    <p>
                      本次暂不安排 · {removed.map((b) => b.name).join("、")}
                    </p>
                  )}
                  {day.events?.slice(-3).map((e, i) => (
                    <small key={i}>
                      {fmt(e.at)} · {e.name}{" "}
                      {e.minutes ? e.minutes + " 分钟" : ""}
                    </small>
                  ))}
                </section>
              </div>
              <div className="stack">
                <section className="panel">
                  <div className="line">
                    <h2>此刻状态</h2>
                    <Smile color="#9088cc" size={21} />
                  </div>
                  {(["energy", "mood"] as const).map((k) => (
                    <div className="score" key={k}>
                      <div>
                        {k === "energy" ? "精力" : "心情"}
                        <small>
                          {day[k] ? labels[k][day[k] - 1] : "未记录"}
                        </small>
                      </div>
                      <div>
                        {faces[k].map((v, i) => (
                          <button
                            aria-label={labels[k][i]}
                            aria-pressed={day[k] === i + 1}
                            key={i}
                            onClick={() =>
                              update({
                                [k]: day[k] === i + 1 ? undefined : i + 1,
                              })
                            }
                          >
                            {v}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                  {(day.energy ?? 5) < 3 && day.mode !== "轻松" && (
                    <button className="wide" onClick={() => adjust("轻松")}>
                      有点累？减半弹性活动时长
                    </button>
                  )}
                </section>
                <section className="panel">
                  <div className="line">
                    <h2>作息节奏</h2>
                    <button className="link" onClick={editSleep}>
                      {logged ? "修改" : "记录睡眠"}
                      <ChevronRight size={16} />
                    </button>
                  </div>
                  <div className="sleep">
                    <div>
                      <Sun size={18} />
                      目标起床<b>{fmt(plan.wake)}</b>
                    </div>
                    <div>
                      <Moon size={18} />
                      目标就寝<b>{fmt(plan.bed)}</b>
                    </div>
                  </div>
                  <button className="sub" onClick={editSleep}>
                    昨晚睡眠{" "}
                    <span>
                      {logged ? duration(day.sleep!, day.up!) : "暂未记录"}
                    </span>
                  </button>
                </section>
                <button className="panel line" onClick={review}>
                  <Feather size={20} />
                  晚间回顾
                  <ChevronRight size={18} />
                </button>
              </div>
            </div>
          </>
        )}

        {campusEnabled && tab === 4 && (
          <Suspense fallback={<p>正在打开课表…</p>}>
            <CampusPage
              db={db}
              save={save}
              today={key}
              now={now}
              initial={campus.date}
              back={() => navigate(campus.from)}
              dirty={dirty}
            />
          </Suspense>
        )}
        {tab === 1 && (
          <Planner
            coursePage={campusEnabled ? () => openSchool(key) : undefined}
            db={db}
            save={save}
            apply={apply}
            today={key}
            notify={say}
            dirty={dirty}
          />
        )}
        {tab === 2 && (
          <Review
            key={key}
            db={db}
            today={key}
            save={save}
            notify={say}
            plans={() => go(1)}
          />
        )}
        {tab === 3 && (
          <div className="editor">
            <h1>我的设置</h1>
            <section className="panel stack">
              <label>
                怎么称呼你
                <input
                  maxLength={10}
                  placeholder="可选"
                  value={db.name}
                  onChange={(e) => save({ ...db, name: e.target.value })}
                />
              </label>

              <div className="portrait">
                <h2>✦ {title(profile)}</h2>
                <p>
                  {Object.values(profile.answers)
                    .flat()
                    .filter((v) => v !== "有")
                    .join(" · ")}
                </p>
                <button
                  className="primary"
                  onClick={() => {
                    setup(true);
                    window.scrollTo(0, 0);
                  }}
                >
                  修改资料与生活偏好
                </button>
              </div>
              <button className="wide" onClick={() => go(1)}>
                设置每周与特定日期的模板
              </button>
              <details>
                <summary>作息目标与调整</summary>
                <p>
                  当前阶段 {fmt(profile.wake)} 起 / {fmt(profile.bed)} 睡 · 目标{" "}
                  {fmt(profile.targetWake)} 起 / {fmt(profile.targetBed)} 睡
                </p>
                {(profile.wake !== profile.targetWake ||
                  profile.bed !== profile.targetBed) && (
                  <button className="link" onClick={advance}>
                    调整到下一阶段
                  </button>
                )}
              </details>
              <h2>计时提醒</h2>
              <p>
                打开页面时显示倒计时。
                {!isSecureContext
                  ? "局域网 HTTP 无法申请系统通知。"
                  : "仅支持允许通知的浏览器。"}
                锁屏或退出网页后不能保证提醒。
              </p>
              {isSecureContext && "Notification" in window && (
                <button
                  className="link"
                  onClick={async () => {
                    if (db.remind) return save({ ...db, remind: false });
                    try {
                      if (
                        (await Notification.requestPermission()) === "granted"
                      )
                        save({ ...db, remind: true });
                      else say("浏览器未授权通知");
                    } catch {
                      say("当前浏览器不支持通知");
                    }
                  }}
                >
                  {db.remind ? "关闭" : "尝试开启"}计时通知
                </button>
              )}
              <p>
                默认模板用于还没记录的日期。每天北京时间 04:00
                开启新的一天，凌晨的安排归在前一天。
              </p>
              <h2>本地数据</h2>
              <p>
                仅保存在当前浏览器，未连接云端。在共用设备上，其他使用此浏览器的人也能看到记录。
              </p>
              <button
                className="link"
                onClick={() => {
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(
                    new Blob([JSON.stringify(db, null, 2)], {
                      type: "application/json",
                    }),
                  );
                  a.download = "LifeOS-" + key + ".json";
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
                }}
              >
                导出记录和模板
              </button>
              <button onClick={() => open("清除本地数据")}>清除本地数据</button>
            </section>
          </div>
        )}
      </main>

      {selected && (
        <More
          d={day}
          b={selected}
          patch={patch}
          close={() => choose(undefined)}
          move={() => moveTomorrow(selected.name, tom.plan.wake, selected)}
        />
      )}
      {modal && (
        <Sheet
          key={modal === "切换今日模板" ? candidate?.name : modal}
          name={modal}
          close={() => open("")}
        >
          {modal === "随手记" && <Quick now={now} d={day} patch={patch} />}
          {modal === "明天重新开始" && (
            <Tomorrow
              d={day}
              p={profile}
              up={tom.plan.wake}
              commit={moveTomorrow}
            />
          )}
          {modal === "重新安排今天" && (
            <Replan d={daily} p={profile} now={now} patch={patch} />
          )}
          {modal === "切换今日模板" && candidate && (
            <PlanPreview plan={candidate}>
              <button className="link" onClick={() => preview(undefined)}>
                返回列表
              </button>
              <button className="primary" onClick={() => apply(candidate)}>
                确认应用到今天
              </button>
            </PlanPreview>
          )}
          {modal === "切换今日模板" && !candidate && (
            <div className="options">
              <p>点模板查看全天安排。确认切换后保留已完成记录。</p>
              {choices.map(({ p }) => (
                <button key={p.name} onClick={() => preview(p)}>
                  {p.name}
                  <small>
                    {fmt(p.wake)} – {p.bed >= 1440 ? "次日 " : ""}
                    {fmt(p.bed)}
                  </small>
                  {p.name === plan.name && <Check size={16} />}
                </button>
              ))}

              <button
                onClick={() => {
                  open("");
                  go(1);
                }}
              >
                编辑模板
              </button>
            </div>
          )}
          {modal === "昨晚睡眠" && <SleepForm d={day} done={patch} />}
          {modal === "晚间回顾" && (
            <>
              <p>今天有什么影响了你的节奏？</p>
              <div className="chips">
                {tags.map((r) => (
                  <button
                    key={r}
                    onClick={() => setReason(reason ? reason + " " + r : r)}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <textarea
                value={reason}
                placeholder="也可以自己写几句…"
                onChange={(e) => setReason(e.target.value)}
              />
              <button
                className="primary"
                onClick={() =>
                  update(
                    {
                      note: reason,
                      reason: tags.find((v) => reason.split(" ").includes(v)),
                    },
                    "回顾已保存",
                  )
                }
              >
                保存回顾
              </button>
            </>
          )}
          {modal === "清除本地数据" && (
            <>
              <p>本浏览器内的新版记录与自定义模板将全部删除，无法撤销。</p>
              <button
                className="primary"
                onClick={() => {
                  save(fresh());
                  revert(undefined);
                  setup(true);
                  open("");
                  go(0);
                }}
              >
                确认清除
              </button>
            </>
          )}
        </Sheet>
      )}
      {msg && !modal && !selected && (
        <div className="toast" role="status">
          {msg}
          {undo && (
            <button
              onClick={() => {
                save(undo);
                revert(undefined);
                say("已撤销");
              }}
            >
              撤销
            </button>
          )}
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
