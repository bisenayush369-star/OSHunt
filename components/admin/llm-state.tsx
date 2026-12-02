import { Ban, CircleCheck, CircleDot, CirclePause, Gauge, KeyRound, PowerOff, TriangleAlert, Unlink, Wrench, type LucideIcon } from "lucide-react";
import { LLM_STATE_LABEL, type LlmState } from "@/components/lib/admin/contract";
import { Chip, type Tone } from "./kit";
import { cx } from "./format";

/** One look per LLM state, used by the overview and the LLM page. Colour, icon and word always travel together. */
export const STATE_TONE: Record<LlmState, Tone> = {
  change: "bad",
  limit: "bad",
  unlinked: "warn",
  paused: "warn",
  failing: "serious",
  near: "warn",
  ok: "good",
  ready: "mute",
  off: "mute",
  nokey: "mute",
};

export const STATE_ICON: Record<LlmState, LucideIcon> = {
  change: Wrench,
  limit: Ban,
  unlinked: Unlink,
  paused: CirclePause,
  failing: TriangleAlert,
  near: Gauge,
  ok: CircleCheck,
  ready: CircleDot,
  off: PowerOff,
  nokey: KeyRound,
};

/** The dot before a provider's name. Green only when the last call worked; grey says "no news", never "fine". */
export const STATE_DOT: Record<LlmState, string> = {
  change: "var(--osa-bad)",
  limit: "var(--osa-bad)",
  unlinked: "var(--osa-warn)",
  paused: "var(--osa-warn)",
  failing: "var(--osa-serious)",
  near: "var(--osa-warn)",
  ok: "var(--osa-good)",
  ready: "var(--osa-ink-3)",
  off: "var(--osa-ink-4)",
  nokey: "var(--osa-ink-3)",
};

const NEEDS_ATTENTION: readonly LlmState[] = ["change", "limit", "unlinked", "paused", "failing", "near"];

export function StateChip({ state, className }: { state: LlmState; className?: string }) {
  return (
    <Chip tone={STATE_TONE[state]} icon={STATE_ICON[state]} className={className}>
      {LLM_STATE_LABEL[state]}
    </Chip>
  );
}

/**
 * The chip on a provider card: small capitals in a quiet outline, as in the old UI. It takes a colour only when something
 * needs a look; the dot beside the name carries the rest.
 */
export function CardChip({ state, className }: { state: LlmState; className?: string }) {
  return (
    <Chip tone={NEEDS_ATTENTION.includes(state) ? STATE_TONE[state] : "neutral"} className={cx("osa-cap h-7 flex-none rounded-full px-3 text-[11px] font-medium tracking-[0.06em]", className)}>
      {LLM_STATE_LABEL[state]}
    </Chip>
  );
}
