"use client";

import * as React from "react";
import { Clock, Cpu, LayoutDashboard, LogOut, RefreshCw, Search, User, Users, type LucideIcon } from "lucide-react";
import { LLM_STATE_LABEL, RANGES, RANGE_META, type AdminUser, type LlmSection } from "@/components/lib/admin/contract";
import { Dialog, DialogContent, DialogTitle } from "@/components/admin/ui/dialog";
import type { CommandMenuProps } from "./types";
import { Input, Kbd, useRestoreFocus } from "./kit";
import { cx } from "./format";

/**
 * Command menu (Ctrl/Cmd + K). A small combobox + listbox inside shadcn's Dialog. shadcn's own Command wraps the cmdk
 * package, which this project does not have, so the list is written here and adds no dependency.
 * Go to a screen, change the time range, jump to an LLM provider, open an account by name / e-mail / GitHub,
 * refresh, or sign out. Arrow keys move, Enter runs, Escape closes.
 */

type Item = { id: string; group: string; label: string; hint?: string; icon: LucideIcon; search: string; run: () => void };

const MAX_ACCOUNTS = 6;

function buildItems(p: Pick<CommandMenuProps, "users" | "llm" | "onNavigate" | "onRange" | "onOpenUser" | "onSync" | "onSignOut">, query: string): Item[] {
  const items: Item[] = [
    { id: "go-overview", group: "Go to", label: "Overview", icon: LayoutDashboard, search: "overview home numbers growth", run: () => p.onNavigate("overview") },
    { id: "go-accounts", group: "Go to", label: "Accounts", icon: Users, search: "accounts users people", run: () => p.onNavigate("accounts") },
    { id: "go-llm", group: "Go to", label: "LLM APIs", icon: Cpu, search: "llm apis providers limits keys models router", run: () => p.onNavigate("llm") },
    ...RANGES.map<Item>((r) => ({
      id: `range-${r}`,
      group: "Time range",
      label: `Show the last ${RANGE_META[r].long}`,
      hint: r,
      icon: Clock,
      search: `range chart growth time ${r} ${RANGE_META[r].label} ${RANGE_META[r].long}`,
      run: () => {
        p.onRange(r);
        p.onNavigate("overview");
      },
    })),
  ];

  const llm: LlmSection | null = p.llm;
  if (llm && llm.available) {
    for (const prov of llm.providers) {
      items.push({ id: `llm-${prov.name}`, group: "LLM APIs", label: prov.label, hint: LLM_STATE_LABEL[prov.state], icon: Cpu, search: `llm api provider ${prov.name} ${prov.label}`, run: () => p.onNavigate("llm", { provider: prov.name }) });
    }
  }

  items.push(
    { id: "act-refresh", group: "Actions", label: "Refresh now", icon: RefreshCw, search: "refresh sync reload update", run: p.onSync },
    { id: "act-signout", group: "Actions", label: "Sign out", icon: LogOut, search: "sign out log out exit", run: p.onSignOut },
  );

  const q = query.trim().toLowerCase();
  const tokens = q.split(/\s+/).filter(Boolean);
  const fits = (text: string) => tokens.every((t) => text.includes(t));
  const filtered = tokens.length ? items.filter((i) => fits(`${i.label} ${i.hint ?? ""} ${i.search}`.toLowerCase())) : items;

  // Accounts only show once you type: a list of everyone is the Accounts screen's job.
  if (tokens.length && p.users) {
    const people = p.users.filter((u: AdminUser) => fits(`${u.name} ${u.email} ${u.githubUsername ?? ""}`.toLowerCase())).slice(0, MAX_ACCOUNTS);
    return [
      ...people.map<Item>((u) => ({ id: `user-${u.id}`, group: "Accounts", label: u.name || u.email, hint: u.name ? u.email : undefined, icon: User, search: "", run: () => p.onOpenUser(u.id) })),
      ...filtered,
    ];
  }
  return filtered;
}

