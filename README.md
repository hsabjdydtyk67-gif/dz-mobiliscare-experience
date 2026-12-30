# DZ MobilisCare Experience

تطبيق ويب تجريبي غير رسمي لخدمة زبائن الاتصالات في الجزائر — لوحة تحكم، باقات، شحن، استهلاك، فواتير، دعم، إشعارات، عروض، وكالات ولوحة إدارة. الواجهة بالعربية (RTL) والفرنسية والإنجليزية، مع وضع ليلي/نهاري.

An unofficial premium telecom customer-care **demo** web app for Algeria: dashboard, packages, recharge, consumption, billing, support, notifications, offers, agencies and admin. Arabic (RTL) / French / English, light and dark mode.

> ⚠️ **Demo / تجريبي:** This is not an official Mobilis product and uses no copied Mobilis logo. Every operation (recharge, activation, payment, OTP) is simulated inside the app: no real money moves, no real SMS is sent, and no SIM is changed. Connect no real telecom, SMS or payment API without official authorization, and keep the Demo labeling visible until then.

## Features

- Phone sign-in with demo OTP (seeded demo accounts only) or password, registration and password recovery
- Balance hero with remaining data ring, active subscription, calls/SMS allowances
- Package catalog (internet / daily / weekly / monthly / calls / SMS / combined) with activation
- Recharge for your own or another number, transaction history with references
- Consumption charts, invoices and simulated payment, support tickets with attachments
- Offers carousel, notifications, agency directory with map and directions links
- Admin dashboard: users, packages, offers, announcements, complaints
- Developer page with the proposed Supabase schema, env template and setup steps

## Tech stack

- React 19 + TypeScript + Tailwind CSS 4, TanStack Query, lucide-react, Recharts
- Server actions (`server/src/actions.ts`) with Drizzle ORM over SQLite (`drizzle/` migrations)
- Built originally as a Muse Space: client/server code imports `@hatch/space-sdk`
  (action client, safe-area shell, map viewer, build helper). That SDK is provided by the
  Muse Space runtime and is not published on npm, so building outside Muse requires either
  running it as a Muse Space or porting the action layer to your own backend — a ready
  Supabase (PostgreSQL) schema with Row Level Security is included in `supabase/schema.sql`
  for that port.

## Project structure

```text
client/
  index.html
  build.mjs               # client bundle (SDK-owned Bun build)
  src/
    App.tsx               # shell, splash, auth, home, bottom navigation
    screens.tsx           # offers, services, packages, recharge, transactions…
    screens2.tsx          # consumption, billing, support, agencies, account, developer
    admin.tsx             # admin dashboard
    ui.tsx  i18n.ts  api.ts  install.tsx  theme.css
    assets.ts             # offer illustrations + agency map fallback, embedded as data URIs (text-only snapshot)
    research/places.json  # verified agency snapshot source data
server/src/
  actions.ts              # all typed server actions (auth, catalog, billing…)
  schema.ts               # Drizzle schema
  seed.ts                 # demo catalog/accounts seed (insert-if-empty)
  agencies-seed.ts        # verified agency directory seed
  util.ts
drizzle/                  # SQLite migrations
supabase/schema.sql       # proposed Supabase/PostgreSQL schema + RLS policies
.env.example              # environment template (no real values)
space.json                # Muse Space metadata
```

## Install

Requirements: [Bun](https://bun.sh) ≥ 1.3.

```bash
git clone <this-repo-url>
cd dz-mobiliscare-experience
cp .env.example .env.local   # fill in your own values; never commit .env.local
bun install
```

Note: `bun install` outside the Muse runtime will fail on `@hatch/space-sdk` until you
supply that package (vendored tarball / workspace) or replace the SDK imports
(`@hatch/space-sdk/client`, `/fields`, `/map`, `/build`, and `defineAction`/`Ctx` on the
server) with your own equivalents. Everything else installs from the public npm registry.

## Run / build

```bash
bun run typecheck     # tsc --noEmit for client and server
bun run build         # build:server (Bun bundle) + build:client (client/dist)
bun run build:client
bun run build:server
```

Inside Muse, the Space runtime serves `client/dist/index.html`, runs the server actions
against its SQLite database, and applies the `drizzle/` migrations. The demo catalog,
agencies and demo accounts are seeded automatically on first load (`seedDemo` action,
insert-if-empty; it never wipes existing data).

## Demo accounts

Seeded on first run (see `server/src/seed.ts`). Passwords come from the environment;
the fallbacks are public placeholders for local demo use only:

| Account | Phone | Password |
| --- | --- | --- |
| Demo customer | `0661234567` | `DEMO_CUSTOMER_PASSWORD` (default `change-me-demo`) |
| Demo admin | `0660000000` | `DEMO_ADMIN_PASSWORD` (default `change-me-admin`) |

Set both variables before the first seed of any public deployment, and disable or remove
the demo accounts before production use. Demo OTP codes are shown in the UI only for the
seeded demo customer numbers and for brand-new registrations — never for arbitrary
registered numbers — until a legitimate SMS provider is connected.

## Environment variables

Copy `.env.example` to `.env.local` and fill in your own values. Highlights:

- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` — public Supabase config (RLS protects the data)
- `SUPABASE_SERVICE_ROLE_KEY` — **server only**, never ship to clients, never prefix with `NEXT_PUBLIC_`
- `SMS_PROVIDER_API_KEY`, `SMS_SENDER_ID` — real OTP provider (empty = labeled demo mode)
- `TELECOM_API_BASE_URL`, `TELECOM_API_KEY`, `PAYMENT_GATEWAY_KEY` — authorized integrations only (empty = simulated)
- `DEMO_CUSTOMER_PASSWORD`, `DEMO_ADMIN_PASSWORD` — demo seed passwords
- `APP_ENV`, `DEFAULT_LANGUAGE`

No real keys, passwords or user data are included in this repository.

## Supabase setup (optional backend port)

1. Create a Supabase project, paste `supabase/schema.sql` into the SQL editor and run it.
2. Enable phone sign-in in Authentication and connect a legitimate SMS provider before leaving demo OTP mode.
3. Fill `.env.local` from your project settings; never put the service-role key in frontend code.
4. Create a Storage bucket named `complaint-attachments` with policies scoped to each user's own files.
5. Move balance, activation and payment operations into Edge Functions using the service-role key server-side only.
6. Seed packages/agencies and grant your account the admin role in `admin_roles`.

## Deploy

- **Muse Space:** import this source as a TypeScript Space; the runtime builds the client,
  applies `drizzle/` migrations and serves the actions. Set the demo password variables first.
- **Your own host:** build the frontend (`bun run build:client`) and publish `client/dist`
  on any static host, with the action layer ported to your backend (see the Supabase schema
  above) and the same environment variables defined on the host. Do not deploy the demo
  OTP flow or demo accounts to production.

## Data notes

- Packages, offers, balances and histories are explicitly demo data, labeled Demo in the UI.
- The agency directory is a verified snapshot (name, address, coordinates, hours) stored in
  `server/src/agencies-seed.ts` / `client/src/research/places.json`; directions hand off to Google Maps.
- Offer banners are generated illustrations (no real-brand marks); the agency map fallback is a static map image.
- Images are embedded as base64 data URIs in `client/src/assets.ts` so the repository snapshot is text-only;
  the original binary files live in `client/src/assets/` of the Muse Space source.

## License

No license has been chosen yet — all rights reserved by the repository owner until one is added.
