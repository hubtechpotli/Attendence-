import { expect, test } from "@playwright/test";
import { outbox, setClock, signInEmployee, signInOwner } from "./helpers";

test.describe.configure({ mode: "serial" });

test("an employee signs in, clocks in and sends the daily report", async ({ page }) => {
  setClock("2026-12-01T10:05");
  await signInEmployee(page, "priya");
  await page.goto("/report");
  await expect(page.getByText("Clock in first")).toBeVisible();

  await page.goto("/home");
  await page.getByRole("button", { name: "Clock in" }).click();
  // Shown at once; the button wakes up when the server has saved it.
  await expect(page.getByText(/In since 10:0\d/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Clock out" })).toBeEnabled();

  await page.goto("/report");
  await page.getByRole("radio", { name: "Fibtech" }).click();
  const activity = page.getByRole("button", { name: /^New product added/ });
  await activity.click();
  await activity.click();
  await activity.click();
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText("Report sent")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Save changes" })).toBeVisible();
  await expect(activity).toContainText("3");
});

test("the server clock decides late, closed and locked", async ({ page }) => {
  setClock("2026-12-01T10:20");
  await signInEmployee(page, "rohan");
  await page.getByRole("button", { name: "Clock in" }).click();
  await expect(page.getByText(/In since 10:2\d/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Clock out" })).toBeEnabled();
  await expect(page.getByText("Late", { exact: true }).first()).toBeVisible();

  setClock("2026-12-01T20:01");
  await page.goto("/report");
  await expect(page.getByText(/No report was sent before 8:00/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Send report" })).toHaveCount(0);

  await page.context().clearCookies();
  setClock("2026-12-01T12:01");
  await signInEmployee(page, "imran");
  await expect(page.getByText(/Check-in closed at 12:00/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Clock in" })).toHaveCount(0);
});

test("an employee cannot reach admin pages, exports or other people's payslips", async ({ page }) => {
  const signedOut = await page.request.get("/api/export/payroll?month=2026-10", { maxRedirects: 0 });
  expect(signedOut.headers().location, "no host, so it works behind a proxy").toBe("/login?ended=1");
  await signInEmployee(page, "neha");
  for (const p of ["/admin", "/admin/payroll", "/admin/employees", "/admin/audit", "/team"]) {
    await page.goto(p);
    await expect(page, p).not.toHaveURL(new RegExp(`${p}$`));
  }
  for (const p of ["/api/export/payroll?month=2026-10", "/api/export/attendance?month=2026-10", "/api/admin/live", "/api/admin/search?q=pr"]) expect((await page.request.get(p)).status(), p).toBeGreaterThanOrEqual(400);
  expect((await page.request.post("/api/cron/tick")).status()).toBe(401);
});

test("an admin signs in with two steps, edits attendance, marks a holiday and finalises payroll", async ({ page, browser }) => {
  test.setTimeout(90_000);
  setClock("2026-12-01T12:30");
  await signInOwner(page);

  await page.goto("/admin/attendance");
  await page.getByRole("button", { name: /Imran Sheikh/ }).click();
  await page.getByRole("radio", { name: "Half day" }).click();
  await page.getByLabel("Why is this changing?").fill("Was at the warehouse");
  await page.getByRole("button", { name: "Save change" }).click();
  await expect(page.getByRole("button", { name: /Imran Sheikh/ })).toContainText("Half day");

  await page.goto("/admin/holidays");
  await page.getByRole("button", { name: "Add holiday" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Name").fill("Founders day");
  await sheet.getByLabel("First day").fill("2026-12-15");
  await sheet.getByLabel("Last day").fill("2026-12-15");
  await sheet.getByRole("button", { name: "Add holiday" }).click();
  await expect(page.getByRole("button", { name: "Remove Founders day" })).toBeVisible();

  await page.goto("/admin/payroll?month=2026-11");
  await page.getByRole("button", { name: "Finalise" }).click();
  await page.getByRole("button", { name: "Finalise and send payslips" }).click();
  await expect(page.getByRole("button", { name: "Reopen" })).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => outbox().filter((m) => m.template === "payslip" && m.attachments?.some((a) => a.endsWith(".pdf"))).length, { timeout: 25_000 }).toBeGreaterThanOrEqual(6);

  const sheetFile = await page.request.get("/api/export/payroll?month=2026-11");
  expect(sheetFile.status()).toBe(200);
  expect((await sheetFile.body()).subarray(0, 2).toString()).toBe("PK");

  await page.goto("/admin/audit");
  for (const line of ["Finalised November 2026", "Founders day", "Imran Sheikh"]) await expect(page.getByText(new RegExp(line)).first()).toBeVisible();

  const mine = await (await browser.newContext()).newPage();
  await signInEmployee(mine, "priya");
  await mine.goto("/profile/payslips");
  const pdf = await mine.request.get((await mine.locator("a[href^='/api/payslips/']").first().getAttribute("href"))!);
  expect(pdf.headers()["content-type"]).toContain("application/pdf");
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
  const other = await (await browser.newContext()).newPage();
  await signInEmployee(other, "neha");
  expect((await other.request.get(pdf.url())).status()).toBeGreaterThanOrEqual(400);
});

test("a disabled person is bounced on the very next request", async ({ page, browser }) => {
  const kabir = await (await browser.newContext()).newPage();
  await signInEmployee(kabir, "kabir");

  await signInOwner(page);
  await page.goto("/admin/employees");
  await page.getByRole("link", { name: /Kabir Singh/ }).click();
  await page.getByRole("button", { name: "Disable account" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Disable account" }).click();
  await expect(page.getByRole("button", { name: "Turn account back on" })).toBeVisible();

  await kabir.goto("/calendar");
  await expect(kabir).toHaveURL(/\/login/);
  await kabir.getByLabel("Work email").fill("kabir@demo.dayroll.test");
  await kabir.getByLabel("Password", { exact: true }).fill(process.env.E2E_PASSWORD!);
  await kabir.locator("button[type=submit]").click();
  await expect(kabir.getByRole("alert").first()).toBeVisible();
  await expect(kabir).toHaveURL(/\/login/);
});
