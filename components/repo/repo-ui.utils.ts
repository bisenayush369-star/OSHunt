export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ")
}

/** The accent used across the Trending UI. */
export const ACCENT = "#a8ff3e"

export const ACTION_BUTTON = cx(
  "gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-3 text-[13px] font-medium text-[#c4c4c4] shadow-none has-[>svg]:px-3",
  "transition-[color,background-color,border-color,transform,scale] duration-200 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100",
  "hover:border-[#a8ff3e]/35 hover:bg-[#a8ff3e]/[0.07] hover:text-[#a8ff3e]",
  "data-[state=open]:border-[#a8ff3e]/40 data-[state=open]:bg-[#a8ff3e]/[0.07] data-[state=open]:text-[#a8ff3e]",
  "focus-visible:border-[#a8ff3e]/70 focus-visible:ring-2 focus-visible:ring-[#a8ff3e]/60 focus-visible:ring-offset-0",
)

/** Height of the card's action buttons: 44px tap target on phones, a compact 36px from `sm` up. */
export const ACTION_SIZE = "h-11 sm:h-9"

// ─── colour helpers ──────────────────────────────────────────────────────────────────────────────────
// Language colours come from an icon library and can be #rrggbb, #rgb, rgb(...) or something else entirely, and
// the card is near-black, so a brand colour has to be checked against what it will actually sit on.
export type RGB = [number, number, number]

/** The card's background (`bg-[#0a0a0a]`). */
export const CARD_BG: RGB = [10, 10, 10]

/** "#rrggbb" for #rrggbb, #rgb and rgb()/rgba() inputs; null for anything else (names, hsl, var()…). */
export function toHex(color: string | undefined): string | null {
  const c = (color ?? "").trim()
  if (/^#[0-9a-f]{6}$/i.test(c)) return c.toLowerCase()
  if (/^#[0-9a-f]{3}$/i.test(c)) return `#${[...c.slice(1)].map(ch => ch + ch).join("")}`.toLowerCase()
  const rgb = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/i.exec(c)
  if (rgb) return rgbToHex([Number(rgb[1]), Number(rgb[2]), Number(rgb[3])])
  return null
}

export const hexToRgb = (hex: string): RGB => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as RGB

export const rgbToHex = (rgb: RGB): string =>
  `#${rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")}`

/** WCAG relative luminance, 0 (black) … 1 (white). */
export function relativeLuminance([r, g, b]: RGB): number {
  const channel = (v: number) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

/** WCAG contrast ratio, 1 … 21. Body text needs 4.5. */
export function contrastRatio(a: RGB, b: RGB): number {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** `from` moved `amount` (0…1) of the way towards `to` — also how a translucent fill looks over its backdrop. */
export const blend = (from: RGB, to: RGB, amount: number): RGB => from.map((v, i) => v + (to[i] - v) * amount) as RGB

/**
 * Lightens `hex` just enough for text in it to reach `minRatio` against `bg` (default: a little over the AA
 * minimum of 4.5, so rounding to whole colour values can't tip it under). Colours that already read well are
 * returned unchanged. The old version only compared against pure black, which missed the faint tint the chip
 * paints behind its own text — TypeScript-blue-ish colours landed at 4.3:1.
 */
export function readableOn(hex: string, bg: RGB = CARD_BG, minRatio = 4.6): string {
  const rgb = hexToRgb(hex)
  for (let step = 0; step <= 20; step++) {
    const candidate = blend(rgb, [255, 255, 255], step / 20)
    if (contrastRatio(candidate, bg) >= minRatio) return rgbToHex(candidate)
  }
  return "#ffffff"
}
