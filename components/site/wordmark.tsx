/**
 * The OSHunt wordmark in two tones: OS in the accent colour, Hunt in the text colour. Same weight, no gap, so it still reads as one
 * word when the colours are lost (print, a screenshot, forced colours). Size it from outside with className. The navbar, the footer and
 * the login pages should all use this one component so they cannot drift apart. The share image (app/opengraph-image.tsx) draws the
 * same letters as outlines.
 */
export default function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`font-bold tracking-[-0.02em] text-[var(--os-fg,#ededed)] ${className}`}>
      <span className="text-[var(--os-ac,#a8ff3e)]">OS</span>Hunt
    </span>
  )
}