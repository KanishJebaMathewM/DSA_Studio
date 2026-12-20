const RAZORPAY_PAYMENT_PAGE_ORIGIN = "https://pages.razorpay.com";
const paymentPagePath = /^\/(?:[a-zA-Z0-9_-]+|pl_[a-zA-Z0-9]+\/view)\/?$/;

export function getSupportPaymentUrl(configuredUrl: string | undefined): string | null {
  if (!configuredUrl) return null;

  let url: URL;
  try {
    url = new URL(configuredUrl);
  } catch {
    return null;
  }

  if (
    url.origin !== RAZORPAY_PAYMENT_PAGE_ORIGIN ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !paymentPagePath.test(url.pathname)
  ) {
    return null;
  }

  return `${url.origin}${url.pathname}`;
}
