import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Pencil } from "lucide-react";

import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ActivityHeatmap } from "@/components/profile/ActivityHeatmap";
import { getPrivateUser } from "@/lib/auth/auth.functions";
import { getProfile, updateProfile } from "@/lib/auth/profile.functions";
import { useProgress } from "@/lib/progress-store";
import { CheckCircle2, Flame, Trophy, CalendarDays } from "lucide-react";
import { getActivityStats } from "@/lib/profile-stats";

export const Route = createFileRoute("/_authenticated/profile")({
  loader: async () => {
    const [user, profile] = await Promise.all([getPrivateUser(), getProfile()]);
    return { user, profile };
  },

  head: () => ({
    meta: [{ title: "Profile | DSA Studio" }],
  }),

  component: ProfilePage,
});

function ProfilePage() {
  const { user, profile } = Route.useLoaderData();
  const router = useRouter();

  const progress = useProgress();
  const solvedCount = Object.values(progress).filter((entry) => entry.completed).length;

  const stats = getActivityStats(progress);
  const statCards = [
    { label: "Solved", value: solvedCount, icon: CheckCircle2 },
    {
      label: "Current streak",
      value: `${stats.currentStreak} ${stats.currentStreak === 1 ? "day" : "days"}`,
      icon: Flame,
    },
    {
      label: "Longest streak",
      value: `${stats.longestStreak} ${stats.longestStreak === 1 ? "day" : "days"}`,
      icon: Trophy,
    },
    { label: "Active days", value: stats.activeDays, icon: CalendarDays },
  ];

  const name = profile?.displayName ?? user.name ?? user.username ?? "DSA Learner";

  const [open, setOpen] = useState(false);
  const [displayName, setDisplayName] = useState(profile?.displayName ?? "");
  const [bio, setBio] = useState(profile?.bio ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const joinDate = profile?.createdAt
    ? new Date(profile.createdAt).toLocaleDateString(undefined, {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : null;

  function handleOpenChange(next: boolean) {
    if (next) {
      // Start from the saved values each time the modal opens.
      setDisplayName(profile?.displayName ?? "");
      setBio(profile?.bio ?? "");
      setError(null);
    }
    setOpen(next);
  }

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);

    try {
      await updateProfile({ data: { displayName, bio } });
      await router.invalidate();
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save your profile.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      <section className="rounded-2xl border border-border bg-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <Avatar className="size-16">
              <AvatarImage src={user.avatarUrl ?? undefined} alt={name} />
              <AvatarFallback>{name.charAt(0).toUpperCase()}</AvatarFallback>
            </Avatar>

            <div className="min-w-0">
              <h1 className="truncate text-2xl font-bold">{name}</h1>
              <p className="text-sm text-muted-foreground">@{user.username ?? "user"}</p>
              {joinDate && <p className="text-xs text-muted-foreground">Joined {joinDate}</p>}
            </div>
          </div>

          <Button variant="outline" size="sm" onClick={() => handleOpenChange(true)}>
            <Pencil className="mr-2 size-4" />
            Edit profile
          </Button>
        </div>

        {profile?.bio && <p className="mt-4 text-sm">{profile.bio}</p>}
      </section>

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {statCards.map(({ label, value, icon: Icon }) => (
          <div key={label} className="rounded-2xl border border-border bg-card p-5">
            <Icon className="mb-3 size-5 text-primary" />
            <p className="text-2xl font-bold">{value}</p>
            <p className="text-xs text-muted-foreground">{label}</p>
          </div>
        ))}
      </section>

      <section className="rounded-2xl border border-border bg-card p-6">
        <h2 className="mb-4 font-semibold">Activity</h2>
        <ActivityHeatmap progress={progress} />
      </section>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit profile</DialogTitle>
            <DialogDescription>Update your display name and bio.</DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1">
              <label htmlFor="displayName" className="text-sm font-medium">
                Display name
              </label>
              <input
                id="displayName"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={50}
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="bio" className="text-sm font-medium">
                Bio
              </label>
              <textarea
                id="bio"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={300}
                rows={4}
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
              />
              <p className="text-xs text-muted-foreground">{bio.length}/300</p>
            </div>

            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => handleOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Save changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
