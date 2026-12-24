import { chromium, webkit } from "playwright-core";
import { existsSync } from "node:fs";
import { presets } from "../src/plan.ts";
import assert from "node:assert/strict";
const wk =
  process.env.HOME + "/Library/Caches/ms-playwright/webkit-2388/pw_run.sh";
for (const width of [402, 320, 390]) {
  const b =
    width === 402 && existsSync(wk)
      ? await webkit.launch({ executablePath: wk })
      : await chromium.launch({
          channel: "chrome",
          args: ["--no-proxy-server"],
        });
  try {
    const p = await b.newPage({
      viewport: { width, height: 844 },
      isMobile: true,
      hasTouch: true,
      locale: "zh-CN",
      colorScheme: width === 402 ? "dark" : "light",
    });
    const errors = [];
    p.on("pageerror", (e) => {
      console.log(e.message);
      errors.push(e.message);
    });
    p.setDefaultTimeout(3200);
    await p.clock.setFixedTime(new Date("2026-12-13T08:00:00+08:00"));
    await p.goto(process.env.LIFE_TEST_URL || "http://127.0.0.1:4199");
    await p.locator(".orbfield").waitFor();
    await p.evaluate(
      (plans) =>
        localStorage.setItem(
          "life-rhythm-v1",
          JSON.stringify({
            plans,
            presetVersion: 2,
            days: {},
            name: "",
            work: 4,
            weekend: 1,
            profile: {
              answers: { role: ["大学生"] },
              wake: 420,
              bed: 1395,
              targetWake: 420,
              targetBed: 1395,
              step: 20,
            },
          }),
        ),
      presets,
    );
    await p.reload();
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).first().click();
    const shot = async (n) => {
      assert(
        await p.evaluate(() => document.body.scrollWidth <= innerWidth + 1),
        n,
      );
      await p.screenshot({ path: "test-results/campus-" + n + width + ".png" });
    };
    await p.locator(".campus-entry").click();
    await click("先体验示例课表");
    await shot("demo");
    assert(
      !(await p.evaluate(
        () => JSON.parse(localStorage.getItem("life-rhythm-v1")).term,
      )),
    );
    await click("设置我的学期");
    await shot("setup");
    await click("保存学期");
    await click("添加课程");
    await p.getByLabel("课程名称").fill("电路原理");
    await p.getByLabel("结束节次").selectOption("2");
    await p.getByLabel("教室地点").fill("理科楼 A302");
    await p.getByLabel("任课老师").fill("李老师");
    await shot("create");
    await click("增加上课时间");
    await p.locator(".pick-days").last().getByText("周一").click();
    await p.locator(".term-weeks summary").last().click();
    await click("双周");
    await p.getByLabel("教室地点").last().fill("实验室");
    await click("保存课程");
    await click("下一周");
    await p.locator(".class-block").first().waitFor();
    await click("回到本周");
    await click("今日");
    await p.reload();
    await p.getByText("今日课程", { exact: false }).first().waitFor();
    await shot("today");
    assert.match(await p.locator(".course-strip").innerText(), /理科楼 A302/);
    await click("2026-12-14");
    assert.match(await p.locator(".course-strip").innerText(), /实验室/);
    await click("整周课表");
    await p.locator(".board").waitFor();
    await shot("week");
    await click("全部课程 · 1 门");
    await p.locator("dialog .options button").first().click();
    assert.equal(await p.locator(".pick-days").count(), 2);
    await p.getByLabel("课程名称").fill("电力系统");
    await click("保存课程");
    await click("今日");
    assert.match(await p.locator(".course-strip").innerText(), /电力系统/);
    async function role(name) {
      await p.evaluate((name) => {
        const db = JSON.parse(localStorage.getItem("life-rhythm-v1"));
        db.profile.answers.role = [name];
        localStorage.setItem("life-rhythm-v1", JSON.stringify(db));
      }, name);
      await p.reload();
      await p.getByText("今日安排", { exact: true }).waitFor();
    }
    for (const name of ["中学生", "上班族", "其他"]) {
      await role(name);
      assert.equal(
        await p.locator(".campus-entry,.course-strip,.course-activity").count(),
        0,
      );
      await click("查看全天");
      assert(!(await p.locator("main").innerText()).includes("电力系统"));
      await click("计划");
      await p.getByText("我的计划", { exact: true }).waitFor();
      assert.equal(await p.locator(".campus-entry").count(), 0);
    }
    await role("大学生");
    assert.match(await p.locator(".course-strip").innerText(), /电力系统/);
    await click("计划");
    await p.locator(".campus-entry").waitFor();
    assert.deepEqual(errors, []);
    console.log(width, "campus passed");
  } finally {
    await b.close();
  }
}
