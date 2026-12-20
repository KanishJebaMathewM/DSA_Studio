import { createFileRoute } from "@tanstack/react-router";
import { ArrowUpRight, Heart, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { getSupportPaymentUrl } from "@/lib/support-payment-url";

const paymentUrl = getSupportPaymentUrl(import.meta.env.VITE_RAZORPAY_SUPPORT_PAGE_URL);

export const Route = createFileRoute("/support")({
  head: () => ({
    meta: [
      { title: "Support DSA Studio" },
      {
        name: "description",
        content: "Support the development of DSA Studio with an optional one-time contribution.",
      },
    ],
  }),
  component: SupportPage,
});

function SupportPage() {
  return (
    <AppShell title="Support">
      <section
        aria-labelledby="support-heading"
        className="mx-auto my-auto grid w-full max-w-4xl overflow-hidden rounded-3xl border border-border/70 bg-card shadow-sm md:grid-cols-[1.15fr_1fr]"
      >
        <div className="flex flex-col justify-center bg-gradient-to-br from-primary/15 via-primary/5 to-card p-6 sm:p-10 lg:p-12">
          <div className="mb-6 flex size-12 items-center justify-center rounded-2xl border border-primary/25 bg-primary/10 text-primary">
            <Heart aria-hidden="true" className="size-6" />
          </div>
          <h2 id="support-heading" className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Support DSA Studio
          </h2>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted-foreground sm:text-base">
            Enjoy learning with DSA Studio? Your support helps us maintain the problem library and
            build new visualizations and study tools.
          </p>
        </div>

        <div className="flex flex-col justify-center border-t border-border/70 p-6 sm:p-10 md:border-l md:border-t-0 lg:p-12">
          <h3 className="text-xl font-semibold tracking-tight">Make a one-time contribution</h3>
          {paymentUrl ? (
            <>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Choose an amount on Razorpay. Contributions are optional.
              </p>
              <Button asChild size="lg" className="mt-6 w-full">
                <a href={paymentUrl} referrerPolicy="no-referrer">
                  Continue to Razorpay
                  <ArrowUpRight aria-hidden="true" className="size-4" />
                </a>
              </Button>
              <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
                Enter your payment details on Razorpay’s hosted checkout.
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Online contributions are currently unavailable.
            </p>
          )}
        </div>
      </section>
    </AppShell>
  );
}
