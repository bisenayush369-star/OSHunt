"use client";

import * as React from "react";
import { ChevronDown, KeyRound } from "lucide-react";
import { llmAttention, LLM_STATE_LABEL, type LlmIssue, type LlmProvider, type LlmSection } from "@/components/lib/admin/contract";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/admin/ui/collapsible";
import type { LlmPanelProps } from "./types";
import { Button, Meter, Notice, Panel, PanelHead, Skeleton } from "./kit";
import { CardChip, STATE_DOT } from "./llm-state";
import { ago, compact, cx, duration, num, pct, until } from "./format";

/**
 * LLM APIs: one card per provider with its state, model, key and 24-hour usage, its limit, and the one thing that needs
 * changing (if anything). Providers are matched by NAME, so swapping Gemini for Anthropic needs no code change.
 * Nothing here is a secret: no key, no URL, no text written by a provider. Only the NAMES of the .env variables to edit.
 */

const ROUTING_TEXT: Record<"fixed" | "auto" | "random", string> = {
  fixed: "Fixed order (LLM_PROVIDER_ORDER)",
  auto: "Fastest first, learned from recent calls",
  random: "Random order (LLM_AUTO_ORDER is off)",
};

/** The dot before an issue's headline. Colour only adds to the words, it never carries the meaning alone. */
const ISSUE_DOT: Record<LlmIssue["kind"], string> = {
  change: "var(--osa-bad)",
  limit: "var(--osa-bad)",
  failing: "var(--osa-serious)",
  unlinked: "var(--osa-warn)",
  paused: "var(--osa-warn)",
  near: "var(--osa-warn)",
};

const dot = (color: string) => ({ "--dot": color }) as React.CSSProperties;

function Stat({ label, value, note }: { label: string; value: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="min-w-0 bg-[color:var(--osa-panel)] px-4 py-3.5 sm:px-6">
      <dt className="osa-cap">{label}</dt>
      <dd className="mt-1 flex flex-wrap items-baseline gap-x-2">
        <span className="osa-num text-[15px] font-medium sm:text-[18px]">{value}</span>
        {note ? <span className="osa-faint text-[12px]">{note}</span> : null}
      </dd>
    </div>
  );
}

function Issue({ issue, chip, now }: { issue: LlmIssue; chip: string; now: number }) {
  // A headline that only repeats the chip above it ("Paused", "Failing") adds nothing: the fix says the rest.
  const repeats = issue.title.trim().toLowerCase() === chip.trim().toLowerCase();
  return (
    <li className="grid grid-cols-[8px_minmax(0,1fr)] gap-3">
      <span className="osa-dot mt-1.5" style={dot(ISSUE_DOT[issue.kind])} aria-hidden />
      <div className="min-w-0">
        {repeats ? null : <p className="text-[13px] font-medium">{issue.title}</p>}
        <p className={cx("osa-muted text-[13px]", !repeats && "mt-0.5")}>{issue.fix}</p>
        {issue.at !== null || issue.until !== null ? (
          <p className="osa-faint mt-1 text-[12px]">
            {issue.at !== null ? `Seen ${ago(issue.at, now)}` : null}
            {issue.at !== null && issue.until !== null ? " · " : null}
            {issue.until !== null ? `Tries again ${until(issue.until, now)}` : null}
          </p>
        ) : null}
      </div>
    </li>
  );
}

/** "since 3 h ago", or "counting from now" right after a restart (the counter starts at zero then). */
function savedSince(since: string | number, now: number): string {
  const when = ago(since, now);
  return when === "just now" ? "counting from now" : `since ${when}`;
}

/** Said under the meter only when the numbers alone would mislead. */
function limitNote(p: LlmProvider): string | null {
  if (!p.limit) return null;
  const parts: string[] = [];
  if (!p.limit.active) parts.push("Switched off in the table");
  if (p.limit.rowName.toUpperCase().replace(/\s+/g, "") !== p.name) parts.push(`Row "${p.limit.rowName}"`);
  return parts.length > 0 ? parts.join(" · ") : null;
}

function Mini({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="osa-cap">{label}</dt>
      <dd className="osa-num mt-0.5 text-[14px]">{children}</dd>
    </div>
  );
}

