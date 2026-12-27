import type { NextRequest } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { requireStoreAdmin } from "@/lib/admin-guard";
import { recordAuditLog } from "@/lib/audit";
import { apiJson, handleRouteError } from "@/lib/api-error";
import { createCouponSchema } from "@/lib/validators/catalog";
import { Coupon } from "@/models";

export async function GET(req: NextRequest) {
  const guard = await requireStoreAdmin(req);
  if (!guard.ok) return guard.response;
  const { requestId } = guard;

  try {
    await connectToDatabase();
    const coupons = await Coupon.find().sort({ createdAt: -1 }).lean();
    return apiJson({ data: coupons });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function POST(req: NextRequest) {
  const guard = await requireStoreAdmin(req);
  if (!guard.ok) return guard.response;
  const { requestId } = guard;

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

    await recordAuditLog({
      actorUserId: guard.session.userId,
      actorRole: guard.session.role,
      action: "coupon.create",
      entityType: "coupon",
      entityId: created._id.toString(),
      requestId,
      summary: `Created coupon ${created.code}`,
      after: { code: created.code, type: created.type, value: created.value, isActive: created.isActive },
    });
    return apiJson({ data: created }, 201);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
