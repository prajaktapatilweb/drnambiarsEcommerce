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
import { updateDeliveryChargeSchema } from "@/lib/validators/catalog";
import { DeliveryCharge } from "@/models";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  const guard = await requireStoreAdmin(req);
  if (!guard.ok) return guard.response;
  const { requestId } = guard;
  const { id } = await params;

  if (!isValidObjectId(id)) {
    return apiError("INVALID_ID", "Invalid delivery charge ID.", 400, requestId);
  }

  try {
    const raw: unknown = await req.json();
    const parsed = updateDeliveryChargeSchema.parse(raw);

    await connectToDatabase();
    const updated = await DeliveryCharge.findByIdAndUpdate(
      id,
      { $set: { ...parsed, updatedBy: guard.session.email } },
      { new: true }
    ).lean();
    if (!updated) {
      return apiError("NOT_FOUND", "Delivery charge rule not found.", 404, requestId);
    }

    await recordAuditLog({
      actorUserId: guard.session.userId,
      actorRole: guard.session.role,
      action: "delivery_charge.update",
      entityType: "delivery_charge",
      entityId: id,
      requestId,
      summary: `Updated delivery charge rule for zone ${updated.zone}`,
      after: { zone: updated.zone, feePaise: updated.feePaise, isActive: updated.isActive },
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
    return apiError("INVALID_ID", "Invalid delivery charge ID.", 400, requestId);
  }

  try {
    await connectToDatabase();
    const deleted = await DeliveryCharge.findByIdAndDelete(id).lean();
    if (!deleted) {
      return apiError("NOT_FOUND", "Delivery charge rule not found.", 404, requestId);
    }
    await recordAuditLog({
      actorUserId: guard.session.userId,
      actorRole: guard.session.role,
      action: "delivery_charge.delete",
      entityType: "delivery_charge",
      entityId: id,
      requestId,
      summary: `Deleted delivery charge rule for zone ${deleted.zone}`,
      before: { zone: deleted.zone, feePaise: deleted.feePaise },
    });
    return apiJson({ deleted: true, id });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
