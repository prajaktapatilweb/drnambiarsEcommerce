export const USER_ROLES = [
  "super_admin",
  "store_admin",
  "catalog_manager",
  "order_shipping_staff",
  "finance_refund_staff",
  "support_staff",
  "customer",
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const STAFF_ROLES: ReadonlySet<UserRole> = new Set<UserRole>([
  "super_admin",
  "store_admin",
  "catalog_manager",
  "order_shipping_staff",
  "finance_refund_staff",
  "support_staff",
]);

export function isStaffRole(role: UserRole): boolean {
  return STAFF_ROLES.has(role);
}

export const ALL_STAFF_ROLES: readonly UserRole[] = [
  "super_admin",
  "store_admin",
  "catalog_manager",
  "order_shipping_staff",
  "finance_refund_staff",
  "support_staff",
];

export const ORDER_ADMIN_ROLES: readonly UserRole[] = [
  "super_admin",
  "store_admin",
  "order_shipping_staff",
  "finance_refund_staff",
  "support_staff",
];

export const CATALOG_EDITOR_ROLES: readonly UserRole[] = [
  "super_admin",
  "store_admin",
  "catalog_manager",
];

export const STORE_ADMIN_ROLES: readonly UserRole[] = [
  "super_admin",
  "store_admin",
];

export const SUPER_ADMIN_ONLY: readonly UserRole[] = ["super_admin"];

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: "Super Admin",
  store_admin: "Store Admin",
  catalog_manager: "Catalog Manager",
  order_shipping_staff: "Order / Shipping Staff",
  finance_refund_staff: "Finance / Refund Staff",
  support_staff: "Support Staff",
  customer: "Customer",
};
