"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { SWRConfig } from "swr";
import { api, ApiError, useApi } from "@/lib/api";
import { useLiveEvents } from "@/lib/live";
import type { Overview } from "@/lib/types";
import { Button, cx, Drawer, Field, Input } from "./ui";

const NAV = [
  { href: "/", label: "Overview" },
  { href: "/portfolio", label: "Portfolio" },
  { href: "/development", label: "Development" },
  { href: "/budget", label: "Budget" },
  { href: "/analytics", label: "Analytics" },
  { href: "/activity", label: "AI Activity" },
  { href: "/approvals", label: "Approvals" },
  { href: "/settings", label: "Settings" },
];

function ThemeToggle() {
  const [theme, setTheme] = useState<string | null>(null);
  useEffect(
    () =>
      setTheme(
        document.documentElement.dataset.theme ??
          (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"),
      ),
    [],
  );
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      className="text-[12px] text-muted hover:text-ink"
      onClick={() => {
        document.documentElement.dataset.theme = next;
        try {
          localStorage.setItem("theme", next);
        } catch {
          /* storage unavailable */
        }
        setTheme(next);
      }}
    >
      {theme === "dark" ? "Light mode" : "Dark mode"}
    </button>
  );
}

function EmergencyStop({ active }: { active: boolean }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const { data: _o, mutate } = useApi<Overview>("/api/overview");
  const submit = async (activate: boolean) => {
    setBusy(true);
    try {
      await api("/api/emergency-stop", { method: "POST", json: { active: activate, reason: reason || null } });
      await mutate();
      setOpen(false);
      setReason("");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button
        variant={active ? "primary" : "danger"}
        size="sm"
        onClick={() => (active ? submit(false) : setOpen(true))}
        loading={busy && !open}
        className={active ? "!bg-danger !border-danger !text-white" : ""}
      >
        <span className="size-1.5 rounded-full bg-current" />
        {active ? "Stopped — release" : "Emergency stop"}
      </Button>
      <Drawer open={open} onClose={() => setOpen(false)} title="Emergency stop">
        <p className="text-[13.5px] leading-relaxed text-muted">
          Freezes all spending immediately and stops agents from starting new work. Only safety tasks (health checks,
          verification, pausing campaigns) keep running. You can release it at any time.
        </p>
        <div className="mt-5">
          <Field label="Reason (optional)">
            <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. unexpected spend" />
          </Field>
        </div>
        <div className="mt-6 flex gap-2">
          <Button variant="primary" className="!bg-danger !border-danger !text-white" loading={busy} onClick={() => submit(true)}>
            Stop everything
          </Button>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
        </div>
      </Drawer>
    </>
  );
}

function Frame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const live = useLiveEvents();
  const { data: overview } = useApi<Overview>("/api/overview", { refreshInterval: 30000 });
  const stopActive = overview?.readiness.find((r) => r.id === "emergency_stop")?.ok === false;
  const [menu, setMenu] = useState(false);
  useEffect(() => setMenu(false), [pathname]);

  const nav = (
    <nav className="flex flex-col gap-0.5">
      {NAV.map((n) => {
        const active = n.href === "/" ? pathname === "/" : pathname.startsWith(n.href);
        return (
          <Link
            key={n.href}
            href={n.href}
            className={cx(
              "flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[13.5px] transition-colors",
              active ? "bg-surface-2 font-medium text-ink" : "text-muted hover:bg-surface-2/60 hover:text-ink",
            )}
          >
            {n.label}
            {n.href === "/approvals" && overview && overview.pending_approvals > 0 && (
              <span className="num rounded-md bg-warn-soft px-1.5 text-[11px] text-warn">{overview.pending_approvals}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-[232px] shrink-0 flex-col border-r border-line px-3 py-4 lg:flex">
        <Link href="/" className="mb-6 flex items-center gap-2.5 px-2.5">
          <span className="grid size-6 place-items-center rounded-md bg-ink text-[11px] font-bold text-bg">GF</span>
          <span className="text-[14px] font-semibold tracking-tight">Game Factory</span>
        </Link>
        {nav}
        <div className="mt-auto space-y-3 px-2.5">
          <div className="flex items-center gap-2 text-[12px] text-muted">
            <span className={cx("size-1.5 rounded-full", live ? "bg-ok live-dot" : "bg-faint")} />
            {live ? "Live" : "Reconnecting…"}
          </div>
          <div className="flex items-center justify-between">
            <ThemeToggle />
            <button
              className="text-[12px] text-muted hover:text-ink"
              onClick={async () => {
                await api("/api/auth/logout", { method: "POST" }).catch(() => null);
                router.replace("/login");
              }}
            >
              Sign out
            </button>
          </div>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-line bg-bg/85 px-4 backdrop-blur sm:px-8">
          <div className="flex items-center gap-3 lg:hidden">
            <button className="text-[13px] font-medium" onClick={() => setMenu((m) => !m)} aria-expanded={menu}>
              {menu ? "Close" : "Menu"}
            </button>
            <span className="text-[14px] font-semibold">Game Factory</span>
          </div>
          <div className="hidden text-[12.5px] text-muted lg:block">
            {overview?.orchestrator.last_tick
              ? `Orchestrator active · last tick ${new Date(overview.orchestrator.last_tick).toLocaleTimeString()}`
              : "Orchestrator has not ticked yet — start the worker and scheduler"}
          </div>
          <EmergencyStop active={stopActive} />
        </header>
        {menu && <div className="border-b border-line px-4 py-3 lg:hidden">{nav}</div>}
        {stopActive && (
          <div className="border-b border-danger/30 bg-danger-soft px-4 py-2 text-[13px] text-danger sm:px-8">
            Emergency stop is active. Spending is frozen and agents only run safety tasks.
          </div>
        )}
        <main className="mx-auto w-full max-w-[1240px] px-4 py-7 sm:px-8">{children}</main>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    api("/api/auth/me")
      .then(() => setReady(true))
      .catch((e) => {
        if (e instanceof ApiError && e.status === 401) router.replace("/login");
        else setReady(true);
      });
  }, [router]);
  if (!ready) return <div className="grid min-h-dvh place-items-center text-[13px] text-muted">Loading…</div>;
  return (
    <SWRConfig
      value={{
        onError: (err) => {
          if (err instanceof ApiError && err.status === 401) router.replace("/login");
        },
      }}
    >
      <Frame>{children}</Frame>
    </SWRConfig>
  );
}
