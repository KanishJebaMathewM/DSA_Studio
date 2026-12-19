import { createFileRoute, Link } from "@tanstack/react-router";

import { LayoutDashboard, BookOpen, NotebookPen, Folders } from "lucide-react";

import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";

import { Button } from "@/components/ui/button";
import { getPrivateUser } from "@/lib/auth/auth.functions";

export const Route = createFileRoute("/_authenticated/workspace")({
  loader: () => getPrivateUser(),

  head: () => ({
    meta: [
      {
        title: "My Workspace | DSA Studio",
      },
    ],
  }),

  component: WorkspacePage,
});

function WorkspacePage() {
  const user = Route.useLoaderData();

  const name = user.name ?? user.username ?? "DSA Learner";

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
      <section className="rounded-2xl border border-border bg-card p-6">
        <div className="flex items-center gap-4">
          <Avatar className="size-14">
            <AvatarImage src={user.avatarUrl ?? undefined} alt={name} />

            <AvatarFallback>{name.charAt(0).toUpperCase()}</AvatarFallback>
          </Avatar>

          <div className="min-w-0">
            <h1 className="truncate text-2xl font-bold">Welcome, {name}</h1>

            <p className="text-sm text-muted-foreground">Your personal DSA workspace</p>
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-3 rounded-xl border bg-card p-5">
          <Folders className="size-6 text-primary" />

          <h2 className="font-semibold">Custom sheets</h2>

          <p className="text-sm text-muted-foreground">
            Organize problems into drafts and publish a snapshot with an unlisted link.
          </p>
          <Button asChild size="sm" variant="outline">
            <Link to="/sheets">Open sheets</Link>
          </Button>
        </div>

        <div className="space-y-3 rounded-xl border bg-card p-5">
          <NotebookPen className="size-6 text-primary" />

          <h2 className="font-semibold">Notes Library</h2>

          <p className="text-sm text-muted-foreground">Search and edit your saved problem notes.</p>
          <Button asChild size="sm" variant="outline">
            <Link to="/notes">Open notes</Link>
          </Button>
        </div>

        <div className="space-y-3 rounded-xl border bg-card p-5">
          <LayoutDashboard className="size-6 text-primary" />

          <h2 className="font-semibold">Personal Profile</h2>

          <p className="text-sm text-muted-foreground">Signed in as @{user.username ?? "user"}</p>
        </div>
      </section>

      <section className="rounded-xl border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-semibold">Continue learning</h2>

            <p className="text-sm text-muted-foreground">Access all your existing DSA topics.</p>
          </div>

          <Button asChild>
            <Link to="/practice">
              <BookOpen className="mr-2 size-4" />
              Practice problems
            </Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
