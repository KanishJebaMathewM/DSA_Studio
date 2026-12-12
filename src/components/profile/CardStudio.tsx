import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Check, Globe, LockKeyhole, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  cardSchema,
  handleFor,
  importStats,
  names,
  palettes,
  platforms,
  type Card,
  type Account,
} from "@/lib/studio-card";
import { ProfileCard, ShareCard } from "./ProfileCard";

type Props = { owner: string; name: string; stats: Card["stats"] | null };
type Saved = { slug: string; published: boolean; snapshot: Card; saved_at: string };

export function CardStudio(props: Props) {
  const query = useQuery({
    queryKey: ["studio-card", props.owner],
    enabled: typeof window !== "undefined",
    retry: false,
    refetchOnWindowFocus: false,
    gcTime: 0,
    queryFn: async () => {
      const db = getSupabaseBrowserClient();
      const [mine, list] = await Promise.all([
        db
          .from("studio_cards")
          .select("snapshot,published,slug,saved_at")
          .eq("owner_id", props.owner)
          .maybeSingle(),
        db.rpc("followed_studio_cards"),
      ]);
      if (mine.error || list.error) throw Error("Unavailable");
      return {
        saved: mine.data
          ? ({ ...mine.data, snapshot: cardSchema.parse(mine.data.snapshot) } as Saved)
          : null,
        list: list.data as { slug: string; display_name: string }[],
      };
    },
  });
  if (query.isError)
    return (
      <div role="status">
        Profile cards are unavailable.{" "}
        <Button variant="outline" onClick={() => void query.refetch()}>
          Retry
        </Button>
      </div>
    );
  if (!query.data) return <p role="status">Loading profile card…</p>;
  return (
    <section className="space-y-5 rounded-2xl border bg-card p-4 sm:p-6">
      <Editor {...props} initial={query.data.saved} />
      <div className="border-t pt-4">
        <h2 className="mb-2 font-semibold">Following · {query.data.list.length}</h2>
        <div className="flex flex-wrap gap-2">
          {query.data.list.map((row) => (
            <Link
              key={row.slug}
              className="rounded-full bg-primary-soft px-3 py-1 text-sm hover:underline [overflow-wrap:anywhere]"
              to="/u/$slug"
              params={{ slug: row.slug }}
            >
              {row.display_name}
            </Link>
          ))}
          {!query.data.list.length && (
            <p className="text-sm text-muted-foreground">Profiles you follow will appear here.</p>
          )}
        </div>
      </div>
    </section>
  );
}

async function avatar(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 8000000)
    throw Error();
  const bitmap = await createImageBitmap(file);
  try {
    const size = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error();
    ctx.drawImage(
      bitmap,
      (bitmap.width - size) / 2,
      (bitmap.height - size) / 2,
      size,
      size,
      0,
      0,
      256,
      256,
    );
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    bitmap.close();
  }
}