function ProviderCard({ p, llm, now, focused, setRef }: { p: LlmProvider; llm: Extract<LlmSection, { available: true }>; now: number; focused: boolean; setRef: (name: string, el: HTMLElement | null) => void }) {
  const u = p.last24h;
  const failRate = u && u.calls > 0 ? (u.failed / u.calls) * 100 : 0;
  const headingId = `llm-${p.name}`;
  const envNames = [p.envVar, p.modelEnvVar].filter((v): v is string => Boolean(v));
  // With a problem, the summary is the same words as the first issue's headline below: say it once.
  const showSummary = !(p.issues.length > 0 && p.summary === p.issues[0]!.title);

  return (
    <Panel ref={(el) => setRef(p.name, el)} role="group" aria-labelledby={headingId} data-focus={focused || undefined} className="osa-pcard flex flex-col rounded-2xl bg-[color:rgba(255,255,255,0.025)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="osa-dot" style={dot(STATE_DOT[p.state])} aria-hidden />
          <h3 id={headingId} className="osa-truncate text-[17px] font-semibold leading-tight tracking-[-0.01em]">
            {p.label}
          </h3>
        </div>
        <CardChip state={p.state} />
      </div>

      {showSummary ? <p className="osa-muted mt-3 text-[14px] leading-snug">{p.summary}</p> : null}

      {p.issues.length > 0 ? (
        <ul className="mt-3 grid gap-3 rounded-xl bg-[color:var(--osa-raised)] p-3">
          {p.issues.map((issue, i) => (
            <Issue key={`${issue.kind}-${issue.title ?? issue.message}`} issue={issue} chip={LLM_STATE_LABEL[p.state]} now={now} />
          ))}
        </ul>
      ) : null}

      <dl className="mt-4 grid grid-cols-[minmax(0,1.5fr)_auto_auto] gap-x-4">
        <div className="min-w-0">
          <dt className="osa-cap">Model</dt>
          <dd className="osa-truncate mt-1 text-[15px] font-semibold" title={p.known && p.model ? p.model : undefined}>
            {p.known ? (p.model ?? "Not set") : "—"}
          </dd>
        </div>
        <div>
          <dt className="osa-cap">Key</dt>
          <dd className="mt-1 text-[15px] font-semibold">{p.known ? (p.keySet ? "Set" : "Missing") : "—"}</dd>
        </div>
        <div>
          <dt className="osa-cap">Usage</dt>
          <dd className="mt-1 whitespace-nowrap text-[15px] font-semibold">
            {u ? `${num(u.calls)} ${u.calls === 1 ? "call" : "calls"}` : "—"}
            {u && u.failed > 0 ? <span className="block text-[12px] font-normal text-[color:var(--osa-bad-text)]">{num(u.failed)} failed</span> : null}
          </dd>
        </div>
      </dl>

      {p.limit ? (
        <div className="mt-4">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
            <span className="osa-cap">Limit</span>
            <span className="osa-num text-[12px]">
              {num(p.limit.used)} <span className="osa-faint">of</span> {num(p.limit.max)} <span className="osa-faint">·</span> {pct(p.limit.pct)}
            </span>
          </div>
          <Meter value={p.limit.used} max={p.limit.max} label={`${p.label} requests used`} />
          {limitNote(p) ? <p className="osa-faint mt-2 text-[12px]">{limitNote(p)}</p> : null}
        </div>
      ) : !llm.limits.connected ? (
        <p className="osa-faint mt-4 text-[12px]">Limits are not connected</p>
      ) : null}

      <Collapsible className="mt-auto pt-3">
        <CollapsibleTrigger asChild>
          <Button size="sm" variant="ghost" className="group -ml-3">
            Details
            <ChevronDown className="transition-transform group-data-[state=open]:rotate-180" />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="mt-2 grid gap-3 border-t border-[color:var(--osa-line)] pt-3">
          {p.known && p.model ? (
            <dl>
              <Mini label="Model">
                <span className="osa-mono text-[13px] [overflow-wrap:anywhere]">{p.model}</span>
              </Mini>
            </dl>
          ) : null}
          {u ? (
            <>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-3">
                <Mini label="Calls, 24 h">{num(u.calls)}</Mini>
                <Mini label="Failed">
                  <span className={cx(u.failed > 0 && "text-[color:var(--osa-bad-text)]")}>{num(u.failed)}</span>
                  {u.calls > 0 && u.failed > 0 ? <span className="osa-faint text-[12px]"> {pct(failRate, failRate < 10 ? 1 : 0)}</span> : null}
                </Mini>
                <Mini label="Avg time">{u.avgMs === null ? "—" : duration(u.avgMs)}</Mini>
                <Mini label="Tokens">
                  {/* Each number keeps its unit: when the cell is narrow it breaks between "in" and the next number, never inside a pair. */}
                  <span className="whitespace-nowrap">
                    {compact(u.tokensIn)}
                    <span className="osa-faint"> in</span>
                  </span>{" "}
                  <span className="whitespace-nowrap">
                    {compact(u.tokensOut)}
                    <span className="osa-faint"> out</span>
                  </span>
                </Mini>
              </dl>
              <p className="osa-faint text-[12px]">
                {u.lastCallAt === null ? "No calls yet" : `Last call ${ago(u.lastCallAt, now)}`}
                {u.lastOkAt !== null && u.lastOkAt !== u.lastCallAt ? `, last good ${ago(u.lastOkAt, now)}` : ""}
                {u.lastFailAt !== null ? `, last failure ${ago(u.lastFailAt, now)}${u.lastFailStatus !== null ? ` (HTTP ${u.lastFailStatus})` : ""}` : ""}
              </p>
            </>
          ) : (
            <p className="osa-faint text-[12px]">24-hour numbers are not connected</p>
          )}
          {!p.limit && llm.limits.connected && p.known ? <p className="osa-faint text-[12px]">No limit set in the ApiProvider table.</p> : null}
          <p className="text-[12px]">
            <span className="osa-cap mr-2 inline-flex items-center gap-1.5 align-middle">
              <KeyRound className="size-3.5" aria-hidden />
              .env
            </span>
            <span className={cx("font-medium", p.keySet ? "text-[color:var(--osa-ink)]" : "text-[color:var(--osa-warn)]")}>{p.keySet ? "Key is set" : "No key set"}</span>
            {envNames.length > 0 ? (
              <span className="osa-faint">
                {" "}
                ·{" "}
                {envNames.map((v, i) => (
                  <React.Fragment key={v}>
                    {i > 0 ? ", " : null}
                    <span className="osa-mono">{v}</span>
                  </React.Fragment>
                ))}
              </span>
            ) : null}
          </p>
        </CollapsibleContent>
      </Collapsible>
    </Panel>
  );
}

