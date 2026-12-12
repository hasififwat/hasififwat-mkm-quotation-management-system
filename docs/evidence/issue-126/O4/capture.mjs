import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const phase = process.argv[2];
assert(["before", "after"].includes(phase));
await mkdir(phase, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
console.log(browser.version());
try {
  for (const colorScheme of ["light", "dark"]) {
    const page = await browser.newPage({
      baseURL: "http://localhost:3874",
      colorScheme,
      reducedMotion: "reduce",
    });
    for (const [name, path] of [["login", "/"], ["registration", "/sign-up"], ["404", "/o4-missing"], ["logout", "/logout"]]) {
      if (name === "logout") await page.route("**/*.js*", route => route.abort());
      const response = await page.goto(path);
      assert.equal(response.status(), name === "404" ? 404 : 200);
      if (name !== "logout") await page.locator(name === "404" ? "main a" : "form").waitFor();
      await page.evaluate(() => document.fonts.ready);
      for (const [width, height] of [[1440, 950], [768, 1024], [390, 844], [320, 568]]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => window.scrollTo(0, 0));
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + width);
        assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme), colorScheme);
        if (width === 320 && phase === "after" && name === "login") {
          const box = await page.locator("form button").boundingBox();
          assert(box.y + box.height <= height);
        }
        await page.screenshot({
          path: phase + "/" + name + "-" + colorScheme + "-" + width + ".png",
          animations: "disabled",
          style: "nextjs-portal { display: none !important }",
        });
      }
      console.log(name, colorScheme);
    }
    await page.close();
  }
} finally {
  await browser.close();
}
