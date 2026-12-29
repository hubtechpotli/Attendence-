# DayRoll

Attendance, daily work reports and payroll for a small team. Phone first, works on desktop, installs as an app.

- **Employees** clock in, send a daily report, ask for leave, and download payslips.
- **Team leads** see their own team.
- **Admins** see who is in right now, fix attendance, approve requests, set holidays and rules, and run payroll.

Built with Next.js, Postgres, Drizzle, Better Auth and Resend. The product name is set in one place: `src/config/app.ts`.

## Run it on your computer

You need Node 22 or newer and a Postgres database.

```bash
npm install
cp .env.example .env      # then fill it in; each line says how
npm run db:migrate
npm run db:seed -- --demo # leave out --demo for an empty company
npm run dev
```

Open http://localhost:3000 and sign in with `SEED_ADMIN_EMAIL`. Admins always enter a second code. With `EMAIL_TRANSPORT=log` that code is printed in the terminal.

`--demo` adds six people with two months of history. **Do not use it on the live database.** Their emails look like `priya@demo.dayroll.test`.

| Command | What it does |
| --- | --- |
| `npm test` | Rule tests: cutoffs, leave, payroll |
| `npm run build && npm run test:e2e` | Browser tests on a separate `..._test` database, which is wiped each time |
| `npm run typecheck`, `npm run lint` | Code checks |
| `npm run db:generate` | Makes a migration after you edit `src/db/schema.ts` |
| `npm run vapid` | Makes keys for phone notifications |

Browser tests need Chromium: run `npx playwright install chromium` once, or set `PLAYWRIGHT_CHROMIUM` to an existing one.
To try cutoffs by hand, put a time such as `2026-12-01T10:20:00+05:30` in a file and set `DAYROLL_CLOCK_FILE` to its path. This works on localhost only.

## Put it live on Render

`render.yaml` describes everything: the web app, the database and one cron job, all in Singapore. These are paid plans; Render shows the price before you confirm. Do not use the free database, because Render deletes it after 30 days.

1. In Render choose **New > Blueprint** and pick this repository.
2. Render asks for these values. They are stored in Render only, never in git.

   | Name | Value |
   | --- | --- |
   | `RESEND_API_KEY` | From Resend, see below |
   | `EMAIL_FROM` | `DayRoll <attendance@yourdomain.com>` |
   | `SEED_ADMIN_EMAIL` | Your own email. You need it to receive the sign-in code |
   | `SEED_ADMIN_PASSWORD` | At least 10 characters |
   | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Output of `npm run vapid` |

3. Press **Apply**. Database tables, teams, brands, activities and your admin account are created on the first deploy.
4. Sign in, change your password under **My account**, then delete `SEED_ADMIN_PASSWORD` from Render.

Every push to `main` deploys again. If a required value is missing the app stops and the log names it.

**Your own domain:** add it in Render under Settings > Custom Domains, then set `BETTER_AUTH_URL` to `https://your-address` on the web service. Links in emails and sign-in both use it.

## Set up email (Resend)

1. In Resend open **Domains > Add domain** and enter your domain.
2. Add the DNS records it shows (SPF, DKIM, and DMARC if offered) where you bought the domain.
3. Wait for **Verified**, then create an API key with sending access only.
4. Put the key in `RESEND_API_KEY` and use an address on that domain in `EMAIL_FROM`.

Until the domain is verified, Resend only delivers to your own Resend account address, so invites to the team will not arrive. To start without Resend, set `EMAIL_TRANSPORT` to `log`; emails, including sign-in codes, then appear in the Render log.

## Scheduled jobs

One Render cron job calls the app every 10 minutes. The app works out what is due from Settings, so changing a cutoff moves its jobs too. Each job runs once per day or month, and a missed run is caught up on the next one.

| Job | When | What it does |
| --- | --- | --- |
| `checkin_reminder` | 30 min before check-in closes | Reminds people who have not clocked in |
| `mark_absent` | After check-in closes | Marks the rest absent |
| `report_reminder` | 45 min before reports lock | Reminds people without a report |
| `report_missing` | After reports lock | Flags missing reports |
| `admin_digest` | 20:15 | Emails admins the day's summary |
| `leave_credit` | Start of each month | Adds paid leave |
| `monthly_summary` | 1st to 3rd, from 09:00 | Emails each person their month |
| `cleanup` | Daily | Removes expired codes and old sign-in counters |

To run one by hand:

```bash
curl -X POST -H "Authorization: Bearer $CRON_SECRET" "https://your-address/api/cron/admin_digest?key=2026-12-29"
```

## Android app

The app is a small shell that opens your live site, so most updates need no new APK.

1. On GitHub open **Actions > Android app > Run workflow** and enter your live address.
2. When it finishes, download `dayroll-android` from the run and install the APK.

Without signing keys you get a test APK, fine for trying it. For real use make a key once and keep it safe, because updates must use the same one:

```bash
keytool -genkey -v -keystore dayroll.jks -keyalg RSA -keysize 2048 -validity 10000 -alias dayroll
base64 -w0 dayroll.jks
```

Add three repository secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD` and `ANDROID_KEY_ALIAS`. The next run also makes the `.aab` file for the Play Store.

Phone notifications work when the site is installed from Chrome (**Add to Home screen**) and on iPhone 16.4 or later. They do not work inside the APK; people using it still get email and the in-app inbox.

## Backups

Render keeps continuous backups of paid databases. You can go back up to 3 days on the Hobby workspace plan and 7 days on Pro, from the database's **Recovery** page. Also save your own copy monthly, after finalising payroll:

```bash
pg_dump "$EXTERNAL_DATABASE_URL" -Fc -f dayroll-2026-12.dump
```

The Blueprint blocks connections from outside Render. Add your IP address under the database's access control first, and remove it afterwards.

## Security

- Accounts are made by an admin. There is no sign-up page.
- Admins need a password and a second code. Roles are checked on the server for every page, action and download.
- Disabling someone signs them out on their next tap.
- Attendance times come from the server, never the phone.
- Every change is written to the audit log with who, when and what it was before.
- Keep the GitHub repository private if you can. No secrets are stored in it, but there is no reason to publish it.
