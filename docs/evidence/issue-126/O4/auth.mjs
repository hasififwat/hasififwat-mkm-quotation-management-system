import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const account = JSON.parse(await readFile("fixture-account.json", "utf8"));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const page = await browser.newPage({ baseURL: "http://localhost:3874", viewport: { width: 1440, height: 950 } });
page.setDefaultTimeout(12000);
const submit = page.locator("form button");
const field = id => page.locator("#" + id);
const password = randomUUID();
const signOut = page.getByRole("button", { name: "Sign Out" });

async function registration() {
  await page.goto("/sign-up", { waitUntil: "networkidle" });
  await submit.click();
  assert(await field("fullName").evaluate(input => input.validity.valueMissing && document.activeElement === input));
  await field("fullName").fill("Disposable Agent");
  await field("branch").fill("Test");
  await field("email").fill(randomUUID() + "@example.invalid");
  await field("password").pressSequentially("short");
  await submit.click();
  assert(await field("password").evaluate(input => input.validity.tooShort));
  await field("password").fill(password);
  await field("confirmPassword").fill(randomUUID());
  await submit.click();
  await page.getByText("Passwords do not match").waitFor();
  await field("confirmPassword").fill(password);
  await submit.click();
}

try {
  await page.goto("/packages");
  await page.waitForURL("/");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Toggle theme").press("Enter");
  await page.waitForFunction(() => localStorage.theme === "dark");
  await page.reload({ waitUntil: "networkidle" });
  assert(await page.evaluate(() => document.documentElement.classList.contains("dark")));
  await page.getByLabel("Toggle theme").focus();
  for (const selector of ["#email", "#password", "form button"]) {
    await page.keyboard.press("Tab");
    assert(await page.locator(selector).evaluate(el => el.matches(":focus-visible")));
  }
  await page.keyboard.press("Enter");
  assert(await field("email").evaluate(el => el.validity.valueMissing && document.activeElement === el));
  await field("email").fill("invalid");
  await submit.click();
  assert(await field("email").evaluate(el => el.validity.typeMismatch));
  await field("email").fill(randomUUID() + "@example.invalid");
  await field("password").fill(password);
  await page.route("**/api/auth", async route => {
    assert(await submit.isDisabled());
    assert.equal(await submit.innerText(), "Logging in...");
    await route.continue();
  }, { times: 1 });
  await submit.click();
  await page.getByText("Invalid email or password.").waitFor();
  assert(await submit.isEnabled());
  console.log("login validation and invalid credentials passed");
  await registration();
  await page.getByText(/Not authenticated/).first().waitFor();
  console.log("anonymous registration rejected");
  await page.goto("/", { waitUntil: "networkidle" });
  await field("email").fill(account.email);
  await field("password").fill(account.password);
  await field("password").press("Enter");
  await page.waitForURL("/packages");
  await signOut.waitFor();
  await page.reload({ waitUntil: "networkidle" });
  await signOut.waitFor();
  await page.goto("/logout");
  await page.waitForURL("/packages");
  await signOut.waitFor();
  console.log("session survived reload and redirect-only logout");
  await registration();
  await page.getByText(/Administrator access required/).first().waitFor();
  await page.getByText("Back to Packages").click();
  await signOut.press("Enter");
  await page.waitForURL("/");
  await page.goto("/packages");
  await page.waitForURL("/");
  assert(await page.evaluate(() => document.documentElement.classList.contains("dark")));
  console.log("administrator constraint and sidebar sign-out passed");
  await page.goto("/logout");
  await page.waitForURL("/");
  await page.goto("/o4-missing");
  await page.getByText("Go back home").press("Enter");
  await page.waitForURL("/");
  await submit.waitFor();
  console.log("fallback and anonymous logout passed");
} finally {
  await browser.close();
}
