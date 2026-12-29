# Build prompt: Team Attendance, Daily Work Report and Payroll app

You are building a production-ready internal tool for a small Indian company that runs three brands (Matosia Infotech, Khilona Junction, Fibtech). Read this whole file before writing code. Work phase by phase (section 14), commit after each phase, and stop to ask me only when something here is contradictory. Where this file says "default", build it as an admin-editable setting, not a hard-coded value.

Working name: **DayRoll** (keep the name in one config constant so it can be changed).

---

## 1. What the product does

1. Every employee marks attendance each working morning.
2. The same day, before a cutoff, they submit a structured report of the work they did.
3. Admin sees everything live, can edit anything, manages holidays and leave, and runs monthly salary from the attendance data.
4. It works as a website and as an installable phone app from one codebase.

All dates and cutoffs use **Asia/Kolkata**. The server clock is the only source of truth. Never trust the device clock.

---

## 2. Tech stack (decided, do not swap without asking)

| Layer | Choice |
|---|---|
| Framework | Next.js (latest stable, App Router, TypeScript strict, Server Actions + Route Handlers) |
| Database | PostgreSQL on Render |
| ORM | Drizzle ORM + drizzle-kit migrations |
| Auth | Better Auth with Drizzle adapter: email+password, email OTP, two-factor, admin plugin (ban user, revoke sessions) |
| Email | Resend + React Email templates |
| UI | Tailwind CSS, shadcn/ui primitives restyled to section 11, Motion for transitions, lucide icons |
| Forms and validation | React Hook Form + Zod (same Zod schemas on client and server) |
| Data fetching | Server Components first; TanStack Query only for live admin screens |
| Charts | Recharts |
| Files | PDF payslips with @react-pdf/renderer; Excel/CSV export with exceljs |
| Mobile | PWA (manifest, service worker, install prompt, web push) + Capacitor Android shell that loads the hosted URL |
| Hosting | Render: one Web Service, one Postgres, Render Cron Jobs |
| Tests | Vitest for business rules, Playwright for the main flows |

Before using any library, check its current docs (use Context7 if available) instead of relying on memory. Versions and APIs change.

Deliver a `render.yaml` blueprint that defines the web service, the database and the cron jobs, plus a health check route at `/api/health`.

