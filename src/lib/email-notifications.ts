import { formatPaiseToInr } from "./pricing";
import { enqueueEmailJob } from "./queues";
import type { EmailAttachment } from "./email-service";

function getAdminAlertEmail(): string | null {
  return (
    process.env.ADMIN_ALERT_EMAIL?.trim() ||
    process.env.SUPER_ADMIN_EMAIL?.trim() ||
    null
  );
}

export async function queueOrderConfirmationEmail(params: {
  to: string;
  customerName: string;
  orderNumber: string;
  orderId: string;
  grandTotalPaise: number;
  invoiceNumber?: string | null;
  invoicePdf?: EmailAttachment;
}): Promise<string | null> {
  return enqueueEmailJob({
    to: params.to,
    emailType: "order_confirmation",
    referenceId: params.orderNumber,
    orderId: params.orderId,
    subject: `Order Confirmed — ${params.orderNumber}`,
    text: [
      `Dear ${params.customerName || "Customer"},`,
      "",
      `Thank you for your prepaid order with Dr. Nambiar's.`,
      `Order Number: ${params.orderNumber}`,
      params.invoiceNumber ? `Invoice Number: ${params.invoiceNumber}` : null,
      `Total Paid (GST incl.): ${formatPaiseToInr(params.grandTotalPaise)}`,
      "",
      params.invoicePdf
        ? "Your GST-inclusive tax invoice PDF is attached to this email."
        : "Your GST-inclusive tax invoice will follow shortly.",
      "",
      "We will email you tracking details once your order is dispatched.",
      "",
      "Dr. Nambiar's Support",
    ]
      .filter((line): line is string => line !== null)
      .join("\n"),
    attachments: params.invoicePdf ? [params.invoicePdf] : undefined,
  });
}

export async function queuePaymentFailedEmail(params: {
  to: string;
  customerName: string;
  orderNumber: string;
  orderId: string;
  reason?: string | null;
}): Promise<string | null> {
  return enqueueEmailJob({
    to: params.to,
    emailType: "payment_failed",
    referenceId: params.orderNumber,
    orderId: params.orderId,
    subject: `Payment Failed — Order ${params.orderNumber}`,
    text: [
      `Dear ${params.customerName || "Customer"},`,
      "",
      `Your prepaid payment for order ${params.orderNumber} could not be completed.`,
      params.reason ? `Details: ${params.reason}` : null,
      "",
      "If any amount was debited, your bank or Razorpay will automatically reverse it within 5–7 business days.",
      "You can retry checkout anytime from your cart.",
      "",
      "Dr. Nambiar's Support",
    ]
      .filter((line): line is string => line !== null)
      .join("\n"),
  });
}

export async function queueComplaintAcknowledgementEmail(params: {
  to: string;
  customerName: string;
  referenceNumber: string;
  category: string;
  orderNumber?: string | null;
}): Promise<string | null> {
  return enqueueEmailJob({
    to: params.to,
    emailType: "complaint_customer_copy",
    referenceId: params.referenceNumber,
    subject: `Complaint Received — Reference ${params.referenceNumber}`,
    text: [
      `Dear ${params.customerName},`,
      "",
      `We have received your grievance/complaint (Reference: ${params.referenceNumber}).`,
      "Our team will acknowledge it within 48 hours and resolve it within 1 month.",
      "",
      `Category: ${params.category}`,
      params.orderNumber ? `Order Number: ${params.orderNumber}` : null,
      "",
      "Dr. Nambiar's Grievance Team",
    ]
      .filter((line): line is string => line !== null)
      .join("\n"),
  });
}

export async function queueAdminNewOrderAlert(params: {
  orderNumber: string;
  orderId: string;
  grandTotalPaise: number;
  itemCount: number;
}): Promise<string | null> {
  const adminEmail = getAdminAlertEmail();
  if (!adminEmail) return null;

  return enqueueEmailJob({
    to: adminEmail,
    emailType: "admin_new_order_alert",
    referenceId: params.orderNumber,
    orderId: params.orderId,
    subject: `New Paid Order — ${params.orderNumber}`,
    text: [
      `A new prepaid order has been confirmed.`,
      `Order Number: ${params.orderNumber}`,
      `Items Count: ${params.itemCount}`,
      `Total Paid: ${formatPaiseToInr(params.grandTotalPaise)}`,
      "",
      "Sign in to the Admin Panel to pack and dispatch.",
    ].join("\n"),
  });
}

export async function queueAdminLowStockAlert(params: {
  sku: string;
  batchNumber: string;
  availableQty: number;
  threshold: number;
}): Promise<string | null> {
  const adminEmail = getAdminAlertEmail();
  if (!adminEmail) return null;

  // Note: deliberately uses SKU + batchNumber only (never product names in alerts/logs).
  return enqueueEmailJob({
    to: adminEmail,
    emailType: "admin_low_stock_alert",
    referenceId: `${params.sku}:${params.batchNumber}`,
    subject: `Low Stock Alert — SKU ${params.sku}`,
    text: [
      `Inventory has dropped at or below the low-stock threshold.`,
      `SKU: ${params.sku}`,
      `Batch: ${params.batchNumber}`,
      `Available Qty: ${params.availableQty}`,
      `Threshold: ${params.threshold}`,
      "",
      "Review stock in the Admin Panel.",
    ].join("\n"),
  });
}

