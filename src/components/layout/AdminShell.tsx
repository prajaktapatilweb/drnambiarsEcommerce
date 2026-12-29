"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ForbiddenView } from "@/components/auth/ForbiddenView";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { signOutFirebaseClient } from "@/lib/firebase-client";
import { ROLE_LABELS, type UserRole } from "@/lib/roles";
import { checkPermission, findRouteConfigItem } from "@/lib/routeHelper";
import { routesConfig } from "@/routes/routeConfig";

export interface ShellUser {
  name: string;
  email: string;
  role: UserRole;
}

interface AdminShellProps {
  user: ShellUser;
  children: ReactNode;
}

export function AdminShell({ user, children }: AdminShellProps) {
  const pathname = usePathname() || "/admin";
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const matchedRoute = findRouteConfigItem(routesConfig, pathname);
  const isPermitted = checkPermission(matchedRoute?.permittedRole, user.role);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    setMobileOpen(false);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Proceed to clear client state regardless.
    }
    await signOutFirebaseClient().catch(() => {});
    setSigningOut(false);
    router.push("/");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900">
      <AppSidebar
        routes={routesConfig}
        userRole={user.role}
        userName={user.name}
        userEmail={user.email}
        mobileOpen={mobileOpen}
        signingOut={signingOut}
        onCloseMobile={() => setMobileOpen(false)}
        onSignOut={handleSignOut}
      />

      <div className="flex min-h-screen flex-col lg:pl-64">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-stone-200 bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-md p-1.5 text-stone-700 hover:bg-stone-100 lg:hidden"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <h2 className="truncate text-sm font-semibold text-stone-900">
              {matchedRoute?.title ?? "Admin Workspace"}
            </h2>
          </div>

          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-900">
            {ROLE_LABELS[user.role]}
          </span>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
          {isPermitted ? (
            children
          ) : (
            <ForbiddenView userRole={user.role} requestedPath={pathname} />
          )}
        </main>
      </div>
    </div>
  );
}
