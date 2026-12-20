# Support payments with Razorpay

1. In the DSA Studio Razorpay dashboard, create a **Payment Page** for one-time support. Set the price field to **Customers Decide Amount** so supporters can choose what to pay. Collect only the fields needed by Razorpay to process the contribution. [Razorpay Payment Page setup](https://razorpay.com/docs/payments/payment-pages/create)
2. Publish the page. Use the direct `https://pages.razorpay.com/…` URL without any query string or fragment. If the dashboard gives you a short URL, open it and copy the full address from the browser.
3. Set `VITE_RAZORPAY_SUPPORT_PAGE_URL` to that public URL in `.env.local` for local development or in the host's build environment for deployment. Restart the local dev server or rebuild and redeploy after changing it. With Docker Compose, set the variable in `.env` or in the shell before building.
4. Preview `/support` in a staging build using the Razorpay test-mode page. Confirm the merchant name and amount field in Razorpay and check the test payment in the dashboard. Create and configure the live-mode page separately when ready to accept contributions.

DSA Studio only links to the hosted checkout. The app receives no payment details and requires no Razorpay API keys. Review payments and issue refunds in the Razorpay dashboard. If the URL is unset or invalid, the Support page shows that online contributions are unavailable.
