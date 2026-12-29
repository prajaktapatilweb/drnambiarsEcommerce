import {
  ALL_STAFF_ROLES,
  CATALOG_EDITOR_ROLES,
  ORDER_ADMIN_ROLES,
  STORE_ADMIN_ROLES,
  SUPER_ADMIN_ONLY,
} from "@/lib/roles";
import type { RouterConfigData } from "@/types/routes";

/**
 * Declarative Role-Based Route & Sidebar Configuration (single source of truth).
 *
 * Top-level navigation sections:
 * 1. Overview             — Admin dashboard summary (all staff roles)
 * 2. Catalog              — Categories, Products (incl. Add Product), Batches & Stock
 * 3. Orders & Fulfilment  — Orders list & order detail pages
 * 4. Pricing & Shipping   — Coupons and Delivery Charges
 * 5. Administration       — Staff & Role assignment (Super Admin only)
 * 6. My Account           — Shared authenticated routes (Profile & Privacy, My Orders)
 *
 * NOTE: Sidebar filtering and layout guards are UX layers only.
 * Real deny-by-default authorization is enforced on every server API route.
 */
export const routesConfig: RouterConfigData[] = [
  {
    id: "overview-group",
    title: "Overview",
    type: "group",
    permittedRole: ALL_STAFF_ROLES,
    children: [
      {
        id: "admin-overview",
        title: "Dashboard",
        type: "item",
        url: "/admin",
        exact: true,
        permittedRole: ALL_STAFF_ROLES,
        icon: (
          <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <rect x="3" y="3" width="7" height="7" rx="1.5" />
            <rect x="14" y="3" width="7" height="7" rx="1.5" />
            <rect x="3" y="14" width="7" height="7" rx="1.5" />
            <rect x="14" y="14" width="7" height="7" rx="1.5" />
          </svg>
        ),
      },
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
        icon: (
          <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" />
          </svg>
        ),
        children: [
          {
            id: "admin-products",
            title: "Products",
            type: "item",
            url: "/admin/products",
            exact: true,
            permittedRole: CATALOG_EDITOR_ROLES,
            icon: (
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5m8.25 3v6.75m0-6.75h4.5m-4.5 0h-4.5" />
              </svg>
            ),
          },
          {
            id: "admin-products-add",
            title: "Add Product",
            type: "item",
            url: "/admin/products/add",
            permittedRole: CATALOG_EDITOR_ROLES,
            icon: (
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
            ),
          },
          {
            id: "admin-categories",
            title: "Categories",
            type: "item",
            url: "/admin/categories",
            permittedRole: CATALOG_EDITOR_ROLES,
            icon: (
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9.568 3H5.25A2.25 2.25 0 003 5.25v4.318c0 .597.237 1.17.659 1.591l9.581 9.581c.699.699 1.78.872 2.607.33a18.095 18.095 0 005.223-5.223c.542-.827.369-1.908-.33-2.607L11.16 3.66A2.25 2.25 0 009.568 3z" />
              </svg>
            ),
          },
          {
            id: "admin-batches",
            title: "Batches & Stock",
            type: "item",
            url: "/admin/batches",
            permittedRole: CATALOG_EDITOR_ROLES,
            icon: (
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6.429 9.75L2.25 12l4.179 2.25m0-4.5l5.571 3 5.571-3m-11.142 0L2.25 7.5 12 2.25l9.75 5.25-4.179 2.25m0 0L21.75 12l-4.179 2.25m0 0l4.179 2.25L12 21.75 2.25 16.5l4.179-2.25m11.142 0l-5.571 3-5.571-3" />
              </svg>
            ),
          },
        ],
      },
    ],
  },
  {
    id: "orders-group",
    title: "Orders & Fulfilment",
    type: "group",
    permittedRole: ORDER_ADMIN_ROLES,
    children: [
      {
        id: "admin-orders",
        title: "Orders",
        type: "item",
        url: "/admin/orders",
        permittedRole: ORDER_ADMIN_ROLES,
        icon: (
          <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007z" />
          </svg>
        ),
      },
    ],
  },
  {
    id: "pricing-group",
    title: "Pricing & Shipping",
    type: "group",
    permittedRole: STORE_ADMIN_ROLES,
    children: [
      {
        id: "admin-coupons",
        title: "Coupons",
        type: "item",
        url: "/admin/coupons",
        permittedRole: STORE_ADMIN_ROLES,
        icon: (
          <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 6v.75m0 3v.75m0 3v.75m0 3V18m-9-5.25h5.25M7.5 15h3M3.375 5.25c-.621 0-1.125.504-1.125 1.125v3.026a2.999 2.999 0 010 5.198v3.026c0 .621.504 1.125 1.125 1.125h17.25c.621 0 1.125-.504 1.125-1.125v-3.026a2.999 2.999 0 010-5.198V6.375c0-.621-.504-1.125-1.125-1.125H3.375z" />
          </svg>
        ),
      },
      {
        id: "admin-delivery-charges",
        title: "Delivery Charges",
        type: "item",
        url: "/admin/delivery-charges",
        permittedRole: STORE_ADMIN_ROLES,
        icon: (
          <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 18.75a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 01-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 00-3.213-9.193 2.056 2.056 0 00-1.58-.86H14.25M16.5 18.75h-2.25m0-11.177v-.958c0-.568-.422-1.048-.987-1.106a48.554 48.554 0 00-10.026 0 1.106 1.106 0 00-.987 1.106v7.635m12-6.677v6.677m0 4.5v-4.5m0 0h-12" />
          </svg>
        ),
      },
    ],
  },
  {
    id: "admin-system-group",
    title: "Administration",
    type: "group",
    permittedRole: SUPER_ADMIN_ONLY,
    children: [
      {
        id: "admin-staff",
        title: "Staff & Roles",
        type: "item",
        url: "/admin/staff",
        permittedRole: SUPER_ADMIN_ONLY,
        icon: (
          <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z" />
          </svg>
        ),
      },
    ],
  },
  {
    id: "account-divider",
    title: "",
    type: "divider",
  },
  {
    id: "account-group",
    title: "My Account",
    type: "group",
    children: [
      {
        id: "account-profile",
        title: "Profile & Privacy",
        type: "item",
        url: "/account",
        exact: true,
        icon: (
          <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
          </svg>
        ),
      },
      {
        id: "account-orders",
        title: "My Orders",
        type: "item",
        url: "/account/orders",
        icon: (
          <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25z" />
          </svg>
        ),
      },
    ],
  },
];
