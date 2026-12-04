"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Award,
  BookOpen,
  Boxes,
  ChevronDown,
  ChevronRight,
  Command,
  Gamepad2,
  GitBranch,
  GraduationCap,
  Keyboard,
  Menu,
  Search,
  Sparkles,
  TerminalSquare,
  Trophy,
  Users,
  Zap,
} from "lucide-react";
import { cn, initials, pct } from "@/lib/utils";
import { useSimulation } from "@/lib/store/simulation-store";
import {
  useLearning,
  XP_PER_CHALLENGE,
  XP_PER_LESSON,
  XP_PER_SCENARIO,
} from "@/lib/store/learning-store";
import { levelForXp } from "@/lib/content/achievements";
import { lessons } from "@/lib/content/lessons";
import { scenarios } from "@/lib/content/scenarios";
import { challenges } from "@/lib/content/challenges";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CommandPalette } from "@/components/app/command-palette";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  exact?: boolean;
}

const navSections: { label: string; items: NavItem[] }[] = [
  {
    label: "Play",
    items: [
      { href: "/", label: "Quest hub", icon: Gamepad2, exact: true },
      { href: "/playground", label: "Sandbox", icon: TerminalSquare },
      { href: "/collaboration", label: "Team", icon: Users },
    ],
  },
  {
    label: "Campaign",
    items: [
      { href: "/learn", label: "Learning path", icon: BookOpen },
      { href: "/scenarios", label: "Scenarios", icon: Boxes },
      { href: "/challenges", label: "Challenge arena", icon: Sparkles },
    ],
  },
  {
    label: "Training",
    items: [
      { href: "/reference", label: "Command reference", icon: Command },
      { href: "/interview", label: "Interview mode", icon: GraduationCap },
      { href: "/achievements", label: "Trophies", icon: Trophy },
    ],
  },
];

