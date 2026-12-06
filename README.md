# Life Dashboard

A personal, goal-driven dashboard for **expenses, tasks (Kanban), debt, diet and health**.
Built with React + TypeScript + Vite, **shadcn/ui** (Radix + Tailwind), Recharts, dnd-kit and **Supabase**.

## Modules
- **Overview**: today at a glance, plus this week's, month's and year's goals.
- **Goals**: yearly, monthly and weekly goals for every area. Progress is **calculated automatically** from your logs, with a marker showing where you should be by today. You can step back and forward through periods, filter by area or status, and copy last period's goals in one click.
- **Expenses**: daily spends with category and payment method. Filter by date range, category, method or search. Shows the daily/monthly trend, a category breakdown and budget goals.
- **Tasks**: a 5-column Kanban board (Backlog, To do, In progress, Review, Done) with drag and drop, priority, due dates, tags and goal links. Filter by priority, tag, goal or due date.
- **Debt**: money you borrowed and money you lent, with each repayment logged. Shows totals (borrowed till now, repaid, outstanding, owed to you) and a per-person view. Payment history can be filtered by date, person or type.
  - **Repayment planner**: enter what you can pay per month and choose Avalanche (highest interest first), Snowball (smallest balance first) or EMIs-only. It shows your debt-free date, total interest, the payoff order with dates, a balance-over-time chart, and the monthly amount needed to hit each loan's "repay by" date.
- **Diet**: meals by day (calories and macros) with quick re-logging of foods you've had before, plus water tracking and calorie/protein trends against your goals.
- **Health**: one daily check-in (weight, sleep, steps, workout, HR, BP, mood, notes), with trends and history.

## Setup (≈5 minutes)
1. Create a project at https://supabase.com (the free tier is enough).
2. In **SQL Editor**, paste and run `supabase/migrations/001_init.sql`, then `002_payment_methods.sql` and `003_meal_plan.sql`. This creates all tables with Row Level Security, so each user sees only their own rows.
3. In **Project Settings → API**, copy the Project URL and the anon/publishable key.
4. Run:
   ```bash
   cp .env.example .env      # paste URL + key
   npm install
   npm run dev               # http://localhost:5173
   ```
5. Sign up on the login screen. To skip email confirmation, turn off *Auth → Providers → Email → Confirm email*.

Deploy: `npm run build` and host `dist/` on Vercel or Netlify, with the same two env vars.
For client-side routing, add an SPA fallback (Vercel does this automatically; on Netlify add `_redirects` with `/* /index.html 200`).

## Run it as a hosted Claude page (no Supabase needed)
`npm run build:artifact` builds a single self-contained `dist-artifact/index.html`. In that mode (`VITE_BACKEND=artifact`), data is saved in the page's own private storage (each viewer's `data/users/<id>/…`) instead of Supabase, and there is no login screen.

## Hosted Claude page backed by Supabase
`npm run build:artifact-supabase` builds a page that reaches Supabase through the viewer's **Supabase connector** (`execute_sql`), because hosted pages can't call other websites. Every query runs as the project's first Auth user (`set local role authenticated` + JWT claims), so Row Level Security still applies. Project id comes from `.env.artifact-supabase`.

## Sign up & login
The standalone app uses **Supabase Auth**: sign up (with your name), sign in, show/hide password, a password-strength meter,
"Forgot password?" reset emails, and a profile menu (edit name, change password, sign out). Every table has Row Level Security,
so each account sees only its own data.

## Put it online (Vercel, free)
1. Push this folder to a GitHub repo (`.env` is git-ignored, so keys aren't committed).
2. On vercel.com → **Add New → Project**, import the repo (Framework: Vite).
3. Add Environment Variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (values from `.env`), then **Deploy**.
4. In Supabase → **Authentication → URL Configuration**: set **Site URL** to your Vercel URL (e.g. `https://life-dashboard.vercel.app`)
   and add the same URL under **Redirect URLs**. This makes sign-up confirmation and password-reset links come back to your site.
5. Optional: Supabase's built-in email sender is rate-limited (a few emails/hour). For real users, add your own SMTP under
   **Authentication → Emails → SMTP Settings**, or turn off **Confirm email** under Sign In / Providers → Email.

`vercel.json` and `public/_redirects` (Netlify) are included so page refreshes on routes like `/tasks` work.

## How goals work
Each goal = **area + period (year/month/week) + measure + rule (at least / at most) + target**.

| Area | Measures |
|---|---|
| Expenses | Total spending, spending in a category (budgets) |
| Tasks | Tasks completed, % of tasks linked to the goal done |
| Debt | Amount repaid, outstanding debt |
| Diet | Avg daily calories, protein, water |
| Health | Avg steps, avg sleep, workout minutes, workout days, latest weight |
| Personal | Manual value, for anything else (books read, savings…) |

Statuses: **Achieved**, **On track**, **Behind** / **Over pace** (judged against how much of the period has passed), and **Over target**.
The Diet and Health pages use your current goals as their daily targets.

## Notes
- Currency is INR (`src/lib/utils.ts`). Weeks start on Monday (`src/lib/period.ts`).
- Debt balance = amount + top-ups − payments. Interest is applied only in the **planner's future projection**. For bank loans, enter the current outstanding amount as the principal.
- The shadcn components live in `src/components/ui` (`components.json` is included), so `npx shadcn add <component>` works for adding more.

## Project layout
```
supabase/migrations/001_init.sql   schema + RLS
supabase/migrations/002_payment_methods.sql   cards / accounts for "Paid via"
supabase/migrations/003_meal_plan.sql         meal plan, ticks, weekly review
src/lib/        supabase client, data store, goal engine, debt planner, date helpers
src/components/ shadcn ui + shared (filters, stat cards, goal cards/dialog)
src/pages/      Overview, Goals, Expenses, Kanban, Debt, Diet, Health
```

## Install on your phone (PWA)
The deployed site (Vercel) is an installable app. Open it in Chrome on Android and choose **Install app** / **Add to Home screen**; on iPhone use Safari → Share → **Add to Home Screen**. It opens full screen with its own icon. The service worker (`public/sw.js`) caches the app shell; data still comes from Supabase, so you need a connection to see live data.
