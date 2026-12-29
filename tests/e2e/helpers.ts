import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, type Page } from "@playwright/test";

const tmp = process.env.E2E_TMP!;
export const setClock = (ist: string) => writeFileSync(path.join(tmp, "clock.txt"), `${ist}:00+05:30`);
export const outbox = () => readFileSync(path.join(tmp, "outbox.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as { to: string; template: string; props: Record<string, string>; attachments?: string[] });

export async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.locator("button[type=submit]").click();
}
export async function signInEmployee(page: Page, name: string) {
  await signIn(page, `${name}@demo.dayroll.test`);
  await expect(page).toHaveURL(/\/home$/);
}
/** Admins always need the emailed code as well as the password. */
export async function signInOwner(page: Page) {
  const codes = () => outbox().filter((m) => m.template === "code" && m.to === "owner@dayroll.test");
  const before = codes().length;
  await signIn(page, "owner@dayroll.test");
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await page.goto("/admin");
  await expect(page, "the password alone must not open the admin area").toHaveURL(/\/login/);
  await signIn(page, "owner@dayroll.test");
  await expect.poll(() => codes().length).toBeGreaterThan(before + 1);
  await page.locator("input[name=code]").fill(codes().at(-1)!.props.code);
  await page.locator("button[type=submit]").click();
  await expect(page).toHaveURL(/\/admin$/);
}
