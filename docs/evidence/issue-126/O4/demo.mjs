import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  await page.goto("http://localhost:3874/", { waitUntil: "networkidle" });
  await page.getByText("Price the room").waitFor({ timeout: 7000 });
  await page.getByLabel("Pause demo").press("Space");
  await page.getByLabel("Play demo").waitFor();
  await page.setViewportSize({ width: 320, height: 568 });
  for (const name of ["Review", "Package", "Pricing"]) {
    const button = page.getByRole("button", { name, exact: true });
    await button.press("Enter");
    assert.equal(await button.getAttribute("aria-pressed"), "true");
    assert(await button.evaluate(el => el.matches(":focus-visible") && getComputedStyle(el).outlineStyle === "solid"));
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload({ waitUntil: "networkidle" });
  await page.getByLabel("Play demo").waitFor();
  console.log("Playback, pause, keyboard steps and reduced motion passed");
} finally {
  await browser.close();
}
