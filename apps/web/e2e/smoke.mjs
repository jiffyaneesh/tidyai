/**
 * Headless smoke against a running API+web+fake provider.
 * Usage: node e2e/smoke.mjs
 * Needs: API :8000, web :5173, fake provider :11434, chrome installed.
 */
import { chromium } from "playwright-core";
import fs from "node:fs";

const email = `e2e${Date.now()}@example.com`;
const pw = "E2e-Test-Pass-91!";
const b = await chromium.launch({ channel: "chrome", headless: true });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const fail = (n, e) => { console.error("FAIL", n, e); process.exitCode = 1; };
const ok = (n) => console.log("OK  ", n);

try {
  await p.goto("http://127.0.0.1:5173/signup");
  await p.getByLabel(/name/i).first().fill("E2E");
  await p.getByLabel("Email").fill(email);
  await p.getByLabel(/^password/i).first().fill(pw);
  await p.getByRole("button", { name: /create account|sign up/i }).click();
  await p.waitForTimeout(2000);
  const log = fs.readFileSync("/tmp/api.log", "utf8");
  const links = [...log.matchAll(/http:\/\/127\.0\.0\.1:5173\/verify#token=\S+/g)];
  if (!links.length) throw new Error("no verify link in /tmp/api.log");
  await p.goto(links.at(-1)[0]);
  await p.waitForTimeout(1500);
  ok("auth");

  await p.getByRole("button", { name: "New subject" }).first().click();
  await p.getByPlaceholder("Mechanics").fill("Mechanics");
  await p.getByRole("button", { name: "Create subject" }).click();
  await p.waitForTimeout(1000);
  ok("subject");

  await p.getByRole("button", { name: "Layout and settings" }).click();
  await p.getByRole("menuitem", { name: "Manage provider keys" }).click();
  await p.getByRole("button", { name: "Add provider" }).click();
  const d = p.getByRole("dialog");
  await d.getByRole("button", { name: "Provider", exact: true }).click();
  await p.getByRole("menuitem", { name: /Ollama/ }).click();
  await d.getByLabel("Model").fill("fake").catch(async () => {
    await d.getByLabel("Model").click();
    await p.getByRole("menuitem", { name: "Custom…" }).click();
    await d.getByLabel("Model").fill("fake");
  });
  await d.getByLabel("API key").fill("sk-e2e-fake-key-not-real");
  await d.getByRole("button", { name: /save/i }).last().click();
  await p.waitForTimeout(500);
  await p.keyboard.press("Escape").catch(() => {});
  ok("provider");

  await p.getByRole("button", { name: "New chat" }).first().click();
  await p.waitForTimeout(800);
  await p.getByRole("button", { name: "Web" }).click().catch(() => {});
  await p.getByLabel(/message/i).last().fill("Explain torque with the formula");
  await p.getByRole("button", { name: "Send" }).click();
  // Wait for assistant markdown, not the user bubble (which also says "torque").
  await p.locator(".chat-md").first().waitFor({ timeout: 45000 });
  await p.locator(".chat-md .katex").first().waitFor({ timeout: 15000 });
  await p.waitForTimeout(4000);
  const katex = await p.locator(".chat-md .katex").count();
  if (!katex) throw new Error("no katex");
  ok(`turn katex=${katex}`);

  await p.getByRole("heading", { name: "Torque" }).first().waitFor({ timeout: 15000 }).catch(() => {});
  const body = await p.locator("body").innerText();
  if (!/turning effect|EQUATION|\\\\tau|τ/.test(body)) throw new Error("notes missing torque content");
  ok("notes");
} catch (e) {
  fail(e.message || e);
  await p.screenshot({ path: "e2e/fail.png" }).catch(() => {});
} finally {
  await b.close();
}
