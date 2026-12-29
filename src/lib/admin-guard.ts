import type { NextRequest } from "next/server";
import { requireRole, type GuardResult } from "./rbac";
import {
  ALL_STAFF_ROLES,
  CATALOG_EDITOR_ROLES,
  ORDER_ADMIN_ROLES,
  STORE_ADMIN_ROLES,
  SUPER_ADMIN_ONLY,
} from "./roles";

export {
  ALL_STAFF_ROLES,
  CATALOG_EDITOR_ROLES,
  ORDER_ADMIN_ROLES,
  STORE_ADMIN_ROLES,
  SUPER_ADMIN_ONLY,
};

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
