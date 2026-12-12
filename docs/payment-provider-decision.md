# Payment Provider Decision Record — DSA Studio Pro (Issue #107)

> **Status:** Provider selected for first release (**Paddle**, sandbox mode active). Written merchant quotes, onboarding KYC, and legal/tax sign-off are required before enabling `PADDLE_ENV=production`.

## Decision Summary

- **Selected provider for first release:** **Paddle (Merchant of Record)**
- **Plan scope:** Keep **Free** available indefinitely. Launch one auto-renewing **Pro** plan (configured server-side as `pro_monthly`, default `₹399 / month` INR in sandbox).
- **Approved initial markets:** **India (IN), United States (US), United Kingdom (UK), and European Union (EU)** — plus Paddle's supported territories (excluding Paddle's global sanction/high-risk blocklist).
- **Development mode:** Sandbox transactions only (`PADDLE_ENV=sandbox`).

### Why Paddle for First Release

1. **Merchant of Record (MoR) tax offloading:** Paddle acts as the legal reseller and handles transaction-level VAT, EU/UK digital services tax, US state sales tax, and Indian GST remittance on Pro subscriptions. For a small India-based SaaS team, avoiding multi-jurisdiction tax registration and filing outweighs the higher per-transaction fixed fee during initial launch.
2. **Global + India recurring coverage:** Supports international cards across 200+ territories and localized Indian recurring payments (UPI / UPI Autopay) inside a single hosted checkout integration.
3. **Predictable all-in dispute/refund fee structure:** No setup fee, no monthly gateway fee, and no separate dispute/chargeback handling add-ons beyond the published transaction rate.
4. **Low-ticket cost watch item:** Because **₹399/month (~$4.75 USD)** is below Paddle's $10 benchmark, the `$0.50` fixed fee represents ~10.5% of gross revenue on its own (~15.5% effective total). **Before live activation**, request a written quote from Paddle for sub-$10 plans or evaluate whether a slightly higher annual/monthly international price improves unit economics.

---

## Provider Comparison (Published Rates — Pending Written Quotes)

> All figures below are **published starting rates** as of December 2026 and must be confirmed via written quotes from each vendor before live activation. INR equivalents assume ~₹84 = $1 USD for illustration only.

| Dimension | Paddle (Selected) | Razorpay | Cashfree | Stripe India |
| --- | --- | --- | --- | --- |
| **Account availability (India)** | Open (India supported as seller & buyer) | Open (India entities) | Open (India entities) | **Invite-only** (no self-serve; no individuals) |
| **Model** | Merchant of Record (MoR) | Payment Gateway | Payment Gateway | Payment Gateway |
| **Published domestic recurring fee** | 5% + $0.50 (~15.5% / ~₹62 on ₹399) | ~2% + 18% GST on fee (~2.36% / ~₹9.42) | ~1.95–2.0% + 18% GST on fee (~2.30–2.36%) | ~3% + GST on fee |
| **Published international recurring fee** | 5% + $0.50 all-in | Up to ~3% + 18% GST (~3.54%) + FX | ~2.99% + 18% GST (~3.53%) + FX | ~4.3% (+ 2% FX if applicable) + GST |
| **Setup / AMC fee** | $0 | ₹0 | ₹0 (standard) | $0 |
| **GST on gateway fees** | Included in MoR fee | 18% GST on fee | 18% GST on fee | 18% GST on fee |
| **FX / payout currency** | Paid in USD/EUR/GBP/AUD/CAD (not INR); $100 min threshold | Direct INR settlement (T+1/T+2); free eFIRC | Direct INR settlement (T+2 intl cards) | Direct INR settlement; requires IEC/RBI purpose codes |
| **Payout schedule** | Monthly (queued 1st, paid by 15th) | T+1 / T+2 business days | T+2 business days (intl) | Rolling |
| **Payout / wire fee** | Possible $15 SWIFT / bank FX fee | None standard | None standard | Bank/FX dependent |
| **Refunds & disputes** | Managed by Paddle (included in MoR model) | Standard gateway refund/dispute workflow | Standard gateway refund/dispute workflow | Standard dispute fee rules |
| **Global sales tax / VAT / GST** | **Handled by Paddle (MoR)** | Merchant responsible | Merchant responsible | Merchant responsible (or paid add-on) |
| **Local payment methods** | Cards, PayPal, Apple/Google Pay, **UPI / UPI Autopay** | UPI Autopay, cards, e-Mandates, netbanking | UPI AutoPay, eNACH, cards | Cards (RBI e-mandate rules apply) |

---

## Target Markets, Currencies & Restrictions

- **Approved launch markets:** India (IN), United States (US), United Kingdom (UK), European Union (EU).
- **Purchase currencies:** INR (default configured price) and Paddle-localized buyer currencies where enabled.
- **Settlement currencies (merchant payout):** USD, EUR, GBP, AUD, or CAD (minimum threshold $100). INR is **not** paid out directly by Paddle.
- **Restricted / blocked countries:** Paddle blocks sanctioned and high-risk jurisdictions (including Afghanistan, Belarus, Myanmar, Cuba, Iran, Iraq, North Korea, Russia, Syria, Venezuela, Yemen, Zimbabwe, and sanctioned regions of Ukraine, among others). Check Paddle's current supported-countries list before launch.

---

## Onboarding, Payout & Compliance Checklist (Pre-Live Activation)

Before switching `PADDLE_ENV` from `sandbox` to `production`:

- [ ] **Written quote:** Request a written quote from Paddle for recurring subscriptions under $10 (~₹399/month) and confirm exact all-in fees, payout fees, and chargeback/refund terms.
- [ ] **Merchant onboarding & KYC:** Complete Paddle domain review, identity/entity verification, acceptable-use check, and tax registration details for the India-based merchant entity.
- [ ] **Payout setup:** Configure a verified payout account (SWIFT wire to Indian bank account or multi-currency receiving account) and verify FIRC / foreign inward remittance documentation with a CA.
- [ ] **Indian recurring compliance:** Verify UPI Autopay / RBI e-mandate enablement and pre-debit notification flow in Paddle sandbox for Indian cards/UPI.
- [ ] **Cancellation & refund policy:** Publish clear cancellation (access continues through end of paid period) and refund terms linked from `/pricing` and checkout.
- [ ] **Tax responsibility confirmation:** Confirm Paddle's MoR terms in writing covering India GST, EU/UK VAT, and US sales tax collection and remittance.
- [ ] **Production credentials:** Store `PADDLE_PRODUCTION_API_KEY`, `PADDLE_PRODUCTION_WEBHOOK_SECRET`, and `PADDLE_PRODUCTION_PRO_PRICE_ID` strictly in server-side environment secrets (separate from `PADDLE_SANDBOX_*`).
- [ ] **Re-evaluate if domestic share dominates:** If >80% of paying subscribers are in India and price remains ₹399/month, benchmark adding **Razorpay** or **Cashfree** for domestic INR subscriptions to reduce per-transaction cost (~2.36% vs ~15.5%).