export async function queueOrderShippedEmail(params: {
  to: string;
  customerName: string;
  orderNumber: string;
  orderId: string;
  awbCode?: string | null;
  courierName?: string | null;
  trackingUrl?: string | null;
}): Promise<string | null> {
  return enqueueEmailJob({
    to: params.to,
    emailType: "order_shipped",
    referenceId: params.orderNumber,
    orderId: params.orderId,
    subject: `Order Shipped — ${params.orderNumber}`,
    text: [
      `Dear ${params.customerName || "Customer"},`,
      "",
      `Good news! Your order ${params.orderNumber} has been dispatched.`,
      params.courierName ? `Courier: ${params.courierName}` : null,
      params.awbCode ? `AWB / Tracking Number: ${params.awbCode}` : null,
      params.trackingUrl ? `Track your shipment: ${params.trackingUrl}` : null,
      "",
      "You can also view tracking updates anytime under My Orders.",
      "",
      "Dr. Nambiar's Support",
    ]
      .filter((line): line is string => line !== null)
      .join("\n"),
  });
}

export async function queueOrderDeliveredEmail(params: {
  to: string;
  customerName: string;
  orderNumber: string;
  orderId: string;
  awbCode?: string | null;
}): Promise<string | null> {
  return enqueueEmailJob({
    to: params.to,
    emailType: "order_delivered",
    referenceId: params.orderNumber,
    orderId: params.orderId,
    subject: `Order Delivered — ${params.orderNumber}`,
    text: [
      `Dear ${params.customerName || "Customer"},`,
      "",
      `Your order ${params.orderNumber} has been delivered.`,
      params.awbCode ? `AWB / Tracking Number: ${params.awbCode}` : null,
      "",
      "If you have any questions or concerns regarding your delivery, please visit our Grievance & Support page.",
      "",
      "Thank you for choosing Dr. Nambiar's.",
    ]
      .filter((line): line is string => line !== null)
      .join("\n"),
  });
}

export async function queueOrderCancelledEmail(params: {
  to: string;
  customerName: string;
  orderNumber: string;
  orderId: string;
  reason?: string | null;
}): Promise<string | null> {
  return enqueueEmailJob({
    to: params.to,
    emailType: "order_cancelled",
    referenceId: params.orderNumber,
    orderId: params.orderId,
    subject: `Order Cancelled — ${params.orderNumber}`,
    text: [
      `Dear ${params.customerName || "Customer"},`,
      "",
      `Your order ${params.orderNumber} has been cancelled.`,
      params.reason ? `Reason: ${params.reason}` : null,
      "",
      "If your order was prepaid, any eligible refund will be processed to your original payment method and confirmed by email.",
      "",
      "Dr. Nambiar's Support",
    ]
      .filter((line): line is string => line !== null)
      .join("\n"),
  });
}

export async function queueReturnReceivedEmail(params: {
  to: string;
  customerName: string;
  orderNumber: string;
  orderId: string;
}): Promise<string | null> {
  return enqueueEmailJob({
    to: params.to,
    emailType: "return_received",
    referenceId: params.orderNumber,
    orderId: params.orderId,
    subject: `Return Received — Order ${params.orderNumber}`,
    text: [
      `Dear ${params.customerName || "Customer"},`,
      "",
      `We have received your returned parcel for order ${params.orderNumber} at our facility.`,
      "Our team will complete quality inspection shortly and follow up regarding your refund status.",
      "",
      "Dr. Nambiar's Support",
    ].join("\n"),
  });
}

export async function queueRefundProcessedEmail(params: {
  to: string;
  customerName: string;
  orderNumber: string;
  orderId: string;
  amountPaise: number;
  creditNoteNumber?: string | null;
  razorpayRefundId?: string | null;
  creditNotePdf?: EmailAttachment;
}): Promise<string | null> {
  return enqueueEmailJob({
    to: params.to,
    emailType: "refund_processed",
    referenceId: params.creditNoteNumber ?? params.orderNumber,
    orderId: params.orderId,
    subject: `Refund Processed — Order ${params.orderNumber}`,
    text: [
      `Dear ${params.customerName || "Customer"},`,
      "",
      `A refund of ${formatPaiseToInr(params.amountPaise)} for order ${params.orderNumber} has been processed.`,
      params.razorpayRefundId ? `Refund Reference: ${params.razorpayRefundId}` : null,
      params.creditNoteNumber ? `Credit Note Number: ${params.creditNoteNumber}` : null,
      "",
      params.creditNotePdf
        ? "Your GST Credit Note PDF is attached to this email."
        : "Your GST Credit Note will be available in your order details.",
      "Please allow 5–7 business days for the amount to reflect in your original payment account.",
      "",
      "Dr. Nambiar's Support",
    ]
      .filter((line): line is string => line !== null)
      .join("\n"),
    attachments: params.creditNotePdf ? [params.creditNotePdf] : undefined,
  });
}
