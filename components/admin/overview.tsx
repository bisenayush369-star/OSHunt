"use client";

import * as React from "react";
import { ArrowRight, Ban, Crown, FolderGit2, Sparkles, Users, type LucideIcon } from "lucide-react";
import { RANGES, RANGE_META, llmAttention, type LlmSection, type RangeKey } from "@/components/lib/admin/contract";
import type { Navigate, OverviewProps } from "./types";
import { Delta, GrowthChart, PlansCard, Sparkline, UsageChart } from "./charts";
import { Button, Chip, Notice, PANEL_SURFACE, Panel, PanelHead, Segmented, Skeleton } from "./kit";
import { StateChip } from "./llm-state";
import { compact, cx, num, pct } from "./format";

/**
 * Overview: attention first (only when something needs the owner), then four stat tiles, a strip of smaller numbers,
 * the growth chart, plans, API usage and an at-a-glance view of the LLM APIs. There is deliberately no global
 * "recent activity" feed: activity lives on each account's own sheet.
 */

/** The range switch shows the key (24h, 7d, 30d, 6m). The contract's own labels (1D / 1W / 1M / 6M) are left alone. */
const RANGE_OPTIONS = RANGES.map((r) => ({ value: r, label: r as string, title: `Last ${RANGE_META[r].long}` }));

/** Full figure up to 999,999; beyond that 1.2M, so the number never outgrows its tile. */
const big = (n: number): string => (n >= 1_000_000 ? compact(n) : num(n));

/* ── Stat tiles ─────────────────────────────────────────────────────────── */

type Hue = "lime" | "paid" | "github" | "llm";

type TileProps = {
  label: string;
  icon: LucideIcon;
  hue?: Hue;
  /** The first tile is larger. */
  hero?: boolean;
  value?: string;
  /** Shown in place of the figure when the source cannot be read ("Not connected"). */
  off?: string;
  meta?: React.ReactNode;
  spark?: readonly number[] | null;
  onClick?: () => void;
  title?: string;
};

/**
 * Label with a tinted icon, the figure, what it changed against, and a sparkline along the bottom. Colour is identity
 * (lime = accounts, gold = paid, cyan = GitHub, violet = LLM); the change is always written as words and an arrow.
 */
function Tile({ label, icon: Icon, hue = "lime", hero = false, value, off, meta, spark, onClick, title }: TileProps) {
  const inner = (
    <>
      <span className="osa-tile-head">
        <span className="osa-tile-icon" aria-hidden>
          <Icon />
        </span>
        <span className="osa-tile-label">{label}</span>
      </span>
      {off ? <span className="osa-tile-off">{off}</span> : <span className="osa-tile-value">{value}</span>}
      <span className="osa-tile-meta">{meta}</span>
      <Sparkline values={off ? null : (spark ?? null)} />
    </>
  );
  const attrs = { "data-hue": hue === "lime" ? undefined : hue, "data-hero": hero ? "" : undefined, title };
  // Padding is set here, as utilities: the card's own `py-0` would beat a plain class.
  const pad = "px-4 pb-3.5 pt-4 sm:px-6 sm:py-5";
  return onClick ? (
    <button type="button" className={cx(PANEL_SURFACE, "osa-tile", pad)} onClick={onClick} {...attrs}>
      {inner}
    </button>
  ) : (
    <Panel className={cx("osa-tile", pad)} {...attrs}>
      {inner}
    </Panel>
  );
}

function TileSkeletons() {
  return (
    <>
      {Array.from({ length: 4 }, (_, i) => (
        <Panel key={i} className="osa-tile px-4 pb-3.5 pt-4 sm:px-6 sm:py-5" aria-hidden>
          <div className="osa-tile-head">
            <Skeleton w={28} h={28} radius={8} />
            <Skeleton w={96} h={14} />
          </div>
          <Skeleton w={110} h={34} className="mb-2" />
          <Skeleton w={120} h={22} className="mb-3" />
          <Skeleton h={44} radius={10} />
        </Panel>
      ))}
    </>
  );
}

/* ── Smaller numbers ────────────────────────────────────────────────────── */

function Mini({ label, value, children, onClick, title }: { label: string; value: string; children?: React.ReactNode; onClick?: () => void; title?: string }) {
  const body = (
    <>
      <span className="osa-eyebrow block">{label}</span>
      <span className="osa-num mt-1.5 block text-[22px] font-semibold leading-none tracking-[-0.02em]">{value}</span>
      <span className="mt-2 flex min-h-6 flex-wrap items-center gap-x-2 gap-y-1 text-[12px]">{children}</span>
    </>
  );
  const look = "block h-full w-full bg-[color:var(--osa-panel)] px-4 py-3.5 text-left sm:px-5";
  return onClick ? (
    <button type="button" className={cx(look, "transition-colors hover:bg-[color:var(--osa-raised)]")} onClick={onClick} title={title}>
      {body}
    </button>
  ) : (
    <div className={look} title={title}>
      {body}
    </div>
  );
}

