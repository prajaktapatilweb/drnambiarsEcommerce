import { NextRequest } from "next/server";
import mongoose from "mongoose";
import { apiJson, handleRouteError } from "@/lib/api-error";
import { connectToDatabase } from "@/lib/db";
import {
  deriveDisplayOrderStatus,
  maskEmail,
  maskPhone,
} from "@/lib/orders";
import { requireRole } from "@/lib/rbac";
import { adminOrdersQuerySchema } from "@/lib/validators/orders";
import { Order, User } from "@/models";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function GET(req: NextRequest) {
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

  try {
    const rawQuery: Record<string, string> = {};
    for (const key of ["page", "limit", "q", "status"] as const) {
      const val = req.nextUrl.searchParams.get(key);
      if (val !== null) rawQuery[key] = val;
    }

    const query = adminOrdersQuerySchema.parse(rawQuery);
    const skip = (query.page - 1) * query.limit;

    await connectToDatabase();

    const filter: Record<string, unknown> = {};

    if (query.status !== "all") {
      switch (query.status) {
        case "awaiting_payment":
          filter.orderStatus = "awaiting_payment";
          break;
        case "paid":
          filter.orderStatus = "paid";
          filter.fulfilmentStatus = "unfulfilled";
          break;
        case "packed":
        case "shipped":
        case "out_for_delivery":
        case "delivered":
          filter.orderStatus = "paid";
          filter.fulfilmentStatus = query.status;
          break;
        case "cancelled":
          filter.orderStatus = "cancelled";
          break;
        case "returned":
          filter.orderStatus = "returned";
          break;
        case "refunded":
          filter.orderStatus = "refunded";
          break;
      }
    }

    if (query.q && query.q.length > 0) {
      const regex = new RegExp(escapeRegex(query.q), "i");
      filter.$or = [
        { orderNumber: regex },
        { invoiceNumber: regex },
        { "shipment.awb": regex },
        { "shippingAddressSnapshot.pincode": regex },
        { "shippingAddressSnapshot.city": regex },
      ];
    }

    const [orders, total] = await Promise.all([
      Order.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(query.limit)
        .lean(),
      Order.countDocuments(filter),
    ]);

    const userIds = Array.from(new Set(orders.map((o) => o.userId.toString())));
    const users = await User.find({ _id: mongoose.trusted({ $in: userIds }) })
      .select({ email: 1, name: 1 })
      .lean();
    const userMap = new Map(users.map((u) => [u._id.toString(), u]));

    return apiJson({
      role: auth.session.role,
      maskedForSupport: isSupportOnly,
      orders: orders.map((order) => {
        const user = userMap.get(order.userId.toString());
        const rawEmail = user?.email ?? "";
        const rawPhone = order.shippingAddressSnapshot.phone;
        return {
          id: order._id.toString(),
          orderNumber: order.orderNumber,
          displayStatus: deriveDisplayOrderStatus(order),
          orderStatus: order.orderStatus,
          paymentStatus: order.paymentStatus,
          fulfilmentStatus: order.fulfilmentStatus,
          grandTotalPaise: order.grandTotalPaise,
          itemCount: order.items.reduce((sum, item) => sum + item.qty, 0),
          customerName: order.shippingAddressSnapshot.recipient,
          customerEmail: isSupportOnly ? maskEmail(rawEmail) : rawEmail,
          customerPhone: isSupportOnly ? maskPhone(rawPhone) : rawPhone,
          city: order.shippingAddressSnapshot.city,
          state: order.shippingAddressSnapshot.state,
          pincode: order.shippingAddressSnapshot.pincode,
          awb: order.shipment?.awb ?? null,
          invoiceNumber: order.invoiceNumber,
          hasReturnRequest: Boolean(order.returnRequestedAt),
          createdAt: order.createdAt.toISOString(),
        };
      }),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    });
  } catch (error: unknown) {
    return handleRouteError(error, auth.requestId);
  }
}
