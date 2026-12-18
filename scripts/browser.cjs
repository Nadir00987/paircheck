// Optional contributor utility. Run from the project root after installing Playwright.
const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
async function main() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN || undefined,
  });
  try {
    const page = await browser.newPage({ acceptDownloads: true });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("request", (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    page.setDefaultTimeout(4500);
    for (const [width, height] of [
      [1360, 940],
      [390, 844],
      [320, 720],
    ]) {
      await page.setViewportSize({ width, height });
      await page.goto(pathToFileURL("index.html").href);
      const el = (id) => page.locator("#" + id);
      async function save(id) {
        const pending = page.waitForEvent("download");
        await el(id).click();
        const download = await pending;
        return readFileSync(await download.path());
      }
      assert.deepEqual(errors, []);
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        "Unexpected page overflow at " + width,
      );
      if (width > 320)
        await page.screenshot({
          path: "docs/" + (width === 1360 ? "desktop" : "mobile") + ".png",
          fullPage: true,
        });
      assert.equal(await el("lost").innerText(), "2");
      await el("filter").selectOption({ label: "New failures" });
      assert.equal(await page.locator("nav button").count(), 2);
      await el("search").fill("short");
      await el("diff").uncheck();
      assert.equal(await el("state").innerText(), "Mixed");
      const report = JSON.parse((await save("save")).toString());
      assert.equal(report.summary.cases, 6);
      await el("format").selectOption({ index: 2 });
      assert.match((await save("save")).toString(), /failures="2"/);
      await el("strict").check();
      assert.match((await save("save")).toString(), /failures="3"/);
      await el("format").selectOption({ index: 1 });
      assert.match((await save("save")).toString(), /Paircheck comparison/);
      await el("edit").click();
      await el("mode").selectOption({ index: 1 });
      await el("base").setInputFiles("examples/baseline.jsonl");
      await el("next").setInputFiles("examples/candidate.jsonl");
      await el("run").click();
      await el("dialog").waitFor({ state: "hidden" });
      assert.equal(await el("lost").innerText(), "3");
      await el("search").fill("region");
      assert.match(await el("rules").innerText(), /jsonAt/);
      if (width === 1360)
        await page.screenshot({ path: "docs/two-runs.png", fullPage: true });
      await el("demo").click();
      await el("edit").click();
      await el("data").fill("bad");
      await el("run").click();
      assert.ok(await el("error").isVisible());
      await el("cancel").click();
      await el("file").setInputFiles("examples/support.jsonl");
      await page.getByText("Local data", { exact: true }).waitFor();
      assert.deepEqual(errors, []);
      console.log("Browser checks passed at width", width);
    }
  } finally {
    await browser.close();
  }
}
main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
