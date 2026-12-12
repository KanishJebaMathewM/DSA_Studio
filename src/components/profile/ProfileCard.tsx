import { useState } from "react";
import { ArrowUpRight, Copy, Rotate3D, Share2, Star, Github } from "lucide-react";
import { StudioLogo } from "@/components/StudioLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { palettes, platforms, type Card } from "@/lib/studio-card";

export function ShareCard({ slug }: { slug: string }) {
  const [message, setMessage] = useState("");
  const url = new URL("/u/" + slug, window.location.origin).href;
  async function share() {
    try {
      if (navigator.share) {
        await navigator.share({ title: "DSA Studio profile", url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setMessage("Link copied");
    } catch (e) {
      if (!(e instanceof Error && e.name === "AbortError"))
        setMessage("Select the link to copy it.");
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input
        readOnly
        value={url}
        aria-label="Public profile link"
        className="min-w-32 flex-1 text-xs"
        onFocus={(e) => e.target.select()}
      />
      <Button variant="outline" size="sm" onClick={() => void share()}>
        {typeof navigator.share === "function" ? <Share2 /> : <Copy />}Share
      </Button>
      {message && (
        <span role="status" className="text-xs">
          {message}
        </span>
      )}
    </div>
  );
}

export function ProfileCard({ card, date }: { card: Card; date?: string }) {
  const [back, flip] = useState(false);
  const [base, end, accent] = palettes[card.palette];
  const { stats } = card;
  const percent = stats.total ? Math.min(100, (100 * stats.solved) / stats.total) : 0;
  const valid = card.links.filter((link) => link.handle);
  return (
    <div className="mx-auto w-full max-w-xl min-w-0 space-y-3">
      <div style={{ perspective: 1200 }}>
        <div
          className="grid transition-transform duration-500 ease-in-out motion-reduce:transition-none"
          style={{ transformStyle: "preserve-3d", transform: back ? "rotateY(180deg)" : "none" }}
        >
          {[false, true].map((reverse) => (
            <article
              key={String(reverse)}
              inert={reverse !== back}
              aria-label={reverse ? "Studio progress" : "Coding profiles"}
              className="relative isolate col-start-1 row-start-1 flex min-h-80 min-w-0 flex-col overflow-hidden rounded-3xl border border-white/20 p-5 text-white shadow-xl sm:p-7"
              style={{
                backfaceVisibility: "hidden",
                transform: reverse ? "rotateY(180deg)" : "rotateY(0deg)",
                background:
                  "radial-gradient(ellipse at 100% 0%," +
                  accent +
                  "38, transparent 58%),linear-gradient(125deg," +
                  base +
                  "," +
                  end +
                  ")",
              }}
            >
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute -top-8 -right-14 -z-10 w-72 opacity-30"
                viewBox="0 0 260 230"
                fill="none"
                stroke={accent}
              >
                {Array.from({ length: 16 }, (_, i) => (
                  <ellipse
                    key={i}
                    cx="130"
                    cy="112"
                    rx={108 - i * 2}
                    ry="56"
                    transform={"rotate(" + (i * 5 - 65) + " 130 112)"}
                  />
                ))}
              </svg>
              <header className="flex items-center justify-between gap-2 text-xs font-bold">
                <span className="flex items-center gap-2">
                  <StudioLogo className="size-7 rounded-lg bg-white/95" />
                  DSA Studio
                </span>
                <span className="rounded-full border border-white/20 bg-black/25 px-3 py-1 font-mono text-[10px] tracking-widest">
                  {reverse ? "02 / STUDIO" : "01 / PROFILE"}
                </span>
              </header>
              {reverse ? (
                <div className="my-auto space-y-5 py-6">
                  <div>
                    <p className="truncate text-sm text-white/80">{card.name} · Roadmap progress</p>
                    <p className="my-2 text-sm">
                      <strong className="text-4xl tracking-tight" style={{ color: accent }}>
                        {stats.solved}
                      </strong>{" "}
                      / {stats.total} solved
                    </p>
                    <div className="h-2 overflow-hidden rounded-full bg-white/15">
                      <div
                        className="h-full rounded-full"
                        style={{ background: accent, width: percent + "%" }}
                      />
                    </div>
                  </div>
                  <dl className="grid grid-cols-3 gap-2">
                    {[
                      ["Day streak", stats.currentStreak],
                      ["Best streak", stats.longestStreak],
                      ["Active days", stats.activeDays],
                    ].map(([label, n]) => (
                      <div
                        key={label}
                        className="flex flex-col-reverse justify-end rounded-xl bg-black/20 p-2 sm:p-4"
                      >
                        <dt className="text-xs text-white/80">{label}</dt>
                        <dd className="text-2xl font-semibold">{n}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-4 py-6">
                    {card.photo ? (
                      <img
                        className="size-16 shrink-0 rounded-full object-cover ring-2 ring-white/40"
                        alt=""
                        src={card.photo}
                      />
                    ) : (
                      <span
                        className="grid size-16 shrink-0 place-items-center rounded-full border border-white/30 bg-white/10 text-2xl font-bold"
                        style={{ color: accent }}
                      >
                        {Array.from(card.name)[0]?.toUpperCase()}
                      </span>
                    )}
                    <div className="min-w-0 [overflow-wrap:anywhere]">
                      <h2 className="text-2xl font-bold tracking-tight">{card.name}</h2>
                      <p className="mt-1 text-sm text-white/80">{card.tagline}</p>
                    </div>
                  </div>
                  <div className="mb-5 space-y-1.5">
                    {valid.map(({ site, handle, value, stars, followers, peak, difficulty }) => (
                      <a
                        key={site}
                        target="_blank"
                        rel="noopener noreferrer"
                        href={platforms[site][0] + handle}
                        className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-xs transition-colors hover:bg-white/15"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1 font-semibold">
                            {site === "GitHub" && <Github size={14} />}
                            {site}
                          </div>
                          <div className="truncate text-white/75">@{handle}</div>
                        </div>
                        <span
                          className="flex max-w-[56%] flex-wrap items-center justify-end gap-1 text-right font-medium tabular-nums"
                          style={{ color: accent }}
                        >
                          {value !== null && value + " " + platforms[site][1]}
                          {site === "GitHub" && stars !== null && (
                            <>
                              <Star size={13} aria-label="stars" />
                              {stars}
                            </>
                          )}
                          {followers !== undefined && (
                            <span className="w-full text-[11px] text-white/80">
                              {followers} followers
                            </span>
                          )}
                          {peak !== undefined && (
                            <span className="w-full text-[11px] text-white/80">Peak {peak}</span>
                          )}
                        </span>
                        <ArrowUpRight size={14} />
                        {difficulty && (
                          <div className="w-full space-y-1">
                            <div
                              aria-hidden="true"
                              className="flex h-1.5 overflow-hidden rounded-full bg-white/10"
                            >
                              {[difficulty.easy, difficulty.medium, difficulty.hard].map((n, i) => (
                                <span
                                  key={i}
                                  style={{
                                    width: (100 * n) / Math.max(1, value ?? 0) + "%",
                                    background: ["#6ee7b7", "#fcd34d", "#fda4af"][i],
                                  }}
                                />
                              ))}
                            </div>
                            <div className="flex flex-wrap justify-between gap-1 text-[11px]">
                              <span>Easy {difficulty.easy}</span>
                              <span>Medium {difficulty.medium}</span>
                              <span>Hard {difficulty.hard}</span>
                            </div>
                          </div>
                        )}
                      </a>
                    ))}
                    {!valid.length && (
                      <p className="border-t border-white/20 pt-4 text-sm text-white/80">
                        Flip to see my DSA Studio progress.
                      </p>
                    )}
                  </div>
                </>
              )}
              <footer className="mt-auto flex flex-wrap justify-between gap-1 text-[11px] text-white/75">
                <span>{reverse ? "Practice snapshot" : "Coding profiles"}</span>
                <span>
                  {date
                    ? new Date(date).toLocaleDateString("en", { dateStyle: "medium" })
                    : "Preview"}
                </span>
              </footer>
            </article>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-center gap-2">
        <Button size="sm" variant="outline" onClick={() => flip(!back)}>
          <Rotate3D />
          {back ? "Show profiles" : "Flip to Studio stats"}
        </Button>
      </div>
    </div>
  );
}
