"use client";

import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";

export const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  display: "swap",
});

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