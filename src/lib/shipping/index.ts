import { getServerShippingEnv } from "@/lib/env";
import { ShiprocketAdapter } from "./shiprocket";
import type { CourierProvider } from "./types";

let activeCourierProvider: CourierProvider | null = null;

/**
 * Returns the configured CourierProvider adapter (defaults to ShiprocketAdapter).
 * Allows swapping to a direct courier adapter later without changing order logic.
 */
export function getCourierProvider(): CourierProvider {
  if (activeCourierProvider) {
    return activeCourierProvider;
  }

  const env = getServerShippingEnv();
  switch (env.COURIER_PROVIDER) {
    case "shiprocket":
    default:
      activeCourierProvider = new ShiprocketAdapter();
      return activeCourierProvider;
  }
}

export function setCourierProvider(provider: CourierProvider): void {
  activeCourierProvider = provider;
}

export { ShiprocketAdapter } from "./shiprocket";
export {
  canTransitionShipmentStatus,
  isFinalShipmentStatus,
  mapCourierStatusToShipmentStatus,
} from "./status";
export {
  CourierApiError,
  CourierNotConfiguredError,
  type CourierProvider,
  type CreateShipmentAddress,
  type CreateShipmentItem,
  type CreateShipmentRequest,
  type CreateShipmentResult,
  type ParsedCourierWebhookEvent,
  type ServiceabilityCourierOption,
  type ServiceabilityRequest,
  type ServiceabilityResult,
  type ShipmentProvider,
  type ShipmentStatus,
  type TrackingInfo,
  type TrackingScanEvent,
} from "./types";
