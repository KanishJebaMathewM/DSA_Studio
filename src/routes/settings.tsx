import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { ExperienceSettings } from "@/components/settings/ExperienceSettings";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Settings — DSA Studio" },
      {
        name: "description",
        content:
          "Customize your coding companion, background music, motion preferences, and workspace experience.",
      },
      { property: "og:title", content: "Settings — DSA Studio" },
      {
        property: "og:description",
        content: "Personalize your DSA Studio workspace and coding companion.",
      },
    ],
  }),
  component: () => (
    <ClientOnly
      fallback={
        <AppShell title="Settings">
          <div className="mx-auto w-full max-w-5xl py-6 text-sm text-muted-foreground">
            Loading experience settings...
          </div>
        </AppShell>
      }
    >
      <AppShell title="Settings">
        <ExperienceSettings />
      </AppShell>
    </ClientOnly>
  ),
});
