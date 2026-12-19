import { useCallback, useEffect, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowRight, Check, ExternalLink, RefreshCw } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import {
  createProCheckout,
  getProBilling,
  getProOffer,
  getProWeeklyReport,
  stopProRenewal,
} from "@/lib/pro-billing.functions";
import type { ProBillingSummary } from "@/lib/pro-billing.server";

export const Route = createFileRoute("/pricing")({
  loader: () => getProOffer(),
  head: () => ({
    meta: [
      { title: "Plans and Pricing | DSA Studio" },
      { name: "description", content: "Compare DSA Studio Free and monthly Pro." },
    ],
  }),
  component: Pricing,
});

const rupees = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const dateFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function formattedDate(value: string) {
  return dateFormat.format(new Date(value));
}

function PlanFeatures({ features }: { features: string[] }) {
  return (
    <ul className="space-y-3 text-sm">
      {features.map((feature) => (
        <li key={feature} className="flex items-start gap-3">
          <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
          <span>{feature}</span>
        </li>
      ))}
    </ul>
  );
}

function describeStatus(summary: ProBillingSummary) {
  if (summary.hasAccess) {
    return summary.renewalCancelled ? "Pro active through the paid period" : "Pro active";
  }
  switch (summary.status) {
    case "creating":
      return "Preparing your Razorpay checkout";
    case "created":
      return summary.checkoutUrl ? "Waiting for payment" : "Checkout expired";
    case "authenticated":
    case "active":
      return "Waiting for a verified subscription payment";
    case "pending":
      return "Razorpay is retrying the renewal";
    case "halted":
      return "Renewal payment could not be collected";
    case "paused":
      return "Subscription paused";
    case "cancelled":
    case "completed":
    case "expired":
      return "Pro is inactive";
    default:
      return "Free plan";
  }
}

type Report = Awaited<ReturnType<typeof getProWeeklyReport>>;

