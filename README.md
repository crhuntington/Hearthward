# Toft

Installable home app for homeowners, agents, and lenders. This repository holds a Next.js App Router app backed by Supabase, with the original static prototypes preserved in `legacy/`.

## What you can do

- Sign up or sign in as a homeowner, agent, lender, or admin
- Use **Demo: Homeowner / Agent / Lender / Admin** on `/login` even before Supabase keys are configured
- Complete first-login onboarding (home details, 14 systems, mortgage, install)
- Use the full Home, Maintenance, Value, Partners, and Profile tabs
- Invite homeowners from the agent portal with a `/signup?invite=<token>` link and QR code
- Scan `/install` or the desktop QR panel to open Toft on a phone

Phase 3 adds Stripe sandbox billing. Demo Mode keeps practice transactions and never calls Stripe.

Phase 4 adds support tickets, the floating **?** help button, Needs human tags, and bot handoff. The support bot launches **off** (`bot_on = false`), so every open ticket goes to a person until the bot is trained. Demo Mode keeps local sample tickets and never calls real support APIs.

Phase 5 adds the phone-first Agent app (Today, clients, tasks, bulk messages with SMS consent and quiet hours), lender inquiry/client panels keyed by record ID, notification bells, and button fixes across the homeowner and admin portals. Demo Mode keeps the 15 sample agent clients and Rylar Masco / Masco Realty | Utah Key Real Estate, and never calls real mutation APIs or sends real emails or texts.

Change 5 adds homeowner coverage rules, the All plans list, and Request an agent. Coverage is calculated on the server: a paid connected agent, then a paid connected lender, then the homeowner's own sandbox plan, then a configurable grace period. Ending coverage never auto-charges or deletes data. Demo Mode keeps sample requests for Owen Blake and Paula Reyes and never emails real homeowners.

Change 6 cleans up the Document vault: each row opens the document, sharing uses a 7-day private link instead of an attachment, and files live in the private `home-documents` bucket. Test mode never emails real homeowners.

Change 7 adds a round tips button on each of the 14 built-in home systems. Tips and sources live in `lib/system-tips.ts`. Custom appliances do not get the tips button.

Change 8 adds Admin **Tips & Alerts**, scheduled push/email tips, homeowner notification preferences, and a 15-minute send job. While `MAILING_ADDRESS` still contains `Placeholder`, scheduled tips go only to admins and test accounts. Automatic messages start off, and the weekly tip limit starts at 2.

## Install on a phone

Toft is a Progressive Web App. After deploying over HTTPS:

- **Android Chrome:** open the site and use the **Install Toft** banner, or Chrome’s install prompt.
- **iPhone Safari:** tap Share, then **Add to Home Screen**. The banner reminds you when Toft is not already running standalone.

Home-screen icons live in `public/icons/` (`icon-192.png`, `icon-512.png`, maskable variants, and `apple-touch-icon.png`).

## Local setup

1. Install Node.js 20+.
2. Copy environment variables:

```bash
cp .env.example .env.local
```

3. Create a Supabase project and run `supabase/migrations/001_initial_schema.sql` through `015_change8_tips_alerts.sql` in order in the SQL editor.
4. In Supabase Auth, enable Email provider. For the fastest local loop, you can disable email confirmation.
5. Paste the project URL and anon key into `.env.local`.
6. Install and run:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). If the keys are missing, use **Try Demo Mode**.

## Scripts

- `npm run dev` — local development
- `npm run lint` — ESLint
- `npm run build` — production build
- `npm start` — production server on `0.0.0.0` and `PORT` (defaults to 3000)
- `npm run verify:change8` — Node checks for send-job dedupe, placeholder guard, fifth-week fill, and unsubscribe

## Database migration

The schema lives in `supabase/migrations/001_initial_schema.sql` through `015_change8_tips_alerts.sql`. All files are idempotent. `010` adds agent tasks, bulk messages, text consent, agent partners, home members, and sales reps with RLS. `011` adds household-only `service_entries` and `service_files`, copies existing `system_service_logs` rows without deleting them, and creates the private `service-files` storage bucket. Agents and lenders cannot read service costs or files. `012` adds nullable `google_place_id` and `google_place_id_checked_at` on `home_partners` and `agent_partners` without storing Google ratings, reviews, phones, websites, or addresses. `013` adds `agent_requests`, `app_settings.coverage_grace_days` (default 7), and `coverage_grace_ends_at` without deleting customer data. `014` adds document rename/replace columns, `document_links` (SHA-256 token hashes only), and the private `home-documents` storage bucket. `015` adds scheduled tips, send dedupe, push subscriptions, and message preferences without deleting customer data. `002` adds valuation columns plus `messages`, `broadcasts`, `partner_inquiries`, and `home_partners`. `003` adds multi-property fields, shared access members, document vault metadata, and system service logs. `004` adds homeowner parity columns such as document file payloads, task schedule fields, history events, household memberships, and onboarding profile fields. `005` adds the admin role and portal state. `006` adds setup/password columns, blocks public admin sign-up, and prevents clients from changing `profiles.role`. `007` adds admin account fields, `admin_roles`, and an immutable `audit_log`. `008` adds `billing_customers`, `billing_invoices`, and `stripe_events` with RLS. `009` adds support tickets, messages, tags, and settings with RLS. Customers can read only their own tickets and only customer/admin/bot messages. Internal notes and events never leave the server. The app falls back locally if those optional columns/tables are not migrated yet. RLS covers:

- `profiles`
- `homes`
- `home_systems`
- `maintenance_tasks`
- `appliances`
- `agent_invites`
- `shared_access_members`
- `system_service_logs`
- `service_entries`
- `service_files`
- `home_documents`
- `document_links`
- `billing_customers`
- `billing_invoices`
- `stripe_events` (service role only)
- `support_tickets`
- `support_messages`
- `support_tags` (service role only)
- `support_ticket_tags` (service role only)
- `support_settings` (service role only)
- `agent_tasks`
- `bulk_messages`
- `bulk_message_recipients`
- `text_consent`
- `agent_partners`
- `home_members`
- `sales_reps` (service role only)
- `agent_requests`
- `app_settings`
- `coverage_notifications` (service role only)
- `scheduled_messages`
- `message_sends`
- `push_subscriptions`
- `message_preferences`
- `message_settings`

A trigger creates a `profiles` row when a user signs up. Invite preview and acceptance use the SQL functions `get_invite_by_token` and `accept_agent_invite`.

## Environment variables

| Name | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | For real accounts | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | For real accounts | Browser-safe anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Required for live admin actions | Server-only key for invites, bans, and account mutations |
| `NEXT_PUBLIC_APP_URL` | Recommended | Public app URL, e.g. `https://toft.onrender.com` |
| `AUTH_EMAIL_SENDER` | Optional | Public support address shown in login help. Defaults to `operations@hholdingsllc.com`. |
| `SUPPORT_BOT_API_KEY` | For the support bot | Server-only bearer key for `/api/bot/*`. Keep the bot off until it is trained. |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | For sandbox billing | Stripe test publishable key (`pk_test_...`) |
| `STRIPE_SECRET_KEY` | For sandbox billing | Stripe test secret key (`sk_test_...`). Live keys are refused. |
| `STRIPE_WEBHOOK_SECRET` | For sandbox billing | Stripe webhook signing secret (`whsec_...`) |
| `STRIPE_PRICE_HOMEOWNER_BASIC` | For sandbox billing | Price ID for Homeowner Basic $15.99/mo |
| `STRIPE_PRICE_AGENT_ESSENTIALS` | For sandbox billing | Price ID for Agent Essentials $79/mo |
| `STRIPE_PRICE_AGENT_PRO` | For sandbox billing | Price ID for Agent Pro $149/mo |
| `STRIPE_PRICE_AGENT_ELITE` | For sandbox billing | Price ID for Agent Elite $299/mo |
| `STRIPE_PRICE_LENDER_T1` | For sandbox billing | Price ID for Lender Tier 1 $30/mo |
| `STRIPE_PRICE_LENDER_T2` | For sandbox billing | Price ID for Lender Tier 2 $40/mo |
| `STRIPE_PRICE_LENDER_T3` | For sandbox billing | Price ID for Lender Tier 3 $50/mo |
| `GOOGLE_PLACES_API_KEY` | For live Google partner search and reviews | Server-only Places API (New) key. Never expose it in the browser. |
| `TOFT_TEST_MODE` | Recommended | Defaults to on. While on, coverage notices are queued and never emailed to real homeowners. |
| `MAILING_ADDRESS` | Change 8 | CAN-SPAM footer. If it contains `Placeholder`, scheduled tips go only to admins and test accounts. |
| `RESEND_API_KEY` | For tip emails | Server-only Resend key. Never a Google mailbox. |
| `EMAIL_FROM` | For tip emails | Verified From address for Resend. |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | For web push | Public VAPID key. |
| `VAPID_PRIVATE_KEY` | For web push | Server-only VAPID private key. |
| `CRON_SECRET` | For `/api/cron/send-tips` | Shared secret for the 15-minute send job. |

Demo mode does not need these values.

## Deploy on Render

Create a **Web Service** from this GitHub repo:

- Runtime: Node
- Build command: `npm ci && npm run build`
- Start command: `npm start`
- Health check path: `/login`

Set the environment variables above in the Render dashboard. `npm start` binds to `0.0.0.0` and honors Render’s `PORT`.

A Blueprint is included at `render.yaml` if you prefer Infrastructure as Code.

After the first deploy, set `NEXT_PUBLIC_APP_URL` to the Render URL and add that origin to the Supabase Auth redirect allow list.

## Legacy prototypes

- `legacy/toft-app.html` — Oct 13 Toft app prototype
- `legacy/toft-onboarding.html` — Oct 28 first-login onboarding
- `legacy/hearthward-app.html` and `legacy/hearthward-app-alt.html` — earlier Hearthward static files from this repo
- `legacy/developer-handoff.md` — Dec 23 handoff notes