export function LlmPanel({ llm, error, now, focus, onFocusDone, onRetry }: LlmPanelProps) {
  const refs = React.useRef(new Map<string, HTMLElement>());
  const [picked, setPicked] = React.useState<string | null>(null);
  const setRef = React.useCallback((name: string, el: HTMLElement | null) => {
    if (el) refs.current.set(name, el);
    else refs.current.delete(name);
  }, []);

  /** A click on a name in the red box: scroll to that card and outline it for a moment. */
  const pick = (name: string) => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    refs.current.get(name)?.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
    setPicked(name);
    window.setTimeout(() => setPicked((now) => (now === name ? null : now)), 2600);
  };

  // Scroll to the provider the console asked for, keep it highlighted for a moment, then let go.
  const ready = llm !== null && llm.available;
  React.useEffect(() => {
    if (!focus || !ready) return;
    const el = refs.current.get(focus);
    if (el) {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
    }
    const timer = window.setTimeout(onFocusDone, 2600);
    return () => window.clearTimeout(timer);
  }, [focus, ready, onFocusDone]);

  const frame = "osa-stack pt-5 md:pt-6";

  if (llm === null) {
    return (
      <div className={frame}>
        <h1 className="sr-only">LLM APIs</h1>
        {error ? (
          <Notice
            tone="bad"
            title="Could not load the LLM status"
            action={
              <Button size="sm" onClick={onRetry}>
                Try again
              </Button>
            }
          >
            {error}
          </Notice>
        ) : (
          <Panel className="p-5 sm:p-6" aria-hidden>
            <Skeleton w={140} h={18} />
            <Skeleton w={260} h={13} className="mt-2" />
            <div className="osa-llm-grid mt-5">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="rounded-2xl border border-[color:var(--osa-line)] p-4">
                  <Skeleton w="45%" h={18} />
                  <Skeleton w="85%" h={13} className="mt-4" />
                  <Skeleton h={34} className="mt-6" />
                </div>
              ))}
            </div>
          </Panel>
        )}
      </div>
    );
  }

  if (!llm.available) {
    return (
      <div className={frame}>
        <h1 className="sr-only">LLM APIs</h1>
        <Notice
          tone="warn"
          title="LLM status is not available"
          action={
            <Button size="sm" onClick={onRetry}>
              Try again
            </Button>
          }
        >
          {llm.reason}
        </Notice>
      </div>
    );
  }

  const { act } = llmAttention(llm);
  const keyed = llm.providers.filter((p) => p.keySet).length;
  const total = llm.providers.length;

  return (
    <div className={frame}>
      <h1 className="sr-only">LLM APIs</h1>

      {act.length > 0 ? (
        <Notice tone="bad" title={act.length === 1 ? "1 API needs you" : `${act.length} APIs need you`}>
          <ul className="grid gap-1">
            {act.map((a) => (
              <li key={a.name}>
                <button type="button" className="osa-link" onClick={() => pick(a.name)}>
                  {a.label}
                </button>
                <span className="osa-muted">: {a.issues[0]?.fix ?? a.summary}</span>
              </li>
            ))}
          </ul>
        </Notice>
      ) : null}

      {!llm.limits.connected || !llm.usage.connected ? (
        <Notice tone="info" title={!llm.limits.connected && !llm.usage.connected ? "Limits and 24-hour numbers are not connected" : !llm.limits.connected ? "Limits are not connected" : "24-hour numbers are not connected"}>
          {[!llm.limits.connected ? llm.limits.note : null, !llm.usage.connected ? llm.usage.note : null].filter(Boolean).join(" ")}
        </Notice>
      ) : null}

      <Panel aria-labelledby="router-title" className="overflow-hidden">
        <PanelHead id="router-title" title="LLM router" hint={total === 0 ? "No providers yet" : `${keyed} of ${total} ${total === 1 ? "provider has" : "providers have"} a key · ${num(llm.totals.calls)} ${llm.totals.calls === 1 ? "call" : "calls"} in 24 h`} />

        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-5 pt-3 text-[12px] sm:px-6">
          <span className="osa-faint">{ROUTING_TEXT[llm.routing.mode]}</span>
          {llm.routing.order.length > 0 ? (
            <span className="osa-mono osa-muted [overflow-wrap:anywhere]">
              <span style={{ color: "var(--osa-lime)" }}>$</span> {llm.routing.order.join(" → ")}
            </span>
          ) : null}
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-px border-y border-[color:var(--osa-line)] bg-[color:var(--osa-line)] lg:grid-cols-4">
          <Stat label="Calls, 24 h" value={num(llm.totals.calls)} />
          <Stat label="Failed" value={num(llm.totals.failed)} note={llm.totals.calls > 0 && llm.totals.failed > 0 ? pct((llm.totals.failed / llm.totals.calls) * 100, 1) : undefined} />
          <Stat
            label="Tokens in / out"
            value={
              <>
                <span className="whitespace-nowrap">{compact(llm.totals.tokensIn)} /</span> <span className="whitespace-nowrap">{compact(llm.totals.tokensOut)}</span>
              </>
            }
          />
          <Stat label="Requests saved" value={num(llm.savings.shared + llm.savings.cacheHits)} note={savedSince(llm.savings.since, now)} />
        </dl>

        {llm.providers.length === 0 ? (
          <div className="px-5 py-5 sm:px-6">
            <Notice tone="info" title="No providers yet">
              Add a key for a provider in your .env file and it shows up here.
            </Notice>
          </div>
        ) : (
          <div className="osa-llm-grid items-stretch px-5 pb-5 pt-4 sm:px-6 sm:pb-6">
            {llm.providers.map((p) => (
              <ProviderCard key={p.name} p={p} llm={llm} now={now} focused={focus === p.name || picked === p.name} setRef={setRef} />
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
