import type { Metadata, Viewport } from "next";
import "./globals.css";
import SessionWrapper from "@/components/SessionWrapper";
import ConditionalFooter from "@/components/ui/ConditionalFooter";
import { auth } from "@/components/lib/auth";
import { SITE_URL } from "@/components/site/config";
import { GITHUB_URL, X_URL } from "@/lib/site-urls";

export const dynamic = "force-dynamic";

// Note: removed `next/font/google` import to avoid remote fetch during build in offline environments.
// The app falls back to system fonts defined in `globals.css`.

export const metadata: Metadata = {
  // Without this, the share image link points to localhost instead of the live site.
  metadataBase: new URL(SITE_URL),
  title: "OSHunt — Find bugs. Fix them. Get known.",
  description: "OSHunt finds open source issues for your stack and explains each repo in plain English.",
  // Tells Google the real address of each page is on SITE_URL, even when it is opened on workers.dev.
  alternates: { canonical: "./" },
};

// Tells Google the name of this website, and that the GitHub repo and X account belong to it.
const siteSchema = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", name: "OSHunt", alternateName: "OS Hunt", url: `${SITE_URL}/` },
    { "@type": "Organization", name: "OSHunt", url: `${SITE_URL}/`, logo: `${SITE_URL}/white.png`, sameAs: [GITHUB_URL, X_URL] },
  ],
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
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(siteSchema) }} />
        <SessionWrapper session={session}>
          <ConditionalFooter>{children}</ConditionalFooter>
        </SessionWrapper>
      </body>
    </html>
  );
}