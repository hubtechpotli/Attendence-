import "server-only";
import { appendFile } from "node:fs/promises";
import { render } from "@react-email/render";
import { eq } from "drizzle-orm";
import type { ReactElement } from "react";
import { Resend } from "resend";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { subjects, type TemplateName, type TemplateProps, templates } from "@/emails/templates";
import { env } from "@/env";

let client: Resend | null = null;

async function sender() {
  const from = env().EMAIL_FROM;
  const [row] = await db.select({ v: settings.value }).from(settings).where(eq(settings.key, "emailSenderName"));
  const name = typeof row?.v === "string" ? row.v.replace(/[<>"\r\n]/g, "").trim() : "";
  const address = /<([^>]+)>/.exec(from)?.[1] ?? from;
  return name ? `${name} <${address}>` : from;
}

export async function sendEmail<K extends TemplateName>(mail: { to: string; template: K; props: TemplateProps[K]; attachments?: { filename: string; content: Buffer }[] }) {
  const e = env();
  const element = templates[mail.template](mail.props) as ReactElement;
  const subject = subjects[mail.template](mail.props);

  if (e.EMAIL_TRANSPORT === "log") {
    const text = await render(element, { plainText: true });
    console.info(`\n--- email to ${mail.to}: ${subject}\n${text}\n---`);
    if (e.NODE_ENV !== "production") {
      await appendFile(process.env.HAZRI_OUTBOX ?? ".dev-outbox.jsonl", `${JSON.stringify({ to: mail.to, template: mail.template, subject, props: mail.props, attachments: mail.attachments?.map((a) => a.filename) })}\n`);
    }
    return;
  }

  client ??= new Resend(e.RESEND_API_KEY);
  const payload = { from: await sender(), to: mail.to, subject, html: await render(element), text: await render(element, { plainText: true }), attachments: mail.attachments };
  for (let attempt = 0; ; attempt++) {
    const { error } = await client.emails.send(payload);
    if (!error) return;
    if (error.name === "rate_limit_exceeded" && attempt < 4) {
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
      continue;
    }
    throw new Error(`Resend refused an email (${mail.template}): ${error.name} ${error.message}`);
  }
}
