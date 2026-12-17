"use client";

import * as React from "react";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Minus, Table2, TriangleAlert, X } from "lucide-react";
import { RANGE_META, type BillingSection, type RangeKey, type StatsBucket, type StatsResponse, type UsageSection } from "@/components/lib/admin/contract";
import { ChartContainer, ChartTooltipContent, type ChartConfig } from "@/components/admin/ui/chart";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/admin/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/admin/ui/tabs";
import { Button, Chip, Panel, PanelBody, Skeleton } from "./kit";
import { axisLabel, bucketLabel, changePct, compact, cx, niceTicks, num, pct, signed } from "./format";
import { useMediaQuery } from "./hooks";

/**
 * Charts. One system, see /design.md.
 *  - Identity colours: users = lime, paid = gold, GitHub = cyan, LLM = violet, actions = light grey. The same colour means the same thing on every screen.
 *  - Built on shadcn/ui's chart (ChartContainer + ChartTooltip over recharts). Each chart has a table twin (the "Table" button) holding the same numbers.
 *  - A refetch keeps the old frame on screen (dimmed) until the new numbers arrive.
 *  - No entrance animation: it is decoration, and it fights prefers-reduced-motion.
 */

const GRID = "var(--osa-grid)";
// The fill is set here, not left to the chart wrapper: shadcn's own selector (.recharts-cartesian-axis-tick text) no longer matches
// recharts 3's tick markup, which then falls back to #666 (3.3:1 on the card). --osa-ink-3 is 5.8:1.
const TICK = { fontSize: 11, fill: "var(--osa-ink-3)" } as const;

/* ── Change chip ────────────────────────────────────────────────────────── */

/**
 * Change versus the previous window. Pass `vs` ("prior 7 days") and the comparison is written out next to it,
 * because a change with no reference says nothing. Nothing moved from zero to zero: that is said in words, not as a "0%" chip.
 */
type DeltaPresentation =
  | { kind: "unchanged"; message: string }
  | {
      kind: "changed"
      flat: boolean
      Icon: typeof Minus | typeof ArrowUpRight | typeof ArrowDownRight
      direction: string
      text: string
      tone: "mute" | "good" | "serious"
      vs?: string
    }

function getDeltaPresentation(current: number, previous: number, vs: string | undefined, goodWhen: "up" | "down" | "none"): DeltaPresentation {
  const change = changePct(current, previous)
  const diff = current - previous
  if (diff === 0) return { kind: "unchanged", message: vs ? `No change vs ${vs}` : "No change" }

  const flat = change !== null && Math.abs(change) < 0.5
  const up = diff > 0
  const good = goodWhen === "none" || flat ? null : goodWhen === "up" ? up : !up
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight
  const direction = flat ? "barely changed" : up ? "up" : "down"
  const text = change === null ? signed(diff) : `${up ? "+" : "−"}${pct(Math.abs(change), Math.abs(change) < 10 ? 1 : 0)}`
  const tone = flat || good === null ? "mute" : good ? "good" : "serious"
  return { kind: "changed", flat, Icon, direction, text, tone, vs }
}

export function Delta({ current, previous, vs, className, goodWhen = "up" }: { current: number; previous: number; vs?: string; className?: string; goodWhen?: "up" | "down" | "none" }) {
  const presentation = getDeltaPresentation(current, previous, vs, goodWhen)
  if (presentation.kind === "unchanged") {
    return <span className={cx("osa-faint text-[12px]", className)}>{presentation.message}</span>
  }

  const Icon = presentation.Icon
  const chip = (
    <Chip tone={presentation.tone} icon={Icon} className={cx("osa-delta", className)}>
      <span className="osa-num">{presentation.text}</span>
      <span className="sr-only">{presentation.vs ? presentation.direction : `${presentation.direction} versus the previous period`}</span>
    </Chip>
  )
  if (!presentation.vs) return chip
  return (
    <>
      {chip}
      <span className="osa-vs osa-faint text-[12px]">vs {presentation.vs}</span>
    </>
  )
}