function isActive(pathname: string, item: NavItem) {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function Brand() {
  return (
    <Link href="/" className="group flex items-center gap-2.5" aria-label="GitVerse home">
      <span className="relative grid size-8 place-items-center rounded-lg border border-accent/25 bg-accent/10 shadow-[0_0_0_1px_rgba(62,224,161,0.06),0_8px_30px_-14px_var(--accent)]">
        <GitBranch className="size-4 text-accent" />
        <span className="absolute -right-0.5 -top-0.5 size-1.5 rounded-full bg-accent shadow-[0_0_8px_var(--accent)]" />
      </span>
      <span className="flex flex-col leading-none">
        <span className="text-[14.5px] font-semibold tracking-[-0.02em] text-ink">GitVerse</span>
        <span className="mt-0.5 font-mono text-[8.5px] uppercase tracking-[0.22em] text-ink-3">
          Git simulator
        </span>
      </span>
    </Link>
  );
}

function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const completedLessons = useLearning((state) => state.completedLessons.length);
  const completedScenarios = useLearning((state) => state.completedScenarios.length);
  const solvedChallenges = useLearning((state) => state.solvedChallenges.length);
  const sim = useSimulation((state) => state.sim);
  const active =
    sim.developers.find((developer) => developer.id === sim.activeDeveloperId) ?? sim.developers[0];

  const xp =
    completedLessons * XP_PER_LESSON +
    completedScenarios * XP_PER_SCENARIO +
    solvedChallenges * XP_PER_CHALLENGE;
  const level = levelForXp(xp);
  const levelPct = pct(xp - level.min, level.max - level.min);

  const badges: Record<string, string> = {
    "/learn": `${completedLessons}/${lessons.length}`,
    "/scenarios": `${completedScenarios}/${scenarios.length}`,
    "/challenges": `${solvedChallenges}/${challenges.length}`,
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-[54px] shrink-0 items-center px-4">
        <Brand />
      </div>
      <div className="px-2.5 pb-3">
        <div className="relative overflow-hidden rounded-xl border border-line bg-linear-to-br from-accent/[0.08] via-surface-2/60 to-surface/60 p-2.5">
          <div className="pointer-events-none absolute -right-8 -top-10 size-24 rounded-full bg-accent/10 blur-[30px]" />
          <div className="relative flex items-center gap-2">
            <span
              className="grid size-8 place-items-center rounded-lg text-[10px] font-semibold text-[#07100c]"
              style={{ background: active?.color ?? "var(--accent)" }}
            >
              {initials(active?.name ?? "GitVerse")}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11.5px] font-medium leading-tight text-ink">
                {active?.name ?? "Player one"}
              </p>
              <p className="font-mono text-[8px] uppercase tracking-[0.12em] text-ink-3">
                Level {level.level} · {level.label}
              </p>
            </div>
            <span className="grid size-6 place-items-center rounded-md border border-accent/25 bg-accent/10 font-mono text-[9px] text-accent">
              {level.level}
            </span>
          </div>
          <Progress value={levelPct} className="relative mt-2 h-1" />
          <div className="relative mt-1 flex items-center justify-between font-mono text-[7.5px] text-ink-3">
            <span>{xp} XP</span>
            <span>{Math.max(0, level.max - xp)} to next</span>
          </div>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto px-2.5 pb-4 pt-1" aria-label="Primary">
        {navSections.map((section) => (
          <div key={section.label} className="mb-4">
            <p className="px-2 pb-1.5 font-mono text-[9px] uppercase tracking-[0.18em] text-ink-3">
              {section.label}
            </p>
            <div className="space-y-0.5">
              {section.items.map((item) => {
                const active = isActive(pathname, item);
                const Icon = item.icon;
                const badge = badges[item.href];
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group relative flex items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-[12.5px] transition-colors",
                      active
                        ? "bg-accent/[0.09] text-ink shadow-[inset_0_0_0_1px_rgba(62,224,161,0.16)]"
                        : "text-ink-2 hover:bg-surface-2 hover:text-ink",
                    )}
                  >
                    {active && (
                      <span className="absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-r-full bg-accent shadow-[0_0_8px_var(--accent)]" />
                    )}
                    <Icon
                      className={cn(
                        "size-[15px] shrink-0 transition-colors",
                        active ? "text-accent" : "text-ink-3 group-hover:text-ink-2",
                      )}
                    />
                    <span className="flex-1 truncate">{item.label}</span>
                    {badge && (
                      <span
                        className={cn(
                          "font-mono text-[9.5px] tabular-nums",
                          active ? "text-accent" : "text-ink-3",
                        )}
                      >
                        {badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
      <div className="shrink-0 border-t border-line p-3">
        <div className="rounded-xl border border-line bg-surface-2/60 p-3">
          <div className="flex items-center gap-2 text-[11px] text-ink-2">
            <Zap className="size-3.5 text-accent" />
            <span>Practice makes permanent</span>
          </div>
          <p className="mt-1 text-[10.5px] leading-relaxed text-ink-3">
            Run real commands in the playground. Every action is reversible.
          </p>
          <Link
            href="/playground"
            onClick={onNavigate}
            className="mt-2.5 inline-flex items-center gap-1 font-mono text-[10px] text-accent hover:underline"
          >
            Open terminal <ChevronRight className="size-3" />
          </Link>
        </div>
      </div>
    </div>
  );
}

function DeveloperSwitcher() {
  const sim = useSimulation((state) => state.sim);
  const switchDeveloper = useSimulation((state) => state.switchDeveloper);
  const active =
    sim.developers.find((developer) => developer.id === sim.activeDeveloperId) ?? sim.developers[0];

  if (!active) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="flex items-center gap-2 rounded-lg border border-line bg-surface-2/60 py-1 pl-1 pr-2 text-left transition-colors hover:border-line-strong hover:bg-elevated">
          <span
            className="grid size-6 place-items-center rounded-md text-[9.5px] font-semibold text-[#07100c]"
            style={{ background: active.color }}
          >
            {initials(active.name)}
          </span>
          <span className="hidden min-w-0 sm:block">
            <span className="block truncate text-[11px] leading-tight text-ink">{active.name}</span>
            <span className="block truncate font-mono text-[8.5px] uppercase tracking-[0.08em] text-ink-3">
              {active.role}
            </span>
          </span>
          <ChevronDown className="size-3 text-ink-3" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[240px]">
        <DropdownMenuLabel>Developer workspaces</DropdownMenuLabel>
        {sim.developers.map((developer) => (
          <DropdownMenuItem
            key={developer.id}
            onSelect={() => switchDeveloper(developer.id)}
            className="gap-2.5"
          >
            <span
              className="grid size-6 shrink-0 place-items-center rounded-md text-[9px] font-semibold text-[#07100c]"
              style={{ background: developer.color }}
            >
              {initials(developer.name)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12px] text-ink">{developer.name}</span>
              <span className="block truncate text-[10px] text-ink-3">
                {developer.role} · {developer.repo.branches[developer.repo.head.type === "branch" ? developer.repo.head.branch : "main"] ? "active" : "empty"}
              </span>
            </span>
            {developer.id === sim.activeDeveloperId && <span className="size-1.5 rounded-full bg-accent" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/collaboration" className="gap-2">
            <Users className="size-3.5" /> Open team view
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const completedLessons = useLearning((state) => state.completedLessons.length);
  const completedScenarios = useLearning((state) => state.completedScenarios.length);
  const solvedChallenges = useLearning((state) => state.solvedChallenges.length);
  const resetSimulation = useSimulation((state) => state.resetSimulation);
  const lastResult = useSimulation((state) => state.lastResult);

  const xp =
    completedLessons * XP_PER_LESSON +
    completedScenarios * XP_PER_SCENARIO +
    solvedChallenges * XP_PER_CHALLENGE;
  const level = levelForXp(xp);
  const levelPct = pct(xp - level.min, level.max - level.min);

  const crumbs = useMemo(() => {
    const segments = pathname.split("/").filter(Boolean);
    if (segments.length === 0) return [{ label: "Quest hub", href: "/" }];
    const labels: Record<string, string> = {
      playground: "Sandbox",
      learn: "Learning path",
      scenarios: "Scenarios",
      challenges: "Challenges",
      collaboration: "Collaboration",
      reference: "Command reference",
      achievements: "Achievements",
      interview: "Interview mode",
    };
    return segments.map((segment, index) => {
      const href = `/${segments.slice(0, index + 1).join("/")}`;
      const decoded = decodeURIComponent(segment);
      return {
        label:
          labels[decoded] ??
          lessons.find((lesson) => lesson.slug === decoded)?.title ??
          scenarios.find((scenario) => scenario.slug === decoded)?.title ??
          challenges.find((challenge) => challenge.slug === decoded)?.title ??
          decoded.replace(/-/g, " "),
        href,
      };
    });
  }, [pathname]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
      if (event.key === "/" && !(event.target instanceof HTMLInputElement) && !(event.target instanceof HTMLTextAreaElement)) {
        const editable = (event.target as HTMLElement | null)?.isContentEditable;
        if (!editable) {
          event.preventDefault();
          setPaletteOpen(true);
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div className="flex min-h-dvh bg-base text-ink">
      <aside className="sticky top-0 hidden h-dvh w-[232px] shrink-0 border-r border-line bg-surface/55 lg:block">
        <SidebarBody />
      </aside>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <SidebarBody onNavigate={() => setMobileOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-[54px] shrink-0 items-center gap-2 border-b border-line bg-base/85 px-3 backdrop-blur-xl sm:px-4">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
          >
            <Menu className="size-4" />
          </Button>

          <div className="hidden min-w-0 items-center gap-1.5 text-[11.5px] md:flex">
            <Link href="/" className="text-ink-3 transition-colors hover:text-ink-2">
              GitVerse
            </Link>
            {crumbs.map((crumb) => (
              <span key={crumb.href} className="flex min-w-0 items-center gap-1.5">
                <ChevronRight className="size-3 shrink-0 text-ink-3/60" />
                <Link
                  href={crumb.href}
                  className={cn(
                    "max-w-[220px] truncate capitalize transition-colors hover:text-ink",
                    crumb.href === pathname ? "text-ink" : "text-ink-3",
                  )}
                >
                  {crumb.label}
                </Link>
              </span>
            ))}
          </div>

          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="hidden h-7 items-center gap-2 rounded-lg border border-line bg-surface-2/60 px-2.5 text-[11px] text-ink-3 transition-colors hover:border-line-strong hover:text-ink-2 sm:flex"
            >
              <Search className="size-3.5" />
              <span>Search</span>
              <kbd className="ml-3 font-mono text-[9px] text-ink-3">⌘K</kbd>
            </button>
            <Button variant="ghost" size="icon" className="sm:hidden" onClick={() => setPaletteOpen(true)} aria-label="Search">
              <Search className="size-4" />
            </Button>

            <DeveloperSwitcher />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex items-center gap-1.5 rounded-lg border border-line bg-surface-2/60 px-2 py-[5px] text-[10.5px] font-medium text-ink-2 transition-colors hover:border-line-strong hover:text-ink">
                  <Award className="size-3.5 text-accent" />
                  <span className="font-mono tabular-nums">{xp}</span>
                  <span className="hidden text-ink-3 sm:inline">XP</span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-[230px] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-ink">Level {level.level}</span>
                  <Badge variant="accent">{level.label}</Badge>
                </div>
                <Progress value={levelPct} className="mt-2.5" />
                <p className="mt-1.5 font-mono text-[9.5px] text-ink-3">
                  {xp - level.min} / {level.max - level.min} XP to next level
                </p>
                <div className="mt-3 grid grid-cols-3 gap-1.5 text-center">
                  {[
                    { label: "Lessons", value: completedLessons, total: lessons.length },
                    { label: "Scenarios", value: completedScenarios, total: scenarios.length },
                    { label: "Challenges", value: solvedChallenges, total: challenges.length },
                  ].map((stat) => (
                    <div key={stat.label} className="rounded-md border border-line bg-inset px-1.5 py-1.5">
                      <p className="font-mono text-[11px] text-ink">
                        {stat.value}
                        <span className="text-ink-3">/{stat.total}</span>
                      </p>
                      <p className="text-[8.5px] uppercase tracking-[0.1em] text-ink-3">{stat.label}</p>
                    </div>
                  ))}
                </div>
                <DropdownMenuSeparator className="my-3" />
                <DropdownMenuItem asChild>
                  <Link href="/achievements" className="gap-2">
                    <Trophy className="size-3.5" /> View achievements
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setResetOpen(true)} className="gap-2 text-red">
                  <GitBranch className="size-3.5" /> Reset simulation
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <Button
              variant="ghost"
              size="icon"
              className="hidden md:inline-flex"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open command palette"
              title="Command palette (⌘K)"
            >
              <Keyboard className="size-4" />
            </Button>
          </div>
        </header>

        {lastResult && !lastResult.ok && (
          <div className="flex items-center gap-2 border-b border-red/20 bg-red/[0.06] px-4 py-1.5 font-mono text-[10.5px] text-red/90">
            <span className="size-1.5 shrink-0 rounded-full bg-red" />
            <span className="truncate">{lastResult.lines.find((line) => line.tone === "error")?.text ?? "Command failed"}</span>
            <button
              type="button"
              onClick={() => router.push("/playground")}
              className="ml-auto shrink-0 text-ink-3 hover:text-ink"
            >
              Open terminal
            </button>
          </div>
        )}

        <main key={pathname} className="page-enter min-w-0 flex-1">
          {children}
        </main>
      </div>

      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        onRunCommand={(command) => {
          useSimulation.getState().run(command);
        }}
      />

      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reset the simulation?</DialogTitle>
            <DialogDescription>
              This restores the TaskFlow demo repository with three developers, a shared remote, and the
              original commit history. Your learning progress and achievements are kept.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setResetOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                resetSimulation();
                setResetOpen(false);
                router.push("/playground");
              }}
            >
              Reset simulation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
