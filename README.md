# Toft

Installable home app for homeowners, agents, and lenders. This repository holds a Next.js App Router app backed by Supabase, with the original static prototypes preserved in `legacy/`.

## What you can do

- Sign up or sign in as a homeowner, agent, lender, or admin
- Use **Demo: Homeowner / Agent / Lender / Admin** on `/login` even before Supabase keys are configured
- Complete first-login onboarding (home details, 14 systems, mortgage, install)
- Use the full Home, Maintenance, Value, Partners, and Profile tabs
- Invite homeowners from the agent portal with a `/signup?invite=<token>` link and QR code
- Scan `/install` or the desktop QR panel to open Toft on a phone

Billing and Stripe are intentionally deferred.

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

3. Create a Supabase project and run `supabase/migrations/001_initial_schema.sql`, then `002_full_app_schema.sql`, `003_properties_shared_access.sql`, `004_homeowner_parity.sql`, `005_portal_parity.sql`, `006_phase1_auth_security.sql`, and `007_phase2_admin_accounts.sql`, in the SQL editor.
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

## Database migration

The schema lives in `supabase/migrations/001_initial_schema.sql` through `007_phase2_admin_accounts.sql`. All seven files are idempotent. `002` adds valuation columns plus `messages`, `broadcasts`, `partner_inquiries`, and `home_partners`. `003` adds multi-property fields, shared access members, document vault metadata, and system service logs. `004` adds homeowner parity columns such as document file payloads, task schedule fields, history events, household memberships, and onboarding profile fields. `005` adds the admin role and portal state. `006` adds setup/password columns, blocks public admin sign-up, and prevents clients from changing `profiles.role`. `007` adds admin account fields, `admin_roles`, and an immutable `audit_log`. The app falls back locally if those optional columns/tables are not migrated yet. RLS covers:

- `profiles`
- `homes`
- `home_systems`
- `maintenance_tasks`
- `appliances`
- `agent_invites`
- `shared_access_members`
- `system_service_logs`
- `home_documents`

A trigger creates a `profiles` row when a user signs up. Invite preview and acceptance use the SQL functions `get_invite_by_token` and `accept_agent_invite`.

## Environment variables

| Name | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | For real accounts | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | For real accounts | Browser-safe anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Required for live admin actions | Server-only key for invites, bans, and account mutations |
| `NEXT_PUBLIC_APP_URL` | Recommended | Public app URL, e.g. `https://toft.onrender.com` |
| `AUTH_EMAIL_SENDER` | Optional | Public support address shown in login help. Defaults to `operations@hholdingsllc.com`. |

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
