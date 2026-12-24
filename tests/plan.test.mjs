import test from "node:test";
import assert from "node:assert/strict";
import { arrange, presets, validate, night, fmt } from "../src/plan.ts";
test("跨午夜时间和模板约束", () => {
  assert.equal(night(70), 1510);
  assert.equal(fmt(1510), "01:10");
  for (const p of presets) assert.equal(validate(p), "");
  assert.ok(validate({ ...presets[1], bed: 1200 }));
});
test("延后阅读，优先保留洗漱", () => {
  const plan = presets[1],
    delay = plan.items.find((b) => b.name === "睡前阅读").id;
  const { placed } = arrange({ plan, done: [], skip: [], from: 1281, delay });
  assert.equal(placed.find((b) => b.id === delay).len, 24);
  assert.equal(placed.find((b) => b.name === "洗漱放松").start, 1320);
});
test("每分钟重排不会冲突或越过就寝时间", () => {
  for (const plan of presets)
    for (const mode of ["调整", "重启", "轻松"])
      for (let from = 240; from < 1680; from++) {
        const { placed } = arrange({ plan, done: [], skip: [], from, mode });
        assert.equal(validate({ ...plan, items: placed }), "");
        if (mode === "重启") assert.ok(placed.every((b) => b.kind !== "弹性"));
        for (const b of plan.items.filter((x) => x.kind === "固定"))
          assert.ok(placed.includes(b));
      }
});
