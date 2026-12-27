import { createHash } from "node:crypto";
import { getServerShippingEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import { executeResilientCall } from "@/lib/resilience";
import { getValkeyClient } from "@/lib/valkey";
import { mapCourierStatusToShipmentStatus } from "./status";
import {
  CourierApiError,
  CourierNotConfiguredError,
  type CourierProvider,
  type CreateShipmentRequest,
  type CreateShipmentResult,
  type ParsedCourierWebhookEvent,
  type ServiceabilityCourierOption,
  type ServiceabilityRequest,
  type ServiceabilityResult,
  type TrackingInfo,
  type TrackingScanEvent,
} from "./types";

const TOKEN_CACHE_KEY = "shipping:shiprocket:bearer_token";
// Shiprocket Bearer tokens expire after 10 days; cache for 9 days so we auto-refresh beforehand.
const TOKEN_CACHE_TTL_SECONDS = 9 * 24 * 60 * 60;
const DEFAULT_TIMEOUT_MS = 10_000;

function formatShiprocketOrderDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

function paiseToInrNumber(paise: number): number {
  return Math.round(paise) / 100;
}

function buildShiprocketTrackingUrl(awbCode: string | null): string | null {
  if (!awbCode) return null;
  return `https://shiprocket.co/tracking/${encodeURIComponent(awbCode)}`;
}

async function readCachedToken(): Promise<string | null> {
  try {
    const client = getValkeyClient();
    if (client.status === "wait" || client.status === "end" || client.status === "close") {
      await client.connect();
    }
    const token = await client.get(TOKEN_CACHE_KEY);
    return token && token.length > 0 ? token : null;
  } catch {
    return null;
  }
}

async function writeCachedToken(token: string): Promise<void> {
  try {
    const client = getValkeyClient();
    if (client.status === "wait" || client.status === "end" || client.status === "close") {
      await client.connect();
    }
    await client.set(TOKEN_CACHE_KEY, token, "EX", TOKEN_CACHE_TTL_SECONDS);
  } catch {
    // Valkey cache write failure is non-fatal; token will be fetched on next call.
  }
}

async function clearCachedToken(): Promise<void> {
  try {
    const client = getValkeyClient();
    if (client.status === "wait" || client.status === "end" || client.status === "close") {
      await client.connect();
    }
    await client.del(TOKEN_CACHE_KEY);
  } catch {
    // Non-fatal
  }
}

export class ShiprocketAdapter implements CourierProvider {
  readonly providerName = "shiprocket" as const;

  private isConfigured(): boolean {
    const env = getServerShippingEnv();
    return Boolean(env.SHIPROCKET_EMAIL && env.SHIPROCKET_PASSWORD);
  }

  private async authenticate(forceRefresh = false): Promise<string> {
    const env = getServerShippingEnv();
    if (!env.SHIPROCKET_EMAIL || !env.SHIPROCKET_PASSWORD) {
      throw new CourierNotConfiguredError(
        "Shiprocket credentials (SHIPROCKET_EMAIL / SHIPROCKET_PASSWORD) are not configured."
      );
    }

    if (!forceRefresh) {
      const cached = await readCachedToken();
      if (cached) {
        return cached;
      }
    }

    const token = await executeResilientCall(
      {
        name: "shiprocket-auth",
        timeoutMs: DEFAULT_TIMEOUT_MS,
        errorThresholdPercentage: 50,
        resetTimeoutMs: 30_000,
        volumeThreshold: 3,
      },
      async (signal) => {
        const res = await fetch(`${env.SHIPROCKET_BASE_URL}/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: env.SHIPROCKET_EMAIL,
            password: env.SHIPROCKET_PASSWORD,
          }),
          signal,
          cache: "no-store",
        });

        const json = (await res.json().catch(() => null)) as
          | { token?: unknown; message?: unknown }
          | null;

        if (!res.ok || !json || typeof json.token !== "string" || !json.token) {
          throw new CourierApiError(
            `Shiprocket authentication failed (HTTP ${res.status}).`,
            res.status
          );
        }

        return json.token;
      }
    );

    await writeCachedToken(token);
    logger.info(
      { event: "courier_token_refreshed", provider: "shiprocket" },
      "Shiprocket auth token cached in Valkey"
    );
    return token;
  }

  private async requestJson<T>(params: {
    breakerName: string;
    path: string;
    method: "GET" | "POST";
    body?: Record<string, unknown>;
    retryOn401?: boolean;
  }): Promise<T> {
    const env = getServerShippingEnv();
    const token = await this.authenticate(false);

    const doCall = (bearer: string) =>
      executeResilientCall(
        {
          name: params.breakerName,
          timeoutMs: DEFAULT_TIMEOUT_MS,
          errorThresholdPercentage: 50,
          resetTimeoutMs: 30_000,
          volumeThreshold: 5,
        },
        async (signal) => {
          const res = await fetch(`${env.SHIPROCKET_BASE_URL}${params.path}`, {
            method: params.method,
            headers: {
              Authorization: `Bearer ${bearer}`,
              "Content-Type": "application/json",
            },
            body: params.body ? JSON.stringify(params.body) : undefined,
            signal,
            cache: "no-store",
          });

          const json = (await res.json().catch(() => null)) as T | null;
          return { ok: res.ok, status: res.status, json };
        }
      );

    let outcome = await doCall(token);

    if (outcome.status === 401 && params.retryOn401 !== false) {
      await clearCachedToken();
      const freshToken = await this.authenticate(true);
      outcome = await doCall(freshToken);
    }

    if (!outcome.ok || outcome.json === null) {
      throw new CourierApiError(
        `Shiprocket request failed (HTTP ${outcome.status}).`,
        outcome.status
      );
    }

    return outcome.json;
  }

  async checkServiceability(
    req: ServiceabilityRequest
  ): Promise<ServiceabilityResult> {
    const env = getServerShippingEnv();
    const pickupPincode = req.pickupPincode ?? env.SHIPROCKET_PICKUP_PINCODE;

    if (!this.isConfigured() || !pickupPincode) {
      return {
        serviceable: false,
        provider: this.providerName,
        deliveryPincode: req.deliveryPincode,
        estimatedDeliveryDays: null,
        etd: null,
        courierName: null,
        availableCouriers: [],
        configured: false,
        message:
          "Live pincode serviceability is not yet configured (pickup pincode or courier credentials pending).",
      };
    }

    const weightKg = Math.max(0.1, (req.weightGrams ?? env.SHIPPING_DEFAULT_WEIGHT_GRAMS) / 1000);
    const query = new URLSearchParams({
      pickup_postcode: pickupPincode,
      delivery_postcode: req.deliveryPincode,
      weight: weightKg.toFixed(2),
      cod: req.cod ? "1" : "0",
    });

    const data = await this.requestJson<{
      status?: number;
      data?: {
        available_courier_companies?: Array<{
          courier_company_id?: number;
          courier_name?: string;
          estimated_delivery_days?: string | number;
          etd?: string;
          freight_charge?: number;
        }>;
      };
    }>({
      breakerName: "shiprocket-serviceability",
      path: `/courier/serviceability/?${query.toString()}`,
      method: "GET",
    });

    const rawCompanies = data.data?.available_courier_companies ?? [];
    const options: ServiceabilityCourierOption[] = rawCompanies
      .filter(
        (c): c is {
          courier_company_id: number;
          courier_name: string;
          estimated_delivery_days?: string | number;
          etd?: string;
          freight_charge?: number;
        } =>
          typeof c.courier_company_id === "number" &&
          typeof c.courier_name === "string"
      )
      .map((c) => {
        const parsedDays =
          typeof c.estimated_delivery_days === "number"
            ? c.estimated_delivery_days
            : typeof c.estimated_delivery_days === "string"
              ? Number.parseInt(c.estimated_delivery_days, 10)
              : Number.NaN;
        return {
          courierCompanyId: c.courier_company_id,
          courierName: c.courier_name,
          estimatedDeliveryDays: Number.isFinite(parsedDays) ? parsedDays : null,
          etd: typeof c.etd === "string" ? c.etd : null,
          freightChargePaise:
            typeof c.freight_charge === "number" && Number.isFinite(c.freight_charge)
              ? Math.round(c.freight_charge * 100)
              : null,
        };
      })
      .sort((a, b) => {
        const da = a.estimatedDeliveryDays ?? 999;
        const db = b.estimatedDeliveryDays ?? 999;
        return da - db;
      });

    const best = options[0] ?? null;

    return {
      serviceable: options.length > 0,
      provider: this.providerName,
      deliveryPincode: req.deliveryPincode,
      estimatedDeliveryDays: best?.estimatedDeliveryDays ?? null,
      etd: best?.etd ?? null,
      courierName: best?.courierName ?? null,
      availableCouriers: options.slice(0, 5),
      configured: true,
      message:
        options.length > 0
          ? undefined
          : "Delivery is currently not available to this pincode.",
    };
  }

  async createShipment(
    req: CreateShipmentRequest
  ): Promise<CreateShipmentResult> {
    const env = getServerShippingEnv();
    if (!this.isConfigured()) {
      throw new CourierNotConfiguredError();
    }

    const nameParts = req.shippingAddress.recipient.trim().split(/\s+/);
    const firstName = nameParts[0] || "Customer";
    const lastName = nameParts.slice(1).join(" ") || "";

    const adhocPayload = {
      order_id: req.orderNumber,
      order_date: formatShiprocketOrderDate(req.orderDate),
      pickup_location: req.pickupLocation ?? env.SHIPROCKET_PICKUP_LOCATION,
      billing_customer_name: firstName,
      billing_last_name: lastName,
      billing_address: req.shippingAddress.addressLine1,
      billing_address_2: req.shippingAddress.addressLine2 ?? "",
      billing_city: req.shippingAddress.city,
      billing_pincode: req.shippingAddress.pincode,
      billing_state: req.shippingAddress.state,
      billing_country: req.shippingAddress.country || "India",
      billing_email: req.shippingAddress.email,
      billing_phone: req.shippingAddress.phone,
      shipping_is_billing: true,
      order_items: req.items.map((item) => ({
        name: item.name,
        sku: item.sku,
        units: item.units,
        selling_price: paiseToInrNumber(item.sellingPricePaise),
        hsn: item.hsnCode || undefined,
      })),
      payment_method: "Prepaid",
      sub_total: paiseToInrNumber(req.subtotalPaise),
      length: req.lengthCm,
      breadth: req.breadthCm,
      height: req.heightCm,
      weight: Math.max(0.1, req.weightGrams / 1000),
    };

    const orderRes = await this.requestJson<{
      order_id?: number | string;
      shipment_id?: number | string;
      status?: string;
    }>({
      breakerName: "shiprocket-create-order",
      path: "/orders/create/adhoc",
      method: "POST",
      body: adhocPayload,
    });

    if (orderRes.shipment_id === undefined || orderRes.shipment_id === null) {
      throw new CourierApiError(
        "Shiprocket did not return a shipment_id for the created order."
      );
    }

    const shipmentId = String(orderRes.shipment_id);
    const shiprocketOrderId =
      orderRes.order_id !== undefined && orderRes.order_id !== null
        ? String(orderRes.order_id)
        : null;

    // Step 2: Assign AWB for the newly created shipment.
    const awbBody: Record<string, unknown> = {
      shipment_id: orderRes.shipment_id,
    };
    if (typeof req.courierCompanyId === "number") {
      awbBody.courier_id = req.courierCompanyId;
    }

    let awbCode: string | null = null;
    let courierName: string | null = null;
    let courierCompanyId: number | null = req.courierCompanyId ?? null;

    try {
      const awbRes = await this.requestJson<{
        awb_assign_status?: number;
        response?: {
          data?: {
            awb_code?: string;
            courier_company_id?: number;
            courier_name?: string;
          };
        };
      }>({
        breakerName: "shiprocket-assign-awb",
        path: "/courier/assign/awb",
        method: "POST",
        body: awbBody,
      });

      const awbData = awbRes.response?.data;
      if (awbData?.awb_code && typeof awbData.awb_code === "string") {
        awbCode = awbData.awb_code;
      }
      if (awbData?.courier_name && typeof awbData.courier_name === "string") {
        courierName = awbData.courier_name;
      }
      if (typeof awbData?.courier_company_id === "number") {
        courierCompanyId = awbData.courier_company_id;
      }
    } catch (err: unknown) {
      logger.warn(
        {
          event: "courier_awb_assign_deferred",
          orderNumber: req.orderNumber,
          shipmentId,
          errorMessage: err instanceof Error ? err.message : String(err),
        },
        "Shiprocket order created; AWB assignment failed and can be retried"
      );
    }

    return {
      provider: this.providerName,
      shiprocketOrderId,
      shipmentId,
      awbCode,
      courierName,
      courierCompanyId,
      trackingUrl: buildShiprocketTrackingUrl(awbCode),
      status: awbCode ? "shipped" : "packed",
      rawStatus: typeof orderRes.status === "string" ? orderRes.status : null,
    };
  }

  async cancelShipment(identifiers: {
    shiprocketOrderId?: string | null;
    awbCode?: string | null;
  }): Promise<{ cancelled: boolean }> {
    if (!this.isConfigured()) {
      throw new CourierNotConfiguredError();
    }

    if (identifiers.shiprocketOrderId) {
      await this.requestJson<Record<string, unknown>>({
        breakerName: "shiprocket-cancel-order",
        path: "/orders/cancel",
        method: "POST",
        body: { ids: [Number(identifiers.shiprocketOrderId) || identifiers.shiprocketOrderId] },
      });
      return { cancelled: true };
    }

    if (identifiers.awbCode) {
      await this.requestJson<Record<string, unknown>>({
        breakerName: "shiprocket-cancel-awb",
        path: "/orders/cancel/shipment/awbs",
        method: "POST",
        body: { awbs: [identifiers.awbCode] },
      });
      return { cancelled: true };
    }

    return { cancelled: false };
  }

  async getTracking(awbCode: string): Promise<TrackingInfo> {
    if (!this.isConfigured()) {
      throw new CourierNotConfiguredError();
    }

    const res = await this.requestJson<{
      tracking_data?: {
        track_status?: number;
        shipment_status?: number;
        track_url?: string;
        shipment_track?: Array<{
          courier_name?: string;
          current_status?: string;
        }>;
        shipment_track_activities?: Array<{
          date?: string;
          status?: string;
          activity?: string;
          location?: string;
        }>;
      };
    }>({
      breakerName: "shiprocket-tracking",
      path: `/courier/track/awb/${encodeURIComponent(awbCode)}`,
      method: "GET",
    });

    const track = res.tracking_data?.shipment_track?.[0];
    const rawStatus = track?.current_status ?? "";
    const mapped =
      mapCourierStatusToShipmentStatus(
        rawStatus,
        res.tracking_data?.shipment_status
      ) ?? "shipped";

    const events: TrackingScanEvent[] = (
      res.tracking_data?.shipment_track_activities ?? []
    )
      .map((act) => {
        const raw = act.status || act.activity || "";
        const mappedScan = mapCourierStatusToShipmentStatus(raw) ?? mapped;
        const parsedDate = act.date ? new Date(act.date) : new Date();
        return {
          status: mappedScan,
          rawStatus: raw,
          activity: act.activity ?? "",
          location: act.location ?? "",
          timestamp: Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate,
        };
      })
      .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());

    return {
      provider: this.providerName,
      awbCode,
      status: mapped,
      rawStatus,
      courierName: track?.courier_name ?? null,
      trackingUrl:
        res.tracking_data?.track_url || buildShiprocketTrackingUrl(awbCode),
      events,
    };
  }

  parseWebhook(
    payload: Record<string, unknown>,
    rawBody: string
  ): ParsedCourierWebhookEvent {
    const str = (key: string): string | null => {
      const value = payload[key];
      if (typeof value === "string" && value.trim().length > 0) {
        return value.trim();
      }
      if (typeof value === "number" && Number.isFinite(value)) {
        return String(value);
      }
      return null;
    };

    const num = (key: string): number | null => {
      const value = payload[key];
      if (typeof value === "number" && Number.isFinite(value)) return value;
      if (typeof value === "string") {
        const parsed = Number.parseInt(value, 10);
        if (Number.isFinite(parsed)) return parsed;
      }
      return null;
    };

    const awbCode = str("awb") ?? str("awb_code");
    const shipmentId = str("shipment_id");
    const shiprocketOrderId = str("sr_order_id") ?? str("order_id");
    const orderNumber = str("channel_order_id") ?? str("order_id");
    const rawStatus =
      str("current_status") ?? str("shipment_status") ?? str("status") ?? "";
    const statusId = num("shipment_status_id") ?? num("current_status_id");
    const courierName = str("courier_name");
    const trackingUrl = str("track_url") ?? buildShiprocketTrackingUrl(awbCode);
    const scans = Array.isArray(payload.scans) ? payload.scans : [];
    const latestScan =
      scans.length > 0 && typeof scans[scans.length - 1] === "object"
        ? (scans[scans.length - 1] as Record<string, unknown>)
        : null;

    const activity =
      (latestScan && typeof latestScan.activity === "string"
        ? latestScan.activity.trim()
        : "") || rawStatus;
    const location =
      latestScan && typeof latestScan.location === "string"
        ? latestScan.location.trim()
        : "";
    const timestampStr =
      str("current_timestamp") ??
      str("etd") ??
      (latestScan && typeof latestScan.date === "string" ? latestScan.date : null);
    const parsedTime = timestampStr ? new Date(timestampStr) : new Date();
    const timestamp = Number.isNaN(parsedTime.getTime()) ? new Date() : parsedTime;

    const eventId = createHash("sha256").update(rawBody).digest("hex");

    return {
      provider: this.providerName,
      eventId,
      awbCode,
      shipmentId,
      shiprocketOrderId,
      orderNumber,
      rawStatus,
      mappedStatus: mapCourierStatusToShipmentStatus(rawStatus, statusId),
      courierName,
      trackingUrl,
      activity,
      location,
      timestamp,
    };
  }
}
