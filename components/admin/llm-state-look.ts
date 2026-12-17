import { Ban, CircleCheck, CircleDot, CirclePause, Gauge, KeyRound, PowerOff, TriangleAlert, Unlink, Wrench, type LucideIcon } from "lucide-react";
import type { LlmState } from "@/components/lib/admin/contract";
import type { Tone } from "./kit";

// The look of each LLM state. It lives apart from llm-state.tsx on purpose: a file that exports components may export only
// components, or Fast Refresh reloads the whole page on every edit instead of keeping state (react-doctor/only-export-components).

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