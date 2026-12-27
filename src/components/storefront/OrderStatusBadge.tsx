import type { DisplayOrderStatus } from "@/lib/orders";

const STATUS_META: Record<
  DisplayOrderStatus,
  { label: string; className: string }
> = {
  awaiting_payment: {
    label: "Awaiting Payment",
    className: "bg-amber-100 text-amber-900",
  },
  paid: {
    label: "Paid",
    className: "bg-emerald-100 text-emerald-900",
  },
  packed: {
    label: "Packed",
    className: "bg-sky-100 text-sky-900",
  },
  shipped: {
    label: "Shipped",
    className: "bg-indigo-100 text-indigo-900",
  },
  out_for_delivery: {
    label: "Out for Delivery",
    className: "bg-violet-100 text-violet-900",
  },
  delivered: {
    label: "Delivered",
    className: "bg-emerald-800 text-white",
  },
  cancelled: {
    label: "Cancelled",
    className: "bg-red-100 text-red-900",
  },
  returned: {
    label: "Returned",
    className: "bg-orange-100 text-orange-900",
  },
  refunded: {
    label: "Refunded",
    className: "bg-stone-200 text-stone-900",
  },
};

export function OrderStatusBadge({ status }: { status: DisplayOrderStatus }) {
  const meta = STATUS_META[status] ?? {
    label: status,
    className: "bg-stone-100 text-stone-800",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}