function Editor({ initial, name, stats, owner }: Props & { initial: Saved | null }) {
  const [saved, setSaved] = useState(initial);
  const [draft, set] = useState<Card>(
    initial?.snapshot ?? {
      name: name.slice(0, 50),
      tagline: "",
      palette: "Lagoon",
      photo: "",
      links: [],
      stats: { solved: 0, total: 0, currentStreak: 0, longestStreak: 0, activeDays: 0 },
    },
  );
  const [busy, start] = useState(false);
  const [feedback, tell] = useState("");
  const [editing, edit] = useState(!initial);
  const card = {
    ...draft,
    stats: stats ?? draft.stats,
    links: draft.links.map((item) => ({ ...item, handle: handleFor(item.site, item.handle) })),
  };
  function change(patch: Partial<Card>) {
    tell("");
    set({ ...draft, ...patch });
  }
  function update(item: Account, patch: Partial<Account>) {
    change({ links: draft.links.map((link) => (link === item ? { ...item, ...patch } : link)) });
  }
  async function run(action: () => Promise<void>, error: string) {
    start(true);
    tell("");
    try {
      await action();
    } catch {
      tell(error);
    } finally {
      start(false);
    }
  }
  function save(published: boolean, withdraw = false) {
    void run(async () => {
      const snapshot = withdraw ? saved?.snapshot : card;
      if (!withdraw && !stats) {
        tell("Wait for your practice progress to load.");
        return;
      }
      const check = cardSchema.safeParse(snapshot);
      if (!check.success) {
        tell(
          "Check your display name, handles and whole-number stats. Remove empty platform rows.",
        );
        return;
      }
      const { data, error } = await getSupabaseBrowserClient()
        .from("studio_cards")
        .upsert({ owner_id: owner, published, snapshot: check.data }, { onConflict: "owner_id" })
        .select("slug,saved_at")
        .single();
      if (error) throw error;
      setSaved({ ...data, published, snapshot: check.data });
      if (!withdraw) {
        set(check.data);
        edit(false);
      }
      tell(
        published
          ? "Published. Anyone with the link can view this snapshot."
          : "Your card is private.",
      );
    }, "Could not save the card. Try again.");
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Profile card</h2>
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          {saved?.published ? (
            <>
              <Globe size={14} /> Public
            </>
          ) : (
            <>
              <LockKeyhole size={14} /> Private
            </>
          )}
        </span>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[1.15fr_1fr]">
        <div className="min-w-0 space-y-4 lg:sticky lg:top-4">
          <ProfileCard
            card={editing ? card : (saved?.snapshot ?? card)}
            date={editing ? undefined : saved?.saved_at}
          />
          {saved?.published && (
            <>
              <ShareCard slug={saved.slug} />
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <Link to="/u/$slug" params={{ slug: saved.slug }} className="underline">
                  View published profile
                </Link>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => save(false, true)}
                >
                  Make private
                </Button>
              </div>
            </>
          )}
        </div>
        <div className="min-w-0 space-y-4">
          {!editing ? (
            <>
              <p className="text-sm text-muted-foreground">
                Your card shows the stats from your last save. Customize it to refresh your progress
                or change your links.
              </p>
              <Button onClick={() => edit(true)} disabled={busy}>
                Customize card
              </Button>
            </>
          ) : (
            <fieldset disabled={busy} className="min-w-0 space-y-4 text-sm">
              <div className="flex flex-wrap gap-3">
                {Object.entries(palettes).map(([key, [base, end, accent]]) => (
                  <button
                    key={key}
                    aria-pressed={draft.palette === key}
                    aria-label={key}
                    title={key}
                    className="grid size-9 place-items-center rounded-full text-white aria-pressed:ring-2 aria-pressed:ring-primary aria-pressed:ring-offset-2 aria-pressed:ring-offset-card"
                    style={{
                      background: "linear-gradient(140deg," + base + "," + end + "," + accent + ")",
                    }}
                    onClick={() => change({ palette: key as Card["palette"] })}
                  >
                    {draft.palette === key && <Check size={16} />}
                  </button>
                ))}
              </div>
              <label className="block space-y-1">
                Card name
                <Input
                  maxLength={50}
                  value={draft.name}
                  onChange={(e) => change({ name: e.target.value })}
                />
              </label>
              <label className="block space-y-1">
                Tagline
                <Input
                  maxLength={100}
                  placeholder="What are you learning?"
                  value={draft.tagline}
                  onChange={(e) => change({ tagline: e.target.value })}
                />
              </label>
              <label className="block">
                Card photo · JPG, PNG or WebP up to 8 MB
                <Input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file)
                      void run(
                        async () => change({ photo: await avatar(file) }),
                        "Choose a JPG, PNG or WebP up to 8 MB.",
                      );
                  }}
                />
              </label>
              {draft.photo && (
                <Button size="sm" variant="ghost" onClick={() => change({ photo: "" })}>
                  Remove photo
                </Button>
              )}
              <div className="space-y-2">
                <h3 className="font-semibold">Coding profiles</h3>
                <p className="text-xs text-muted-foreground">
                  Add a handle or profile URL. Enter stats manually or import public data from
                  GitHub and Codeforces.
                </p>
                {draft.links.map((item) => (
                  <div key={item.site} className="space-y-2 rounded-xl border bg-background/50 p-3">
                    <div className="flex items-center justify-between">
                      <strong>{item.site}</strong>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={"Remove " + item.site}
                        onClick={() => change({ links: draft.links.filter((x) => x !== item) })}
                      >
                        <X />
                      </Button>
                    </div>
                    <Input
                      aria-label={item.site + " handle"}
                      placeholder="Handle or profile URL"
                      maxLength={150}
                      value={item.handle}
                      onChange={(e) =>
                        update(item, { handle: e.target.value, value: null, stars: null })
                      }
                    />
                    <div className="flex flex-wrap items-end gap-2">
                      {(["value", "stars"] as const).map((key) =>
                        key === "stars" && item.site !== "GitHub" ? null : (
                          <label key={key} className="min-w-20 flex-1 text-xs capitalize">
                            {key === "stars" ? "Stars" : platforms[item.site][1]}
                            <Input
                              type="number"
                              min={0}
                              max={999999999}
                              value={item[key] ?? ""}
                              onChange={(e) =>
                                update(item, {
                                  [key]: e.target.value === "" ? null : Number(e.target.value),
                                })
                              }
                            />
                          </label>
                        ),
                      )}
                      {(item.site === "GitHub" || item.site === "Codeforces") && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={!handleFor(item.site, item.handle)}
                          onClick={() =>
                            void run(async () => {
                              if (item.site === "GitHub" || item.site === "Codeforces")
                                update(
                                  item,
                                  await importStats(item.site, handleFor(item.site, item.handle)),
                                );
                            }, "Could not import stats. Check the handle or enter them manually.")
                          }
                        >
                          Import
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
                <div className="flex flex-wrap gap-1">
                  {names
                    .filter((site) => !draft.links.some((x) => x.site === site))
                    .map((site) => (
                      <Button
                        key={site}
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          change({
                            links: [...draft.links, { site, handle: "", value: null, stars: null }],
                          })
                        }
                      >
                        <Plus />
                        {site}
                      </Button>
                    ))}
                </div>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Publishing shares both sides with anyone who has the link. Notes, email and
                individual solves stay private.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button disabled={!stats} onClick={() => save(true)}>
                  {saved?.published ? "Update public card" : "Publish card"}
                </Button>
                {!saved?.published && (
                  <Button disabled={!stats} variant="outline" onClick={() => save(false)}>
                    Save privately
                  </Button>
                )}
                {saved && (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      set(saved.snapshot);
                      edit(false);
                      tell("");
                    }}
                  >
                    Cancel
                  </Button>
                )}
              </div>
            </fieldset>
          )}
          <p role="status" className="text-sm">
            {busy ? "Working…" : feedback}
          </p>
        </div>
      </div>
    </>
  );
}