Environment variables (provide `.env.example`, never commit real values):
`DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `RESEND_API_KEY`, `EMAIL_FROM`, `CRON_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`.

---

## 3. Roles

- **Super admin** (the owner): everything, including managing other admins and system settings.
- **Admin**: everything except managing admins and salary settings unless super admin grants it.
- **Team lead** (optional per team): read-only view of own team's attendance and reports, can approve that team's leave and regularisation.
- **Employee**: own data only.

Enforce permissions on the server in every action and route. Hiding a button is not security.

There is no public sign-up. Admin creates each employee; the employee gets an invite email with a link to set a password.

---

## 4. Authentication and sessions

- Login with email + password.
- Login with email OTP (6 digits, 10 minute expiry, 60 second resend cooldown, max 5 attempts).
- Forgot password / reset password by emailed link.
- **Admin and super admin must pass two-factor on every new login**: email OTP by default, authenticator app (TOTP) as an option, with backup codes. Offer "trust this device for 30 days".
- **Employees are never logged out automatically.** Use long rolling sessions (1 year, refreshed on activity). A session ends only on manual logout, password change, or admin action.
- Admin can: **disable** an account (blocks login, keeps all history), **kick** (revoke all sessions immediately), re-enable, force password reset. A kicked or disabled user must be bounced on their very next request, so check account status on every authenticated request, not only at login.
- Employee and admin can see their active devices/sessions and sign out a single device.
- Rate-limit login, OTP and reset endpoints. Send a "new device login" email.
- All auth emails go through Resend with branded React Email templates.

---

## 5. Attendance rules

Settings and their defaults:

| Setting | Default |
|---|---|
| Check-in opens | 07:00 |
| On time until | 10:15 (grace included) |
| Check-in closes | 12:00 noon |
| Report cutoff | 20:00 |
| Weekly off | Sunday |
| Half day if checked in after | 11:00 |

Rules:

1. **Check-in**: one tap "Clock In" between open and close time. Record server timestamp, IP, user agent, and (if the employee allows it) GPS coordinates. Status becomes Present, or Late if after the on-time limit, or Half Day per the setting.
2. **After check-in closes**, the button is locked. A nightly job marks everyone without a check-in as **Absent** for that day.
3. **Missed check-in**: an employee who did not check in can, on the same day only (until the report cutoff), file a **regularisation request** with a reason. Admin approves (picks Present / Half Day) or rejects. Approved requests still require that day's work report.
4. **Clock out** (optional, on by default): records end time and shows hours worked. Auto clock-out at report submission if they forget.
5. **Sundays and holidays**: no attendance needed, shown as Week Off / Holiday, counted as paid days. If admin allows working on such a day, it is recorded as extra day worked (see payroll).
6. Day statuses: `present`, `late`, `half_day`, `absent`, `paid_leave`, `unpaid_leave`, `holiday`, `week_off`, `extra_day`.
7. Admin can change any day's status for any employee, with a mandatory note. Every change goes to the audit log with old and new values.

---

## 6. Daily work report

1. Only for **today**. The form opens after check-in and locks at the report cutoff (20:00). No back-dated or future reports by employees, ever.
2. An employee can save a draft and edit a submitted report as often as they like until the cutoff. After that it is read-only for them.
3. Present but no report by cutoff → day is flagged **Report Missing**. Setting decides the effect: "flag only" (default) or "count as half day".
4. Only admin can add or edit a report after the cutoff (audit logged).

### Report structure

A report is a list of **line items**. Each line item = brand + activity type + quantity + optional note + optional proof link or screenshot. Plus one free-text "anything else / blockers" box.

Everything is admin-configurable, nothing hard-coded:

- **Brands**: seed with Matosia Infotech, Khilona Junction, Fibtech. Admin can add, rename, archive, set a colour and logo.
- **Teams**: seed with Product, Social Media, plus an empty "General" team. Admin can add more.
- **Activity types** belong to a team. Each has: name, unit label, whether a brand is required, whether a proof link is required, optional daily target, active flag.

Seed activity types:

*Product team*: New product added, Product updated, Pricing updated, Product images updated, Banner created, Category/collection updated, Product description written, Stock/inventory updated, Order/customer issue resolved.

*Social media team*: Instagram post, Instagram reel, Instagram story, Facebook post, Facebook reel, YouTube short, Creative designed, Caption/copy written, Comments and DMs replied, Ad campaign created/updated.

The employee form must be fast on a phone: pick brand chip → tap activity → stepper for quantity → optional link. "Copy yesterday's items" button with quantities reset to zero. Running total shown at the bottom.

Archiving a brand or activity type must never break old reports.

---

## 7. Leave and holidays

- **Holidays**: admin marks any date (or date range) as a holiday with a name, for everyone or for selected teams. Admin can also un-mark a day. Offer a one-click import of a suggested India holiday list for the year that admin reviews before saving.
- **Leave types**: Paid leave, Unpaid leave, Half day. Admin sets monthly or yearly paid leave allowance per employee (default 1 paid leave per month, carry-forward off).
- **Leave request**: employee picks dates + type + reason → admin/team lead approves or rejects → attendance days are filled automatically. Show leave balance to the employee.
- Admin can add leave directly for an employee.

---

## 8. Payroll

Admin enters a **monthly salary** for each employee (with effective-from date, so a raise does not rewrite old months).

Monthly calculation (make the formula a single well-tested pure function):

```
per_day        = monthly_salary / days_in_that_calendar_month
payable_days   = present + late + paid_leave + holidays + week_offs
                 + 0.5 × half_days
