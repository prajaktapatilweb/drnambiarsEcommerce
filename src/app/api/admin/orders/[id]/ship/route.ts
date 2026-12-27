import { NextRequest } from "next/server";
import {
  apiError,
  apiJson,
  handleRouteError,
  isValidObjectId,
} from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { requireRole } from "@/lib/rbac";
import {
  CourierApiError,
  CourierNotConfiguredError,
} from "@/lib/shipping";
import {
  DuplicateShipmentError,
  ShipmentEligibilityError,
  createShipmentForOrder,
} from "@/lib/shipping/shipment-service";
import { createShipmentInputSchema } from "@/lib/validators/shipping";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(
    req,
    "super_admin",
    "store_admin",
    "order_shipping_staff"
  );
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidObjectId(id)) {
    return apiError("INVALID_ID", "Invalid order ID.", 400, auth.requestId);
  }

  try {
    const rawBody: unknown = await req.json().catch(() => ({}));
    const input = createShipmentInputSchema.parse(rawBody);

    const shipment = await createShipmentForOrder({
      orderId: id,
      courierCompanyId: input.courierCompanyId,
      weightGrams: input.weightGrams,
      lengthCm: input.lengthCm,
      breadthCm: input.breadthCm,
      heightCm: input.heightCm,
    });

    await recordAuditLog({
      actorUserId: auth.session.userId,
      actorRole: auth.session.role,
      action: "shipment.create",
      entityType: "shipment",
      entityId: shipment._id.toString(),
      requestId: auth.requestId,
      summary: `Created ${shipment.provider} shipment for order ${shipment.orderNumber}`,
      after: {
        orderId: shipment.orderId.toString(),
        orderNumber: shipment.orderNumber,
        provider: shipment.provider,
        shiprocketOrderId: shipment.shiprocketOrderId,
        shipmentId: shipment.shipmentId,
        awbCode: shipment.awbCode,
        courierName: shipment.courierName,
        status: shipment.status,
      },
    });

    return apiJson(
      {
        shipment: {
          id: shipment._id.toString(),
          orderId: shipment.orderId.toString(),
          orderNumber: shipment.orderNumber,
          provider: shipment.provider,
          shiprocketOrderId: shipment.shiprocketOrderId,
          shipmentId: shipment.shipmentId,
          awbCode: shipment.awbCode,
          courierName: shipment.courierName,
          trackingUrl: shipment.trackingUrl,
          status: shipment.status,
        },
      },
      201
    );
  } catch (error: unknown) {
    if (error instanceof DuplicateShipmentError) {
      return apiError("CONFLICT", error.message, 409, auth.requestId);
    }
    if (error instanceof ShipmentEligibilityError) {
      return apiError("BUSINESS_RULE_ERROR", error.message, 422, auth.requestId);
    }
    if (error instanceof CourierNotConfiguredError) {
      return apiError(
        "BUSINESS_RULE_ERROR",
        error.message,
        503,
        auth.requestId
      );
    }
    if (error instanceof CourierApiError) {
      return apiError(
        "INTERNAL_ERROR",
        "Courier provider failed to create shipment.",
        502,
        auth.requestId
      );
    }
    return handleRouteError(error, auth.requestId);
  }
}
