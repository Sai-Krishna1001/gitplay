"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  Camera,
  Check,
  Cloud,
  Command,
  Copy,
  GitBranch,
  History,
  RotateCcw,
  ScanSearch,
  Search,
  Settings,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  commandReference,
  type CommandCategory,
  type CommandReference,
} from "@/lib/content/commands";
import { useLearning } from "@/lib/store/learning-store";
import { cn, copyText } from "@/lib/utils";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type BadgeVariant = NonNullable<BadgeProps["variant"]>;

const CATEGORIES: CommandCategory[] = [
  "Setup",
  "Snapshot",
  "Branching",
  "History",
  "Remote",
  "Recovery",
  "Inspection",
];

const CATEGORY_COUNTS = commandReference.reduce<Record<CommandCategory, number>>(
  (counts, entry) => {
    counts[entry.category] += 1;
    return counts;
  },
  { Setup: 0, Snapshot: 0, Branching: 0, History: 0, Remote: 0, Recovery: 0, Inspection: 0 },
);

const CATEGORY_META: Record<CommandCategory, { icon: LucideIcon; variant: BadgeVariant }> = {
  Setup: { icon: Settings, variant: "accent" },
  Snapshot: { icon: Camera, variant: "blue" },
  Branching: { icon: GitBranch, variant: "violet" },
  History: { icon: History, variant: "amber" },
  Remote: { icon: Cloud, variant: "blue" },
  Recovery: { icon: RotateCcw, variant: "red" },
  Inspection: { icon: ScanSearch, variant: "default" },
};

const DANGER_META: Record<
  NonNullable<CommandReference["danger"]>,
  { label: string; variant: BadgeVariant }
> = {
  low: { label: "Low risk", variant: "ghost" },
  medium: { label: "Medium risk", variant: "amber" },
  high: { label: "High risk", variant: "red" },
};

function bookmarkId(command: string) {
  return `reference:${command}`;
}

function searchableText(entry: CommandReference) {
  return [
    entry.command,
    entry.summary,
    entry.category,
    entry.syntax,
    entry.example,
    entry.detail,
    ...entry.flags.flatMap((flag) => [flag.flag, flag.description]),
    ...(entry.related ?? []),
  ]
    .join(" ")
    .toLowerCase();
}

