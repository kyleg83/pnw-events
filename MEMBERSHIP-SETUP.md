# PNW Events v12.3 — staged activation
The marketing page is safe to publish now. Existing event functionality and existing accounts remain intact. Pricing is USD. The public catalog and indexable event pages are still public by design; the Free limits affect exploration inside the app, not access to public publisher URLs.

## Activation checklist (no paid plans for infrastructure)
1. Create the business Stripe account and complete Stripe's verification yourself. Choose pay-as-you-go (Stripe Billing may assess an additional volume-based fee as well as payment processing). Do not enable monthly platform subscriptions or paid add-ons.
2. In Stripe test mode, create one product with two recurring prices: USD 4.95 monthly and USD 50 annually. Enable hosted Customer Portal with cancellation and no unapproved plan changes. Configure receipts.
3. In Supabase SQL Editor run pnw-membership.sql, an additive migration; leave configuration switches false.
4. Deploy pnw-billing.ts as Edge Function named pnw-billing, disabling gateway JWT verification because Stripe sends signed webhooks. The function itself validates JWTs for checkout and portal, and HMAC for webhooks. Configure Edge secrets STRIPE_SECRET_KEY, STRIPE_MONTHLY_PRICE_ID, STRIPE_ANNUAL_PRICE_ID, STRIPE_WEBHOOK_SECRET. Never commit secrets or paste into chat.
5. In Stripe add https://<project-ref>.supabase.co/functions/v1/pnw-billing as a webhook endpoint for checkout.session.completed, customer.subscription.created, customer.subscription.updated, customer.subscription.deleted. Copy its signing secret to Supabase. Use Stripe API 2024-06-20 when retrieving subscriptions. Test signup, checkout, renewal/cancel, verified webhook, repeated purchase, trial expiry, user separation, opt-in/withdrawal using test mode; never charge a real card in verification. Switch to live-mode prices, keys, and webhook only after tests.
6. Confirm actual full business postal mailing address (no secret or private address in repository). Set in Supabase SQL Editor. Example (replace placeholder):
```sql
update public.pnw_membership_config set postal_address='<full legitimate business address>' where id;
```
7. Enable only once live checkout is functional:
```sql
update public.pnw_membership_config
set launch_at=now(),checkout_enabled=true,enabled=true
where id and not enabled;
```
Existing accounts created before launch are Founding Members with full access. New accounts start a 7-day trial on email confirmation, then retain Free unless upgraded. No payment method required for trials; no automatic charge at trial expiration. Paid checkout charges immediately only if a user explicitly chooses a plan, with automatic Stripe renewals until canceled.
8. Confirm Brevo verified sender support@pnwevents.app, free account and valid complete postal address. Review consent disclosure and marketing terms for US/Canadian users. Enable marketing separately:
```sql
update public.pnw_membership_config set marketing_enabled=true where id and enabled and length(trim(postal_address))>12;
```
Upload membership-emails.yml to .github/workflows/ (not the root). Add GitHub Actions repository variable PNW_MEMBERSHIP_EMAIL_ENABLED=true only after reviewing the dry/test delivery. Existing BREVO_API_KEY, SUPABASE_URL and SUPABASE_SECRET_KEY secrets reused. Daily scheduler sends up to 15 verified-free messages, reserving 60 credits; fails closed for unverified or paid plans. Sequence: first eligible day, day 3, day 6 (no late spam), paid welcome instead of conversion emails after verified purchase; only opted-in confirmed accounts. Consent and unique claims prevent repeats; unsubscribe does not change weekly digest. If a user never opens the app after confirmation, consent is not imported until first authenticated session. No charge or messages during staging.
9. Test paywall experience, staging rollback, and existing subscriptions (user preferences, library/calendar feeds, saved events) before enabling. No event-sync changes needed.

Rollback switches: set marketing_enabled=false, enabled=false, checkout_enabled=false in same update; leave launch_at and records intact. Existing access returns to full; previously paid memberships should remain administered through Stripe. Do not delete any records.

The user-facing marketing consent checkbox is optional and unchecked; the account toggle allows withdrawal. Existing weekly digest is independent. Review privacy and subscription terms before live payments. 
