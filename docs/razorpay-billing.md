# DSA Studio Pro billing

DSA Studio offers Free indefinitely and one Pro plan at ₹399 INR per month, with up to 12 monthly payments per subscription. Pro gives signed-in members a weekly practice report. The application checks the configured Razorpay plan against the displayed amount and interval before creating checkout.

## Staging

1. Apply the billing migration to the staging Supabase project. Configure its URL and publishable key as usual.
2. In Razorpay test mode, create a ₹399 INR plan with period **monthly** and interval **1**. Set the server variables listed in `.env.example`, using `RAZORPAY_MODE=test`, the matching test keys, plan and merchant account ID, and the staging Supabase service-role key. Use a separate webhook secret.
3. In the matching Razorpay Dashboard, add the HTTPS webhook endpoint `/api/billing/razorpay/webhook`. Subscribe to `subscription.authenticated`, `subscription.activated`, `subscription.charged`, `subscription.updated`, `subscription.pending`, `subscription.halted`, `subscription.paused`, `subscription.resumed`, `subscription.cancelled`, `subscription.completed`, `refund.processed`, `payment.dispute.created`, `payment.dispute.won`, and `payment.dispute.lost`.
4. Sign in, start checkout from two tabs, and confirm both tabs resume the same checkout. Complete a test charge in Razorpay and return to Pricing. The report becomes available after the verified charge reaches the app. Also test abandoning checkout, a retry after a failed renewal, cycle-end cancellation, a refund, and webhook redelivery.

The app grants access through the end of a verified paid period. A failed renewal leaves prior paid time in place. Cycle-end cancellation stops renewals and preserves prior paid time. A full refund or unresolved or lost dispute removes the affected charge from the access calculation. Partial refunds preserve access. The app relies on Razorpay's payment notifications for receipts and failed-payment recovery.

The billing event table stores event IDs and event types. It contains no raw payment payloads. When a delivery fails, look it up by event ID in Razorpay and use the provider's replay controls after correcting the configuration or database error. If a checkout reservation is left pending after a timeout, compare its ID with the `studio_checkout` note in the Dashboard. The attempt keeps its authorization deadline so another tab cannot create a second checkout during an ambiguous response.

## Live configuration

Keep test and live Razorpay plans, keys and webhook secrets separate. Use `RAZORPAY_MODE=live` only on the approved production deployment after staging verifies payment, renewal, cancellation, refund and reconciliation. Merchant enablement and approval of supported countries and payment methods are tracked in issue #107. Set `RAZORPAY_MODE` empty to disable checkout in an unconfigured environment.

- [Razorpay Subscriptions API](https://razorpay.com/docs/api/payments/subscriptions/create-subscription)
- [Razorpay subscription events](https://razorpay.com/docs/webhooks/subscriptions)
- [Razorpay webhook validation and tests](https://razorpay.com/docs/webhooks/validate-test)
