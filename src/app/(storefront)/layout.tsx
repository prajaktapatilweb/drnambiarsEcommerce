import type { ReactNode } from "react";
import { AnalyticsConsentBanner } from "@/components/storefront/AnalyticsConsentBanner";
import { PageTransition } from "@/components/storefront/PageTransition";
import { StoreFooter } from "@/components/storefront/StoreFooter";
import { StoreHeader, type HeaderUser } from "@/components/storefront/StoreHeader";
import { getCurrentSession } from "@/lib/session";
import { isStaffRole } from "@/models";

export default async function StorefrontLayout({
  children,
}: {
  children: ReactNode;
}) {
  let headerUser: HeaderUser | null = null;
  try {
    const session = await getCurrentSession();
    if (session) {
      headerUser = {
        name: session.name,
        email: session.email,
        isStaff: isStaffRole(session.role),
      };
    }
  } catch {
    headerUser = null;
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#faf9f6] text-stone-900">
      <StoreHeader user={headerUser} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <PageTransition>{children}</PageTransition>
      </main>
      <StoreFooter />
      <AnalyticsConsentBanner />
    </div>
  );
}
