"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ROLE_LABELS, type UserRole } from "@/lib/roles";
import {
  filterRoutesByRole,
  hasActiveDescendant,
  isRouteActive,
} from "@/lib/routeHelper";
import type { RouterConfigData } from "@/types/routes";

export interface AppSidebarProps {
  routes: readonly RouterConfigData[];
  userRole: UserRole;
  userName: string;
  userEmail: string;
  mobileOpen: boolean;
  signingOut: boolean;
  onCloseMobile: () => void;
  onSignOut: () => void;
}

function getInitial(name: string, email: string): string {
  const src = name.trim() || email.trim();
  return (src[0] ?? "U").toUpperCase();
}

function collectAutoExpandedIds(
  nodes: readonly RouterConfigData[],
  pathname: string
): string[] {
  const ids: string[] = [];
  for (const node of nodes) {
    if (node.type === "collapse" && hasActiveDescendant(node, pathname)) {
      ids.push(node.id);
    }
    if (node.children) {
      ids.push(...collectAutoExpandedIds(node.children, pathname));
    }
  }
  return ids;
}

interface SidebarNodesProps {
  nodes: readonly RouterConfigData[];
  pathname: string;
  depth: number;
  expandedIds: ReadonlySet<string>;
  onToggleCollapse: (id: string) => void;
  onNavigate: () => void;
}