deduction_days = absent + unpaid_leave + 0.5 × half_days
gross          = per_day × payable_days
net            = gross + extra_day_pay + bonuses − advances − other_deductions
```

Settings: per-day basis ("calendar days" default, or "fixed 26", or "fixed 30"); late penalty (default: every 3 late marks = 0.5 day deduction, can be turned off); extra-day pay rate (default 1× per day). Employees who join or leave mid-month are pro-rated from joining date / to last working day.

Flow:

1. Admin opens a month → system shows a draft sheet for all employees with every number broken down and clickable down to the days behind it.
2. Admin adds adjustments per employee: bonus, incentive, advance recovery, other deduction (each with a note).
3. Admin clicks **Finalise** → month is locked, payslips are generated as PDFs, emailed to employees through Resend, and visible in the employee's app. Mark each as paid with date and mode.
4. A locked month can be reopened only by super admin, with a reason, audit logged.
5. Export the payroll sheet to Excel.

Money is stored as integer paise. Show it as ₹ with Indian digit grouping.

---

## 9. Screens

### Employee (mobile first, bottom tab bar: Home, Report, Calendar, Inbox, Profile)

- **Home**: greeting, live clock, today's status card with the big Clock In button, countdown to the check-in close or report cutoff, today's report status, this month's mini summary (present, late, absent, leave).
- **Report**: today's form (section 6); after cutoff shows the read-only report.
- **Calendar**: month view with colour-coded days, tap a day to see attendance + that day's report. Month totals card.
- **Inbox**: announcements, approvals/rejections, reminders, payslip notifications.
- **Profile**: details, leave balance and requests, payslips, devices, change password, notification settings.

### Admin (responsive sidebar layout on desktop, same bottom nav pattern on mobile)

- **Dashboard (live)**: today's counts (present, late, absent, on leave, not yet marked, reports submitted vs pending), who is missing right now, pending approvals, output today by brand and by team, 30-day attendance trend.
- **Attendance**: day view (everyone for one date) and month grid (employees × days). Click any cell to edit. Filters by team and status. Export.
- **Reports**: feed of submitted reports, filter by date range, employee, team, brand, activity. Totals table (for example "Instagram posts for Khilona Junction this month by person"). Admin can comment on a report; employee sees it in Inbox. Export.
- **Employees**: list, add/invite, edit (team, role, joining date, salary, leave allowance), disable, kick, reset password, see sessions. Employee detail page with full history.
- **Leave and requests**: approval queue for leave and regularisation.
- **Holidays**: calendar to mark and un-mark.
- **Payroll**: section 8.
- **Setup**: brands, teams, activity types (drag to reorder), targets.
- **Announcements**: post to everyone or a team.
- **Settings**: all timings and rules from this file, company details for payslips, email sender.
- **Audit log**: who changed what and when, searchable, cannot be edited or deleted.

---

## 10. Extra features to include

Found in most established attendance products and worth having here:

1. **Reminders**: web push + email at 30 minutes before check-in closes (only to those not checked in) and 45 minutes before report cutoff (only to those without a report).
2. **Admin daily digest** email at 20:15: attendance summary, missing reports, total output per brand.
3. **Monthly summary email** to each employee on the 1st.
4. **Targets**: optional daily/monthly target per activity type or per person, with progress bars.
5. **Productivity analytics**: output per person, per brand, per activity over time; attendance percentage; late trend; leaderboard (admin can switch it off).
6. **Streaks**: on-time streak and report streak on the employee home.
7. **Optional location capture** at check-in, and optional office-radius check that only flags (never blocks) check-ins from outside.
8. **Optional selfie at check-in** (off by default).
9. **Comp-off**: working on a Sunday or holiday can earn either extra pay or a leave credit, as admin chooses.
10. **Bulk actions**: mark holiday for a team, bulk approve, bulk import employees from CSV.
11. **Global search** (Cmd/Ctrl+K) for admin across employees, reports and dates.
12. **Data export**: every table to CSV/Excel; employee can download own attendance and payslips.
13. **Light and dark theme**, remembered per user.
14. **Hindi/English interface switch** (structure the strings for i18n from day one; ship English, add Hindi strings file).
15. **Nightly database backup** note in the README using Render's Postgres backups.

Cron jobs (Render Cron hitting secured routes with `CRON_SECRET`; every job must be idempotent):
check-in reminder, report reminder, absent marking after check-in close, report-missing flagging after cutoff, admin digest, monthly employee summary, monthly leave credit.

---

## 11. Design direction

It must look like a designed product, not a default component library. Reference feel: a modern HR mobile app with soft cool-grey backgrounds, large white rounded cards, one bright lime-yellow accent, and solid black pill buttons. Do not copy any existing app's branding, name or illustrations.

Tokens:

- Background: cool grey `#E9ECEF` with a very faint gradient towards blue-grey at the bottom of long screens. Surfaces: white.
- Accent: lime-yellow `#EEF25C` used for highlight cards, the active tab and key stats. Use it sparingly.
- Ink: near-black `#0E0E10` for text and primary buttons. Muted text `#6B7280`.
- Status: green present, amber late, red `#E5352B` absent/missing, blue leave, grey week off, violet holiday.
- Radius: cards 28px, inputs 16px, buttons and chips fully rounded.
- Type: one grotesk family (Geist or Manrope) with tabular numerals for clocks, counts and money. Big confident numbers, small quiet labels.
- Shadows: almost none; separate with spacing and surface colour.
- Motion: 150–250ms eased transitions, a satisfying press + success state on Clock In, number roll on stat changes, skeleton loaders (no spinners on page loads). Respect reduced-motion.