/* ── Sparkline ─
/* ── Sparkline ──────────────────────────────────────────────────────────── */

/** Monotone cubic through the points (no overshoot below the data), as an SVG path. */
function smooth(pts: ReadonlyArray<readonly [number, number]>): string {
  const n = pts.length;
  if (n < 2) return "";
  const dx: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1]![0] - pts[i]![0]);
    m.push((pts[i + 1]![1] - pts[i]![1]) / (dx[i] || 1));
  }
  const t: number[] = new Array<number>(n);
  t[0] = m[0]!;
  t[n - 1] = m[n - 2]!;
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1]! * m[i]! <= 0 ? 0 : (m[i - 1]! + m[i]!) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) {
      t[i] = 0;
      t[i + 1] = 0;
      continue;
    }
    const a = t[i]! / m[i]!;
    const b = t[i + 1]! / m[i]!;
    const s = a * a + b * b;
    if (s > 9) {
      const k = 3 / Math.sqrt(s);
      t[i] = k * a * m[i]!;
      t[i + 1] = k * b * m[i]!;
    }
  }
  let d = `M${pts[0]![0].toFixed(2)},${pts[0]![1].toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i]! / 3;
    d += ` C${(pts[i]![0] + h).toFixed(2)},${(pts[i]![1] + t[i]! * h).toFixed(2)} ${(pts[i + 1]![0] - h).toFixed(2)},${(pts[i + 1]![1] - t[i + 1]! * h).toFixed(2)} ${pts[i + 1]![0].toFixed(2)},${pts[i + 1]![1].toFixed(2)}`;
  }
  return d;
}

const SPARK_W = 100;
const SPARK_H = 40;

/**
 * The tile's trend line. It takes the tile's colour from the `--hue` variable, brightens toward the newest value and ends
 * in a dot. Decorative (aria-hidden): the tile's own words carry every number. With no data it is a faint flat line.
 */
export function Sparkline({ values }: { values: readonly number[] | null }) {
  const gid = React.useId().replace(/:/g, "");
  if (!values || values.length < 2) return <span className="osa-spark osa-spark-off" aria-hidden />;

  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * SPARK_W, span > 0 ? SPARK_H - 5 - ((v - min) / span) * (SPARK_H - 12) : SPARK_H * 0.62] as const);
  const line = smooth(pts);
  const last = pts[pts.length - 1]!;
  const top = Math.min(...pts.map((p) => p[1]));
  return (
    <span className="osa-spark" aria-hidden>
      <svg viewBox={`0 0 ${SPARK_W} ${SPARK_H}`} preserveAspectRatio="none" focusable="false">
        <defs>
          {/* userSpaceOnUse: a perfectly flat line has no height, and a bounding-box gradient on it paints nothing. */}
          <linearGradient id={`${gid}-line`} gradientUnits="userSpaceOnUse" x1="0" x2={SPARK_W} y1="0" y2="0">
            <stop offset="0" style={{ stopColor: "var(--hue)", stopOpacity: 0.4 }} />
            <stop offset="1" style={{ stopColor: "var(--hue)", stopOpacity: 1 }} />
          </linearGradient>
          <linearGradient id={`${gid}-fill`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={top} y2={SPARK_H}>
            <stop offset="0" style={{ stopColor: "var(--hue)", stopOpacity: 0.26 }} />
            <stop offset="1" style={{ stopColor: "var(--hue)", stopOpacity: 0 }} />
          </linearGradient>
        </defs>
        {/* A flat series would fill into a block, so it gets the line and the dot only. */}
        {span > 0 ? <path d={`${line} L${SPARK_W},${SPARK_H} L0,${SPARK_H} Z`} fill={`url(#${gid}-fill)`} stroke="none" /> : null}
        <path d={line} className="osa-spark-line" stroke={`url(#${gid}-line)`} vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="osa-spark-dot" style={{ left: `${(last[0] / SPARK_W) * 100}%`, top: `${(last[1] / SPARK_H) * 100}%` }} />
    </span>
  );
}

