import type { ShipmentStatus } from "@/models/Shipment";

const FORWARD_RANK: Record<ShipmentStatus, number> = {
  packed: 1,
  shipped: 2,
  out_for_delivery: 3,
  delivered: 4,
  cancelled: 100,
  returned: 100,
};

const FINAL_STATUSES: ReadonlySet<ShipmentStatus> = new Set([
  "delivered",
  "cancelled",
  "returned",
]);

export function isFinalShipmentStatus(status: ShipmentStatus): boolean {
  return FINAL_STATUSES.has(status);
}

/**
 * Enforces monotonic shipment status progression:
 *   packed -> shipped -> out_for_delivery -> delivered
 * Never regresses a final state (delivered, cancelled, returned) on out-of-order events.
 * Allows returned after delivered only for explicit return-received events.
 */
export function canTransitionShipmentStatus(
  current: ShipmentStatus,
  next: ShipmentStatus
): boolean {
  if (current === next) {
    return false;
  }

  // Final states never regress to earlier forward states.
  if (current === "cancelled" || current === "returned") {
    return false;
  }
  if (current === "delivered") {
    return next === "returned";
  }

  // Cancellation is only allowed before final delivery/return (packed/shipped/out_for_delivery).
  if (next === "cancelled") {
    return true;
  }

  // Return can be recorded if a courier sends RTO/returned after ship.
  if (next === "returned") {
    return current === "shipped" || current === "out_for_delivery";
  }

  return FORWARD_RANK[next] > FORWARD_RANK[current];
}

/**
 * Maps provider/Shiprocket status strings to normalized internal ShipmentStatus values.
 * Returns null for non-milestone/informational scans (e.g. manifest generated) so they
 * do not cause unintended state changes.
 */
export function mapCourierStatusToShipmentStatus(
  rawStatus: string | null | undefined,
  statusId?: number | null
): ShipmentStatus | null {
  const normalized = (rawStatus ?? "").trim().toLowerCase();

  // Numeric Shiprocket status IDs (common reference codes)
  if (typeof statusId === "number") {
    if (statusId === 7) return "delivered";
    if (statusId === 17) return "out_for_delivery";
    if (statusId === 8) return "cancelled";
    if (statusId === 9 || statusId === 10 || statusId === 14 || statusId === 15) {
      return "returned";
    }
    if (statusId === 6 || statusId === 18 || statusId === 19 || statusId === 20 || statusId === 42) {
      return "shipped";
    }
  }

  if (!normalized) {
    return null;
  }

  if (
    normalized.includes("delivered") &&
    !normalized.includes("undelivered") &&
    !normalized.includes("rto")
  ) {
    return "delivered";
  }

  if (
    normalized.includes("out for delivery") ||
    normalized.includes("out_for_delivery") ||
    normalized === "ofd"
  ) {
    return "out_for_delivery";
  }

  if (
    normalized.includes("rto delivered") ||
    normalized.includes("rto_delivered") ||
    normalized.includes("rto initiated") ||
    normalized.includes("returned") ||
    normalized.includes("return received")
  ) {
    return "returned";
  }

  if (normalized.includes("cancel")) {
    return "cancelled";
  }

  if (
    normalized.includes("picked up") ||
    normalized.includes("picked_up") ||
    normalized.includes("pickup done") ||
    normalized.includes("in transit") ||
    normalized.includes("in_transit") ||
    normalized.includes("shipped") ||
    normalized.includes("reached at destination") ||
    normalized.includes("dispatched")
  ) {
    return "shipped";
  }

  if (
    normalized.includes("awb assigned") ||
    normalized.includes("ready to ship") ||
    normalized.includes("pickup scheduled") ||
    normalized.includes("packed")
  ) {
    return "packed";
  }

  return null;
}
