import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { PetStudio } from "@/components/settings/PetStudio";

export const Route = createFileRoute("/pet-studio")({
  head: () => ({
    meta: [
      { title: "Pet Studio — DSA Studio" },
      {
        name: "description",
        content:
          "Customize your coding companion's colors, facial expression, accessories, name, and animation personality.",
      },
      { property: "og:title", content: "Pet Studio — DSA Studio" },
      {
        property: "og:description",
        content: "Design your own personal DSA Studio coding companion.",
      },
    ],
  }),
  component: () => (
    <ClientOnly
      fallback={
        <AppShell title="Pet Studio">
          <div className="mx-auto w-full max-w-6xl py-6 text-sm text-muted-foreground">
            Loading Pet Studio...
          </div>
        </AppShell>
      }
    >
      <AppShell title="Pet Studio">
        <PetStudio />
      </AppShell>
    </ClientOnly>
  ),
});
