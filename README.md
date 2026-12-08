# Sanman Hair Art — Vadodara

Mobile-first appointment booking app for **Sanman Hair Art** built with React, Vite, React Router, Supabase, and Recharts.

## Features
- **Customer Booking (`/`):** Live services list with total calculation, IST date picker, 4-column time slot grid with real-time `booked_slots` check, double-booking protection via `create_booking` RPC, confirmation card, and pre-filled WhatsApp summary.
- **Owner Dashboard (`/admin`):** Email/password login verified against the `admins` table, Today's appointments (call, WhatsApp, status updates, advance paid, notes), walk-in/phone booking form, service management (add, edit, hide/show, reorder), customer history & search, Recharts analytics + CSV export, and salon settings.

## Environment Variables

Copy `.env.example` to `.env` (already created for you) and paste your Supabase **anon / publishable** key:

```env
VITE_SUPABASE_URL=https://epndqnpighmkshxoopbu.supabase.co
VITE_SUPABASE_ANON_KEY=PASTE_ANON_OR_PUBLISHABLE_KEY_HERE
```

> Never put a `service_role` or secret key in the frontend.

## Run Locally

```bash
npm install
npm run dev
```

To create a production build locally:

```bash
npm run build
```

## Deploy on Vercel or Netlify

1. Connect this repository to **Vercel** or **Netlify**.
2. Add both environment variables in the hosting dashboard:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. Build command: `npm run build` — Output directory: `dist`.
4. SPA routing is pre-configured so refreshing `/admin` works out of the box:
   - Vercel uses `vercel.json`
   - Netlify uses `public/_redirects`.
