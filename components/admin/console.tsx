"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { Cpu, LayoutDashboard, LoaderCircle, Lock, LogOut, Search, ShieldCheck, Users, type LucideIcon } from "lucide-react";
import { ADMIN_PATHS, DEFAULT_RANGE, RANGES, SYNC, llmAttention, type RangeKey } from "@/components/lib/admin/contract";
import type { AccountFilter, AdminView, Navigate } from "./types";
import { AdminApiError, adminFetch } from "./api";
import { CommandMenu } from "./command-menu";
import { Button, Count, Kbd, Notice, Panel } from "./kit";
import { AdminRoot } from "./scope";
import { LlmPanel } from "./llm-panel";
import { Overview } from "./overview";
import { UserSheet } from "./user-sheet";
import { UsersPanel } from "./users-panel";
import { useAdminSync } from "./use-admin-sync";
import { ago, cx } from "./format";
import { useMediaQuery, useNow, useStoredState } from "./hooks";

/**
 * The console shell: a left sidebar from 1024px (a bottom bar below that), a sticky top bar with search and the sync
 * state, three screens (Overview, Accounts, LLM), the account sheet and the command menu. It owns the only state that
 * crosses screens (range, selected account, which provider to highlight) and hands every screen plain props, so a
 * screen never fetches or navigates by itself.
 */

const VIEWS: readonly AdminView[] = ["overview", "accounts", "llm"];
const isView = (v: string): v is AdminView => (VIEWS as readonly string[]).includes(v);

const NAV: ReadonlyArray<{ view: AdminView; label: string; icon: LucideIcon }> = [
  { view: "overview", label: "Overview", icon: LayoutDashboard },
  { view: "accounts", label: "Accounts", icon: Users },
  { view: "llm", label: "LLM", icon: Cpu },
];
const VIEW_TITLE: Record<AdminView, string> = { overview: "Overview", accounts: "Accounts", llm: "LLM" };

/** The screen lives in the URL hash (#accounts), so reload and the back button keep your place. The hash is only a screen name. */
const subscribeHash = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};
const readHash = () => window.location.hash.slice(1);
const serverHash = () => "";

/* ── Pieces of the shell ────────────────────────────────────────────────── */

function Brand({ className }: { className?: string }) {
  return (
    <span className={cx("osa-brand", className)}>
      <Image src="/white.png" alt="" width={26} height={26} priority />
      <span>OSHunt</span>
      <span className="osa-brand-tag">Admin</span>
    </span>
  );
}

function NavButton({ icon: Icon, label, active = false, busy = false, onClick, children }: { icon: LucideIcon; label: string; active?: boolean; busy?: boolean; onClick: () => void; children?: React.ReactNode }) {
  return (
    <button type="button" className="osa-navbtn" aria-current={active ? "page" : undefined} onClick={onClick} disabled={busy}>
      {active ? <span className="osa-navrail" aria-hidden /> : null}
      {busy ? <LoaderCircle className="animate-spin" aria-hidden /> : <Icon aria-hidden />}
      <span>{label}</span>
      {children}
    </button>
  );
}

/**
 * "Synced 12 min ago", as a pill with a status dot. Pressing it refreshes. The words are always there (the dot is never the
 * only signal). Only a change of state is announced; the ticking "min ago" text is not, so a screen reader stays quiet.
 */