function ProAccount({ userId }: { userId: string }) {
  const [summary, setSummary] = useState<ProBillingSummary | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [report, setReport] = useState<Report | null>(null);

  const refresh = useCallback(
    async (showError = true) => {
      try {
        setSummary(await getProBilling({ data: { expectedUserId: userId } }));
        if (showError) setError("");
      } catch {
        if (showError) setError("We couldn’t load your billing status. Try refreshing.");
      }
    },
    [userId],
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const currentStatus = summary?.status;
  useEffect(() => {
    if (!currentStatus || currentStatus === "free") return;
    const onFocus = () => {
      void refresh(false);
    };
    window.addEventListener("focus", onFocus);
    const timer = window.setInterval(() => {
      if (!document.hidden) void refresh(false);
    }, 15_000);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.clearInterval(timer);
    };
  }, [refresh, currentStatus]);

  async function changeSubscription(action: "start" | "cancel") {
    setPending(true);
    setError("");
    try {
      const data = { expectedUserId: userId };
      setSummary(
        await (action === "start" ? createProCheckout({ data }) : stopProRenewal({ data })),
      );
      setConfirmCancel(false);
    } catch {
      await refresh(false);
      setError(
        action === "start"
          ? "We couldn’t open checkout. Refresh your billing status to resume an existing attempt."
          : "We couldn’t confirm cancellation. Refresh your billing status before trying again.",
      );
    } finally {
      setPending(false);
    }
  }

  async function loadReport() {
    setPending(true);
    setError("");
    try {
      setReport(await getProWeeklyReport({ data: { expectedUserId: userId } }));
    } catch {
      await refresh(false);
      setError("We couldn’t load your weekly report. Check your Pro status and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section
      aria-labelledby="billing-heading"
      className="rounded-2xl border border-border bg-card p-5 sm:p-7"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="billing-heading" className="text-lg font-semibold">
            Your subscription
          </h2>
          <p className="mt-1 text-sm text-muted-foreground" role="status">
            {summary
              ? describeStatus(summary)
              : error
                ? "Billing status unavailable"
                : "Checking your subscription…"}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={() => void refresh()}
        >
          <RefreshCw aria-hidden="true" />
          Refresh status
        </Button>
      </div>

      {summary && (
        <>
          {(summary.paidThrough || summary.nextChargeAt) && (
            <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-3 text-sm">
              {summary.paidThrough && (
                <div>
                  <dt className="text-muted-foreground">Paid through</dt>
                  <dd className="font-medium">{formattedDate(summary.paidThrough)}</dd>
                </div>
              )}
              {summary.nextChargeAt && (
                <div>
                  <dt className="text-muted-foreground">Next scheduled charge</dt>
                  <dd className="font-medium">{formattedDate(summary.nextChargeAt)}</dd>
                </div>
              )}
            </dl>
          )}

          <div className="mt-5 flex flex-wrap gap-2">
            {summary.canStart && (
              <Button
                type="button"
                disabled={pending}
                onClick={() => void changeSubscription("start")}
              >
                {pending ? "Preparing checkout…" : "Start Pro checkout"}
                <ArrowRight aria-hidden="true" />
              </Button>
            )}
            {summary.checkoutUrl && (
              <Button asChild>
                <a href={summary.checkoutUrl} target="_blank" rel="noopener noreferrer">
                  Open Razorpay checkout <ExternalLink aria-hidden="true" />
                </a>
              </Button>
            )}
            {summary.hasAccess && (
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={() => void loadReport()}
              >
                {report ? "Refresh weekly report" : "View weekly report"}
              </Button>
            )}
            {summary.canCancel && !confirmCancel && (
              <Button
                type="button"
                variant="ghost"
                disabled={pending}
                onClick={() => setConfirmCancel(true)}
              >
                Cancel renewal
              </Button>
            )}
          </div>
          {summary.checkoutUrl && (
            <p className="mt-3 text-sm text-muted-foreground">
              Razorpay opens in a new tab. Return here after checkout to see your payment status.
            </p>
          )}
          {["pending", "halted"].includes(summary.status) && (
            <p className="mt-3 text-sm text-muted-foreground">
              Use the link in your Razorpay payment email to retry or update your payment method.
            </p>
          )}
          {confirmCancel && summary.canCancel && (
            <div className="mt-4 space-y-3 rounded-lg border border-border p-4 text-sm">
              <p>
                Cancel future renewals? You can use Pro through the period you’ve already paid for.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  disabled={pending}
                  onClick={() => void changeSubscription("cancel")}
                >
                  Confirm cancellation
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={pending}
                  onClick={() => setConfirmCancel(false)}
                >
                  Keep renewal
                </Button>
              </div>
            </div>
          )}
        </>
      )}
      {error && (
        <p className="mt-4 text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
      {summary?.hasAccess && report && (
        <div className="mt-6 border-t border-border pt-5">
          <h3 className="font-semibold">Weekly practice report</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {report.reduce((total, day) => total + day.completed, 0)} problems completed over the
            past seven days (UTC)
          </p>
          <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
            {report.map(({ date, completed }) => (
              <div key={date} className="rounded-lg border border-border px-3 py-2">
                <dt className="text-xs text-muted-foreground">
                  <time dateTime={date}>{formattedDate(date)}</time>
                </dt>
                <dd className="mt-1 text-xl font-semibold tabular-nums">{completed}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  );
}

function Pricing() {
  const offer = Route.useLoaderData();
  const { status, user } = useAuth();
  const signedIn = status === "authenticated" && Boolean(user);

  return (
    <AppShell title="Pricing">
      <div className="mx-auto w-full max-w-4xl space-y-5 px-1 pb-8">
        <header className="py-3 sm:py-5">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Plans and pricing</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">
            Practice for free. Upgrade to Pro to see your progress in a weekly report.
          </p>
        </header>

        <div className="grid gap-4 sm:grid-cols-2">
          <section
            aria-labelledby="free-plan"
            className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-6"
          >
            <div>
              <h3 id="free-plan" className="font-semibold">
                Free
              </h3>
              <p className="mt-3 text-4xl font-bold tracking-tight">{rupees.format(0)}</p>
              <p className="mt-2 text-sm text-muted-foreground">Free with no time limit.</p>
            </div>
            <PlanFeatures
              features={[
                "Problem Library and guided visualizations",
                "Study sessions, notes, and progress tracking",
              ]}
            />
            <Button variant="outline" className="mt-auto self-start" asChild>
              <Link to="/practice">
                Start practicing <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </section>

          <section
            aria-labelledby="pro-plan"
            className="flex flex-col gap-5 rounded-2xl border border-primary/60 bg-card p-6"
          >
            <div>
              <h3 id="pro-plan" className="font-semibold text-primary">
                Pro
              </h3>
              <p className="mt-3 text-4xl font-bold tracking-tight">
                {rupees.format(offer.amountPaise / 100)}{" "}
                <span className="text-sm font-normal text-muted-foreground">/ month</span>
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                Billed in INR. Renews monthly for up to {offer.cycles} payments. Cancel future
                renewals anytime.
              </p>
            </div>
            <PlanFeatures
              features={[
                "Everything in Free",
                "Weekly practice report with a daily breakdown of completed problems",
              ]}
            />
            {offer.mode === "test" && (
              <p className="text-sm font-medium text-primary">
                Razorpay test mode. No real payment is collected.
              </p>
            )}
            {!offer.mode && (
              <p className="text-sm text-muted-foreground">
                Pro checkout is currently unavailable.
              </p>
            )}
            {offer.mode && !signedIn && status !== "loading" && (
              <Button className="mt-auto self-start" asChild>
                <Link to="/login" search={{ next: "/pricing" }}>
                  Sign in to get Pro <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            )}
          </section>
        </div>

        {status === "authenticated" && user && <ProAccount key={user.id} userId={user.id} />}
      </div>
    </AppShell>
  );
}
