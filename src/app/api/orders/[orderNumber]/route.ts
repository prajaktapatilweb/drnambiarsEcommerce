import { NextRequest } from "next/server";
import {
  apiError,
  apiJson,
  createRequestId,
  handleRouteError,
} from "@/lib/api-error";
import { connectToDatabase } from "@/lib/db";
import {
  deriveDisplayOrderStatus,
  getReturnWindowDays,
  isOrderCancelEligible,
  isOrderReturnEligible,
} from "@/lib/orders";
import { requireOwnership } from "@/lib/rbac";
import { Order, Shipment } from "@/models";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ orderNumber: string }> }
) {
  const requestId = createRequestId(req);
  const { orderNumber } = await context.params;
  const normalized = orderNumber.trim();
  if (!normalized || normalized.length > 64) {
    return apiError("VALIDATION_ERROR", "Invalid order number.", 400, requestId);
  }

  try {
    await connectToDatabase();
    const order = await Order.findOne({ orderNumber: normalized }).lean();
    if (!order) {
      return apiError("NOT_FOUND", "Order not found.", 404, requestId);
    }

    const ownership = await requireOwnership(
      req,
      order.userId.toString(),
      "super_admin",
      "store_admin",
      "order_shipping_staff",
      "finance_refund_staff",
      "support_staff"
    );
    if (!ownership.ok) return ownership.response;

    const shipment = await Shipment.findOne({ orderId: order._id }).lean();
    const returnWindowDays = getReturnWindowDays();
    const returnEligibility = isOrderReturnEligible({
      orderStatus: order.orderStatus,
      fulfilmentStatus: order.fulfilmentStatus,
      deliveredAt: shipment?.deliveredAt ?? null,
      returnWindowDays,
    });

    return apiJson({
      order: {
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
          lineSubtotalPaise: item.lineSubtotalPaise,
          lineDiscountPaise: item.lineDiscountPaise,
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
        shippingAddressSnapshot: order.shippingAddressSnapshot,
        sellerSnapshot: order.sellerSnapshot,
        invoiceNumber: order.invoiceNumber,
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
            provider: shipment.provider,
            awbCode: shipment.awbCode,
            courierName: shipment.courierName,
            trackingUrl: shipment.trackingUrl,
            status: shipment.status,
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
        : order.shipment?.awb || order.shipment?.trackingUrl
          ? {
              provider: order.shipment.provider,
              awbCode: order.shipment.awb,
              courierName: null,
              trackingUrl: order.shipment.trackingUrl,
              status: order.shipment.status,
              shippedAt: null,
              deliveredAt: null,
              events: [],
            }
          : null,
      eligibility: {
        canCancel: isOrderCancelEligible(order),
        canRequestReturn:
          returnEligibility.eligible && !order.returnRequestedAt,
        returnWindowDays,
        returnDeadlineIso: returnEligibility.deadlineIso,
      },
    });
  } catch (error: unknown) {
    return handleRouteError(error, requestId);
  }
}
