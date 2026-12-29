import Link from "next/link";
import { redirect } from "next/navigation";
import { ROLE_LABELS } from "@/lib/roles";
import { collectVisibleLeafItems } from "@/lib/routeHelper";
import { getCurrentSession } from "@/lib/session";
import { routesConfig } from "@/routes/routeConfig";

const ROUTE_DESCRIPTIONS: Record<string, string> = {
  "/admin/products":
    "Add and edit products, dynamic compliance fields, paise pricing, WebP images, and draft → approved → published workflow.",
  "/admin/categories":
    "Organize Ayurvedic oils and teas with Valkey cache invalidation.",
  "/admin/batches":
    "Track batch numbers, manufacturing/expiry dates, stock quantities, and low-stock thresholds.",
  "/admin/orders":
    "Review customer orders, shipments, cancellations, and fulfilment status.",
  "/admin/coupons":
    "Create flat (paise) or percent coupon codes with dates and usage limits.",
  "/admin/delivery-charges":
    "Configure zone/state/pincode delivery fees in integer paise and free-delivery thresholds.",
  "/admin/staff":
    "Assign verified Google staff accounts to RBAC roles and revoke access.",
};

export default async function AdminOverviewPage() {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login?next=/admin");
  }

  const visibleAdminCards = collectVisibleLeafItems(routesConfig, session.role).filter(
    (item) => item.url && item.url.startsWith("/admin/")
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-stone-950">
          Dashboard
        </h1>
        <p className="mt-1 text-sm text-stone-600">
          Signed in as{" "}
          <span className="font-medium text-stone-900">
            {ROLE_LABELS[session.role]}
          </span>
          . Only sections permitted for your role are shown below and in the sidebar.
        </p>
      </div>

      {visibleAdminCards.length === 0 ? (
        <div className="rounded-xl border border-stone-200 bg-white p-6 text-sm text-stone-600">
          No administrative modules are assigned to your role.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleAdminCards.map((item) => {
            const href = item.url ?? "/admin";
            return (
              <Link
                key={item.id}
                href={href}
                className="group rounded-xl border border-stone-200 bg-white p-5 shadow-xs transition hover:border-emerald-700 hover:shadow-sm"
              >
                <div className="mb-2 flex items-center gap-2 text-emerald-800">
                  {item.icon}
                  <h2 className="text-base font-semibold text-stone-900 group-hover:text-emerald-900">
                    {item.title}
                  </h2>
                </div>
                <p className="text-sm text-stone-600">
                  {ROUTE_DESCRIPTIONS[href] ?? `Open ${item.title}.`}
                </p>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
