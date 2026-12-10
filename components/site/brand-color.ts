/**
 * Marks keep the colour their brand uses. The few that would sink into the dark page are lifted: black, white and grey marks
 * (Next.js, Express) have no hue to keep, so they are drawn in the page's light grey; a dark colour (Elixir's purple) keeps
 * its hue and is lightened until it reads.
 */
export function visibleColor(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  if (!m) return hex
  const n = parseInt(m[1], 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
  if (luma >= 70) return hex
  if (Math.max(r, g, b) - Math.min(r, g, b) < 24) return "#c6c6c6"
  const t = (110 - luma) / (255 - luma)
  const lift = (c: number) => Math.round(c + (255 - c) * t)
  return `#${[lift(r), lift(g), lift(b)].map((c) => c.toString(16).padStart(2, "0")).join("")}`
}
