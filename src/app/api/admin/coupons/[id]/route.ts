import type { NextRequest } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { requireAdminDevStub } from "@/lib/admin-guard";
import {
  apiError,
  apiJson,
  createRequestId,
  handleRouteError,
  isValidObjectId,
} from "@/lib/api-error";
import { updateCouponSchema } from "@/lib/validators/catalog";
import { Coupon } from "@/models";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  const guard = requireAdminDevStub(req);
  if (!guard.ok) return guard.response;
  const requestId = createRequestId(req);
  const { id } = await params;

  if (!isValidObjectId(id)) {
    return apiError("INVALID_ID", "Invalid coupon ID.", 400, requestId);
  }

  try {
    const raw: unknown = await req.json();
    const parsed = updateCouponSchema.parse(raw);

    await connectToDatabase();
    const existing = await Coupon.findById(id).lean();
    if (!existing) {
      return apiError("NOT_FOUND", "Coupon not found.", 404, requestId);
    }

    const nextType = parsed.type ?? existing.type;
    const nextValue = parsed.value ?? existing.value;
    if (nextType === "percent" && nextValue > 100) {
      return apiError("VALIDATION_ERROR", "Percent coupon value cannot exceed 100.", 400, requestId);
    }

    const nextStart = parsed.startsAt ? new Date(parsed.startsAt) : existing.startsAt;
    const nextEnd = parsed.endsAt ? new Date(parsed.endsAt) : existing.endsAt;
    if (nextEnd.getTime() <= nextStart.getTime()) {
      return apiError("VALIDATION_ERROR", "endsAt must be after startsAt.", 400, requestId);
    }

    const updatePayload: Record<string, unknown> = { ...parsed };
    if (parsed.startsAt) updatePayload.startsAt = nextStart;
    if (parsed.endsAt) updatePayload.endsAt = nextEnd;

    const updated = await Coupon.findByIdAndUpdate(
      id,
      { $set: updatePayload },
      { new: true }
    ).lean();
    return apiJson({ data: updated });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function DELETE(req: NextRequest, { params }: RouteParams) {
  const guard = requireAdminDevStub(req);
  if (!guard.ok) return guard.response;
  const requestId = createRequestId(req);
  const { id } = await params;

  if (!isValidObjectId(id)) {
    return apiError("INVALID_ID", "Invalid coupon ID.", 400, requestId);
  }

  try {
    await connectToDatabase();
    const deleted = await Coupon.findByIdAndDelete(id).lean();
    if (!deleted) {
      return apiError("NOT_FOUND", "Coupon not found.", 404, requestId);
    }
    return apiJson({ deleted: true, id });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
