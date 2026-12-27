import type { NextRequest } from "next/server";
import { requireRole, type GuardResult } from "./rbac";
import type { UserRole } from "@/models/User";

export const CATALOG_EDITOR_ROLES: UserRole[] = [
  "super_admin",
  "store_admin",
  "catalog_manager",
];

export const STORE_ADMIN_ROLES: UserRole[] = ["super_admin", "store_admin"];

export const SUPER_ADMIN_ONLY: UserRole[] = ["super_admin"];

/**
 * Convenience wrapper delegating directly to deny-by-default `requireRole`.
 * All Phase 2B dev stubs have been replaced with real RBAC checks in Phase 3B.
 */
export async function requireCatalogEditor(req: NextRequest): Promise<GuardResult> {
  return requireRole(req, ...CATALOG_EDITOR_ROLES);
}

export async function requireStoreAdmin(req: NextRequest): Promise<GuardResult> {
  return requireRole(req, ...STORE_ADMIN_ROLES);
}

export async function requireSuperAdmin(req: NextRequest): Promise<GuardResult> {
  return requireRole(req, ...SUPER_ADMIN_ONLY);
}
