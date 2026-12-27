"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import Footer from "@/components/ui/footer";
import { BottomNav, BottomNavSpacer } from "@/components/ui/bottom-nav";
import { NAV_LINKS } from "@/components/site/config";
import { NAV_ICONS } from "@/components/site/icons";

const LANDING_NAV_ITEMS = ["/hunt", "/gitlense", "/trending", "/discovery"]
  .map((href) => NAV_LINKS.find((item) => item.href === href))
  .filter((item): item is (typeof NAV_LINKS)[number] => Boolean(item))
  .map((item) => ({
    value: item.href,
    label: item.label,
    href: item.href,
    icon: NAV_ICONS[item.icon],
  }));

export default function ConditionalFooter({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const hiddenRoutes = ["/admin", "/hunt", "/dashboard", "/bookmarks", "/login", "/signin"];
  const hideFooter = hiddenRoutes.some((route) =>
    pathname === route || pathname?.startsWith(`${route}/`)
  );
  const showLandingNav = pathname === "/";

  return (
    <>
      {children}
      {!hideFooter && <Footer />}
      {showLandingNav ? (
        <>
          <BottomNavSpacer />
          <BottomNav
            items={LANDING_NAV_ITEMS}
            value={pathname ?? "/"}
            LinkComponent={Link}
            aria-label="Primary"
          />
        </>
      ) : null}
    </>
  );
}
