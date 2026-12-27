import type { ReactNode } from "react";
import { AnalyticsConsentBanner } from "@/components/storefront/AnalyticsConsentBanner";
import { PageTransition } from "@/components/storefront/PageTransition";
import { StoreFooter } from "@/components/storefront/StoreFooter";
import { StoreHeader } from "@/components/storefront/StoreHeader";

export default function StorefrontLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-[#faf9f6] text-stone-900">
      <StoreHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <PageTransition>{children}</PageTransition>
      </main>
      <StoreFooter />
      <AnalyticsConsentBanner />
    </div>
  );
}
