# Payment Provider Evaluation & Decision Record — DSA Studio Pro (Issue #107)

> **Current implementation on `main`:** `main` ships **Razorpay** Subscriptions (`Free`, `Pro Monthly` at ₹49/mo, and `Pro Yearly` at ₹399/yr in INR) via [PR #208](https://github.com/KanishJebaMathewM/DSA_Studio/pull/208) and `docs/razorpay-billing.md`.
> **Evaluation status:** **No merchant-specific international verification or written quotes are recorded yet.** **Paddle** is documented below strictly as a **candidate** for international Merchant-of-Record (MoR) evaluation, not an active or selected integration.

## Reconciled Current State (`main` / PR #208)

Per `docs/razorpay-billing.md` on `main`:

- **Implemented provider:** **Razorpay** (`RAZORPAY_MODE=test` for Test Mode staging; `RAZORPAY_MODE=live` for production).
- **Implemented plans (INR):**
  - **Free:** ₹0 (available indefinitely)
  - **Pro Monthly:** Marked ₹99, current **₹49 per month** (`INR`, `monthly`, interval `1`, `4900` paise, up to 12 payments)
  - **Pro Yearly:** Marked ₹999, current **₹399 per year** (`INR`, `yearly`, interval `1`, `39900` paise, up to 5 payments)
- **Implemented access, cancellation, refund & dispute rules (`docs/razorpay-billing.md`):**
  - Access is granted through the end of a verified paid period.
  - Cycle-end cancellation stops future renewals and preserves prior paid time.
  - A failed renewal leaves prior paid time in place; Razorpay handles payment notifications and failed-payment recovery.
  - A full refund or unresolved/lost dispute removes the affected charge from access calculation; partial refunds preserve access.
  - Staging verification (Test Mode two-tab checkout, renewal, failed payment, cancellation, refund, and webhook redelivery) and Live Mode `Subscriptions` enablement on the production merchant remain operational prerequisites before `RAZORPAY_MODE=live`.

---

## Proposed Target Markets vs. Verified Merchant Evidence

| Dimension | Proposed Scope (Goal) | Verified Merchant-Specific Evidence |
| --- | --- | --- |
| **Domestic market** | India (INR) | **Implemented in code** via Razorpay Test/Live mode (`docs/razorpay-billing.md`); live merchant KYC & `Subscriptions` enablement **pending verification** |
| **Overseas target markets** | US, UK, EU (plus other supported markets) | **Not yet verified** — international card/recurring enablement, multi-currency presentment, and overseas tax handling require merchant account confirmation |
| **Written vendor quotes** | Razorpay, Cashfree, Paddle, Stripe India | **None recorded yet** — table below uses published starting rates only |

---

## Provider Comparison (Published Claims — Pending Written Quotes)

> All rates below are **published starting rates** from vendor documentation (linked below). They are **not** written merchant quotes. INR/USD illustrations assume ~₹84 = $1 USD.

| Dimension | Razorpay (Implemented on `main`) | Cashfree (Candidate) | Paddle (Candidate — MoR) | Stripe India (Candidate) |
| --- | --- | --- | --- | --- |
| **Account availability (India)** | Self-serve / standard merchant onboarding ([pricing](https://razorpay.com/pricing/)) | Self-serve / standard merchant onboarding ([pricing](https://www.cashfree.com/payment-gateway-charges/)) | Open for India-based software sellers ([supported countries](https://www.paddle.com/help/start/intro-to-paddle/supported-countries)) | **Invite-only** in India; registered businesses only ([Stripe India](https://stripe.com/in/payments/pricing)) |
| **Model** | Payment Gateway | Payment Gateway | Merchant of Record (MoR) | Payment Gateway |
| **Published domestic recurring rate** | Standard ~2% + 18% GST on fee (~2.36%) ([pricing](https://razorpay.com/pricing/)) | Standard ~1.95–2% + 18% GST on fee; UPI AutoPay/eNACH vary ([pricing](https://www.cashfree.com/payment-gateway-charges/), [subscriptions](https://www.cashfree.com/products/subscriptions)) | 5% + $0.50/txn ([pricing](https://www.paddle.com/pricing)) | ~3% + GST on fee ([Stripe India](https://stripe.com/in/payments/pricing)) |
| **Published international card rate** | ~3% + 18% GST on fee (~3.54%) + FX/markup ([international](https://razorpay.com/international-payments/)) | ~2.99% + 18% GST on fee (~3.53%) + FX ([pricing](https://www.cashfree.com/payment-gateway-charges/)) | 5% + $0.50/txn all-in ([pricing](https://www.paddle.com/pricing)) | ~4.3% (+ 2% FX if applicable) + GST on fee ([Stripe India](https://stripe.com/in/payments/pricing)) |
| **Impact at `main` prices (₹49/mo & ₹399/yr)** | ~₹1.16 on ₹49; ~₹9.42 on ₹399 (domestic published) | ~₹1.15 on ₹49; ~₹9.40 on ₹399 (domestic published) | **$0.50 fixed fee (~₹42)** makes **₹49/mo unviable** (~90% fee) and **₹399/yr ~15.5%** without custom pricing or higher international tiers | Invite-only; ~₹1.74–₹2.50+ on ₹49 |
| **Setup / AMC fee** | ₹0 ([pricing](https://razorpay.com/pricing/)) | ₹0 standard ([pricing](https://www.cashfree.com/payment-gateway-charges/)) | $0 ([pricing](https://www.paddle.com/pricing)) | $0 ([pricing](https://stripe.com/in/payments/pricing)) |
| **GST on gateway fees** | 18% GST on fee | 18% GST on fee | Included in MoR fee | 18% GST on fee |
| **Settlement currency & schedule** | INR to Indian bank (standard T+1/T+2) | INR to Indian bank (intl cards ~T+2) | **USD/EUR/GBP/AUD/CAD** (not INR), monthly by 15th, $100 min threshold ([payouts](https://www.paddle.com/help/manage/get-paid/when-do-i-get-paid)) | INR to Indian bank (requires IEC / RBI purpose codes) |
| **Transaction-level sales tax** | Merchant responsible | Merchant responsible | **Handled by Paddle (MoR)** ([MoR](https://www.paddle.com/platform/merchant-of-record)) | Merchant responsible (or paid tax add-on) |
| **Local & recurring rails** | UPI Autopay, cards, e-Mandates ([subscriptions](https://razorpay.com/subscriptions/)) | UPI AutoPay, eNACH, cards ([subscriptions](https://www.cashfree.com/products/subscriptions)) | Cards, PayPal, Apple/Google Pay, UPI / UPI Autopay ([methods](https://www.paddle.com/capabilities/payment-methods)) | Cards (RBI e-mandate AFA + 24h pre-debit rules apply; [docs](https://docs.stripe.com/india-recurring-payments)) |

---

## Candidate Notes: When Paddle Would Make Sense

Paddle is **not** viable at `main`'s current **₹49/month** domestic price because its published `$0.50` fixed fee consumes nearly the entire charge. Paddle should only be reconsidered as an international checkout candidate if:

1. Overseas customers are priced in higher-ticket USD/EUR/GBP tiers (or annual-only international plans) where `$0.50` is a small percentage, **and**
2. Avoiding direct US/UK/EU VAT/sales-tax registration justifies the `5% + $0.50` MoR fee and monthly USD/EUR/GBP payout cycle.

---

## Open Verification Checklist (Required Before Live International Activation)

- [ ] **Razorpay merchant eligibility & staging sign-off (`docs/razorpay-billing.md`):** Complete Test Mode checklist in staging and confirm `Subscriptions` + international recurring cards are enabled on the production Razorpay merchant before setting `RAZORPAY_MODE=live`.
- [ ] **Written quotes:** Request written recurring-payment quotes (domestic + US/UK/EU cards, FX, refunds, chargebacks/disputes) from Razorpay, Cashfree, and (if targeting higher-priced overseas tiers) Paddle.
- [ ] **RBI e-mandate & overseas card verification:** Verify 3DS/AFA, 24-hour pre-debit notifications, and overseas card acceptance in Razorpay for US, UK, and EU test cards.
- [ ] **Tax & export compliance:** Confirm with a CA how Indian GST, eFIRC/export documentation, and any overseas VAT/sales-tax thresholds apply to Razorpay international charges (or whether a separate MoR like Paddle is needed for overseas tiers).
- [ ] **Country restrictions & currencies:** Record the exact merchant-approved purchase currencies, settlement currency, and restricted-country list returned by the live merchant account.
