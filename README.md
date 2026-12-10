# Azure Cove Resort & Sanctuary — Reservation & Management System

A full-stack Resort Reservation and Management System featuring an Apple-inspired **Liquid Glass** UI with Light Mode, Dark Mode, and System Default appearance support, backed by **Supabase** (PostgreSQL, Auth, Storage, RLS, Realtime, Edge Functions) and hosted on **Vercel**.

## Architecture

- **Frontend**: React 18, Vite, TypeScript, Tailwind CSS, Radix/Shadcn UI primitives, Lucide React, Recharts, Zod, React Hook Form
- **Backend & Database**: Supabase (PostgreSQL, Auth, Storage, Row Level Security, Atomic PL/pgSQL RPCs, Realtime, Edge Functions)
- **Hosting & CI/CD**: GitHub + Vercel

## Role-Based Access Portals

1. **Centralized Login (`/login`)**: Email/password login, password visibility toggle, forgot password recovery (`/reset-password`), customer registration, and automatic role lookup & redirection.
2. **Customer Portal (`/customer`)**: Browse accommodations, swimming pools, facilities, event venues, and packages; real-time server-side availability check; multi-item reservations with add-on services; payment proof upload to private `payment-receipts` bucket; printable receipts; reservation cancellation; reviews; staff inquiries; profile & theme persistence.
3. **Staff Portal (`/staff`)**: Daily arrivals/departures, pending reservations, payment verification with signed receipt previews, check-in/check-out with keycard tracking, room occupancy & schedules, customer directory, inquiries, maintenance requests, and direct guest notifications.
4. **Business Owner Portal (`/owner`)**: Executive BI dashboard (daily/weekly/monthly/annual revenue, occupancy & utilization rates, Recharts trends), CSV & PDF report exports, full catalog & photo management (`resort-media` bucket), staff account provisioning & granular permission toggles, customer management, payment method configuration, announcements, reviews, activity audit logs, and resort policy settings.

## Supabase Setup

1. Create a Supabase project at [supabase.com](https://supabase.com).
2. Run the SQL migrations in order via the Supabase SQL Editor (or `supabase db push`):
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_rls_and_rpcs.sql`
   - `supabase/migrations/003_storage_and_realtime.sql`
   - `supabase/seed.sql` (populates initial categories, rooms, pools, facilities, venues, packages, services, payment methods, and settings)
3. Deploy the staff-provisioning Edge Function (keeps `SUPABASE_SERVICE_ROLE_KEY` strictly server-side):
   ```bash
   supabase functions deploy create-staff-user
   ```
4. Provision the **Business Owner** account:
   - Register your owner account on `/login` (defaults to `customer`).
   - Then run the following in Supabase SQL Editor (replace the email), OR call `SELECT public.bootstrap_first_owner();` while authenticated as that first user (only succeeds when zero owners exist):
   ```sql
   UPDATE public.user_roles
   SET role = 'owner'
   WHERE user_id = (SELECT id FROM public.profiles WHERE email = 'owner@azurecove.resort');
   ```
5. In Supabase **Authentication → URL Configuration**, add your production Vercel URL and `http://localhost:5173/**` to Redirect URLs.

## Local Development

```bash
npm install
cp .env.example .env.local
# Fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local
npm run dev
```

## Vercel Deployment

- Framework Preset: `Vite`
- Build Command: `npm run build`
- Output Directory: `dist`
- Required Environment Variables on Vercel:
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_ANON_KEY`
  - `VITE_APP_NAME` (optional)
  - `VITE_APP_URL` (your production domain)

## Security Guarantees

- `SUPABASE_SERVICE_ROLE_KEY` is never exposed to frontend code or `VITE_*` variables.
- All roles (`customer`, `staff`, `owner`) and `staff_permissions` are enforced via PostgreSQL Row Level Security (`SECURITY DEFINER` helpers prevent RLS recursion).
- Reservations lock requested resources via `pg_advisory_xact_lock` inside `create_reservation_atomic` and recalculate all line totals, taxes, and down payments server-side.
- Customer payment receipt uploads always enter `awaiting_verification` and can only be marked `paid` or `rejected` by authorized staff or the Business Owner via `verify_payment`.
