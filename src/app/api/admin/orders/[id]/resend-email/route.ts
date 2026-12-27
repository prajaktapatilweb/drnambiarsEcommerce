import { NextRequest } from "next/server";
import {
  apiError,
  apiJson,
  handleRouteError,
  isValidObjectId,
} from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { connectToDatabase } from "@/lib/db";
import {
  queueOrderConfirmationEmail,
  queueOrderDeliveredEmail,
  queueOrderShippedEmail,
} from "@/lib/email-notifications";
import { generateOrderInvoicePdf } from "@/lib/invoice-pdf";
import { logger } from "@/lib/logger";
import { requireRole } from "@/lib/rbac";
import { adminResendEmailSchema } from "@/lib/validators/orders";
import { Order, Shipment, User } from "@/models";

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
    const rawBody: unknown = await req.json();
    const input = adminResendEmailSchema.parse(rawBody);

    await connectToDatabase();
    const order = await Order.findById(id).lean();
    if (!order) {
      return apiError("NOT_FOUND", "Order not found.", 404, auth.requestId);
    }

    const user = await User.findById(order.userId)
      .select({ email: 1, name: 1 })
      .lean();
    if (!user?.email) {
      return apiError(
        "BUSINESS_RULE_ERROR",
        "Customer email is not available for this order.",
        422,
        auth.requestId
      );
    }

    const customerName = user.name || order.shippingAddressSnapshot.recipient;
    let jobId: string | null = null;

    if (input.emailType === "order_confirmation") {
      if (order.orderStatus === "awaiting_payment") {
        return apiError(
          "BUSINESS_RULE_ERROR",
          "Order confirmation email can only be resent after payment is confirmed.",
          422,
          auth.requestId
        );
      }
      const pdf = await generateOrderInvoicePdf(order);
      jobId = await queueOrderConfirmationEmail({
        to: user.email,
        customerName,
        orderNumber: order.orderNumber,
        orderId: order._id.toString(),
        grandTotalPaise: order.grandTotalPaise,
        invoiceNumber: order.invoiceNumber,
        invoicePdf: {
          filename: pdf.filename,
          contentBase64: pdf.buffer.toString("base64"),
          contentType: "application/pdf",
        },
      });
    } else if (input.emailType === "order_shipped") {
      const shipment = await Shipment.findOne({ orderId: order._id }).lean();
      if (!shipment && !order.shipment?.awb && order.fulfilmentStatus !== "shipped" && order.fulfilmentStatus !== "out_for_delivery" && order.fulfilmentStatus !== "delivered") {
        return apiError(
          "BUSINESS_RULE_ERROR",
          "Cannot resend shipped email before the order has been shipped.",
          422,
          auth.requestId
        );
      }
      jobId = await queueOrderShippedEmail({
        to: user.email,
        customerName,
        orderNumber: order.orderNumber,
        orderId: order._id.toString(),
        awbCode: shipment?.awbCode ?? order.shipment?.awb ?? null,
        courierName: shipment?.courierName ?? null,
        trackingUrl: shipment?.trackingUrl ?? order.shipment?.trackingUrl ?? null,
      });
    } else if (input.emailType === "order_delivered") {
      if (order.fulfilmentStatus !== "delivered") {
        return apiError(
          "BUSINESS_RULE_ERROR",
          "Cannot resend delivered email before the order is marked delivered.",
          422,
          auth.requestId
        );
      }
      const shipment = await Shipment.findOne({ orderId: order._id }).lean();
      jobId = await queueOrderDeliveredEmail({
        to: user.email,
        customerName,
        orderNumber: order.orderNumber,
        orderId: order._id.toString(),
        awbCode: shipment?.awbCode ?? order.shipment?.awb ?? null,
      });
    }

    await recordAuditLog({
      actorUserId: auth.session.userId,
      actorRole: auth.session.role,
      action: "order.resend_email",
      entityType: "order",
      entityId: order._id.toString(),
      requestId: auth.requestId,
      summary: `Resent ${input.emailType} email for order ${order.orderNumber}`,
      after: {
        emailType: input.emailType,
        queued: Boolean(jobId),
      },
    });

    logger.info(
      {
        event: "order_email_resent",
        orderNumber: order.orderNumber,
        emailType: input.emailType,
        queued: Boolean(jobId),
        actorRole: auth.session.role,
        requestId: auth.requestId,
      },
      "Manual order email resend queued"
    );

    return apiJson({
      queued: Boolean(jobId),
      jobId,
      orderNumber: order.orderNumber,
      emailType: input.emailType,
    });
  } catch (error: unknown) {
    return handleRouteError(error, auth.requestId);
  }
}
