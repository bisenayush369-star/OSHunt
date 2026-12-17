import { LLM_STATE_LABEL, type LlmState } from "@/components/lib/admin/contract";
import { Chip } from "./kit";
import { cx } from "./format";
import { STATE_ICON, STATE_TONE } from "./llm-state-look";

// This file may export only components (Fast Refresh, react-doctor/only-export-components). The tone, icon and dot colour
// of each state live in ./llm-state-look.ts.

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