"use client";

import { inter, jetbrainsMono, spaceGrotesk } from "./fonts.config";

export function SiteFonts() {
  return (
    <>
      <style jsx global>{`
        :root {
          --font-sans: var(--font-inter), system-ui, sans-serif;
          --font-mono: var(--font-jetbrains-mono), monospace;
          --font-display: var(--font-space-grotesk), var(--font-sans);
        }
      `}</style>
      {inter.variable && <span className={inter.variable} />}
      {jetbrainsMono.variable && <span className={jetbrainsMono.variable} />}
      {spaceGrotesk.variable && <span className={spaceGrotesk.variable} />}
    </>
  );
}