export function ReferenceLibrary({ initialQuery = "" }: { initialQuery?: string }) {
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState<CommandCategory | "all">("all");
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const copyTimer = useRef<number | null>(null);

  const bookmarks = useLearning((state) => state.bookmarks);
  const toggleBookmark = useLearning((state) => state.toggleBookmark);

  useEffect(() => {
    return () => {
      if (copyTimer.current !== null) {
        window.clearTimeout(copyTimer.current);
      }
    };
  }, []);

  const bookmarkedCount = useMemo(
    () =>
      commandReference.reduce(
        (count, entry) => count + (bookmarks.includes(bookmarkId(entry.command)) ? 1 : 0),
        0,
      ),
    [bookmarks],
  );

  const results = useMemo(() => {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);

    return commandReference.filter((entry) => {
      if (category !== "all" && entry.category !== category) return false;
      if (bookmarkedOnly && !bookmarks.includes(bookmarkId(entry.command))) return false;
      if (tokens.length === 0) return true;

      const text = searchableText(entry);
      return tokens.every((token) => text.includes(token));
    });
  }, [bookmarkedOnly, bookmarks, category, query]);

  const hasFilters = query.trim().length > 0 || category !== "all" || bookmarkedOnly;

  function resetFilters() {
    setQuery("");
    setCategory("all");
    setBookmarkedOnly(false);
  }

  async function copyExample(entry: CommandReference) {
    try {
      await copyText(entry.example);
      setCopied(entry.command);
      if (copyTimer.current !== null) {
        window.clearTimeout(copyTimer.current);
      }
      copyTimer.current = window.setTimeout(() => {
        setCopied(null);
        copyTimer.current = null;
      }, 1600);
    } catch {
      setCopied(null);
    }
  }

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-5 sm:px-6 sm:py-7">
      <p className="sr-only" role="status" aria-live="polite">
        {copied ? `Copied example for ${copied}` : ""}
      </p>

      <header className="relative overflow-hidden rounded-2xl border border-line bg-surface/60 p-5 sm:p-6">
        <div className="pointer-events-none absolute inset-0 bg-grid opacity-[0.14]" />
        <div className="pointer-events-none absolute -right-20 -top-28 size-64 rounded-full bg-accent/10 blur-[80px]" />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="eyebrow flex items-center gap-1.5">
              <Command className="size-3" /> Practice reference
            </p>
            <h1 className="mt-2 text-[26px] font-semibold tracking-[-0.03em] text-ink sm:text-[32px]">
              Command reference
            </h1>
            <p className="mt-2 max-w-xl text-[12.5px] leading-relaxed text-ink-2">
              Look up syntax, flags, and examples without leaving the workspace. Safety notes call out
              commands that can rewrite history or delete work.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="accent">{commandReference.length} commands</Badge>
            <Badge variant="ghost">{CATEGORIES.length} categories</Badge>
            <Badge variant={bookmarkedCount > 0 ? "violet" : "ghost"}>
              <Bookmark /> {bookmarkedCount} saved
            </Badge>
          </div>
        </div>
      </header>

      <div className="mt-4 grid gap-4 lg:grid-cols-[286px_minmax(0,1fr)]">
        <aside className="min-w-0" aria-label="Reference filters">
          <div className="panel p-3.5 lg:sticky lg:top-[70px] lg:max-h-[calc(100dvh-86px)] lg:overflow-y-auto">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="size-3.5 text-ink-3" />
              <h2 className="text-[12px] font-medium text-ink">Filter commands</h2>
            </div>

            <div className="mt-3">
              <label htmlFor="reference-search" className="eyebrow">
                Search
              </label>
              <div className="relative mt-1.5">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-ink-3"
                  aria-hidden="true"
                />
                <Input
                  id="reference-search"
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="command, flag, concept"
                  autoComplete="off"
                  spellCheck={false}
                  className="h-8 pl-8 pr-8 text-[12px]"
                />
                {query.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    className="absolute right-1.5 top-1/2 grid size-5 -translate-y-1/2 place-items-center rounded text-ink-3 transition-colors hover:bg-elevated hover:text-ink"
                    aria-label="Clear search"
                  >
                    <X className="size-3" />
                  </button>
                )}
              </div>
            </div>

            <div className="mt-4">
              <p className="eyebrow">Category</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-pressed={category === "all"}
                  onClick={() => setCategory("all")}
                  className={cn(
                    "h-6 rounded-md px-2 text-[10px] text-ink-3",
                    category === "all" &&
                      "border border-accent/25 bg-accent/10 text-accent hover:bg-accent/15 hover:text-accent",
                  )}
                >
                  All
                  <span className="font-mono text-[9px] opacity-70">{commandReference.length}</span>
                </Button>
                {CATEGORIES.map((item) => {
                  const Icon = CATEGORY_META[item].icon;
                  return (
                    <Button
                      key={item}
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-pressed={category === item}
                      onClick={() => setCategory(item)}
                      className={cn(
                        "h-6 gap-1 rounded-md px-2 text-[10px] text-ink-3",
                        category === item &&
                          "border border-accent/25 bg-accent/10 text-accent hover:bg-accent/15 hover:text-accent",
                      )}
                    >
                      <Icon className="size-3" />
                      {item}
                      <span className="font-mono text-[9px] opacity-70">{CATEGORY_COUNTS[item]}</span>
                    </Button>
                  );
                })}
              </div>
            </div>

            <div className="mt-4">
              <p className="eyebrow">Saved</p>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                aria-pressed={bookmarkedOnly}
                onClick={() => setBookmarkedOnly((value) => !value)}
                className={cn(
                  "mt-1.5 h-7 w-full justify-start rounded-md px-2 text-[11px] text-ink-3",
                  bookmarkedOnly &&
                    "border border-violet/25 bg-violet/10 text-violet hover:bg-violet/15 hover:text-violet",
                )}
              >
                {bookmarkedOnly ? <BookmarkCheck className="size-3.5" /> : <Bookmark className="size-3.5" />}
                Bookmarked only
                <span className="ml-auto font-mono text-[9px] opacity-70">{bookmarkedCount}</span>
              </Button>
            </div>

            <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
              <p className="font-mono text-[9.5px] text-ink-3">
                {results.length} of {commandReference.length} shown
              </p>
              {hasFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={resetFilters}
                  className="h-6 px-1.5 text-[10px] text-ink-3"
                >
                  Reset
                </Button>
              )}
            </div>
          </div>
        </aside>

        <section className="min-w-0" aria-labelledby="command-results-heading">
          <div className="mb-2.5 flex items-end justify-between gap-3">
            <div>
              <p className="eyebrow">Library</p>
              <h2
                id="command-results-heading"
                className="mt-1 text-[15px] font-semibold tracking-[-0.01em] text-ink"
              >
                {category === "all" ? "All commands" : `${category} commands`}
              </h2>
            </div>
            <p className="font-mono text-[10px] text-ink-3" aria-live="polite">
              {results.length} result{results.length === 1 ? "" : "s"}
            </p>
          </div>

          {results.length > 0 ? (
            <div className="space-y-2.5">
              {results.map((entry) => {
                const bookmarked = bookmarks.includes(bookmarkId(entry.command));
                const CategoryIcon = CATEGORY_META[entry.category].icon;
                const danger = entry.danger ? DANGER_META[entry.danger] : null;
                const isCopied = copied === entry.command;

                return (
                  <article
                    key={entry.command}
                    className={cn(
                      "panel overflow-hidden transition-colors hover:border-line-strong",
                      bookmarked && "border-accent/25",
                    )}
                  >
                    <div className="flex flex-col gap-3 border-b border-line bg-surface-2/30 px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant={CATEGORY_META[entry.category].variant}>
                            <CategoryIcon />
                            {entry.category}
                          </Badge>
                          {danger && (
                            <Badge variant={danger.variant}>
                              <AlertTriangle />
                              {danger.label}
                            </Badge>
                          )}
                          {bookmarked && (
                            <Badge variant="accent">
                              <BookmarkCheck />
                              Saved
                            </Badge>
                          )}
                        </div>
                        <h3 className="mt-2 break-words font-mono text-[15px] font-semibold tracking-[-0.01em] text-ink sm:text-[16px]">
                          {entry.command}
                        </h3>
                        <p className="mt-1 max-w-3xl text-[11.5px] leading-relaxed text-ink-3">
                          {entry.summary}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => copyExample(entry)}
                          aria-label={
                            isCopied
                              ? `Example copied for ${entry.command}`
                              : `Copy example for ${entry.command}`
                          }
                          className={cn(
                            "h-7 px-2 text-[10px]",
                            isCopied && "border-accent/30 text-accent hover:text-accent",
                          )}
                        >
                          {isCopied ? <Check className="size-3" /> : <Copy className="size-3" />}
                          {isCopied ? "Copied" : "Copy"}
                        </Button>
                        <Button
                          type="button"
                          variant={bookmarked ? "secondary" : "ghost"}
                          size="icon-sm"
                          onClick={() => toggleBookmark(bookmarkId(entry.command))}
                          aria-pressed={bookmarked}
                          aria-label={
                            bookmarked
                              ? `Remove ${entry.command} bookmark`
                              : `Bookmark ${entry.command}`
                          }
                          title={bookmarked ? "Remove bookmark" : "Bookmark command"}
                          className={cn(
                            bookmarked &&
                              "border-accent/30 bg-accent/10 text-accent hover:bg-accent/15 hover:text-accent",
                          )}
                        >
                          {bookmarked ? (
                            <BookmarkCheck className="size-3.5" />
                          ) : (
                            <Bookmark className="size-3.5" />
                          )}
                        </Button>
                      </div>
                    </div>

                    <div className="grid gap-4 p-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
                      <div className="min-w-0 space-y-3.5">
                        <div>
                          <p className="eyebrow">Syntax</p>
                          <div className="mt-1.5 rounded-lg border border-line bg-inset px-3 py-2">
                            <code className="block break-words font-mono text-[11px] leading-relaxed text-ink-2">
                              {entry.syntax}
                            </code>
                          </div>
                        </div>

                        <div>
                          <p className="eyebrow">Example</p>
                          <div className="mt-1.5 flex items-start gap-2 rounded-lg border border-line bg-inset px-3 py-2">
                            <span className="font-mono text-[11px] text-accent/70" aria-hidden="true">
                              $
                            </span>
                            <code className="min-w-0 break-words font-mono text-[11px] leading-relaxed text-ink-2">
                              {entry.example}
                            </code>
                          </div>
                        </div>

                        <div>
                          <p className="eyebrow">Detail</p>
                          <p className="mt-1.5 text-[11.5px] leading-[1.7] text-ink-2">{entry.detail}</p>
                        </div>
                      </div>

                      <div className="min-w-0 space-y-3.5">
                        <div>
                          <p className="eyebrow">Flags</p>
                          {entry.flags.length > 0 ? (
                            <ul className="mt-1.5 overflow-hidden rounded-lg border border-line bg-inset">
                              {entry.flags.map((flag) => (
                                <li
                                  key={flag.flag}
                                  className="flex flex-col gap-0.5 border-b border-line/60 px-2.5 py-1.5 last:border-b-0 sm:flex-row sm:items-baseline sm:gap-2.5"
                                >
                                  <code className="shrink-0 font-mono text-[10px] text-accent">
                                    {flag.flag}
                                  </code>
                                  <span className="text-[10.5px] leading-relaxed text-ink-3">
                                    {flag.description}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="mt-1.5 text-[10.5px] text-ink-3">
                              No documented flags for this command.
                            </p>
                          )}
                        </div>

                        {entry.related && entry.related.length > 0 && (
                          <div>
                            <p className="eyebrow">Related</p>
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {entry.related.map((command) => (
                                <span
                                  key={command}
                                  className="rounded-md border border-line bg-surface-2/50 px-1.5 py-1 font-mono text-[9.5px] text-ink-2"
                                >
                                  {command}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="panel flex flex-col items-center justify-center px-6 py-16 text-center">
              <span className="grid size-10 place-items-center rounded-xl border border-line bg-surface-2 text-ink-3">
                <Search className="size-5" />
              </span>
              <h3 className="mt-3 text-[14px] font-semibold text-ink">No commands match</h3>
              <p className="mt-1 max-w-sm text-[11.5px] leading-relaxed text-ink-3">
                Try another search term, choose a different category, or turn off the bookmarked filter.
              </p>
              <Button type="button" variant="secondary" size="sm" className="mt-3" onClick={resetFilters}>
                Clear filters
              </Button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
