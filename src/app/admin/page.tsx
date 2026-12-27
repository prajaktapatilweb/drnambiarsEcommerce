import Link from "next/link";

const sections = [
  {
    href: "/admin/categories",
    title: "Categories",
    desc: "Organize Ayurvedic oils and teas with Valkey cache invalidation.",
  },
  {
    href: "/admin/products",
    title: "Products & Workflow",
    desc: "Manage dynamic compliance fields, paise pricing, WebP image uploads, and draft → approved → published workflow.",
  },
  {
    href: "/admin/batches",
    title: "Batches & Stock",
    desc: "Track batch numbers, manufacturing/expiry dates, stock quantities, and low-stock thresholds.",
  },
  {
    href: "/admin/coupons",
    title: "Coupons",
    desc: "Create flat (paise) or percent coupon codes with dates and usage limits.",
  },
  {
    href: "/admin/delivery-charges",
    title: "Delivery Charges",
    desc: "Configure zone/state/pincode delivery fees in integer paise and free-delivery thresholds.",
  },
];

export default function AdminOverviewPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Catalog Administration</h1>
        <p className="mt-1 text-sm text-stone-600">
          Phase 2B backend &amp; CRUD workspace. All admin routes currently use a dev-only guard stub
          and fail closed in production until Phase 3 RBAC is implemented.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {sections.map((section) => (
          <Link
            key={section.href}
            href={section.href}
            className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs transition hover:border-emerald-600"
          >
            <h2 className="text-base font-semibold text-stone-900">{section.title}</h2>
            <p className="mt-1.5 text-sm text-stone-600">{section.desc}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
