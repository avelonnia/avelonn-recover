# Stripe Checkout Integration — Remaining Setup & Reference

This file is the single source of truth for completing and verifying your Hosted Stripe Checkout integration in **Avelonn Recover**.

---

## Values to Replace

All `sample_only` Checkout Session parameters (`mode`, `success_url`, `cancel_url`, and `line_items`) already use real application values in [src/app/api/stripe/checkout/route.ts](src/app/api/stripe/checkout/route.ts). However, the Stripe Price ID environment variables referenced by `line_items` in [.env.example](.env.example) still use placeholder values (`price_...`) until configured in your environment (a dynamic `price_data` fallback is used if omitted).

**Files containing environment placeholders:**
- [.env.example](.env.example)
- [src/app/api/stripe/checkout/route.ts](src/app/api/stripe/checkout/route.ts) (via `getStripePriceId(plan, interval)`)

| Field / Env Variable | Current Value | What to Set |
|----------------------|--------------|-------------|
| `STRIPE_PRICE_SOLO_MONTHLY` | `price_...` | Your actual Stripe Price ID for the Solo monthly recurring plan from the [Stripe Prices Dashboard](https://dashboard.stripe.com/prices). |
| `STRIPE_PRICE_PRO_MONTHLY` | `price_...` | Your actual Stripe Price ID for the Pro monthly recurring plan from the [Stripe Prices Dashboard](https://dashboard.stripe.com/prices). |
| `STRIPE_PRICE_SOLO_YEARLY` *(optional)* | *(empty)* | Your actual Stripe Price ID for the Solo annual plan (enables the annual toggle when paired with `STRIPE_PRICE_PRO_YEARLY`). |
| `STRIPE_PRICE_PRO_YEARLY` *(optional)* | *(empty)* | Your actual Stripe Price ID for the Pro annual plan. |

---

## Configured Parameters

These parameters were configured in Checkout Studio and are set in your Checkout Session creation call (with `ui_mode: "hosted_page"` matching `stripe@^23.4.0` in [package.json](package.json)).

**Files containing these parameters:**
- [src/app/api/stripe/checkout/route.ts](src/app/api/stripe/checkout/route.ts)

| Parameter | Value |
|-----------|-------|
| `ui_mode` | `"hosted_page"` |
| `billing_address_collection` | `"auto"` |
| `phone_number_collection` | `{ enabled: false }` |
| `automatic_tax` | `{ enabled: false }` |
| `allow_promotion_codes` | `false` |
| `payment_method_collection` | `"always"` |
| `submit_type` | `"auto"` |
| `consent_collection` | `{ promotions: "auto" }` |
| `integration_identifier` | `"hosted_web_0001"` |
| `origin_context` | `"web"` |

Preserved application parameters: `mode: "subscription"`, `success_url`, `cancel_url`, `client_reference_id`, `customer`, `customer_email`, `metadata`, `subscription_data`, and `line_items`.

---

## Setup and Next Steps

### 1. Environment Variables
Configure the following variables in `.env.local` (for local development) and in your Vercel Project Settings (for production), matching [.env.example](.env.example):

```env
NEXT_PUBLIC_APP_URL=https://your-domain.com
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_PRICE_SOLO_MONTHLY=price_...
STRIPE_PRICE_PRO_MONTHLY=price_...
# Optional annual billing:
STRIPE_PRICE_SOLO_YEARLY=price_...
STRIPE_PRICE_PRO_YEARLY=price_...
```

> Get your API keys from [Stripe Dashboard → API Keys](https://dashboard.stripe.com/test/apikeys) and your webhook signing secret from [Stripe Dashboard → Workbench / Webhooks](https://dashboard.stripe.com/workbench/webhooks).

### 2. Project Structure
- [src/lib/stripe.ts](src/lib/stripe.ts) — Initializes the Stripe SDK client without hardcoding an API version and resolves Price IDs.
- [src/app/api/stripe/checkout/route.ts](src/app/api/stripe/checkout/route.ts) — Creates the Hosted Stripe Checkout Session (`POST /api/stripe/checkout`) and returns `{ ok: true, url: session.url }`.
- [src/app/api/billing/checkout/route.ts](src/app/api/billing/checkout/route.ts) — Re-exports `POST` from `/api/stripe/checkout`.
- [src/app/api/stripe/portal/route.ts](src/app/api/stripe/portal/route.ts) — Opens the Stripe Customer Portal for managing existing subscriptions.
- [src/app/api/webhooks/stripe/route.ts](src/app/api/webhooks/stripe/route.ts) — Verifies `STRIPE_WEBHOOK_SECRET` and syncs subscription status to Supabase `workspaces`.

### 3. How the Integration Works
1. An authenticated user selects **Solo** or **Pro** (monthly or yearly) in the UI, which sends `POST /api/stripe/checkout`.
2. The server creates a Stripe Checkout Session (`ui_mode: "hosted_page"`, `mode: "subscription"`) with `workspace_id` and `plan_tier` in `metadata` and `subscription_data.metadata`.
3. The browser redirects to `session.url` (Stripe-hosted Checkout page).
4. Upon completion or cancellation, Stripe redirects back to `success_url` (`/settings?billing=success&plan=...`) or `cancel_url` (`/checkout?plan=...&canceled=1`).
5. Stripe sends webhook events (`checkout.session.completed`, `customer.subscription.created/updated/deleted`, `invoice.payment_failed`) to `/api/webhooks/stripe` to update the workspace plan in Supabase.

### 4. Testing in Test Mode
Use Stripe test API keys (`pk_test_...`, `sk_test_...`) and Stripe's standard test cards (see [Stripe Testing Docs](https://docs.stripe.com/testing)):
- **Visa (success)**: `4242 4242 4242 4242` (any future expiry, any 3-digit CVC)
- **3D Secure challenge**: `4000 0025 0000 3155`
- **Declined card**: `4000 0000 0000 0002`

To test webhooks locally with the Stripe CLI:
```bash
stripe listen --forward-to localhost:3000/api/webhooks/stripe
```

### 5. Next Steps Before Going Live
- Create recurring Products and Prices in the [Stripe Dashboard](https://dashboard.stripe.com/prices) (test and live modes) and set `STRIPE_PRICE_*` environment variables.
- Register your production webhook endpoint (`https://your-domain.com/api/webhooks/stripe`) for `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, and `invoice.payment_failed`.
- Verify end-to-end subscription activation and Customer Portal access in test mode before switching to live keys (`pk_live_...`, `sk_live_...`).

### Resources
- Stripe Support: https://support.stripe.com
- Stripe MCP Documentation: https://docs.stripe.com/mcp
