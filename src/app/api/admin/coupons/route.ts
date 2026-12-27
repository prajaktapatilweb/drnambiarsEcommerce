import type { NextRequest } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { requireAdminDevStub } from "@/lib/admin-guard";
import { apiJson, createRequestId, handleRouteError } from "@/lib/api-error";
import { createCouponSchema } from "@/lib/validators/catalog";
import { Coupon } from "@/models";

export async function GET(req: NextRequest) {
  const guard = requireAdminDevStub(req);
  if (!guard.ok) return guard.response;
  const requestId = createRequestId(req);

  try {
    await connectToDatabase();
    const coupons = await Coupon.find().sort({ createdAt: -1 }).lean();
    return apiJson({ data: coupons });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function POST(req: NextRequest) {
  const guard = requireAdminDevStub(req);
  if (!guard.ok) return guard.response;
  const requestId = createRequestId(req);

  try {
    const raw: unknown = await req.json();
    const parsed = createCouponSchema.parse(raw);

    await connectToDatabase();
    const created = await Coupon.create({
      code: parsed.code,
      type: parsed.type,
      value: parsed.value,
      minOrderPaise: parsed.minOrderPaise,
      maxDiscountPaise: parsed.maxDiscountPaise ?? null,
      startsAt: new Date(parsed.startsAt),
      endsAt: new Date(parsed.endsAt),
      usageLimit: parsed.usageLimit ?? null,
      usedCount: 0,
      perUserLimit: parsed.perUserLimit,
      isActive: parsed.isActive ?? true,
    });

    return apiJson({ data: created }, 201);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
