import { Body, Button, Column, Container, Head, Heading, Hr, Html, Preview, Row, Section, Text } from "@react-email/components";
import type { ReactNode } from "react";
import { APP } from "@/config/app";

const ink = "#0E0E10";
const muted = "#5B616B";
const lime = "#EEF25C";
const text = { color: ink, fontSize: 15, lineHeight: "24px", margin: "0 0 14px" };

function Shell({ preview, title, children }: { preview: string; title: string; children: ReactNode }) {
  return (
    <Html lang="en">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={{ backgroundColor: "#E9ECEF", fontFamily: "Manrope, Helvetica, Arial, sans-serif", margin: 0, padding: "28px 12px" }}>
        <Container style={{ maxWidth: 520, margin: "0 auto" }}>
          <Section style={{ padding: "0 8px 14px" }}>
            <Text style={{ margin: 0, fontSize: 17, fontWeight: 700, color: ink }}>
              <span style={{ backgroundColor: lime, borderRadius: 8, padding: "4px 9px" }}>{APP.name}</span>
            </Text>
          </Section>
          <Section style={{ backgroundColor: "#FFFFFF", borderRadius: 28, padding: "30px 28px" }}>
            <Heading as="h1" style={{ fontSize: 23, lineHeight: "30px", margin: "0 0 14px", color: ink, fontWeight: 700 }}>
              {title}
            </Heading>
            {children}
          </Section>
          <Text style={{ color: muted, fontSize: 12, lineHeight: "18px", padding: "10px 8px" }}>
            Sent by {APP.name}. Times are in India Standard Time.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

const Cta = ({ href, children }: { href: string; children: ReactNode }) => (
  <Button href={href} style={{ backgroundColor: ink, color: "#FFFFFF", borderRadius: 999, padding: "14px 26px", fontSize: 15, fontWeight: 600, margin: "6px 0 16px" }}>
    {children}
  </Button>
);
const Small = ({ children }: { children: ReactNode }) => <Text style={{ ...text, color: muted, fontSize: 13, lineHeight: "20px", margin: 0 }}>{children}</Text>;

function Rows({ rows }: { rows: [string, string][] }) {
  return (
    <Section style={{ margin: "4px 0 16px" }}>
      {rows.map(([k, v], i) => (
        <Row key={i} style={{ borderBottom: "1px solid #EEF0F2" }}>
          <Column style={{ padding: "9px 0", color: muted, fontSize: 14 }}>{k}</Column>
          <Column align="right" style={{ padding: "9px 0", color: ink, fontSize: 14, fontWeight: 600 }}>{v}</Column>
        </Row>
      ))}
    </Section>
  );
}

export interface TemplateProps {
  code: { code: string; purpose: "signin" | "admin" };
  reset: { name: string; url: string };
  invite: { name: string; company: string; url: string };
  newDevice: { name: string; device: string; at: string; ip: string };
  notice: { name: string; title: string; body: string; url: string; cta: string };
  digest: { date: string; counts: [string, string][]; missing: string[]; output: [string, string][]; url: string };
  monthly: { name: string; month: string; rows: [string, string][]; output: [string, string][]; url: string };
  payslip: { name: string; month: string; net: string; url: string };
}
export type TemplateName = keyof TemplateProps;

export const subjects: { [K in TemplateName]: (p: TemplateProps[K]) => string } = {
  code: (p) => `${p.code} is your ${APP.name} code`,
  reset: () => `Reset your ${APP.name} password`,
  invite: (p) => `${p.company} invited you to ${APP.name}`,
  newDevice: () => `New sign-in to your ${APP.name} account`,
  notice: (p) => p.title,
  digest: (p) => `Daily summary, ${p.date}`,
  monthly: (p) => `Your ${p.month} summary`,
  payslip: (p) => `Your payslip for ${p.month}`,
};

export const templates: { [K in TemplateName]: (p: TemplateProps[K]) => ReactNode } = {
  code: (p) => (
    <Shell preview={`${p.code} is your code`} title={p.purpose === "admin" ? "Confirm it is you" : "Your sign-in code"}>
      <Text style={text}>Enter this code to finish signing in. It works for 10 minutes.</Text>
      <Text style={{ backgroundColor: lime, borderRadius: 20, textAlign: "center", fontSize: 34, letterSpacing: 10, fontWeight: 700, padding: "20px 0", margin: "0 0 16px", color: ink }}>{p.code}</Text>
      <Small>If you did not try to sign in, ignore this email. Never share this code, not even with an admin.</Small>
    </Shell>
  ),
  reset: (p) => (
    <Shell preview="Set a new password" title="Set a new password">
      <Text style={text}>Hi {p.name}, use the button below to choose a new password. The link works once, for one hour.</Text>
      <Cta href={p.url}>Choose a new password</Cta>
      <Small>You will be signed out on every device. If you did not ask for this, ignore this email and nothing changes.</Small>
    </Shell>
  ),
  invite: (p) => (
    <Shell preview={`Join ${p.company}`} title={`Welcome, ${p.name}`}>
      <Text style={text}>{p.company} uses {APP.name} to mark attendance, send the daily work report and share payslips. Set a password to start.</Text>
      <Cta href={p.url}>Set your password</Cta>
      <Small>This link works for 7 days. After that, ask your admin to send a new one.</Small>
    </Shell>
  ),
  newDevice: (p) => (
    <Shell preview={`Signed in on ${p.device}`} title="New sign-in to your account">
      <Text style={text}>Hi {p.name}, your account was just used on a device we have not seen before.</Text>
      <Rows rows={[["Device", p.device], ["Time", new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: APP.timezone }).format(new Date(p.at))], ["IP address", p.ip]]} />
      <Small>If this was not you, change your password now. That signs out every other device.</Small>
    </Shell>
  ),
  notice: (p) => (
    <Shell preview={p.body} title={p.title}>
      <Text style={text}>Hi {p.name}, {p.body}</Text>
      <Cta href={p.url}>{p.cta}</Cta>
    </Shell>
  ),
  digest: (p) => (
    <Shell preview={`Attendance and output for ${p.date}`} title={p.date}>
      <Rows rows={p.counts} />
      {p.missing.length > 0 && <Text style={text}><strong>No report from:</strong> {p.missing.join(", ")}</Text>}
      <Hr style={{ borderColor: "#EEF0F2" }} />
      <Text style={{ ...text, fontWeight: 700, margin: "14px 0 4px" }}>Output by brand</Text>
      {p.output.length ? <Rows rows={p.output} /> : <Text style={text}>Nothing was reported today.</Text>}
      <Cta href={p.url}>Open the dashboard</Cta>
    </Shell>
  ),
  monthly: (p) => (
    <Shell preview={`Your ${p.month} at a glance`} title={`Your ${p.month}`}>
      <Text style={text}>Hi {p.name}, here is how the month went.</Text>
      <Rows rows={p.rows} />
      {p.output.length > 0 && <Text style={{ ...text, fontWeight: 700, margin: "14px 0 4px" }}>What you got done</Text>}
      <Rows rows={p.output} />
      <Cta href={p.url}>See the full month</Cta>
      <Small>Something wrong? Tell your admin before payroll is finalised.</Small>
    </Shell>
  ),
  payslip: (p) => (
    <Shell preview={`Net pay ${p.net}`} title={`Payslip for ${p.month}`}>
      <Text style={text}>Hi {p.name}, your payslip is attached and saved in the app.</Text>
      <Text style={{ backgroundColor: lime, borderRadius: 20, fontSize: 28, fontWeight: 700, padding: "18px 22px", margin: "0 0 16px", color: ink }}>{p.net}</Text>
      <Cta href={p.url}>View payslip</Cta>
    </Shell>
  ),
};
