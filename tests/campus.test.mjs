import assert from "node:assert/strict";
import test from "node:test";
import {
  createTerm,
  weekOf,
  weekDays,
  lessons,
  checkTerm,
  withClasses,
  example,
  num,
} from "../src/campus.ts";
import { presets, arrange } from "../src/plan.ts";
const today = "2026-12-13",
  term = createTerm(today);
const c = {
  ...example(today).courses[0],
  days: [0, 1],
  weeks: num(25).filter((i) => i % 2),
};
const t = { ...term, courses: [c] };
test("周次、单双周和跨年", () => {
  assert.equal(weekOf(t, today), 13);
  assert.equal(weekDays(t, 14)[0], "2026-12-14");
  assert.equal(lessons(t, today).length, 1);
  assert.equal(lessons(t, "2026-12-14").length, 0);
  assert.equal(lessons(t, "2027-01-04").length, 1);
  assert.equal(lessons(t, "2026-09-13").length, 0);
  assert.equal(lessons(t, "2027-03-08").length, 0);
  assert.equal(weekOf({ ...t, sunday: true }, today), 14);
});
test("忽略非重叠周次，拦截冲突及非法节次", () => {
  assert.equal(checkTerm(t), "");
  assert.equal(
    checkTerm({ ...term, courses: [c, { ...c, id: "alt", weeks: [2] }] }),
    "",
  );
  assert.match(
    checkTerm({ ...term, courses: [c, { ...c, id: "alt", weeks: [3] }] }),
    /重叠/,
  );
  assert.match(checkTerm({ ...t, count: 10 }), /超出/);
  assert.match(
    checkTerm({
      ...t,
      periods: [
        { start: 500, end: 510 },
        { start: 509, end: 540 },
      ],
    }),
    /第 2 节/,
  );
});
test("排课与重排不会改动原模板，时间与真实节次一致", () => {
  const d = { plan: presets[4], done: [], skip: [] };
  const view = withClasses(d, t, today);
  assert(!view.plan.items.some((x) => x.name === "上午课程"));
  assert(d.plan.items.some((x) => x.name === "上午课程"));
  for (const mode of ["调整", "轻松", "重启", "结束"]) {
    const { placed } = arrange({ ...view, mode, from: 480 });
    const b = placed.find((x) => x.course);
    assert.equal(b.start, 500);
    assert.equal(b.len, 95);
    assert(
      !placed.some((x) => !x.course && x.start < 595 && x.start + x.len > 500),
    );
  }
});
