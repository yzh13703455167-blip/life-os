import { useState } from "react";
import { BookOpen, ChevronRight, MapPin } from "lucide-react";
import { shift, weekday, dayText, weekOf, lessons, periodText } from "./campus";
import type { Term } from "./campus";
import { fmt } from "./plan";
import "./campus.css";
export function CourseStrip({
  term,
  today,
  now,
  open,
}: {
  term?: Term;
  today: string;
  now: number;
  open: (d: string) => void;
}) {
  const [key, pick] = useState(today);
  if (!term)
    return (
      <button className="campus-entry" onClick={() => open(today)}>
        <i>
          <BookOpen size={21} />
        </i>
        <span>
          我的课表<small>设置一次，每天直接看课</small>
        </span>
        <ChevronRight size={18} />
      </button>
    );
  const rows = lessons(term, key),
    current = key === today,
    n = weekOf(term, key);
  const label =
    key < term.start
      ? "还未开学"
      : n > term.count
        ? "学期已结束"
        : "第 " + n + " 周";
  return (
    <section className="panel course-strip" data-sky={term.theme}>
      <div className="line">
        <h2>
          {current ? "今日课程" : key.slice(5).replace("-", "/") + " 课程"}{" "}
          <small>{label}</small>
        </h2>
        <button className="link" onClick={() => open(key)}>
          整周课表
          <ChevronRight size={16} />
        </button>
      </div>
      <div className="campus-dates">
        {Array.from({ length: 7 }, (_, i) => shift(today, i - 2)).map((d) => (
          <button
            key={d}
            aria-pressed={d === key}
            aria-label={d}
            onClick={() => pick(d)}
          >
            {d === today ? "今天" : dayText(weekday(d))}
            <b>{+d.slice(-2)}</b>
            <i data-has={lessons(term, d).length > 0} />
          </button>
        ))}
      </div>
      {rows.length ? (
        rows.map((c) => (
          <button
            className="lesson-row"
            key={c.id}
            onClick={() => open(key)}
            data-hue={c.color}
          >
            <span>
              {fmt(c.start)}
              <small>{fmt(c.end)}</small>
            </span>
            <span>
              {c.name}
              <small>
                {periodText(c)}{" "}
                {c.room && (
                  <>
                    <MapPin size={12} />
                    {c.room}
                  </>
                )}
              </small>
            </span>
            <small>
              {current
                ? now < c.start
                  ? "待上课"
                  : now < c.end
                    ? "上课中"
                    : "已结束"
                : c.teacher}
            </small>
          </button>
        ))
      ) : (
        <div className="no-course">
          🍃　
          {term.courses.length
            ? (current ? "今天" : "这天") + "没有排课"
            : "还没有课程，点整周课表添加"}
        </div>
      )}
    </section>
  );
}
