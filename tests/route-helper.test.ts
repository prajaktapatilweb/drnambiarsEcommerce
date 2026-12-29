import { describe, expect, it } from "vitest";
import {
  checkPermission,
  collectVisibleLeafItems,
  filterRoutesByRole,
  findRouteConfigItem,
  hasActiveDescendant,
  isRouteActive,
} from "@/lib/routeHelper";
import {
  CATALOG_EDITOR_ROLES,
  ORDER_ADMIN_ROLES,
  SUPER_ADMIN_ONLY,
} from "@/lib/roles";
import type { RouterConfigData } from "@/types/routes";

const sampleRoutes: RouterConfigData[] = [
  {
    id: "overview-group",
    title: "Overview",
    type: "group",
    children: [
      { id: "dashboard", title: "Dashboard", type: "item", url: "/admin", exact: true },
    ],
  },
  {
    id: "catalog-group",
    title: "Catalog",
    type: "group",
    permittedRole: CATALOG_EDITOR_ROLES,
    children: [
      {
        id: "catalog-collapse",
        title: "Catalog Management",
        type: "collapse",
        permittedRole: CATALOG_EDITOR_ROLES,
        children: [
          {
            id: "products",
            title: "Products",
            type: "item",
            url: "/admin/products",
            permittedRole: CATALOG_EDITOR_ROLES,
          },
          {
            id: "batches",
            title: "Batches",
            type: "item",
            url: "/admin/batches",
            permittedRole: CATALOG_EDITOR_ROLES,
          },
        ],
      },
    ],
  },
  {
    id: "orders-group",
    title: "Orders",
    type: "group",
    permittedRole: ORDER_ADMIN_ROLES,
    children: [
      {
        id: "orders",
        title: "Orders",
        type: "item",
        url: "/admin/orders",
        permittedRole: ORDER_ADMIN_ROLES,
      },
    ],
  },
  {
    id: "divider-1",
    title: "",
    type: "divider",
  },
  {
    id: "system-group",
    title: "Administration",
    type: "group",
    permittedRole: SUPER_ADMIN_ONLY,
    children: [
      {
        id: "staff",
        title: "Staff",
        type: "item",
        url: "/admin/staff",
        permittedRole: SUPER_ADMIN_ONLY,
      },
    ],
  },
];

describe("checkPermission", () => {
  it("allows any authenticated user when routeRole is undefined or empty", () => {
    expect(checkPermission(undefined, "customer")).toBe(true);
    expect(checkPermission([], "customer")).toBe(true);
    expect(checkPermission("", null)).toBe(true);
  });

  it("denies when userRole is missing for a restricted route", () => {
    expect(checkPermission("super_admin", null)).toBe(false);
    expect(checkPermission(CATALOG_EDITOR_ROLES, undefined)).toBe(false);
  });

  it("matches single role and array role inputs", () => {
    expect(checkPermission("super_admin", "super_admin")).toBe(true);
    expect(checkPermission("super_admin", "catalog_manager")).toBe(false);
    expect(checkPermission(CATALOG_EDITOR_ROLES, "catalog_manager")).toBe(true);
    expect(checkPermission(SUPER_ADMIN_ONLY, ["support_staff", "super_admin"])).toBe(true);
  });
});

describe("isRouteActive & hasActiveDescendant", () => {
  it("respects exact and prefix matching", () => {
    expect(isRouteActive("/admin", "/admin", true)).toBe(true);
    expect(isRouteActive("/admin/products", "/admin", true)).toBe(false);
    expect(isRouteActive("/admin/orders/ORD-100", "/admin/orders")).toBe(true);
    expect(isRouteActive("/admin/orders-archive", "/admin/orders")).toBe(false);
  });

  it("detects active descendants inside collapse nodes", () => {
    const catalogGroup = sampleRoutes[1]!;
    expect(hasActiveDescendant(catalogGroup, "/admin/products")).toBe(true);
    expect(hasActiveDescendant(catalogGroup, "/admin/orders")).toBe(false);
  });
});

describe("findRouteConfigItem", () => {
  it("prefers exact matches over prefixes", () => {
    const match = findRouteConfigItem(sampleRoutes, "/admin");
    expect(match?.id).toBe("dashboard");
  });

  it("falls back to longest prefix match for dynamic sub-routes", () => {
    const match = findRouteConfigItem(sampleRoutes, "/admin/orders/ORD-12345");
    expect(match?.id).toBe("orders");
    expect(match?.permittedRole).toEqual(ORDER_ADMIN_ROLES);
  });

  it("returns null for unknown routes", () => {
    expect(findRouteConfigItem(sampleRoutes, "/unknown/path")).toBeNull();
  });
});

describe("filterRoutesByRole & collectVisibleLeafItems", () => {
  it("hides restricted groups/collapses and trims dangling dividers", () => {
    const catalogVisible = filterRoutesByRole(sampleRoutes, "catalog_manager");
    const ids = catalogVisible.map((r) => r.id);
    expect(ids).toEqual(["overview-group", "catalog-group"]);

    const leafUrls = collectVisibleLeafItems(sampleRoutes, "catalog_manager").map(
      (item) => item.url
    );
    expect(leafUrls).toEqual(["/admin", "/admin/products", "/admin/batches"]);
  });

  it("shows all sections to super_admin", () => {
    const leaves = collectVisibleLeafItems(sampleRoutes, "super_admin").map(
      (item) => item.id
    );
    expect(leaves).toEqual(["dashboard", "products", "batches", "orders", "staff"]);
  });
});
