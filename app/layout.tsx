import type { Metadata, Viewport } from "next";
import "./globals.css";
import SessionWrapper from "@/components/SessionWrapper";
import ConditionalFooter from "@/components/ui/ConditionalFooter";
import { auth } from "@/components/lib/auth";
import { SITE_URL } from "@/components/site/config";

export const dynamic = "force-dynamic";

// Note: removed `next/font/google` import to avoid remote fetch during build in offline environments.
// The app falls back to system fonts defined in `globals.css`.

export const metadata: Metadata = {
  // Without this, the share image link points to localhost instead of the live site.
  metadataBase: new URL(SITE_URL),
  title: "OSHunt — Find bugs. Fix them. Get known.",
  description: "AI-powered open source contribution platform",
  icons: {
    icon: "/favicon.png"
  },
};

export const viewport: Viewport = {
  // Colour of the phone browser's own bar, the same as the page background.
  themeColor: "#090909",
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await auth();

  return (
    <html lang="en">
      <body>
        <SessionWrapper session={session}>
          <ConditionalFooter>{children}</ConditionalFooter>
        </SessionWrapper>
      </body>
    </html>
  );
}