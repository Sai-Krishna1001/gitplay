"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  Boxes,
  Command,
  Compass,
  CornerDownLeft,
  GraduationCap,
  Search,
  Sparkles,
  TerminalSquare,
  Trophy,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";
import { lessons } from "@/lib/content/lessons";
import { scenarios } from "@/lib/content/scenarios";
import { challenges } from "@/lib/content/challenges";
import { commandReference } from "@/lib/content/commands";

interface PaletteItem {
  id: string;
  label: string;
  hint?: string;
  group: string;
  href?: string;
  command?: string;
  icon: React.ComponentType<{ className?: string }>;
  keywords: string;
}

function buildItems(): PaletteItem[] {
  const pages: PaletteItem[] = [
    { id: "page-dashboard", label: "Dashboard", group: "Navigate", href: "/", icon: Compass, keywords: "home overview progress" },
    { id: "page-playground", label: "Playground", group: "Navigate", href: "/playground", icon: TerminalSquare, keywords: "terminal editor repository simulator" },
    { id: "page-learn", label: "Learning path", group: "Navigate", href: "/learn", icon: BookOpen, keywords: "lessons curriculum course" },
    { id: "page-scenarios", label: "Scenarios", group: "Navigate", href: "/scenarios", icon: Boxes, keywords: "practice real world incidents" },
    { id: "page-challenges", label: "Challenges", group: "Navigate", href: "/challenges", icon: Sparkles, keywords: "arena exercises validate" },
    { id: "page-collaboration", label: "Collaboration", group: "Navigate", href: "/collaboration", icon: ArrowRight, keywords: "developers pull requests review team" },
    { id: "page-reference", label: "Command reference", group: "Navigate", href: "/reference", icon: Command, keywords: "docs cheatsheet git commands" },
    { id: "page-achievements", label: "Achievements", group: "Navigate", href: "/achievements", icon: Trophy, keywords: "xp badges progress" },
    { id: "page-interview", label: "Interview mode", group: "Navigate", href: "/interview", icon: GraduationCap, keywords: "quiz test questions prep" },
  ];
  return [
    ...pages,
    ...lessons.map((lesson) => ({
      id: `lesson-${lesson.id}`,
      label: lesson.title,
      hint: `${lesson.track} · ${lesson.minutes} min`,
      group: "Lessons",
      href: `/learn/${lesson.slug}`,
      icon: BookOpen,
      keywords: `${lesson.title} ${lesson.subtitle} ${lesson.description}`,
    })),
    ...scenarios.map((scenario) => ({
      id: `scenario-${scenario.id}`,
      label: scenario.title,
      hint: `${scenario.category} · ${scenario.minutes} min`,
      group: "Scenarios",
      href: `/scenarios/${scenario.slug}`,
      icon: Boxes,
      keywords: `${scenario.title} ${scenario.description} ${scenario.objective}`,
    })),
    ...challenges.map((challenge) => ({
      id: `challenge-${challenge.id}`,
      label: challenge.title,
      hint: challenge.difficulty,
      group: "Challenges",
      href: `/challenges/${challenge.slug}`,
      icon: Sparkles,
      keywords: `${challenge.title} ${challenge.description}`,
    })),
    ...commandReference.map((entry) => ({
      id: `cmd-${entry.command}`,
      label: entry.command,
      hint: entry.summary,
      group: "Commands",
      href: `/reference?q=${encodeURIComponent(entry.command)}`,
      command: entry.example,
      icon: Command,
      keywords: `${entry.command} ${entry.summary} ${entry.category}`,
    })),
  ];
}

export function CommandPalette({
  open,
  onOpenChange,
  onRunCommand,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRunCommand?: (command: string) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <PalettePanel onClose={() => onOpenChange(false)} onRunCommand={onRunCommand} />}
    </Dialog>
  );
}

function PalettePanel({
  onClose,
  onRunCommand,
}: {
  onClose: () => void;
  onRunCommand?: (command: string) => void;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const items = useMemo(() => buildItems(), []);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return items.filter((item) => item.group === "Navigate" || item.group === "Lessons").slice(0, 14);
    return items
      .map((item) => {
        const haystack = `${item.label} ${item.hint ?? ""} ${item.keywords}`.toLowerCase();
        let score = haystack.includes(needle) ? 2 : 0;
        if (item.label.toLowerCase().startsWith(needle)) score += 3;
        if (item.label.toLowerCase().includes(needle)) score += 2;
        return { item, score };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 18)
      .map((entry) => entry.item);
  }, [items, query]);

  const activeIndex = Math.min(active, Math.max(0, filtered.length - 1));

  function choose(item: PaletteItem) {
    onClose();
    if (item.href) router.push(item.href);
    else if (item.command && onRunCommand) {
      onRunCommand(item.command);
      router.push("/playground");
    }
  }

  const groups = Array.from(new Set(filtered.map((item) => item.group)));

  return (
    <DialogContent className="max-w-xl overflow-hidden p-0" hideClose aria-describedby={undefined}>
      <DialogTitle className="sr-only">Command palette</DialogTitle>
      <div className="flex items-center gap-2.5 border-b border-line px-4">
        <Search className="size-4 shrink-0 text-ink-3" />
        <input
          autoFocus
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setActive(Math.min(activeIndex + 1, Math.max(0, filtered.length - 1)));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActive(Math.max(activeIndex - 1, 0));
            } else if (event.key === "Enter") {
              event.preventDefault();
              const item = filtered[activeIndex];
              if (item) choose(item);
            }
          }}
          placeholder="Search lessons, scenarios, commands…"
          className="h-12 w-full bg-transparent text-[13.5px] text-ink outline-none placeholder:text-ink-3"
          aria-label="Search commands and pages"
        />
        <Kbd>Esc</Kbd>
      </div>
      <div className="max-h-[360px] overflow-y-auto p-2">
        {filtered.length === 0 && (
          <p className="px-3 py-10 text-center text-[12.5px] text-ink-3">
            No matches for “{query}”. Try a command name like <span className="text-accent">rebase</span>.
          </p>
        )}
        {groups.map((group) => (
          <div key={group} className="mb-1">
            <p className="px-2 py-1.5 font-mono text-[9px] uppercase tracking-[0.18em] text-ink-3">{group}</p>
            {filtered
              .filter((item) => item.group === group)
              .map((item) => {
                const index = filtered.indexOf(item);
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => setActive(index)}
                    onClick={() => choose(item)}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors",
                      index === activeIndex ? "bg-surface-2 text-ink" : "text-ink-2 hover:bg-surface-2",
                    )}
                  >
                    <Icon className={cn("size-3.5 shrink-0", index === activeIndex ? "text-accent" : "text-ink-3")} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-mono text-[12px]">{item.label}</span>
                      {item.hint && <span className="block truncate text-[10.5px] text-ink-3">{item.hint}</span>}
                    </span>
                    {item.command ? (
                      <Badge variant="ghost" className="hidden shrink-0 sm:inline-flex">
                        run
                      </Badge>
                    ) : null}
                    {index === activeIndex && <CornerDownLeft className="size-3 shrink-0 text-ink-3" />}
                  </button>
                );
              })}
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between border-t border-line bg-inset px-3 py-2 text-[10.5px] text-ink-3">
        <span className="flex items-center gap-2">
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd> navigate <Kbd>↵</Kbd> open
        </span>
        <span className="font-mono">GitVerse palette</span>
      </div>
    </DialogContent>
  );
}
