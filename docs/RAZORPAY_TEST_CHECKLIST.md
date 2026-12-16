# Razorpay Test-Mode Pre-Launch Verification Checklist

Use this checklist alongside the automated verification script (`npm run test:razorpay`) before switching `RAZORPAY_MODE=live`.

---

## 1. Environment & Secret Configuration
- [ ] `RAZORPAY_MODE=test` while testing; switch to `RAZORPAY_MODE=live` only when ready for production launch.
- [ ] `RAZORPAY_TEST_KEY_ID` / `RAZORPAY_LIVE_KEY_ID` contain **only** public Key IDs (`rzp_test_*` / `rzp_live_*`).
- [ ] `RAZORPAY_TEST_KEY_SECRET`, `RAZORPAY_LIVE_KEY_SECRET`, `RAZORPAY_TEST_WEBHOOK_SECRET`, `RAZORPAY_LIVE_WEBHOOK_SECRET`, and `SUPABASE_SERVICE_ROLE_KEY` have **no** `NEXT_PUBLIC_` prefix and are excluded from client bundles.
- [ ] `NEXT_PUBLIC_APP_URL` matches the deployed storefront origin (used for strict CORS and CSRF origin checks).

## 2. Database Migrations & Security
- [ ] Applied [004_razorpay_hardening.sql](file:///c:/Users/KIIT/Documents/Orbix/kanhaiya_collection/database/migrations/004_razorpay_hardening.sql) (state machine enum, unique Razorpay indexes, `razorpay_webhook_events`, `prevent_client_payment_mutation()` trigger).
- [ ] Applied [005_refunds_settlement_logging.sql](file:///c:/Users/KIIT/Documents/Orbix/kanhaiya_collection/database/migrations/005_refunds_settlement_logging.sql) (fee/tax/method columns, `refund_records`, `apply_order_inventory_restoration()` trigger).

## 3. Automated Security & Flow Verification (`npm run test:razorpay`)
- [ ] **Tampering & Signatures:** Valid HMAC succeeds (`captured`/`authorized`); missing/malformed/forged signatures fail (`400`/`401`) without clearing cart or fulfilling order.
- [ ] **Trusted Server Pricing:** Client-tampered `total`, `discount`, or `price` payloads are ignored in favor of server-computed INR paise.
- [ ] **IDOR & Auth:** Cross-user order verification/read attempts and unauthenticated requests are blocked (`401`/`403`).
- [ ] **Webhook Idempotency:** Invalid/tampered webhook signatures fail (`400`) before JSON parsing; duplicate `event_id` replays and out-of-order `payment.failed` events do not regress captured orders or double-deduct stock.
- [ ] **Concurrency & Lifecycle:** Simultaneous checkouts on 1-unit stock do not oversell; expired checkouts reconcile and release reserved stock.
- [ ] **Refunds & Inventory:** Partial refunds track cumulative balance (`refunded_amount_paise`), over-refunds and concurrent pending refunds are rejected, and `refund.processed` flips full refunds and restores stock.

## 4. Manual Razorpay Test-Mode Checkout Smoke Test
- [ ] Complete a Test-Mode UPI / Card / NetBanking checkout inside Razorpay Checkout modal (`test` keys) and verify redirect to `/account/orders/[id]?confirmed=true` with status `captured` / `confirmed`.
- [ ] Dismiss the Razorpay Checkout modal mid-flow and confirm cart items stay intact and **Check Payment Status** reconciles cleanly.
- [ ] Configure Razorpay Dashboard **Test Webhooks** pointing to `https://<your-tunnel-or-staging-host>/api/webhooks/razorpay` for events `payment.authorized`, `payment.captured`, `order.paid`, `payment.failed`, `refund.created`, `refund.processed`, and `refund.failed`.
- [ ] Verify Admin **Orders → Reconciliation Ledger → Export Reconciliation CSV** downloads accurate transaction, fee/tax, and refund IDs.