/* ── Table twin ─────────────────────────────────────────────────────────── */

function TableTwin({ caption, columns, rows }: { caption: string; columns: string[]; rows: Array<Array<string | number>> }) {
  return (
    <div className="max-h-64 overflow-auto border-t border-[color:var(--osa-line)]">
      <Table className="text-[13px]">
        <TableCaption className="sr-only">{caption}</TableCaption>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {columns.map((c, i) => (
              <TableHead key={c} scope="col" className={cx("h-9 px-4 font-mono text-xs font-normal text-[color:var(--osa-ink-3)]", i > 0 && "text-right")}>
                {c}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r, i) => (
            <TableRow key={r.join(":")} className="border-[color:var(--osa-line)] hover:bg-transparent">
              {r.map((cell, j) => (
                <TableCell key={j} className={cx("px-4 py-2", j > 0 ? "osa-num text-right" : "osa-muted")}>
                  {typeof cell === "number" ? num(cell) : cell}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function CardFooter({ note, table, onTable }: { note: React.ReactNode; table: boolean; onTable: () => void }) {
  return (
    <div className="flex items-center justify-between gap-2 border-t border-[color:var(--osa-line)] px-5 py-2 sm:px-6">
      <p className="osa-faint text-[12px]">{note}</p>
      <Button size="sm" variant="ghost" onClick={onTable} aria-expanded={table}>
        {table ? <X /> : <Table2 />}
        {table ? "Hide table" : "Table"}
      </Button>
    </div>
  );
}

/**
 * Tooltip title for one bucket. shadcn's ChartTooltipContent hands the formatter the series label when the x value is a
 * number (our x is an epoch), so the bucket start is read from the hovered row's own data instead.
 */
function tooltipTitle(range: RangeKey) {
  return (_label: unknown, payload: ReadonlyArray<{ payload?: { t?: number } }>) => {
    const t = payload?.[0]?.payload?.t;
    return typeof t === "number" ? bucketLabel(t, range) : null;
  };
}

/**
 * About `target` evenly spaced x labels, counted back from the newest bucket so the last one is always shown.
 * (recharts' own "preserveStartEnd" thins labels unevenly near the end: Mon, Wed, Fri, Sat, Sun.)
 */
function xTicks(buckets: ReadonlyArray<{ t: number }>, compactScreen: boolean): number[] {
  const n = buckets.length;
  const target = compactScreen ? (n <= 7 ? 7 : 5) : 8;
  if (n <= target) return buckets.map((b) => b.t);
  const step = Math.ceil(n / target);
  const out: number[] = [];
  for (let i = n - 1; i >= 0; i -= step) out.push(buckets[i]!.t);
  return out.reverse();
}

/** The last point of a line carries a dot, as in the sparkline. */
function endDot(count: number, color: string) {
  const Dot = (props: { cx?: number; cy?: number; index?: number }) =>
    props.index === count - 1 && props.cx !== undefined && props.cy !== undefined ? (
      <circle key="end" cx={props.cx} cy={props.cy} r={4.5} fill={color} stroke="var(--osa-panel)" strokeWidth={2} />
    ) : (
      <g key={props.index} />
    );
  return Dot;
}

/* ── Growth ─────────────────────────────────────────────────────────────── */

type Measure = "users" | "paid" | "signups" | "actions";

const MEASURE: Record<Measure, { label: string; unit: string; hue: string; empty: string }> = {
  users: { label: "Users", unit: "accounts", hue: "var(--osa-lime)", empty: "" },
  paid: { label: "Paid", unit: "paid accounts", hue: "var(--osa-gold)", empty: "" },
  signups: { label: "Signups", unit: "new accounts", hue: "var(--osa-lime)", empty: "Nobody signed up in this period" },
  actions: { label: "Actions", unit: "actions", hue: "var(--osa-actions)", empty: "No actions in this period" },
};

function measureSeries(measure: Measure, buckets: readonly StatsBucket[], billing: BillingSection | undefined): number[] {
  switch (measure) {
    case "users":
      return buckets.map((b) => b.users);
    case "signups":
      return buckets.map((b) => b.signups);
    case "actions":
      return buckets.map((b) => b.activity);
    case "paid":
      return billing && billing.available ? billing.series : [];
  }
}

function measureSummary(measure: Measure, stats: StatsResponse): string {
  const long = RANGE_META[stats.range].long;
  const { totals, billing } = stats;
  switch (measure) {
    case "users":
      return `${num(totals.users)} in total, ${num(totals.signups)} new in the last ${long}`;
    case "paid":
      return billing.available ? `${num(billing.totals.paid)} paid, ${signed(billing.totals.netNew)} in the last ${long}` : "";
    case "signups":
      return `${num(totals.signups)} new in the last ${long}`;
    case "actions":
      return `${num(totals.activity)} in the last ${long}`;
  }
}

function GrowthPlot({ measure, stats, stale }: { measure: Measure; stats: StatsResponse; stale: boolean }) {
  const gid = React.useId().replace(/:/g, "");
  const compactScreen = useMediaQuery("(max-width: 639px)", false);
  const range = stats.range;
  const meta = MEASURE[measure];
  const values = measureSeries(measure, stats.buckets, stats.billing);
  const data = stats.buckets.map((b, i) => ({ t: b.t, v: values[i] ?? 0 }));
  const yTicks = niceTicks(Math.max(0, ...values));
  const total = values.reduce((a, b) => a + b, 0);
  const config: ChartConfig = { v: { label: meta.label, color: meta.hue } };
  const quiet = (measure === "signups" || measure === "actions") && total === 0;

  return (
    <div className={cx("relative transition-opacity", stale && "opacity-50")}>
      <ChartContainer
        config={config}
        className="osa-chart aspect-auto h-[220px] w-full justify-start sm:h-[270px]"
        role="img"
        aria-label={`${meta.label} per ${RANGE_META[range].unit}, last ${RANGE_META[range].long}: ${measureSummary(measure, stats)}. The Table button shows the same numbers.`}
        initialDimension={{ width: 640, height: 270 }}
      >
        {(Recharts) => (
          <Recharts.AreaChart data={data} margin={{ top: 14, right: 14, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id={`${gid}-fill`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="var(--color-v)" stopOpacity={0.3} />
                <stop offset="100%" stopColor="var(--color-v)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <Recharts.CartesianGrid stroke={GRID} strokeDasharray="3 4" vertical={false} />
            <Recharts.XAxis dataKey="t" tickFormatter={(t: number) => axisLabel(t, range)} tickLine={false} axisLine={{ stroke: GRID }} tick={TICK} tickMargin={8} ticks={xTicks(data, compactScreen)} interval={0} />
            <Recharts.YAxis width={compactScreen ? 30 : 40} tickLine={false} axisLine={false} tick={TICK} allowDecimals={false} ticks={yTicks} domain={[0, yTicks[yTicks.length - 1]!]} interval={0} tickFormatter={(v: number) => compact(v)} />
            <Recharts.Tooltip cursor={{ stroke: "var(--osa-ink-3)", strokeDasharray: "3 3" }} content={<ChartTooltipContent indicator="dot" labelFormatter={tooltipTitle(range)} />} isAnimationActive={false} />
            <Recharts.Area dataKey="v" type="monotone" stroke="var(--color-v)" strokeWidth={2} fill={`url(#${gid}-fill)`} dot={endDot(data.length, meta.hue)} activeDot={{ r: 4.5, fill: meta.hue, stroke: "var(--osa-panel)", strokeWidth: 2 }} isAnimationActive={false} />
          </Recharts.AreaChart>
        )}
      </ChartContainer>
      {quiet ? (
        <p className="osa-faint pointer-events-none absolute inset-x-0 top-[40%] text-center text-[13px]">{meta.empty}</p>
      ) : null}
    </div>
  );
}

export function GrowthChart({ stats, stale, className }: { stats: StatsResponse | null; stale: boolean; className?: string }) {
  const [measure, setMeasure] = React.useState<Measure>("users");
  const [table, setTable] = React.useState(false);
  const paidOk = stats ? stats.billing.available : true;
  const tabs = (Object.keys(MEASURE) as Measure[]).filter((m) => m !== "paid" || paidOk);
  const active: Measure = measure === "paid" && !paidOk ? "users" : measure;
  const range = stats?.range;

  return (
    <Panel aria-labelledby="growth-title" className={cx("flex flex-col overflow-hidden", className)}>
      <Tabs value={active} onValueChange={(v) => setMeasure(v as Measure)} className="gap-0">
        <div className="flex flex-col items-center gap-3.5 px-5 pt-5 sm:px-6">
          <div className="osa-titleblock">
            <h2 id="growth-title" className="osa-card-title">
              Growth
            </h2>
            {stats ? <p className="osa-card-note">{measureSummary(active, stats)}</p> : <Skeleton h={14} w={200} />}
          </div>
          <TabsList aria-label="Measure" className="h-auto max-w-full gap-0.5 rounded-xl border border-[color:var(--osa-line)] bg-[color:rgba(255,255,255,0.035)] p-[3px]">
            {tabs.map((m) => (
              <TabsTrigger
                key={m}
                value={m}
                className="h-8 flex-none rounded-[9px] border-0 px-3.5 text-[13px] font-medium text-[color:var(--osa-ink-2)] shadow-none hover:text-[color:var(--osa-ink)] data-[state=active]:bg-[color:rgba(255,255,255,0.1)] data-[state=active]:text-[color:var(--osa-ink)] data-[state=active]:shadow-[inset_0_0_0_1px_var(--osa-line-strong)] [@media(pointer:coarse)]:h-10"
              >
                {MEASURE[m].label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        <PanelBody className="pb-3 pt-4 sm:pb-4">
          {stats === null ? (
            <Skeleton h={250} />
          ) : (
            tabs.map((m) => (
              <TabsContent key={m} value={m} className="min-w-0">
                <GrowthPlot measure={m} stats={stats} stale={stale} />
              </TabsContent>
            ))
          )}
        </PanelBody>
      </Tabs>

      {stats && range ? (
        <>
          <CardFooter note={stale ? "Updating…" : `Each point is one ${RANGE_META[range].unit}, the last ${RANGE_META[range].long} in total`} table={table} onTable={() => setTable((t) => !t)} />
          {table ? (
            <TableTwin
              caption={`${MEASURE[active].label} per ${RANGE_META[range].unit}`}
              columns={["Period", MEASURE[active].unit]}
              rows={(() => {
                const series = measureSeries(active, stats.buckets, stats.billing);
                return [...stats.buckets].reverse().map((b, i) => [bucketLabel(b.t, range), series[stats.buckets.length - 1 - i] ?? 0]);
              })()}
            />
          ) : null}
        </>
      ) : null}
    </Panel>
  );
}

/* ── API calls: GitHub + LLM ────────────────────────────────────────────── */

export function UsageChart({ usage, range, stale, onOpenLlm, providerLabels, className }: { usage: UsageSection | undefined; range: RangeKey; stale: boolean; onOpenLlm?: () => void; providerLabels?: ReadonlyMap<string, string>; className?: string }) {
  const [table, setTable] = React.useState(false);

  return (
    <Panel aria-labelledby="usage-title" className={cx("flex flex-col overflow-hidden", className)}>
      <div className="flex flex-col items-center gap-3 px-5 pt-5 sm:px-6">
        <div className="osa-titleblock">
          <h2 id="usage-title" className="osa-card-title">
            API calls
          </h2>
          <p className="osa-card-note">GitHub and LLM calls made by OSHunt in the last {RANGE_META[range].long}</p>
        </div>
        {usage && usage.available ? (
          <ul className="osa-legend" aria-label="Series">
            <li>
              <span className="osa-swatch" style={{ "--swatch": "var(--osa-github)" } as React.CSSProperties} />
              GitHub <b>{num(usage.totals.github)}</b>
            </li>
            <li>
              <span className="osa-swatch" style={{ "--swatch": "var(--osa-llm)" } as React.CSSProperties} />
              LLM <b>{num(usage.totals.llm)}</b>
            </li>
          </ul>
        ) : null}
      </div>

      {usage === undefined ? (
        <PanelBody>
          <Skeleton h={200} />
        </PanelBody>
      ) : !usage.available ? (
        <PanelBody>
          <p className="text-[13px] font-medium">Not connected</p>
          <p className="osa-muted mt-1 text-[13px]">{usage.reason}</p>
        </PanelBody>
      ) : (
        <UsageBody usage={usage} range={range} stale={stale} table={table} setTable={setTable} providerLabels={providerLabels} onOpenLlm={onOpenLlm} />
      )}
    </Panel>
  );
}

function UsageChartPlot({ usage, range, stale, calls }: {
  usage: Extract<UsageSection, { available: true }>
  range: RangeKey
  stale: boolean
  calls: number
}) {
  const gid = React.useId().replace(/:/g, "")
  const compactScreen = useMediaQuery("(max-width: 639px)", false)
  const yTicks = niceTicks(Math.max(0, ...usage.buckets.map((b) => b.llm + b.github)))
  const config: ChartConfig = { github: { label: "GitHub", color: "var(--osa-github)" }, llm: { label: "LLM", color: "var(--osa-llm)" } }

  if (calls === 0) {
    return (
      <div className="grid min-h-[200px] flex-1 place-items-center">
        <p className="osa-muted text-[13px]">No API calls in this period</p>
      </div>
    )
  }

  return (
    <div className={cx("min-h-[220px] flex-1 transition-opacity", stale && "opacity-50")}>
      <ChartContainer
        config={config}
        className="osa-chart aspect-auto h-full min-h-[220px] w-full justify-start"
        role="img"
        aria-label={`API calls per ${RANGE_META[range].unit}: ${num(usage.totals.llm)} LLM and ${num(usage.totals.github)} GitHub. The Table button shows the same numbers.`}
        initialDimension={{ width: 560, height: 240 }}
      >
        {(Recharts) => (
          <Recharts.BarChart data={usage.buckets} margin={{ top: 14, right: 14, bottom: 0, left: 0 }} barCategoryGap={usage.buckets.length > 14 ? "18%" : "30%"}>
            <defs>
              <linearGradient id={`${gid}-github`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="var(--color-github)" stopOpacity={0.95} />
                <stop offset="100%" stopColor="var(--color-github)" stopOpacity={0.55} />
              </linearGradient>
              <linearGradient id={`${gid}-llm`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="var(--color-llm)" stopOpacity={1} />
                <stop offset="100%" stopColor="var(--color-llm)" stopOpacity={0.6} />
              </linearGradient>
            </defs>
            <Recharts.CartesianGrid stroke={GRID} strokeDasharray="3 4" vertical={false} />
            <Recharts.XAxis dataKey="t" tickFormatter={(t: number) => axisLabel(t, range)} tickLine={false} axisLine={{ stroke: GRID }} tick={TICK} tickMargin={8} ticks={xTicks(usage.buckets, compactScreen)} interval={0} />
            <Recharts.YAxis width={compactScreen ? 30 : 40} tickLine={false} axisLine={false} tick={TICK} allowDecimals={false} ticks={yTicks} domain={[0, yTicks[yTicks.length - 1]!]} interval={0} tickFormatter={(v: number) => compact(v)} />
            <Recharts.Tooltip cursor={{ fill: "rgba(255,255,255,0.05)" }} content={<ChartTooltipContent indicator="dot" labelFormatter={tooltipTitle(range)} />} isAnimationActive={false} />
            <Recharts.Bar dataKey="github" stackId="calls" fill={`url(#${gid}-github)`} isAnimationActive={false} />
            <Recharts.Bar dataKey="llm" stackId="calls" fill={`url(#${gid}-llm)`} radius={[6, 6, 0, 0]} isAnimationActive={false} />
          </Recharts.BarChart>
        )}
      </ChartContainer>
    </div>
  )
}

function UsageProviderSummary({ usage, providerLabels, errorRate }: {
  usage: Extract<UsageSection, { available: true }>
  providerLabels?: ReadonlyMap<string, string>
  errorRate: number
}) {
  if (usage.models.length === 0 && usage.totals.errors === 0) return null
  return (
    <ul className="mt-4 flex flex-wrap items-center justify-center gap-2" aria-label="Most used providers">
      {usage.models.slice(0, 8).map((model) => (
        <li key={`${model.service}:${model.name}:${model.model ?? ""}`} className="max-w-full">
          <Chip tone="neutral" className="h-7 max-w-full gap-2 border-[color:var(--osa-line)] bg-[color:rgba(255,255,255,0.03)] px-2.5 text-[13px] text-[color:var(--osa-ink-2)]" title={model.model ? `${model.name} / ${model.model}` : model.name}>
            <span className="osa-swatch" style={{ "--swatch": model.service === "github" ? "var(--osa-github)" : "var(--osa-llm)" } as React.CSSProperties} />
            <span className="osa-truncate">
              {providerLabels?.get(model.name.toUpperCase()) ?? model.name}
              {model.model ? <span className="osa-faint"> / {model.model}</span> : null}
            </span>
            <span className="osa-num flex-none text-[color:var(--osa-ink)]">{num(model.calls)}</span>
          </Chip>
        </li>
      ))}
      {usage.totals.errors > 0 ? (
        <li>
          <Chip tone={errorRate >= 10 ? "bad" : "warn"} icon={TriangleAlert} className="h-7 px-2.5 text-[13px]" title={`${pct(errorRate, errorRate < 10 ? 1 : 0)} of calls failed`}>
            Failed <span className="osa-num">{num(usage.totals.errors)}</span>
          </Chip>
        </li>
      ) : null}
    </ul>
  )
}

function UsageFooterNote({ usage, calls, stale, onOpenLlm }: {
  usage: Extract<UsageSection, { available: true }>
  calls: number
  stale: boolean
  onOpenLlm?: () => void
}) {
  if (stale) return <>Updating…</>
  const delta = calls - usage.previous.llm - usage.previous.github
  return (
    <>
      {delta === 0 ? "No change" : signed(delta)} vs the period before
      {onOpenLlm ? (
        <>
          {" · "}
          <button type="button" className="osa-link" onClick={onOpenLlm}>
            LLM page
            <ArrowRight className="ml-0.5 size-3.5" aria-hidden />
          </button>
        </>
      ) : null}
    </>
  )
}

function UsageBody({ usage, range, stale, table, setTable, providerLabels, onOpenLlm }: { usage: Extract<UsageSection, { available: true }>; range: RangeKey; stale: boolean; table: boolean; setTable: (v: boolean) => void; providerLabels?: ReadonlyMap<string, string>; onOpenLlm?: () => void }) {
  const calls = usage.totals.github + usage.totals.llm
  const errorRate = calls > 0 ? (usage.totals.errors / calls) * 100 : 0
  return (
    <>
      <PanelBody className="pb-3 pt-4 sm:pb-4">
        <UsageChartPlot usage={usage} range={range} stale={stale} calls={calls} />
        <UsageProviderSummary usage={usage} providerLabels={providerLabels} errorRate={errorRate} />
      </PanelBody>
      <CardFooter
        note={<UsageFooterNote usage={usage} calls={calls} stale={stale} onOpenLlm={onOpenLlm} />}
        table={table}
        onTable={() => setTable(!table)}
      />
      {table ? <TableTwin caption="API calls per period" columns={["Period", "LLM", "GitHub", "Failed"]} rows={[...usage.buckets].reverse().map((bucket) => [bucketLabel(bucket.t, range), bucket.llm, bucket.github, bucket.errors])} /> : null}
    </>
  )
}

/* ── Plans: a donut of paid accounts by plan ─
/* ── Plans: a donut of paid accounts by plan ────────────────────────────── */

const PLAN_COLORS = ["var(--osa-plan-1)", "var(--osa-plan-2)", "var(--osa-plan-3)", "var(--osa-plan-4)", "var(--osa-plan-5)"] as const;

export function PlansCard({ billing, className }: { billing: BillingSection | undefined; className?: string }) {
  return (
    <Panel aria-labelledby="plans-title" className={cx("flex flex-col overflow-hidden", className)}>
      <div className="px-5 pt-5 sm:px-6">
        <h2 id="plans-title" className="osa-card-title">
          Plans
        </h2>
        <p className="osa-card-note">{billing && billing.available ? `${num(billing.totals.paid)} paid, ${num(billing.totals.free)} free` : "Paid accounts by plan"}</p>
      </div>
      <PanelBody>
        {billing === undefined ? (
          <Skeleton h={180} />
        ) : !billing.available ? (
          <div className="grid flex-1 content-center gap-1 py-6">
            <p className="text-[13px] font-medium">Not connected</p>
            <p className="osa-muted text-[13px]">{billing.reason}</p>
          </div>
        ) : billing.plans.length === 0 ? (
          <p className="osa-muted py-6 text-[13px]">No paid plans yet</p>
        ) : (
          <PlansBody billing={billing} />
        )}
      </PanelBody>
    </Panel>
  );
}

function PlansBody({ billing }: { billing: Extract<BillingSection, { available: true }> }) {
  const all = billing.plans.reduce((sum, p) => sum + p.users, 0) || 1;
  const config: ChartConfig = Object.fromEntries(billing.plans.map((p, i) => [`p${i}`, { label: p.plan, color: PLAN_COLORS[Math.min(i, PLAN_COLORS.length - 1)]! }]));
  // `fill` on the data row too: the tooltip's colour dot reads it from there.
  const data = billing.plans.map((p, i) => ({ key: `p${i}`, name: p.plan, users: p.users, fill: `var(--color-p${i})` }));
  return (
    <>
      <div className="relative mx-auto w-full max-w-[220px]">
        <ChartContainer config={config} className="aspect-square w-full justify-center" role="img" aria-label={`${num(billing.totals.paid)} paid accounts across ${billing.plans.length} plans, ${pct(billing.totals.conversionPct, 1)} of all accounts`} initialDimension={{ width: 220, height: 220 }}>
          {(Recharts) => (
            <Recharts.PieChart>
              <Recharts.Tooltip content={<ChartTooltipContent hideLabel nameKey="name" />} isAnimationActive={false} />
              <Recharts.Pie data={data} dataKey="users" nameKey="name" innerRadius="68%" outerRadius="96%" paddingAngle={data.length > 1 ? 2 : 0} stroke="none" isAnimationActive={false}>
                {data.map((d) => (
                  <Recharts.Cell key={d.key} fill={`var(--color-${d.key})`} />
                ))}
              </Recharts.Pie>
            </Recharts.PieChart>
          )}
        </ChartContainer>
        <div className="pointer-events-none absolute inset-0 grid place-content-center text-center" aria-hidden>
          <span className="osa-num text-[26px] font-semibold leading-none tracking-[-0.03em]">{pct(billing.totals.conversionPct, 1)}</span>
          <span className="osa-faint mt-1 text-[12px]">of accounts paid</span>
        </div>
      </div>
      <ul className="mt-4 grid gap-2.5">
        {billing.plans.map((p, i) => (
          <li key={p.plan} className="flex min-w-0 items-center gap-2.5 text-[13px]">
            <span className="osa-swatch" style={{ "--swatch": PLAN_COLORS[Math.min(i, PLAN_COLORS.length - 1)]! } as React.CSSProperties} />
            <span className="osa-truncate flex-1">{p.plan}</span>
            <span className="osa-num flex-none">
              {num(p.users)} <span className="osa-faint">({pct((p.users / all) * 100)})</span>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
