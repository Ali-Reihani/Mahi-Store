# Fashion Marketplace

A Vue 3 + TypeScript + Vite storefront prototype for comparing Turkish fashion brands. Its sample catalog and prices are illustrative, not verified seller offers.

## Local development

Requires Node.js `^22.18.0 || >=24.12.0`.

```sh
npm install
npm run dev
npm run type-check
npm run build
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local` to connect a Supabase project. Never put a service-role key or other server secret in a `VITE_` variable. `VITE_ORDER_WHATSAPP_NUMBER` is an optional public destination for product-similarity requests.

## Supabase setup

1. Install the Supabase CLI and Docker for local development. Start a local Supabase stack and apply every versioned migration:

   ```sh
   supabase start
   supabase db reset
   supabase test db
   ```

   `db reset` rebuilds the local database from `supabase/migrations`. Review `supabase/seed.sql` before applying it to any non-local environment; it creates brand/category placeholders and deliberately adds no real product prices.
2. For a hosted project, link the CLI and deploy the migrations:

   ```sh
   supabase login
   supabase link --project-ref [PROJECT REF]
   supabase db push
   ```

   Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local` for the Vite client. The service-role key must only be available to Supabase Edge Functions; never prefix it with `VITE_`.
3. Configure Supabase Auth. Email/password is supported as a fallback. For phone/password, enable phone auth and configure an SMS provider that supports the target numbers: **[SMS PROVIDER]**. Delivery to Iranian numbers depends on that provider and has not been verified here. Set the allowed site and redirect URLs for password reset.
4. Create and verify an administrator account. In the Supabase SQL Editor, run `supabase/promote-first-admin.sql` after replacing `<AUTH_USER_UUID>` with that Auth user's UUID. This bootstrap script must only be run by the project owner. Admin routes are not a security boundary: database RLS and privileged RPC/Edge Function checks enforce access.
5. Set the application's public Supabase URL/key in `.env.local`, then start and verify the frontend:

   ```sh
   npm run dev
   ```

6. Deploy the Edge Functions:

   ```sh
   supabase functions deploy create-order
   supabase functions deploy create-payment
   supabase functions deploy verify-payment
   supabase functions deploy notify-order
   supabase functions deploy process-order-deadlines
   ```

   The Supabase project supplies function runtime credentials. Set `PAYMENT_GATEWAY=mock` only in a local/test project to exercise the mock payment flow; it does not move money and is not a production gateway. A production integration still requires **[GATEWAY]** request/callback verification and must not accept client-asserted payment success.
7. For deadline processing, set a strong `ORDER_DEADLINE_CRON_SECRET` Edge Function secret. `process-order-deadlines` disables JWT verification in `supabase/config.toml` and requires the matching `x-cron-secret` header. Schedule an hourly POST to `/functions/v1/process-order-deadlines`.
8. External notifications currently have optional Telegram/WhatsApp adapters, not the requested email/SMS delivery. Configure only the relevant secrets (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `ADMIN_WHATSAPP_NUMBER`, and optionally `WHATSAPP_GRAPH_API_VERSION`) after verifying provider permissions and templates.

The migrations extend the existing catalog/order schema, add the MAHI profile, inventory, pricing, workflow, and RLS structures, and create product-image/public and deposit-slip/private Storage buckets. Receipt files use signed URLs. Product image uploads are converted to WebP and duplicate hashes are rejected. The admin product screen currently supports draft creation, variant stock creation, price verification/status editing, image uploads, and brand logo uploads; CSV workflows and several other requested admin modules are not implemented yet.

## Important limitations

- The seeded catalog is demo content. Brand names and sample prices do not imply affiliation, verified inventory, or real-time seller offers.
- No Supabase project credentials were supplied during implementation. Apply and test the migration and functions in a non-production project before accepting real customer data or payments.
- Database migrations, pgTAP tests, and Deno Edge Functions have not been executed in this environment. A passing Vite build does not verify Supabase SQL, RLS, or Edge Function deployment.
- The mock gateway is test-only. There is no production **[GATEWAY]** adapter, verified payment callback, or email/SMS notification delivery yet. Do not accept real payments until those integrations and their security tests are complete.
- Admin product/customer workflows are partial; role management, CSV import/export, banners, coupons, and the full requested admin suite are not complete.
- Bank-transfer orders require independent verification of the bank transaction. A receipt upload is not proof of payment.
- Configure and verify the hourly deadline schedule, SMS delivery, and any Telegram/WhatsApp provider before relying on reminders or external notifications.
- Review legal, privacy, shipping, and business requirements for the operating regions before launch.
