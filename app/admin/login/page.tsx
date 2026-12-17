import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/login-form";
import { ADMIN_PATHS } from "@/components/lib/admin/contract";
import { hasKnock, isAdmin } from "@/components/lib/admin/session";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const localDevBypass = process.env.NODE_ENV !== "production";
  return (localDevBypass || (await hasKnock())) ? { title: "Sign in | OSHunt admin", robots: { index: false, follow: false } } : {};
}

/**
 * Only reachable right after the footer heart was clicked (the 10-minute knock cookie). Everyone else gets the
 * normal 404, so the page does not exist for them. Already signed in? Straight to the dashboard.
 * Development mode mirrors the middleware bypass, making local admin testing possible without a knock cookie.
 */
export default async function AdminLoginPage() {
  if (await isAdmin()) redirect(ADMIN_PATHS.home);
  const localDevBypass = process.env.NODE_ENV !== "production";
  if (!localDevBypass && !(await hasKnock())) notFound();
  return <LoginForm />;
}