function Body({ onOpenChange, ...props }: CommandMenuProps) {
  const [query, setQuery] = React.useState("");
  const [active, setActive] = React.useState(0);
  const listId = React.useId();

  const items = React.useMemo(() => buildItems(props, query), [props, query]);
  const current = Math.min(active, Math.max(0, items.length - 1));
  const optionId = (i: number) => `${listId}-opt-${i}`;

  React.useEffect(() => {
    document.getElementById(optionId(current))?.scrollIntoView({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, items]);

  const run = (item: Item | undefined) => {
    if (!item) return;
    onOpenChange(false);
    item.run();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (items.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((current + 1) % items.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((current - 1 + items.length) % items.length);
    } else if (e.key === "Home") {
      e.preventDefault();
      setActive(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActive(items.length - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      run(items[current]);
    }
  };

  return (
    <>
      {/* The lime line under the field is the focus indicator for this row. */}
      <div className="flex items-center gap-3 border-b border-[color:var(--osa-line)] px-4 focus-within:border-[color:var(--osa-lime)]">
        <Search className="size-4 flex-none osa-faint" aria-hidden />
        <Input
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={items.length ? optionId(current) : undefined}
          aria-autocomplete="list"
          aria-label="Search the admin"
          autoComplete="off"
          spellCheck={false}
          placeholder="Go to, search accounts, switch range"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          className="h-12 min-w-0 flex-1 border-0 bg-transparent px-0 text-[15px] focus-visible:ring-0 md:text-[15px]"
        />
        <Kbd>esc</Kbd>
      </div>

      <div id={listId} role="listbox" aria-label="Results" className="max-h-[min(52dvh,380px)] min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
        {items.length === 0 ? (
          <p className="osa-muted px-3 py-8 text-center text-[13px]">No results for &ldquo;{query.trim()}&rdquo;</p>
        ) : (
          items.map((item, i) => {
            const Icon = item.icon;
            return (
              <React.Fragment key={item.id}>
                {i === 0 || items[i - 1]!.group !== item.group ? (
                  <div role="presentation" className="osa-eyebrow px-3 pb-1 pt-3 first:pt-1">
                    {item.group}
                  </div>
                ) : null}
                <div
                  id={optionId(i)}
                  role="option"
                  aria-selected={i === current}
                  data-active={i === current}
                  className={cx(
                    "flex min-h-10 cursor-pointer items-center gap-3 rounded-xl px-3 text-[14px] text-[color:var(--osa-ink-2)] transition-colors [&_svg]:size-4 [&_svg]:flex-none [@media(pointer:coarse)]:min-h-11",
                    "data-[active=true]:bg-[color:rgba(255,255,255,0.07)] data-[active=true]:text-[color:var(--osa-ink)]",
                  )}
                  onMouseMove={() => i !== current && setActive(i)}
                  onClick={() => run(item)}
                >
                  <Icon aria-hidden />
                  <span className="osa-truncate flex-1">{item.label}</span>
                  {/* On the highlighted row the hint steps up one grey: the faint grey on the lighter highlight is 4.45:1, just under the 4.5:1 AA line. */}
                  {item.hint ? <span className={cx("osa-truncate max-w-[45%] text-[12px]", i === current ? "text-[color:var(--osa-ink-2)]" : "osa-faint")}>{item.hint}</span> : null}
                </div>
              </React.Fragment>
            );
          })
        )}
      </div>

      <div className="osa-faint hidden items-center gap-4 border-t border-[color:var(--osa-line)] px-4 py-2 text-[12px] sm:flex">
        <span className="inline-flex items-center gap-2">
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd> move
        </span>
        <span className="inline-flex items-center gap-2">
          <Kbd>↵</Kbd> open
        </span>
      </div>
    </>
  );
}

export function CommandMenu(props: CommandMenuProps) {
  const focus = useRestoreFocus();
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent
        data-osa-portal
        showCloseButton={false}
        aria-describedby={undefined}
        className="top-[10dvh] flex max-h-[80dvh] translate-y-0 flex-col gap-0 overflow-hidden rounded-2xl border-[color:var(--osa-line-strong)] bg-[color:var(--osa-popover)] p-0 text-[color:var(--osa-ink)] shadow-none sm:max-w-[560px]"
        {...focus}
      >
        <DialogTitle className="sr-only">Command menu</DialogTitle>
        {/* Mounted only while open, so every opening starts with an empty search. */}
        <Body {...props} />
      </DialogContent>
    </Dialog>
  );
}
