import type { NextRequest } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { requireStoreAdmin } from "@/lib/admin-guard";
import { recordAuditLog } from "@/lib/audit";
import {
  apiError,
  apiJson,
  handleRouteError,
  isValidObjectId,
} from "@/lib/api-error";
import { updateCouponSchema } from "@/lib/validators/catalog";
import { Coupon } from "@/models";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  const guard = await requireStoreAdmin(req);
  if (!guard.ok) return guard.response;
  const { requestId } = guard;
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
    await recordAuditLog({
      actorUserId: guard.session.userId,
      actorRole: guard.session.role,
      action: "coupon.update",
      entityType: "coupon",
      entityId: id,
      requestId,
      summary: `Updated coupon ${existing.code}`,
      before: { type: existing.type, value: existing.value, isActive: existing.isActive },
      after: updated ? { type: updated.type, value: updated.value, isActive: updated.isActive } : null,
    });
    return apiJson({ data: updated });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function DELETE(req: NextRequest, { params }: RouteParams) {
  const guard = await requireStoreAdmin(req);
  if (!guard.ok) return guard.response;
  const { requestId } = guard;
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
    await recordAuditLog({
      actorUserId: guard.session.userId,
      actorRole: guard.session.role,
      action: "coupon.delete",
      entityType: "coupon",
      entityId: id,
      requestId,
      summary: `Deleted coupon ${deleted.code}`,
      before: { code: deleted.code },
    });
    return apiJson({ deleted: true, id });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
