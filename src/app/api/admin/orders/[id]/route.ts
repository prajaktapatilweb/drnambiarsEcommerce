import { NextRequest } from "next/server";
import {
  apiError,
  apiJson,
  handleRouteError,
  isValidObjectId,
} from "@/lib/api-error";
import { connectToDatabase } from "@/lib/db";
import {
  deriveDisplayOrderStatus,
  maskAddressLine,
  maskEmail,
  maskPhone,
} from "@/lib/orders";
import { requireRole } from "@/lib/rbac";
import { AuditLog, Order, Shipment, User } from "@/models";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(
    req,
    "super_admin",
    "store_admin",
    "order_shipping_staff",
    "finance_refund_staff",
    "support_staff"
  );
  if (!auth.ok) return auth.response;

  const isSupportOnly = auth.session.role === "support_staff";
  const { id } = await context.params;
  const trimmed = id.trim();
  if (!trimmed || trimmed.length > 64) {
    return apiError("INVALID_ID", "Invalid order identifier.", 400, auth.requestId);
  }

  try {
    await connectToDatabase();

    const order = isValidObjectId(trimmed)
      ? await Order.findById(trimmed).lean()
      : await Order.findOne({ orderNumber: trimmed }).lean();

    if (!order) {
      return apiError("NOT_FOUND", "Order not found.", 404, auth.requestId);
    }

    const [user, shipment, auditLogs] = await Promise.all([
      User.findById(order.userId).select({ email: 1, name: 1 }).lean(),
      Shipment.findOne({ orderId: order._id }).lean(),
      AuditLog.find({
        entityId: order._id.toString(),
        entityType: { $in: ["order", "shipment"] },
      })
        .sort({ createdAt: -1 })
        .limit(20)
        .select({ action: 1, actorRole: 1, summary: 1, createdAt: 1 })
        .lean(),
    ]);

    const rawEmail = user?.email ?? "";
    const addr = order.shippingAddressSnapshot;

    return apiJson({
      role: auth.session.role,
      maskedForSupport: isSupportOnly,
      order: {
        id: order._id.toString(),
        orderNumber: order.orderNumber,
        displayStatus: deriveDisplayOrderStatus(order),
        orderStatus: order.orderStatus,
        paymentStatus: order.paymentStatus,
        fulfilmentStatus: order.fulfilmentStatus,
        currency: order.currency,
        items: order.items.map((item) => ({
          sku: item.sku,
          title: item.title,
          variantLabel: item.variantLabel,
          hsnCode: item.hsnCode,
          gstPercent: item.gstPercent,
          batchNumbers: item.batchNumbers,
          unitMrpPaise: item.unitMrpPaise,
          unitPricePaise: item.unitPricePaise,
          qty: item.qty,
          taxablePaise: item.taxablePaise,
          cgstPaise: item.cgstPaise,
          sgstPaise: item.sgstPaise,
          igstPaise: item.igstPaise,
          totalTaxPaise: item.totalTaxPaise,
          lineTotalPaise: item.lineTotalPaise,
        })),
        mrpTotalPaise: order.mrpTotalPaise,
        saleSavingsPaise: order.saleSavingsPaise,
        subtotalPaise: order.subtotalPaise,
        discountPaise: order.discountPaise,
        couponCode: order.couponCode,
        deliveryFeePaise: order.deliveryFeePaise,
        taxableTotalPaise: order.taxableTotalPaise,
        cgstTotalPaise: order.cgstTotalPaise,
        sgstTotalPaise: order.sgstTotalPaise,
        igstTotalPaise: order.igstTotalPaise,
        totalTaxPaise: order.totalTaxPaise,
        grandTotalPaise: order.grandTotalPaise,
        customerEmail: isSupportOnly ? maskEmail(rawEmail) : rawEmail,
        shippingAddressSnapshot: {
          recipient: addr.recipient,
          phone: isSupportOnly ? maskPhone(addr.phone) : addr.phone,
          addressLine1: isSupportOnly
            ? maskAddressLine(addr.addressLine1)
            : addr.addressLine1,
          addressLine2: isSupportOnly ? "" : addr.addressLine2,
          landmark: isSupportOnly ? "" : addr.landmark,
          pincode: addr.pincode,
          city: addr.city,
          state: addr.state,
          country: addr.country,
        },
        invoiceNumber: order.invoiceNumber,
        razorpayOrderId: isSupportOnly ? "[Masked]" : order.razorpayOrderId,
        razorpayPaymentId: isSupportOnly ? "[Masked]" : order.razorpayPaymentId,
        paidAt: order.paidAt ? order.paidAt.toISOString() : null,
        cancelledAt: order.cancelledAt ? order.cancelledAt.toISOString() : null,
        cancelReason: order.cancelReason ?? null,
        returnRequestedAt: order.returnRequestedAt
          ? order.returnRequestedAt.toISOString()
          : null,
        returnReason: order.returnReason ?? null,
        refundedAt: order.refundedAt ? order.refundedAt.toISOString() : null,
        createdAt: order.createdAt.toISOString(),
      },
      shipment: shipment
        ? {
            id: shipment._id.toString(),
            provider: shipment.provider,
            shiprocketOrderId: shipment.shiprocketOrderId,
            shipmentId: shipment.shipmentId,
            awbCode: shipment.awbCode,
            courierName: shipment.courierName,
            trackingUrl: shipment.trackingUrl,
            status: shipment.status,
            rawCourierStatus: shipment.rawCourierStatus,
            shippedAt: shipment.shippedAt ? shipment.shippedAt.toISOString() : null,
            deliveredAt: shipment.deliveredAt
              ? shipment.deliveredAt.toISOString()
              : null,
            events: shipment.events.map((ev) => ({
              status: ev.status,
              rawStatus: ev.rawStatus,
              activity: ev.activity,
              location: ev.location,
              timestamp: ev.timestamp.toISOString(),
            })),
          }
        : null,
      auditLogs: auditLogs.map((log) => ({
        action: log.action,
        actorRole: log.actorRole,
        summary: log.summary,
        createdAt: log.createdAt.toISOString(),
      })),
    });
  } catch (error: unknown) {
    return handleRouteError(error, auth.requestId);
  }
}
