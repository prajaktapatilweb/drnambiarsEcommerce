import type { RouterConfigData } from "@/types/routes";

type RoleInput = string | readonly string[] | null | undefined;

function toRoleArray(input: RoleInput): string[] {
  if (!input) {
    return [];
  }
  if (typeof input === "string") {
    const trimmed = input.trim();
    return trimmed.length > 0 ? [trimmed] : [];
  }
  return input.map((r) => r.trim()).filter((r) => r.length > 0);
}

/**
 * Checks whether a user's role(s) satisfy a route's `permittedRole`.
 * Empty/undefined `routeRole` means accessible to any authenticated user.
 */
export function checkPermission(
  routeRole: RoleInput,
  userRole: RoleInput
): boolean {
  const permittedRoles = toRoleArray(routeRole);
  if (permittedRoles.length === 0) {
    return true;
  }

  const userRoles = toRoleArray(userRole);
  if (userRoles.length === 0) {
    return false;
  }

  return permittedRoles.some((role) => userRoles.includes(role));
}

function normalizePath(path: string): string {
  if (!path) return "/";
  const trimmed = path.trim();
  if (trimmed === "/") return "/";
  return trimmed.endsWith("/") ? trimmed.slice(0, -1) : trimmed;
}

/**
 * Returns true if `pathname` matches `url` exactly, or (when not `exact`)
 * starts with `url + "/"` for nested/detail sub-routes.
 */
export function isRouteActive(
  pathname: string,
  url: string | undefined,
  exact?: boolean
): boolean {
  if (!url) return false;
  const current = normalizePath(pathname);
  const target = normalizePath(url);

  if (current === target) {
    return true;
  }

  if (exact || target === "/") {
    return false;
  }

  return current.startsWith(`${target}/`);
}

/**
 * Returns true if any descendant item under `node` is active for `pathname`.
 */
export function hasActiveDescendant(
  node: RouterConfigData,
  pathname: string
): boolean {
  if (!node.children || node.children.length === 0) {
    return false;
  }

  return node.children.some(
    (child) =>
      isRouteActive(pathname, child.url, child.exact) ||
      hasActiveDescendant(child, pathname)
  );
}

/**
 * Recursively searches `routes` for an exact URL match, falling back to the
 * longest prefix match (`pathname.startsWith(item.url + "/")`) so dynamic
 * sub-routes (e.g. `/admin/orders/ORD-123`) inherit their parent's role guard.
 */
export function findRouteConfigItem(
  routes: readonly RouterConfigData[],
  pathname: string
): RouterConfigData | null {
  const current = normalizePath(pathname);
  let bestPrefixMatch: RouterConfigData | null = null;
  let bestPrefixLength = -1;

  function visit(nodes: readonly RouterConfigData[]): RouterConfigData | null {
    for (const node of nodes) {
      if (node.url) {
        const target = normalizePath(node.url);
        if (current === target) {
          return node;
        }
        if (
          target !== "/" &&
          current.startsWith(`${target}/`) &&
          target.length > bestPrefixLength
        ) {
          bestPrefixMatch = node;
          bestPrefixLength = target.length;
        }
      }

      if (node.children && node.children.length > 0) {
        const exactChild = visit(node.children);
        if (exactChild) {
          return exactChild;
        }
      }
    }
    return null;
  }

  const exactMatch = visit(routes);
  return exactMatch ?? bestPrefixMatch;
}

/**
 * Recursively filters routes for `userRole`, removing any `group` or `collapse`
 * node with zero visible children and collapsing redundant dividers.
 */
export function filterRoutesByRole(
  routes: readonly RouterConfigData[],
  userRole: RoleInput
): RouterConfigData[] {
  const filtered: RouterConfigData[] = [];

  for (const node of routes) {
    if (node.type === "divider") {
      filtered.push(node);
      continue;
    }

    if (!checkPermission(node.permittedRole, userRole)) {
      continue;
    }

    if (node.type === "group" || node.type === "collapse") {
      const visibleChildren = node.children
        ? filterRoutesByRole(node.children, userRole)
        : [];
      const hasContent = visibleChildren.some((c) => c.type !== "divider");
      if (!hasContent) {
        continue;
      }
      filtered.push({
        ...node,
        children: visibleChildren,
      });
      continue;
    }

    filtered.push(node);
  }

  // Trim leading, trailing, and consecutive dividers.
  const cleaned: RouterConfigData[] = [];
  for (const item of filtered) {
    if (item.type === "divider") {
      if (cleaned.length === 0 || cleaned[cleaned.length - 1]?.type === "divider") {
        continue;
      }
    }
    cleaned.push(item);
  }
  while (cleaned.length > 0 && cleaned[cleaned.length - 1]?.type === "divider") {
    cleaned.pop();
  }

  return cleaned;
}

/**
 * Flattens visible leaf `item` routes (useful for overview quick-link cards).
 */
export function collectVisibleLeafItems(
  routes: readonly RouterConfigData[],
  userRole: RoleInput
): RouterConfigData[] {
  const visibleTree = filterRoutesByRole(routes, userRole);
  const leaves: RouterConfigData[] = [];

  function walk(nodes: readonly RouterConfigData[]) {
    for (const node of nodes) {
      if (node.type === "item" && node.url) {
        leaves.push(node);
      } else if (node.children) {
        walk(node.children);
      }
    }
  }

  walk(visibleTree);
  return leaves;
}
