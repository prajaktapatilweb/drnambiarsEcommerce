import type { FulfilmentStatus, OrderStatus, PaymentStatus } from "@/models/Order";

export type DisplayOrderStatus =
  | "awaiting_payment"
  | "paid"
  | "packed"
  | "shipped"
  | "out_for_delivery"
  | "delivered"
  | "cancelled"
  | "returned"
  | "refunded";

export const TIMELINE_STEPS: ReadonlyArray<{
  key: DisplayOrderStatus;
  label: string;
}> = [
  { key: "paid", label: "Paid" },
  { key: "packed", label: "Packed" },
  { key: "shipped", label: "Shipped" },
  { key: "out_for_delivery", label: "Out for Delivery" },
  { key: "delivered", label: "Delivered" },
];

export function getReturnWindowDays(): number {
  const raw = Number.parseInt(process.env.RETURN_WINDOW_DAYS?.trim() || "", 10);
  if (Number.isFinite(raw) && raw >= 1 && raw <= 60) {
    return raw;
  }
  // Draft default pending client-approved return policy copy in docs/QUESTIONS.md.
  return 7;
}

export function deriveDisplayOrderStatus(order: {
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  fulfilmentStatus: FulfilmentStatus;
}): DisplayOrderStatus {
  if (order.orderStatus === "refunded" || order.paymentStatus === "refunded") {
    return "refunded";
  }
  if (order.orderStatus === "returned" || order.fulfilmentStatus === "returned") {
    return "returned";
  }
  if (order.orderStatus === "cancelled" || order.fulfilmentStatus === "cancelled") {
    return "cancelled";
  }
  if (order.orderStatus === "awaiting_payment") {
    return "awaiting_payment";
  }
  if (order.fulfilmentStatus === "delivered") {
    return "delivered";
  }
  if (order.fulfilmentStatus === "out_for_delivery") {
    return "out_for_delivery";
  }
  if (order.fulfilmentStatus === "shipped") {
    return "shipped";
  }
  if (order.fulfilmentStatus === "packed") {
    return "packed";
  }
  return "paid";
}

export function isOrderCancelEligible(order: {
  orderStatus: OrderStatus;
  fulfilmentStatus: FulfilmentStatus;
}): boolean {
  return (
    order.orderStatus === "paid" &&
    (order.fulfilmentStatus === "unfulfilled" ||
      order.fulfilmentStatus === "packed")
  );
}

export function isOrderReturnEligible(params: {
  orderStatus: OrderStatus;
  fulfilmentStatus: FulfilmentStatus;
  deliveredAt: Date | string | null | undefined;
  returnWindowDays?: number;
}): { eligible: boolean; deadlineIso: string | null } {
  if (
    params.orderStatus !== "paid" ||
    params.fulfilmentStatus !== "delivered" ||
    !params.deliveredAt
  ) {
    return { eligible: false, deadlineIso: null };
  }

  const deliveredDate =
    params.deliveredAt instanceof Date
      ? params.deliveredAt
      : new Date(params.deliveredAt);
  if (Number.isNaN(deliveredDate.getTime())) {
    return { eligible: false, deadlineIso: null };
  }

  const windowDays = params.returnWindowDays ?? getReturnWindowDays();
  const deadline = new Date(
    deliveredDate.getTime() + windowDays * 24 * 60 * 60 * 1000
  );
  return {
    eligible: Date.now() <= deadline.getTime(),
    deadlineIso: deadline.toISOString(),
  };
}

export function maskEmail(email: string): string {
  const trimmed = email.trim().toLowerCase();
  const [local, domain] = trimmed.split("@");
  if (!local || !domain) return "***";
  return `${local.slice(0, 2)}***@${domain}`;
}

export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) return "******";
  return `******${digits.slice(-4)}`;
}

export function maskAddressLine(line: string): string {
  if (!line.trim()) return "";
  return "[Masked for support role]";
}