/* ── LLM APIs at a glance ───────────────────────────────────────────────── */

function limitLine(p: { limit: { used: number; max: number; pct: number } | null; summary: string }): string {
  return p.limit ? `${num(p.limit.used)} of ${num(p.limit.max)} requests (${pct(p.limit.pct)})` : p.summary;
}

function LlmGlance({ llm, error, onNavigate, className }: { llm: LlmSection | null; error: string | null; onNavigate: Navigate; className?: string }) {
  return (
    <Panel aria-labelledby="glance-title" className={cx("overflow-hidden", className)}>
      <PanelHead
        id="glance-title"
        title="LLM APIs"
        hint="Limit and health, by provider"
        actions={
          <Button size="sm" variant="ghost" onClick={() => onNavigate("llm")}>
            Open
            <ArrowRight />
          </Button>
        }
      />
      <div className="mt-3 flex-1">
        {llm === null ? (
          error ? (
            <p className="osa-muted px-5 pb-5 text-[13px] sm:px-6">{error}</p>
          ) : (
            <div className="grid gap-3 px-5 pb-5 sm:px-6" aria-hidden>
              <Skeleton h={14} />
              <Skeleton h={14} />
              <Skeleton h={14} />
            </div>
          )
        ) : !llm.available ? (
          <p className="osa-muted px-5 pb-5 text-[13px] sm:px-6">{llm.reason}</p>
        ) : llm.providers.length === 0 ? (
          <p className="osa-muted px-5 pb-5 text-[13px] sm:px-6">No providers are set up in the router</p>
        ) : (
          <ul className="osa-list">
            {llm.providers.slice(0, 6).map((p) => {
              const level = p.limit ? (p.limit.pct >= 100 ? "bad" : p.limit.pct >= 80 ? "warn" : "") : "";
              return (
                <li key={p.name}>
                  {/* The bar sits on its own line under the text and the chip, so every track ends at the same edge. */}
                  <button type="button" className="osa-row flex-wrap gap-y-2" onClick={() => onNavigate("llm", { provider: p.name })}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{p.label}</span>
                      <span className="osa-faint block truncate text-[12px]">{limitLine(p)}</span>
                    </span>
                    <StateChip state={p.state} />
                    {p.limit ? (
                      <span className={`osa-bar block basis-full ${level ? `osa-bar--${level}` : ""}`} aria-hidden>
                        <i style={{ width: `${Math.min(100, Math.max(p.limit.pct > 0 ? 2 : 0, p.limit.pct))}%` }} />
                      </span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Panel>
  );
}

/* ── The page ───────────────────────────────────────────────────────────── */

function RangeSwitch({ range, onRange }: { range: RangeKey; onRange: (range: RangeKey) => void }) {
  return <Segmented variant="range" label="Time range" value={range} onChange={onRange} options={RANGE_OPTIONS} />;
}

type OverviewStats = NonNullable<OverviewProps["sync"]["stats"]>
type OverviewBilling = OverviewStats["billing"]
type OverviewUsage = OverviewStats["usage"]

function OverviewHeader({ stats, range, onRange }: {
  stats: OverviewProps["sync"]["stats"]
  range: RangeKey
  onRange: (range: RangeKey) => void
}) {
  const totals = stats?.totals
  const shown = stats?.range ?? range
  const long = RANGE_META[shown].long
  return (
    <div className="osa-pagehead">
      <div className="min-w-0">
        <h1>Overview</h1>
        {totals ? (
          <p className="osa-sub">
            {num(totals.users)} {totals.users === 1 ? "user" : "users"} in total. {num(totals.signups)} joined and {num(totals.active)} {totals.active === 1 ? "was" : "were"} active in the last {long}.
          </p>
        ) : (
          <div className="osa-sub" aria-hidden>
            <Skeleton w={300} h={16} />
          </div>
        )}
      </div>
      <RangeSwitch range={range} onRange={onRange} />
    </div>
  )
}

function OverviewAttention({ llm, onNavigate }: { llm: OverviewProps["sync"]["llm"]; onNavigate: Navigate }) {
  const { act, watch } = llmAttention(llm)
  if (act.length > 0) {
    return (
      <Notice
        tone="bad"
        title={act.length === 1 ? "1 LLM API needs you" : `${act.length} LLM APIs need you`}
        action={<Button size="sm" variant="danger" onClick={() => onNavigate("llm", { provider: act[0]!.name })}>Open <ArrowRight /></Button>}
      >
        <ul className="grid gap-0.5">
          {act.slice(0, 3).map((item) => (
            <li key={item.name}>
              <button type="button" className="osa-link" onClick={() => onNavigate("llm", { provider: item.name })}>{item.label}</button>
              <span className="osa-muted">: {item.issues[0]?.fix ?? item.summary}</span>
            </li>
          ))}
        </ul>
      </Notice>
    )
  }
  if (watch.length > 0) {
    return (
      <Notice
        tone="warn"
        title={watch.length === 1 ? "1 LLM API is worth a look" : `${watch.length} LLM APIs are worth a look`}
        action={<Button size="sm" onClick={() => onNavigate("llm", { provider: watch[0]!.name })}>Open <ArrowRight /></Button>}
      >
        {watch.slice(0, 4).map((item) => item.label).join(", ")}
      </Notice>
    )
  }
  return null
}

function OverviewLoadError({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <Notice tone="bad" title="Could not load the numbers" action={<Button size="sm" onClick={onRetry}>Try again</Button>}>
      {error}
    </Notice>
  )
}

function OverviewRangeWarning({ range, long, visible, onRetry }: { range: RangeKey; long: string; visible: boolean; onRetry: () => void }) {
  if (!visible) return null
  return (
    <Notice tone="warn" title={`Could not load ${RANGE_META[range].long}`} action={<Button size="sm" onClick={onRetry}>Try again</Button>}>
      Showing the last {long} until it loads.
    </Notice>
  )
}

function BillingKpi({ billing, long, onNavigate }: { billing: OverviewBilling; long: string; onNavigate: Navigate }) {
  const paid = billing && billing.available ? billing : null
  if (!paid) {
    return <Tile hue="paid" label="Paid users" icon={Crown} off="Not connected" title={billing && !billing.available ? billing.reason : undefined} meta={<span className="osa-tile-note">The Subscription table could not be read</span>} />
  }
  return (
    <Tile
      hue="paid" label="Paid users" icon={Crown} value={big(paid.totals.paid)} spark={paid.series}
      onClick={() => onNavigate("accounts", { filter: "paid" })} title="Open the paid accounts"
      meta={<><Delta current={paid.totals.paid} previous={paid.totals.paid - paid.totals.netNew} vs={`${long} ago`} /><span className="osa-tile-note">{pct(paid.totals.conversionPct, 1)} of accounts</span></>}
    />
  )
}

function UsageMetricKpi({ usage, kind, onNavigate, long }: {
  usage: OverviewUsage
  kind: "github" | "llm"
  onNavigate: Navigate
  long: string
}) {
  const isGithub = kind === "github"
  const hue = isGithub ? "github" : "llm"
  const label = isGithub ? "GitHub API calls" : "LLM API calls"
  const icon = isGithub ? FolderGit2 : Sparkles
  if (!usage || !usage.available) {
    return <Tile hue={hue} label={label} icon={icon} off="Not connected" title={usage && !usage.available ? usage.reason : undefined} meta={<span className="osa-tile-note">The usage table could not be read</span>} />
  }
  const current = isGithub ? usage.totals.github : usage.totals.llm
  const previous = isGithub ? usage.previous.github : usage.previous.llm
  const series = usage.buckets.map((bucket) => isGithub ? bucket.github : bucket.llm)
  return (
    <Tile
      hue={hue} label={label} icon={icon} value={big(current)} spark={series}
      onClick={isGithub ? undefined : () => onNavigate("llm")} title={isGithub ? undefined : "Open the LLM page"}
      meta={<Delta current={current} previous={previous} vs={`prior ${long}`} />}
    />
  )
}

function OverviewKpis({ stats, billing, usage, long, onNavigate }: {
  stats: OverviewProps["sync"]["stats"]
  billing: OverviewBilling
  usage: OverviewUsage
  long: string
  onNavigate: Navigate
}) {
  const totals = stats?.totals
  const previous = stats?.previous
  if (!stats || !totals || !previous) return <TileSkeletons />
  return (
    <section aria-labelledby="kpi-title" className="osa-kpis">
      <h2 id="kpi-title" className="sr-only">Key numbers</h2>
      <Tile
        hero label="Total users" icon={Users} value={big(totals.users)} spark={stats.buckets.map((bucket) => bucket.users)}
        onClick={() => onNavigate("accounts", { filter: "all" })} title="Open the account list"
        meta={<><Delta current={totals.users} previous={totals.users - totals.signups} vs={`${long} ago`} /><span className="osa-tile-note">{signupsNote(totals.signups, long)}</span></>}
      />
      <BillingKpi billing={billing} long={long} onNavigate={onNavigate} />
      <UsageMetricKpi usage={usage} kind="github" onNavigate={onNavigate} long={long} />
      <UsageMetricKpi usage={usage} kind="llm" onNavigate={onNavigate} long={long} />
    </section>
  )
}

function OverviewMoreNumbers({ stats, long, onNavigate }: { stats: OverviewStats | null; long: string; onNavigate: Navigate }) {
  if (!stats || !stats.totals || !stats.previous) return null
  const { totals, previous } = stats
  return (
    <Panel className="overflow-hidden">
      <ul aria-label="More numbers" className="grid grid-cols-2 gap-px bg-[color:var(--osa-line)] lg:grid-cols-4">
        <li><Mini label="Active" value={num(totals.active)} title={`Accounts with at least one action in the last ${long}`}><Delta current={totals.active} previous={previous.active} vs={`prior ${long}`} /></Mini></li>
        <li><Mini label="Actions" value={num(totals.activity)} title={`Everything accounts did in the last ${long}`}><Delta current={totals.activity} previous={previous.activity} vs={`prior ${long}`} /></Mini></li>
        <li><Mini label="Onboarded" value={num(totals.onboarded)}><span className="osa-muted">{pct(totals.users > 0 ? (totals.onboarded / totals.users) * 100 : 0)} of accounts</span></Mini></li>
        <li>
          <Mini label="Blocked" value={num(totals.blocked)} onClick={() => onNavigate("accounts", { filter: "blocked" })} title="Open the blocked accounts">
            {totals.blocked > 0 ? <Chip tone="serious" icon={Ban}>View list</Chip> : <span className="osa-faint">Nobody blocked</span>}
          </Mini>
        </li>
      </ul>
    </Panel>
  )
}

function OverviewCharts({ stats, llm, usage, billing, shown, showPlans, stale, errors, providerLabels, onNavigate }: {
  stats: OverviewProps["sync"]["stats"]
  llm: OverviewProps["sync"]["llm"]
  usage: OverviewUsage
  billing: OverviewBilling
  shown: RangeKey
  showPlans: boolean
  stale: boolean
  errors: OverviewProps["sync"]["errors"]
  providerLabels?: ReadonlyMap<string, string>
  onNavigate: Navigate
}) {
  return (
    <div className="osa-bento">
      <GrowthChart className={showPlans ? "osa-cfull osa-c8" : "osa-cfull"} stats={stats} stale={stale} />
      <UsageChart className="osa-cfull osa-c8" usage={usage} range={shown} stale={stale} onOpenLlm={() => onNavigate("llm")} providerLabels={providerLabels} />
      {showPlans ? <PlansCard className="osa-c4" billing={billing} /> : null}
      <LlmGlance className={showPlans ? "osa-c4" : "osa-cfull osa-c4"} llm={llm} error={errors.llm} onNavigate={onNavigate} />
    </div>
  )
}

function OverviewDashboard({ range, sync, onNavigate, providerLabels }: {
  range: RangeKey
  sync: OverviewProps["sync"]
  onNavigate: Navigate
  providerLabels?: ReadonlyMap<string, string>
}) {
  const stats = sync.stats
  const billing = stats?.billing
  const usage = stats?.usage
  const shown = stats?.range ?? range
  const long = RANGE_META[shown].long
  const showPlans = billing === undefined || billing.available
  return (
    <>
      <OverviewRangeWarning range={range} long={long} visible={stats !== null && sync.errors.stats !== null} onRetry={() => void sync.syncNow()} />
      <OverviewKpis stats={stats} billing={billing} usage={usage} long={long} onNavigate={onNavigate} />
      <OverviewMoreNumbers stats={stats} long={long} onNavigate={onNavigate} />
      <OverviewCharts stats={stats} llm={sync.llm} usage={usage} billing={billing} shown={shown} showPlans={showPlans} stale={sync.stale} errors={sync.errors} providerLabels={providerLabels} onNavigate={onNavigate} />
    </>
  )
}

export function Overview({ range, onRange, sync, onNavigate }: OverviewProps) {
  const { stats, llm, errors } = sync
  // The router logs a call as GEMINI; the table and every other screen say Gemini. Show the readable name.
  const providerLabels = React.useMemo(
    () => (llm && llm.available ? new Map(llm.providers.map((prov) => [prov.name.toUpperCase(), prov.label] as const)) : undefined),
    [llm],
  )
  const firstLoadFailed = stats === null && errors.stats !== null

  return (
    <div className="osa-stack" aria-busy={sync.stale || undefined}>
      <OverviewHeader stats={stats} range={range} onRange={onRange} />
      <OverviewAttention llm={llm} onNavigate={onNavigate} />
      {firstLoadFailed ? (
        <OverviewLoadError error={errors.stats!} onRetry={() => void sync.syncNow()} />
      ) : (
        <OverviewDashboard range={range} sync={sync} onNavigate={onNavigate} providerLabels={providerLabels} />
      )}
    </div>
  )
}

function signupsNote(signups: number, long: string): string {
  return signups === 0 ? `Nobody joined in the last ${long}` : `${num(signups)} joined in the last ${long}`;
}