function SidebarNodes({
  nodes,
  pathname,
  depth,
  expandedIds,
  onToggleCollapse,
  onNavigate,
}: SidebarNodesProps) {
  return (
    <ul className="space-y-1">
      {nodes.map((node) => {
        if (node.type === "divider") {
          return (
            <li key={node.id} aria-hidden="true" className="my-2 border-t border-stone-200" />
          );
        }

        if (node.type === "group") {
          return (
            <li key={node.id} className="pt-3 first:pt-0">
              {node.title && (
                <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                  {node.title}
                </p>
              )}
              {node.children && node.children.length > 0 && (
                <SidebarNodes
                  nodes={node.children}
                  pathname={pathname}
                  depth={depth}
                  expandedIds={expandedIds}
                  onToggleCollapse={onToggleCollapse}
                  onNavigate={onNavigate}
                />
              )}
            </li>
          );
        }

        if (node.type === "collapse") {
          const isOpen = expandedIds.has(node.id);
          const descendantActive = hasActiveDescendant(node, pathname);
          const paddingLeft = depth === 0 ? "pl-3" : "pl-6";

          return (
            <li key={node.id}>
              <button
                type="button"
                onClick={() => onToggleCollapse(node.id)}
                aria-expanded={isOpen}
                className={`flex w-full items-center justify-between gap-2 rounded-lg py-2 pr-3 text-left text-sm font-medium transition ${paddingLeft} ${
                  descendantActive
                    ? "bg-emerald-50/70 text-emerald-950"
                    : "text-stone-700 hover:bg-stone-100 hover:text-stone-950"
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  {node.icon}
                  <span className="truncate">{node.title}</span>
                </span>
                <svg
                  className={`h-4 w-4 shrink-0 text-stone-400 transition-transform ${
                    isOpen ? "rotate-90" : ""
                  }`}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              </button>

              {isOpen && node.children && node.children.length > 0 && (
                <div className="mt-1">
                  <SidebarNodes
                    nodes={node.children}
                    pathname={pathname}
                    depth={depth + 1}
                    expandedIds={expandedIds}
                    onToggleCollapse={onToggleCollapse}
                    onNavigate={onNavigate}
                  />
                </div>
              )}
            </li>
          );
        }

        const active = isRouteActive(pathname, node.url, node.exact);
        const paddingLeft = depth === 0 ? "pl-3" : depth === 1 ? "pl-8" : "pl-11";

        return (
          <li key={node.id}>
            <Link
              href={node.url ?? "#"}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={`flex items-center justify-between gap-2 rounded-lg py-2 pr-3 text-sm font-medium transition ${paddingLeft} ${
                active
                  ? "bg-emerald-800 text-white shadow-xs"
                  : "text-stone-700 hover:bg-stone-100 hover:text-stone-950"
              }`}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                {node.icon}
                <span className="truncate">{node.title}</span>
              </span>
              {typeof node.count === "number" && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    active
                      ? "bg-emerald-700 text-white"
                      : "bg-stone-200 text-stone-700"
                  }`}
                >
                  {node.count}
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function AppSidebar({
  routes,
  userRole,
  userName,
  userEmail,
  mobileOpen,
  signingOut,
  onCloseMobile,
  onSignOut,
}: AppSidebarProps) {
  const pathname = usePathname() || "/admin";

  const visibleRoutes = useMemo(
    () => filterRoutesByRole(routes, userRole),
    [routes, userRole]
  );

  const [manualToggleState, setManualToggleState] = useState<{
    pathname: string;
    overrides: Record<string, boolean>;
  }>({ pathname, overrides: {} });

  const manualToggle = useMemo(
    () =>
      manualToggleState.pathname === pathname ? manualToggleState.overrides : {},
    [manualToggleState, pathname]
  );

  const autoExpandedIds = useMemo(
    () => new Set(collectAutoExpandedIds(visibleRoutes, pathname)),
    [visibleRoutes, pathname]
  );

  const expandedIds = useMemo(() => {
    const next = new Set<string>(autoExpandedIds);
    for (const [id, isOpen] of Object.entries(manualToggle)) {
      if (isOpen) {
        next.add(id);
      } else {
        next.delete(id);
      }
    }
    return next;
  }, [autoExpandedIds, manualToggle]);

  // Close mobile drawer on Escape key.
  useEffect(() => {
    if (!mobileOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onCloseMobile();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  function handleToggleCollapse(id: string) {
    setManualToggleState((prev) => {
      const currentOverrides = prev.pathname === pathname ? prev.overrides : {};
      return {
        pathname,
        overrides: {
          ...currentOverrides,
          [id]: !expandedIds.has(id),
        },
      };
    });
  }

  const sidebarBody = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex h-14 items-center justify-between border-b border-stone-200 px-4">
        <Link
          href="/admin"
          onClick={onCloseMobile}
          className="text-base font-semibold tracking-tight text-emerald-950"
        >
          Dr. Nambiar&apos;s Admin
        </Link>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="rounded-md p-1.5 text-stone-500 hover:bg-stone-100 hover:text-stone-900 lg:hidden"
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Admin sidebar">
        <SidebarNodes
          nodes={visibleRoutes}
          pathname={pathname}
          depth={0}
          expandedIds={expandedIds}
          onToggleCollapse={handleToggleCollapse}
          onNavigate={onCloseMobile}
        />
      </nav>

      <div className="border-t border-stone-200 p-3">
        <div className="mb-2 flex items-center gap-2.5 rounded-lg bg-stone-50 px-2.5 py-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-800 text-xs font-semibold text-white">
            {getInitial(userName, userEmail)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-stone-900">
              {userName || userEmail}
            </p>
            <p className="truncate text-[11px] text-emerald-800">
              {ROLE_LABELS[userRole]}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/"
            onClick={onCloseMobile}
            className="flex-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-center text-xs font-medium text-stone-700 hover:bg-stone-50"
          >
            Storefront
          </Link>
          <button
            type="button"
            disabled={signingOut}
            onClick={onSignOut}
            className="flex-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
          >
            {signingOut ? "Signing out..." : "Sign out"}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop permanent sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-stone-200">
        {sidebarBody}
      </aside>

      {/* Mobile temporary drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation drawer">
          <div
            className="fixed inset-0 bg-stone-950/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-stone-200 shadow-xl">
            {sidebarBody}
          </aside>
        </div>
      )}
    </>
  );
}