Signature components to build once and reuse: stat tile, status pill, highlight card (accent background), month switcher (black track with white pill), segmented progress bar, bottom tab bar, day cell, quantity stepper, brand chip, empty state.

Quality bar:

- Works one-handed at 360px width; tap targets at least 44px; bottom nav respects safe areas.
- Every list has loading, empty and error states with real copy, never "No data".
- Optimistic UI for check-in and report save, with clear rollback on failure.
- Accessible: keyboard reachable, visible focus, WCAG AA contrast (check text on the lime accent).
- Lighthouse mobile performance 90+ on the employee home.

Avoid: purple gradients, glassmorphism everywhere, emoji as icons, centred hero text on app screens, generic dashboard templates.

---

## 12. Data model (starting point, refine as needed)

`users` (role, team_id, status, joining_date, last_working_date), auth tables from Better Auth, `teams`, `brands`, `activity_types`, `attendance_days` (user_id + date unique, status, check_in_at, check_out_at, ip, geo, source, edited_by, note), `daily_reports` (user_id + date unique, status draft/submitted, submitted_at, notes), `report_items` (report_id, brand_id, activity_type_id, quantity, note, proof_url), `report_comments`, `holidays`, `leave_types`, `leave_balances`, `leave_requests`, `regularisation_requests`, `salary_structures` (user_id, monthly_amount_paise, effective_from), `payroll_runs` (month, status draft/finalised), `payslips`, `payroll_adjustments`, `targets`, `announcements`, `notifications`, `push_subscriptions`, `settings` (typed key/value with history), `audit_logs`.

Store timestamps as `timestamptz` in UTC and attendance dates as `date` computed in Asia/Kolkata. Add the unique constraints above so double taps and retries cannot create duplicates. Soft-delete (archive) configuration rows; never hard-delete anything referenced by history.

Provide a seed script: super admin from env, the three brands, teams, activity types, default settings, and a `--demo` flag that adds 6 sample employees with two months of realistic data so every screen can be reviewed.

---

## 13. Engineering rules

- Put all business rules (day status, cutoffs, payroll maths, leave balance) in pure functions under `src/domain/` with unit tests, including edge cases: 11:59:59 vs 12:00:00 check-in, 19:59 vs 20:00 report, month with 28/30/31 days, mid-month joiner, holiday on a Sunday, half day + late on the same day, reopened payroll.
- Every mutation: validate with Zod, check permission, run in a transaction, write an audit log row.
- No secrets in the client bundle or in git. Fail fast at boot if a required env var is missing.
- Friendly error pages and toasts; log server errors with request ids.
- Playwright flows: employee login → check in → submit report; admin login with 2FA → edit attendance → mark holiday → finalise payroll; disabled user is bounced.
- README with local setup, Render deployment steps, Resend domain setup, cron list, and how to build the Android app.

---

## 14. Build order

1. Project scaffold, design tokens, base components, `render.yaml`, health check.
2. Database schema, migrations, seed.
3. Auth: invite, login, OTP login, reset, admin 2FA, sessions, disable/kick.
4. Employee attendance + calendar.
5. Daily report + admin setup of brands/teams/activities.
6. Admin dashboard, attendance grid, report explorer, audit log.
7. Holidays, leave, regularisation.
8. Payroll, payslip PDF, exports.
9. Notifications: email templates, web push, cron jobs, digests.
10. PWA polish, Capacitor Android shell, dark theme, i18n scaffold.
11. Tests green, demo seed, README, deploy to Render.

After each phase, give me a short note: what was built, how to try it, and anything you decided that this file did not specify.

---

## 15. Assumptions made in this brief (confirm or correct before phase 4)

1. Check-in closes at **12:00 noon** (the original note said "12 AM"). Change the default if midnight was meant.
2. "An absent employee can report the same day" is built as a same-day regularisation request that admin approves.
3. Salary is pro-rated on calendar days, with Sundays and holidays paid.
4. The Resend API key will be added as an environment variable on Render and in a local `.env` file, not pasted into chat or committed.
