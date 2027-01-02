import { auth } from "@/components/lib/auth";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function HuntLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();

  // Send unauthenticated users to sign-up and preserve their destination.
  if (!session?.user?.id) {
    // Debug: log session shape when redirecting so we can diagnose loops
    // without exposing sensitive tokens in production logs.
    try {
       
      console.debug("HuntLayout: redirecting unauthenticated; session=", {
        user: session?.user ? { id: session.user.id ?? null, email: session.user.email ?? null, name: session.user.name ?? null } : null,
      });
    } catch {
      // ignore logging failures
    }

    redirect(`/signin?callbackUrl=${encodeURIComponent("/hunt")}`);
  }

  // No onboarding gate is required anymore. Authenticated users can proceed
  // directly to the app experience.
  return <>{children}</>;
}