function SyncPill({ online, lastSyncAt, now, syncing, onRefresh }: { online: boolean; lastSyncAt: number | null; now: number; syncing: boolean; onRefresh: () => void }) {
  let text: string;
  let dot: string;
  let state: "ok" | "loading" | "offline" | "stale";
  if (!online) {
    text = "Offline";
    dot = "var(--osa-warn)";
    state = "offline";
  } else if (lastSyncAt === null) {
    text = "Loading";
    dot = "var(--osa-ink-3)";
    state = "loading";
  } else if (now - lastSyncAt > SYNC.staleAfterMs) {
    text = "Out of date";
    dot = "var(--osa-warn)";
    state = "stale";
  } else {
    text = syncing ? "Updating" : `Synced ${ago(lastSyncAt, now)}`;
    dot = "var(--osa-good)";
    state = "ok";
  }
  const detail = lastSyncAt !== null && state === "stale" ? `Last synced ${ago(lastSyncAt, now)}` : "Refresh now";
  return (
    <>
      <button
        type="button"
        className="osa-sync inline-flex h-8 items-center gap-2 rounded-full border border-[color:var(--osa-line)] bg-[color:rgba(255,255,255,0.04)] px-3 text-[13px] text-[color:var(--osa-ink-2)] transition-colors hover:border-[color:var(--osa-line-strong)] hover:text-[color:var(--osa-ink)] [@media(pointer:coarse)]:h-10"
        onClick={onRefresh}
        title={detail}
        aria-label={`${text}. Refresh now`}
      >
        <span className={cx("osa-dot", syncing && state === "ok" && "animate-pulse")} style={{ "--dot": dot } as React.CSSProperties} aria-hidden />
        <span className="whitespace-nowrap">{text}</span>
      </button>
      <span role="status" className="sr-only">
        {state === "ok" || state === "loading" ? "" : text}
      </span>
    </>
  );
}

function SessionEnded() {
  return (
    <main id="main" className="grid min-h-dvh place-items-center px-4 py-10">
      <Panel className="w-full max-w-[420px] p-6 text-center">
        <span className="mx-auto grid size-10 place-items-center rounded-full border border-[color:var(--osa-line-strong)] bg-[color:var(--osa-raised)]">
          <Lock className="size-4 osa-muted" aria-hidden />
        </span>
        <h1 className="mt-4 text-[18px] font-medium">Session ended</h1>
        <p className="osa-muted mt-2 text-[14px]">Your 2-hour session is over. Open the heart in the OSHunt footer to sign in again.</p>
        <div className="mt-5">
          <Button variant="primary" asChild>
            <Link href="/" prefetch={false}>
              Back to OSHunt
            </Link>
          </Button>
        </div>
      </Panel>
    </main>
  );
}

/* ── The console ────────────────────────────────────────────────────────── */

