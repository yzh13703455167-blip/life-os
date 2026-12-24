import { chromium, webkit } from "playwright-core";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
const dev = process.env.LIFE_TEST_URL
  ? null
  : await createServer({ server: { host: "127.0.0.1", port: 0 } });
await dev?.listen();
const url = process.env.LIFE_TEST_URL || dev.resolvedUrls.local[0];
const wk =
  process.env.HOME + "/Library/Caches/ms-playwright/webkit-2388/pw_run.sh";
try {
  for (const width of [390, 320, 1280, 402]) {
    const b = await (width === 402 && existsSync(wk)
      ? webkit.launch({ executablePath: wk })
      : chromium.launch({ channel: "chrome", args: ["--no-proxy-server"] }));
    try {
      const p = await b.newPage({
        viewport: { width, height: 844 },
        hasTouch: width < 500,
        isMobile: width < 500,
        reducedMotion: "reduce",
        colorScheme: width === 402 ? "dark" : "light",
        locale: "zh-CN",
      });
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      p.setDefaultTimeout(3500);
      const click = (name) =>
        p.getByRole("button", { name, exact: true }).first().click();
      const has = (s) => p.getByText(s, { exact: true }).first().waitFor();
      const shot = async (name) => {
        assert(
          await p.evaluate(() => document.body.scrollWidth <= innerWidth + 1),
          name,
        );
        if (width === 390 || width === 402)
          await p.screenshot({ path: "test-results/" + name + width + ".png" });
      };
      await p.clock.setFixedTime(new Date("2026-12-13T09:45:00+08:00"));
      await p.goto(url);
      await has("你想先改变什么？");
      assert(
        await p.getByRole("button", { name: "继续", exact: true }).isDisabled(),
      );
      for (const name of ["改善熬夜", "大学生", "还可以"]) {
        await click(name);
        await click("继续");
      }
      await shot("orbits");
      await click("15 分钟");
      await p.getByLabel("就寝", { exact: true }).last().fill("22:30");
      await has("8 小时 30 分");
      await click("继续");
      await click("平衡安排");
      await click("继续");
      if (width === 390 || width === 402) {
        await click("继续了解我");
        for (const name of [
          "刷短视频",
          "摄影",
          "英语",
          "偶尔拖延",
          "重新安排",
          "下午",
          "温柔陪伴",
        ]) {
          await click(name);
          await click(name === "温柔陪伴" ? "查看生活画像" : "继续");
        }
      } else await click("暂时跳过，查看结果");
      await has("你的生活画像");
      await shot("profile");
      await click("应用计划，进入今日");
      await has("今日安排");
      await shot("day");
      await click("我起床了 · 09:45");
      await click("记录睡眠");
      await p.getByLabel("入睡时间").fill("01:00");
      await click("保存睡眠");
      await click("随手记");
      await click("🚶 出门");
      await click("保存活动");
      await click("随手记");
      await click("🎮 娱乐");
      await click("从现在开始计时 · 25 分钟");
      await click("结束并完成");
      await click("开始");
      await click("暂停");
      await click("继续计时");
      await click("结束并完成");
      await click("重新安排今天");
      await click("🌙 今天已经乱了");
      await click("确认调整");
      await click("恢复原计划");
      await click("计划");
      await shot("templates");
      await p.locator(".week-orbs button").first().click();
      await has("当前每周安排");
      await shot("currentPlan");
      await click("更换模板");
      await p.locator(".pick-days button").nth(1).click();
      await shot("changeDays");
      await p
        .locator(".pick-plan")
        .filter({ hasText: "恢复日" })
        .first()
        .click();
      await has("预览新安排");
      await shot("previewPlan");
      const storedWeek = () =>
        p.evaluate(
          () => JSON.parse(localStorage.getItem("life-rhythm-v1")).week,
        );
      assert.equal(await storedWeek(), undefined);
      await click("返回列表");
      await click("关闭");
      assert.equal(await storedWeek(), undefined);
      await p.locator(".week-orbs button").first().click();
      await click("更换模板");
      await p.locator(".pick-days button").nth(1).click();
      await p
        .locator(".pick-plan")
        .filter({ hasText: "恢复日" })
        .first()
        .click();
      await click("确认应用到周一、周二");
      await p.reload();
      await click("计划");
      assert.equal(
        await p.locator('.week-orbs button[aria-label*="恢复日"]').count(),
        2,
      );
      assert.equal(
        await p.evaluate(
          () => JSON.parse(localStorage.getItem("life-rhythm-v1")).profile.step,
        ),
        15,
      );
      await click("新模板");
      await p.getByLabel("模板名称").fill("测试模板");
      await click("添加模块");
      await p.getByLabel("活动名称").fill("读书");
      await p.getByLabel("开始时间").fill("09:15");
      await shot("edit");
      await click("确定");
      await click("保存并应用到今天");
      await click("回顾");
      await shot("review");
      await click("编辑心情、精力和回顾");
      await p.locator("textarea").fill("今天好开心");
      await click("保存记录");
      await click("复制报告 / 导入 AI 计划");
      await p.getByPlaceholder("粘贴 AI 返回的 JSON 计划").fill(
        JSON.stringify({
          name: "练习",
          wake: "08:00",
          bed: "23:30",
          items: [{ name: "散步", start: "14:00", len: 15 }],
        }),
      );
      await click("检查计划");
      await click("确认导入为模板");
      await click("我的");
      await click("修改资料与生活偏好");
      await click("取消修改");
      await p.clock.setFixedTime(new Date("2026-12-13T23:45:00+08:00"));
      await p.reload();
      await click("还不想睡");
      await click("想太多");
      await shot("night");
      await click("我准备睡觉了");
      await click("安排我的明天");
      await click("出门走走");
      await p.locator("dialog .primary").click();
      await p.clock.setFixedTime(new Date("2026-12-14T09:45:00+08:00"));
      await p.reload();
      await has("今天最想做 · 出门走走");
      const db = await p.evaluate(() =>
        JSON.parse(localStorage.getItem("life-rhythm-v1")),
      );
      assert(db.days["2026-12-13"].events.some((e) => e.kind === "完成"));
      assert.equal(db.days["2026-12-13"].note, "今天好开心");
      assert.equal(db.days["2026-12-13"].sleep, 60);
      assert.deepEqual(errors, []);
      console.log(width, "passed");
    } finally {
      await b.close();
    }
  }
} finally {
  await dev?.close();
}
