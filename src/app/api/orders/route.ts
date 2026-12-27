import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { apiJson, handleRouteError } from "@/lib/api-error";
import { connectToDatabase } from "@/lib/db";
import { deriveDisplayOrderStatus } from "@/lib/orders";
import { requireAuth } from "@/lib/rbac";
import { customerOrdersQuerySchema } from "@/lib/validators/orders";
import { Order } from "@/models";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const rawQuery: Record<string, string> = {};
    const pageParam = req.nextUrl.searchParams.get("page");
    const limitParam = req.nextUrl.searchParams.get("limit");
    if (pageParam !== null) rawQuery.page = pageParam;
    if (limitParam !== null) rawQuery.limit = limitParam;

    const query = customerOrdersQuerySchema.parse(rawQuery);
    const skip = (query.page - 1) * query.limit;

    await connectToDatabase();

    const filter = {
      userId: new mongoose.Types.ObjectId(auth.session.userId),
    };

    const [orders, total] = await Promise.all([
      Order.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(query.limit)
        .select({
          orderNumber: 1,
          orderStatus: 1,
          paymentStatus: 1,
          fulfilmentStatus: 1,
          grandTotalPaise: 1,
          items: 1,
          invoiceNumber: 1,
          shipment: 1,
          paidAt: 1,
          createdAt: 1,
        })
        .lean(),
      Order.countDocuments(filter),
    ]);

    return apiJson({
      orders: orders.map((order) => ({
        orderNumber: order.orderNumber,
        displayStatus: deriveDisplayOrderStatus(order),
        orderStatus: order.orderStatus,
        paymentStatus: order.paymentStatus,
        fulfilmentStatus: order.fulfilmentStatus,
        grandTotalPaise: order.grandTotalPaise,
        itemCount: order.items.reduce((sum, item) => sum + item.qty, 0),
        invoiceNumber: order.invoiceNumber,
        trackingUrl: order.shipment?.trackingUrl ?? null,
        awb: order.shipment?.awb ?? null,
        createdAt: order.createdAt.toISOString(),
        paidAt: order.paidAt ? order.paidAt.toISOString() : null,
      })),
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