export function Console() {
  const [range, setRange] = useStoredState<RangeKey>("osa:range", DEFAULT_RANGE, RANGES);
  const hash = React.useSyncExternalStore(subscribeHash, readHash, serverHash);
  const view: AdminView = isView(hash) ? hash : "overview";

  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [focusProvider, setFocusProvider] = React.useState<string | null>(null);
  const [accountsFilter, setAccountsFilter] = React.useState<{ filter: AccountFilter; nonce: number }>({ filter: "all", nonce: 0 });
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [signOutError, setSignOutError] = React.useState<string | null>(null);
  const [signingOut, setSigningOut] = React.useState(false);

  const sync = useAdminSync({ range, view });
  const now = useNow(15_000);
  const wide = useMediaQuery("(min-width: 768px)", true);
  const { act } = llmAttention(sync.llm);

  const navigate = React.useCallback<Navigate>((next, opts) => {
    if (next === "accounts" && opts?.filter) {
      const filter = opts.filter;
      setAccountsFilter((prev) => ({ filter, nonce: prev.nonce + 1 }));
    }
    setFocusProvider(next === "llm" && opts?.provider ? opts.provider : null);
    window.location.hash = next;
    if (!(next === "llm" && opts?.provider)) window.scrollTo({ top: 0 });
  }, []);

  // Ctrl/Cmd + K opens the command menu from anywhere.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setMenuOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const signOut = React.useCallback(async () => {
    setSigningOut(true);
    setSignOutError(null);
    try {
      await adminFetch(ADMIN_PATHS.api.gate, { method: "DELETE" });
      window.location.assign("/");
    } catch (error) {
      setSigningOut(false);
      setSignOutError(error instanceof AdminApiError && error.status === 0 ? "Could not sign out: the server cannot be reached. You are still signed in." : "Could not sign out. You are still signed in; try again.");
    }
  }, []);

  const onFocusDone = React.useCallback(() => setFocusProvider(null), []);
  const { syncNow } = sync;
  const retry = React.useCallback(() => void syncNow(), [syncNow]);

  if (sync.sessionEnded) {
    return (
      <AdminRoot>
        <SessionEnded />
      </AdminRoot>
    );
  }

  const listUser = selectedId && sync.users ? (sync.users.find((u) => u.id === selectedId) ?? null) : null;

  return (
    <AdminRoot>
      <a href="#main" className="osa-skip">
        Skip to content
      </a>

      <div className="osa-app">
        <nav className="osa-nav" aria-label="Admin sections">
          <div className="osa-navbrand">
            <Brand />
          </div>
          <div className="osa-navlist">
            {NAV.map(({ view: target, label, icon }) => (
              <NavButton key={target} icon={icon} label={label} active={view === target} onClick={() => navigate(target)}>
                {target === "llm" && act.length > 0 ? (
                  <span className="absolute right-[calc(50%-26px)] top-1 lg:static lg:ml-auto">
                    <Count n={act.length} label={act.length === 1 ? "LLM API needs you" : "LLM APIs need you"} />
                  </span>
                ) : null}
              </NavButton>
            ))}
          </div>
          <div className="osa-navfoot">
            <div className="osa-who">
              <span className="osa-who-icon">
                <ShieldCheck aria-hidden />
              </span>
              <span className="osa-who-text">
                <b>Owner</b>
                <span>Signed in</span>
              </span>
            </div>
            <NavButton icon={LogOut} label="Sign out" busy={signingOut} onClick={() => void signOut()} />
          </div>
        </nav>

        <div className="osa-column">
          <header className="osa-header">
            <Brand className="osa-brand-mobile" />
            <p className="osa-headtitle" aria-hidden>
              {VIEW_TITLE[view]}
            </p>
            {/* The accessible name holds every visible word (axe's label-content-name-mismatch counts the key hint too), so voice control ("click Search accounts and actions") works. */}
            <button type="button" className="osa-search" onClick={() => setMenuOpen(true)} aria-keyshortcuts="Control+K Meta+K" aria-label="Search accounts and actions Ctrl K">
              <Search aria-hidden />
              <span className="hidden min-w-0 flex-1 truncate text-left sm:block" aria-hidden>
                Search accounts and actions
              </span>
              {/* A real space between the two spans: axe joins inline text without one ("actionsCtrl K") and then cannot find it in the name. A flex container does not draw it. */}
              {" "}
              <span className="ml-auto hidden flex-none sm:inline-flex" aria-hidden>
                <Kbd>Ctrl K</Kbd>
              </span>
            </button>
            <SyncPill online={sync.online} lastSyncAt={sync.lastSyncAt} now={now} syncing={sync.syncing} onRefresh={retry} />
          </header>

          <main id="main" tabIndex={-1} className="osa-main">
            {signOutError ? <Notice tone="bad" title={signOutError} className="mt-4" /> : null}

            {view === "overview" ? <Overview range={range} onRange={setRange} sync={sync} now={now} onNavigate={navigate} /> : null}
            {view === "accounts" ? (
              <UsersPanel
                key={accountsFilter.nonce}
                users={sync.users}
                total={sync.total}
                error={sync.errors.users}
                now={now}
                selectedId={selectedId}
                onOpen={setSelectedId}
                onRetry={retry}
                billingConnected={sync.stats?.billing.available ?? false}
                initialFilter={accountsFilter.filter}
              />
            ) : null}
            {view === "llm" ? <LlmPanel llm={sync.llm} error={sync.errors.llm} now={now} focus={focusProvider} onFocusDone={onFocusDone} onRetry={retry} /> : null}
          </main>
        </div>
      </div>

      <UserSheet key={selectedId ?? "none"} userId={selectedId} listUser={listUser} side={wide ? "right" : "bottom"} now={now} onClose={() => setSelectedId(null)} onBlock={sync.setBlocked} />

      <CommandMenu
        open={menuOpen}
        onOpenChange={setMenuOpen}
        users={sync.users}
        llm={sync.llm}
        onNavigate={navigate}
        onRange={setRange}
        onOpenUser={setSelectedId}
        onSync={retry}
        onSignOut={() => void signOut()}
      />
    </AdminRoot>
  );
}
