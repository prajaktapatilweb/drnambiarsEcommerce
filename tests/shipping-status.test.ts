import { describe, expect, it } from "vitest";
import {
  canTransitionShipmentStatus,
  isFinalShipmentStatus,
  mapCourierStatusToShipmentStatus,
} from "@/lib/shipping/status";

describe("Shipping Status Monotonic State Machine", () => {
  it("maps Shiprocket statuses to normalized internal states", () => {
    expect(mapCourierStatusToShipmentStatus("Picked Up")).toBe("shipped");
    expect(mapCourierStatusToShipmentStatus("In Transit")).toBe("shipped");
    expect(mapCourierStatusToShipmentStatus("Out For Delivery")).toBe("out_for_delivery");
    expect(mapCourierStatusToShipmentStatus("Delivered")).toBe("delivered");
    expect(mapCourierStatusToShipmentStatus("Cancelled")).toBe("cancelled");
    expect(mapCourierStatusToShipmentStatus("RTO Delivered")).toBe("returned");
    expect(mapCourierStatusToShipmentStatus("DELIVERED", 7)).toBe("delivered");
  });

  it("progresses monotonically forward", () => {
    expect(canTransitionShipmentStatus("packed", "shipped")).toBe(true);
    expect(canTransitionShipmentStatus("shipped", "out_for_delivery")).toBe(true);
    expect(canTransitionShipmentStatus("out_for_delivery", "delivered")).toBe(true);
  });

  it("never regresses a final state on out-of-order courier events", () => {
    expect(isFinalShipmentStatus("delivered")).toBe(true);
    expect(isFinalShipmentStatus("cancelled")).toBe(true);
    expect(isFinalShipmentStatus("returned")).toBe(true);

    expect(canTransitionShipmentStatus("delivered", "out_for_delivery")).toBe(false);
    expect(canTransitionShipmentStatus("delivered", "shipped")).toBe(false);
    expect(canTransitionShipmentStatus("delivered", "packed")).toBe(false);
    expect(canTransitionShipmentStatus("cancelled", "shipped")).toBe(false);
    expect(canTransitionShipmentStatus("returned", "delivered")).toBe(false);
  });
});
