import type { ShipmentProvider, ShipmentStatus } from "@/models/Shipment";

export type { ShipmentProvider, ShipmentStatus };

export interface ServiceabilityRequest {
  deliveryPincode: string;
  pickupPincode?: string;
  weightGrams?: number;
  cod?: boolean;
}

export interface ServiceabilityCourierOption {
  courierCompanyId: number;
  courierName: string;
  estimatedDeliveryDays: number | null;
  etd: string | null;
  freightChargePaise: number | null;
}

export interface ServiceabilityResult {
  serviceable: boolean;
  provider: ShipmentProvider;
  deliveryPincode: string;
  estimatedDeliveryDays: number | null;
  etd: string | null;
  courierName: string | null;
  availableCouriers: ServiceabilityCourierOption[];
  configured: boolean;
  message?: string;
}

export interface CreateShipmentItem {
  sku: string;
  name: string;
  units: number;
  sellingPricePaise: number;
  hsnCode?: string;
}

export interface CreateShipmentAddress {
  recipient: string;
  phone: string;
  email: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
}

export interface CreateShipmentRequest {
  orderId: string;
  orderNumber: string;
  orderDate: Date;
  items: CreateShipmentItem[];
  subtotalPaise: number;
  weightGrams: number;
  lengthCm: number;
  breadthCm: number;
  heightCm: number;
  shippingAddress: CreateShipmentAddress;
  pickupLocation?: string;
  courierCompanyId?: number;
}

export interface CreateShipmentResult {
  provider: ShipmentProvider;
  shiprocketOrderId: string | null;
  shipmentId: string;
  awbCode: string | null;
  courierName: string | null;
  courierCompanyId: number | null;
  trackingUrl: string | null;
  status: ShipmentStatus;
  rawStatus: string | null;
}

export interface TrackingScanEvent {
  status: ShipmentStatus;
  rawStatus: string;
  activity: string;
  location: string;
  timestamp: Date;
}

export interface TrackingInfo {
  provider: ShipmentProvider;
  awbCode: string;
  status: ShipmentStatus;
  rawStatus: string;
  courierName: string | null;
  trackingUrl: string | null;
  events: TrackingScanEvent[];
}

export interface ParsedCourierWebhookEvent {
  provider: ShipmentProvider;
  eventId: string;
  awbCode: string | null;
  shipmentId: string | null;
  shiprocketOrderId: string | null;
  orderNumber: string | null;
  rawStatus: string;
  mappedStatus: ShipmentStatus | null;
  courierName: string | null;
  trackingUrl: string | null;
  activity: string;
  location: string;
  timestamp: Date;
}

export interface CourierProvider {
  readonly providerName: ShipmentProvider;
  checkServiceability(req: ServiceabilityRequest): Promise<ServiceabilityResult>;
  createShipment(req: CreateShipmentRequest): Promise<CreateShipmentResult>;
  cancelShipment(identifiers: {
    shiprocketOrderId?: string | null;
    awbCode?: string | null;
  }): Promise<{ cancelled: boolean }>;
  getTracking(awbCode: string): Promise<TrackingInfo>;
  parseWebhook(payload: Record<string, unknown>, rawBody: string): ParsedCourierWebhookEvent;
}

export class CourierNotConfiguredError extends Error {
  constructor(message = "Courier provider credentials are not configured.") {
    super(message);
    this.name = "CourierNotConfiguredError";
  }
}

export class CourierApiError extends Error {
  readonly statusCode?: number;

  constructor(message: string, statusCode?: number) {
    super(message);
    this.name = "CourierApiError";
    this.statusCode = statusCode;
  }
}
