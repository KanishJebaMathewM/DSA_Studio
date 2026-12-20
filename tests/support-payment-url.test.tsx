import { describe, expect, it } from "vitest";
import { getSupportPaymentUrl } from "@/lib/support-payment-url";

describe("getSupportPaymentUrl", () => {
  it.each([
    "https://pages.razorpay.com/dsa-studio",
    "https://pages.razorpay.com/pl_CjbpJ6gnwk6Ehy/view",
  ])("accepts the hosted page %s", (url) => {
    expect(getSupportPaymentUrl(url)).toBe(url);
  });

  it.each([
    undefined,
    "",
    "not a URL",
    "//pages.razorpay.com/dsa-studio",
    "http://pages.razorpay.com/dsa-studio",
    "https://pages.razorpay.com.example.org/dsa-studio",
    "https://pages.razorpay.com@checkout.example.org/dsa-studio",
    "https://user@pages.razorpay.com/dsa-studio",
    "https://pages.razorpay.com:8443/dsa-studio",
    "https://pages.razorpay.com/",
    "https://pages.razorpay.com/dsa-studio?amount=100",
    "https://pages.razorpay.com/dsa-studio#checkout",
    "https://pages.razorpay.com/dsa-studio/other",
  ])("disables checkout for %s", (url) => {
    expect(getSupportPaymentUrl(url)).toBeNull();
  });
});
